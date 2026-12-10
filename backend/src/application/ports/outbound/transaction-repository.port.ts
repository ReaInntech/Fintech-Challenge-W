import { CardBrand, Transaction } from '../../../domain/entities';
import { DomainError } from '../../../domain/errors';
import { DeliveryAddress, MoneyCents, TransactionStatus } from '../../../domain/value-objects';
import { Result } from '../../../shared/rop';

export interface CreateTransactionInput {
  readonly reference: string;
  readonly productId: string;
  readonly customerId: string;
  readonly quantity: number;
  readonly productAmountInCents: MoneyCents;
  readonly vatAmountInCents?: MoneyCents;
  readonly baseFeeInCents: MoneyCents;
  readonly deliveryFeeInCents: MoneyCents;
  readonly totalAmountInCents: MoneyCents;
  readonly currency: 'COP';
  readonly shippingAddress: DeliveryAddress;
}

export interface AttachGatewayTransactionInput {
  readonly transactionId: string;
  readonly gatewayTransactionId: string;
  readonly gatewayStatusMessage?: string | null;
  readonly cardBrand?: CardBrand | null;
  readonly cardLastFour?: string | null;
  readonly installments?: number;
}

export interface UpdateTransactionStatusInput {
  readonly transactionId: string;
  readonly status: Exclude<TransactionStatus, 'PENDING'>;
  readonly gatewayTransactionId?: string | null;
  readonly gatewayStatusMessage?: string | null;
  readonly cardBrand?: CardBrand | null;
  readonly cardLastFour?: string | null;
  readonly installments?: number;
}

export interface TransactionRepositoryPort {
  create(input: CreateTransactionInput): Promise<Result<Transaction, DomainError>>;
  findById(id: string): Promise<Result<Transaction | null, DomainError>>;
  findByReference(reference: string): Promise<Result<Transaction | null, DomainError>>;
  findByGatewayTransactionId(
    gatewayTransactionId: string,
  ): Promise<Result<Transaction | null, DomainError>>;
  findByCustomerId(customerId: string): Promise<Result<Transaction[], DomainError>>;
  attachGatewayTransaction(
    input: AttachGatewayTransactionInput,
  ): Promise<Result<Transaction, DomainError>>;
  updateStatus(input: UpdateTransactionStatusInput): Promise<Result<Transaction, DomainError>>;
}
