import { DomainError } from '../../../domain/errors';
import { DeliveryAddress, TransactionStatus } from '../../../domain/value-objects';
import { Result } from '../../../shared/rop';

export interface MerchantAcceptance {
  readonly acceptanceToken: string;
  readonly acceptancePermalink: string;
  readonly personalDataAuthToken: string | null;
  readonly personalDataAuthPermalink: string | null;
}

export interface CreateGatewayTransactionInput {
  readonly reference: string;
  readonly amountInCents: number;
  readonly currency: 'COP';
  readonly customerEmail: string;
  readonly customerFullName: string;
  readonly customerPhone: string;
  readonly cardToken: string;
  readonly acceptanceToken: string;
  readonly acceptPersonalAuthToken?: string;
  readonly installments: number;
  readonly shippingAddress: DeliveryAddress;
}

export interface GatewayTransactionResult {
  readonly gatewayTransactionId: string;
  readonly status: TransactionStatus;
  readonly statusMessage: string | null;
}

export interface WebhookSignaturePayload {
  readonly data: Record<string, unknown>;
  readonly signature: {
    readonly properties: readonly string[];
    readonly checksum: string;
  };
  readonly timestamp: number | string;
  readonly headerChecksum?: string;
}

export interface PaymentGatewayPort {
  getMerchantAcceptance(): Promise<Result<MerchantAcceptance, DomainError>>;
  createCardTransaction(
    input: CreateGatewayTransactionInput,
  ): Promise<Result<GatewayTransactionResult, DomainError>>;
  getTransactionStatus(
    gatewayTransactionId: string,
  ): Promise<Result<GatewayTransactionResult, DomainError>>;
  verifyWebhookChecksum(payload: WebhookSignaturePayload): boolean;
}
