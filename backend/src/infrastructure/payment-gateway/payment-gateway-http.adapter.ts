import { createHash, timingSafeEqual } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  CreateGatewayTransactionInput,
  GatewayTransactionResult,
  MerchantAcceptance,
  PaymentGatewayPort,
  WebhookSignaturePayload,
} from '../../application/ports/outbound';
import { DomainError, PaymentGatewayError } from '../../domain/errors';
import { isTransactionStatus } from '../../domain/value-objects';
import { err, ok, Result } from '../../shared/rop';
import { APP_CONFIG, AppConfig } from '../config';

const SHA256_HEX_REGEX = /^[0-9a-f]{64}$/i;
const FORBIDDEN_PATH_SEGMENTS = new Set(['__proto__', 'constructor', 'prototype']);

interface GatewayMerchantResponse {
  readonly data?: {
    readonly presigned_acceptance?: {
      readonly acceptance_token?: string;
      readonly permalink?: string;
    };
    readonly presigned_personal_data_auth?: {
      readonly acceptance_token?: string;
      readonly permalink?: string;
    };
  };
}

interface GatewayTransactionResponse {
  readonly data?: {
    readonly id?: string;
    readonly status?: string;
    readonly status_message?: string | null;
  };
  readonly error?: {
    readonly type?: string;
    readonly reason?: string;
    readonly messages?: Record<string, unknown>;
  };
}

@Injectable()
export class PaymentGatewayHttpAdapter implements PaymentGatewayPort {
  private readonly logger = new Logger(PaymentGatewayHttpAdapter.name);

  public constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  public computeIntegritySignature(
    reference: string,
    amountInCents: number,
    currency: 'COP',
  ): string {
    const raw = `${reference}${amountInCents}${currency}${this.config.paymentGateway.integritySecret}`;
    return createHash('sha256').update(raw, 'utf8').digest('hex');
  }

  public async getMerchantAcceptance(): Promise<Result<MerchantAcceptance, DomainError>> {
    const url = `${this.config.paymentGateway.baseUrl}/merchants/${encodeURIComponent(this.config.paymentGateway.publicKey)}`;
    const responseResult = await this.requestJson<GatewayMerchantResponse>(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });

    if (!responseResult.ok) {
      return responseResult;
    }

    const acceptance = responseResult.value.data?.presigned_acceptance;
    const personalAuth = responseResult.value.data?.presigned_personal_data_auth;
    if (!acceptance?.acceptance_token || !acceptance.permalink) {
      return err(
        new PaymentGatewayError('Payment gateway merchant response missing acceptance token'),
      );
    }

    return ok({
      acceptanceToken: acceptance.acceptance_token,
      acceptancePermalink: acceptance.permalink,
      personalDataAuthToken: personalAuth?.acceptance_token ?? null,
      personalDataAuthPermalink: personalAuth?.permalink ?? null,
    });
  }

  public async createCardTransaction(
    input: CreateGatewayTransactionInput,
  ): Promise<Result<GatewayTransactionResult, DomainError>> {
    const signature = this.computeIntegritySignature(
      input.reference,
      input.amountInCents,
      input.currency,
    );

    const payload: Record<string, unknown> = {
      acceptance_token: input.acceptanceToken,
      ...(input.acceptPersonalAuthToken
        ? { accept_personal_auth: input.acceptPersonalAuthToken }
        : {}),
      amount_in_cents: input.amountInCents,
      currency: input.currency,
      customer_email: input.customerEmail,
      reference: input.reference,
      signature,
      payment_method: {
        type: 'CARD',
        token: input.cardToken,
        installments: input.installments,
      },
      customer_data: {
        phone_number: input.customerPhone,
        full_name: input.customerFullName,
      },
      shipping_address: {
        address_line_1: input.shippingAddress.address,
        country: 'CO',
        region: input.shippingAddress.region,
        city: input.shippingAddress.city,
        name: input.customerFullName,
        phone_number: input.customerPhone,
        postal_code: input.shippingAddress.postalCode,
      },
    };

    const url = `${this.config.paymentGateway.baseUrl}/transactions`;
    const responseResult = await this.requestJson<GatewayTransactionResponse>(url, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.config.paymentGateway.privateKey}`,
      },
      body: JSON.stringify(payload),
    });

    if (!responseResult.ok) {
      return responseResult;
    }

    return this.parseGatewayTransactionResponse(responseResult.value);
  }

  public async getTransactionStatus(
    gatewayTransactionId: string,
  ): Promise<Result<GatewayTransactionResult, DomainError>> {
    const url = `${this.config.paymentGateway.baseUrl}/transactions/${encodeURIComponent(gatewayTransactionId)}`;
    const responseResult = await this.requestJson<GatewayTransactionResponse>(url, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${this.config.paymentGateway.privateKey}`,
      },
    });

    if (!responseResult.ok) {
      return responseResult;
    }

    return this.parseGatewayTransactionResponse(responseResult.value);
  }

  public verifyWebhookChecksum(payload: WebhookSignaturePayload): boolean {
    const { properties, checksum } = payload.signature;
    if (properties.length === 0) {
      return false;
    }
    if (!SHA256_HEX_REGEX.test(checksum)) {
      return false;
    }
    if (payload.headerChecksum !== undefined && !SHA256_HEX_REGEX.test(payload.headerChecksum)) {
      return false;
    }

    const parts: string[] = [];
    for (const propertyPath of properties) {
      if (typeof propertyPath !== 'string' || !propertyPath) {
        return false;
      }
      const resolved = this.resolvePropertyPath(payload.data, propertyPath);
      if (resolved === undefined || resolved === null) {
        return false;
      }
      if (
        typeof resolved !== 'string' &&
        typeof resolved !== 'number' &&
        typeof resolved !== 'boolean'
      ) {
        return false;
      }
      parts.push(String(resolved));
    }

    parts.push(String(payload.timestamp));
    parts.push(this.config.paymentGateway.eventsSecret);

    const expectedHex = createHash('sha256').update(parts.join(''), 'utf8').digest('hex');
    const bodyMatches = this.constantTimeHexEquals(expectedHex, checksum);
    if (!bodyMatches) {
      return false;
    }

    if (payload.headerChecksum !== undefined) {
      return this.constantTimeHexEquals(expectedHex, payload.headerChecksum);
    }

    return true;
  }

  private parseGatewayTransactionResponse(
    body: GatewayTransactionResponse,
  ): Result<GatewayTransactionResult, DomainError> {
    const data = body.data;
    if (!data?.id || !data.status) {
      return err(
        new PaymentGatewayError('Payment gateway returned an incomplete transaction payload'),
      );
    }

    const normalizedStatus = data.status.toUpperCase();
    if (!isTransactionStatus(normalizedStatus)) {
      return err(
        new PaymentGatewayError(`Unsupported payment gateway status: ${data.status}`, {
          gatewayTransactionId: data.id,
        }),
      );
    }

    return ok({
      gatewayTransactionId: data.id,
      status: normalizedStatus,
      statusMessage: data.status_message ?? null,
    });
  }

  private async requestJson<T>(url: string, init: RequestInit): Promise<Result<T, DomainError>> {
    try {
      const response = await fetch(url, {
        ...init,
        signal: AbortSignal.timeout(this.config.paymentGateway.requestTimeoutMs),
      });

      const rawText = await response.text();
      let parsed: unknown = null;
      if (rawText) {
        try {
          parsed = JSON.parse(rawText);
        } catch {
          parsed = null;
        }
      }

      if (!response.ok) {
        const errorBody = parsed as GatewayTransactionResponse | null;
        const reason = errorBody?.error?.reason ?? errorBody?.error?.type ?? response.statusText;
        this.logger.warn(`Payment gateway request failed with HTTP ${response.status}`);
        return err(
          new PaymentGatewayError(
            `Payment gateway rejected request (${response.status}): ${reason}`,
            {
              statusCode: response.status,
            },
          ),
        );
      }

      if (parsed === null || typeof parsed !== 'object') {
        return err(new PaymentGatewayError('Payment gateway returned non-JSON response'));
      }

      return ok(parsed as T);
    } catch (error: unknown) {
      const isTimeout = error instanceof Error && error.name === 'TimeoutError';
      this.logger.error(
        isTimeout ? 'Payment gateway request timed out' : 'Payment gateway network request failed',
      );
      return err(
        new PaymentGatewayError(
          isTimeout ? 'Payment gateway request timed out' : 'Failed to reach payment gateway',
          { timeout: isTimeout },
        ),
      );
    }
  }

  private resolvePropertyPath(source: Record<string, unknown>, path: string): unknown {
    const segments = path.split('.');
    let current: unknown = source;

    for (const segment of segments) {
      if (!segment || FORBIDDEN_PATH_SEGMENTS.has(segment)) {
        return undefined;
      }
      if (current === null || typeof current !== 'object' || !(segment in current)) {
        return undefined;
      }
      current = (current as Record<string, unknown>)[segment];
    }

    return current;
  }

  private constantTimeHexEquals(expectedHex: string, receivedHex: string): boolean {
    const expectedBuf = Buffer.from(expectedHex.toLowerCase(), 'hex');
    const receivedBuf = Buffer.from(receivedHex.toLowerCase(), 'hex');
    if (expectedBuf.length !== receivedBuf.length) {
      return false;
    }
    return timingSafeEqual(expectedBuf, receivedBuf);
  }
}
