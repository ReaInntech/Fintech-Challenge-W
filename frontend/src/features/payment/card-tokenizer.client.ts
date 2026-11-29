import { CardBrand } from '../checkout/checkout.types';
import { ApiError, EphemeralCardInput, TokenizedCardResult } from './payment.types';
import { getRuntimeConfig } from './runtime-config';

export interface CardTokenizerOptions {
  readonly gatewayBaseUrl?: string;
  readonly publicKey?: string;
  readonly fetchImpl?: typeof fetch;
}

interface GatewayTokenSuccessResponse {
  readonly status?: string;
  readonly data?: {
    readonly id?: string;
    readonly brand?: string;
    readonly last_four?: string;
  };
}

interface GatewayTokenErrorResponse {
  readonly error?: {
    readonly type?: string;
    readonly reason?: string;
    readonly messages?: Record<string, string[]>;
  };
}

function normalizeGatewayBrand(rawBrand: string | undefined, fallback: CardBrand): CardBrand {
  if (!rawBrand) {
    return fallback;
  }
  const upper = rawBrand.toUpperCase();
  if (upper.includes('MASTER')) {
    return 'MASTERCARD';
  }
  if (upper.includes('VISA')) {
    return 'VISA';
  }
  return fallback;
}

function extractGatewayError(body: GatewayTokenErrorResponse | null, status: number): string {
  const messages = body?.error?.messages;
  if (messages && typeof messages === 'object') {
    const flattened = Object.values(messages)
      .flat()
      .filter((entry): entry is string => typeof entry === 'string' && entry.trim().length > 0);
    if (flattened.length > 0) {
      return flattened.join('. ');
    }
  }
  if (body?.error?.reason) {
    return body.error.reason;
  }
  return `No se pudo tokenizar la tarjeta (código ${status}).`;
}

/**
 * Tokenizes credit card credentials directly against the external Payment Gateway using ONLY
 * the public key. Raw PAN and CVC never touch our Backend API.
 */
export async function tokenizeCardDirect(
  card: EphemeralCardInput,
  options: CardTokenizerOptions = {},
): Promise<TokenizedCardResult> {
  const config = getRuntimeConfig();
  const baseUrl = (options.gatewayBaseUrl ?? config.paymentGatewayBaseUrl).replace(/\/+$/, '');
  const publicKey = (options.publicKey ?? config.paymentGatewayPublicKey).trim();

  if (!baseUrl || !publicKey) {
    throw new ApiError(
      'Falta la configuración pública de la pasarela de pagos. Contacta a soporte.',
      500,
      'GATEWAY_CONFIG_MISSING',
    );
  }

  const fetchFn = options.fetchImpl ?? fetch;
  let response: Response;

  try {
    response = await fetchFn(`${baseUrl}/tokens/cards`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        Authorization: `Bearer ${publicKey}`,
      },
      body: JSON.stringify({
        number: card.number,
        cvc: card.cvc,
        exp_month: card.expMonth,
        exp_year: card.expYear,
        card_holder: card.cardHolder,
      }),
    });
  } catch {
    throw new ApiError(
      'No fue posible conectar con la pasarela de pagos para validar tu tarjeta. Intenta de nuevo.',
      0,
      'GATEWAY_NETWORK_ERROR',
    );
  }

  if (!response.ok) {
    let errorBody: GatewayTokenErrorResponse | null = null;
    try {
      errorBody = (await response.json()) as GatewayTokenErrorResponse;
    } catch {
      errorBody = null;
    }
    throw new ApiError(
      extractGatewayError(errorBody, response.status),
      response.status,
      'CARD_TOKENIZATION_FAILED',
    );
  }

  const payload = (await response.json()) as GatewayTokenSuccessResponse;
  const cardToken = payload.data?.id?.trim();

  if (!cardToken) {
    throw new ApiError(
      'La pasarela de pagos devolvió una respuesta de token inválida.',
      502,
      'INVALID_TOKEN_RESPONSE',
    );
  }

  return {
    cardToken,
    brand: normalizeGatewayBrand(payload.data?.brand, card.cardBrand),
    lastFour:
      payload.data?.last_four && /^\d{4}$/.test(payload.data.last_four)
        ? payload.data.last_four
        : card.cardLastFour,
  };
}
