import { CardBrand, Delivery, Transaction } from '../../../domain/entities';
import { DomainError } from '../../../domain/errors';
import { Result } from '../../../shared/rop';

export interface SettleApprovedTransactionInput {
  readonly transactionId: string;
  readonly trackingCode: string;
  readonly gatewayTransactionId?: string | null;
  readonly gatewayStatusMessage?: string | null;
  readonly cardBrand?: CardBrand | null;
  readonly cardLastFour?: string | null;
  readonly installments?: number;
}

export interface SettlementOutcome {
  readonly transaction: Transaction;
  readonly delivery: Delivery;
  readonly alreadySettled: boolean;
}

export interface SettlementPort {
  settleApprovedTransaction(
    input: SettleApprovedTransactionInput,
  ): Promise<Result<SettlementOutcome, DomainError>>;
}
