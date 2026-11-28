import { CardBrand, Delivery, Transaction } from '../../domain/entities';
import { DomainError } from '../../domain/errors';
import { generateReferenceCode, TransactionStatus } from '../../domain/value-objects';
import { map, ok, Result } from '../../shared/rop';
import { SettlementPort, TransactionRepositoryPort } from '../ports/outbound';

export interface TransactionWithDeliveryOutput {
  readonly transaction: Transaction;
  readonly delivery: Delivery | null;
}

export interface ApplyGatewayStatusParams {
  readonly transaction: Transaction;
  readonly gatewayStatus: TransactionStatus;
  readonly gatewayTransactionId?: string | null;
  readonly gatewayStatusMessage?: string | null;
  readonly cardBrand?: CardBrand | null;
  readonly cardLastFour?: string | null;
  readonly installments?: number;
  readonly transactionRepository: TransactionRepositoryPort;
  readonly settlementPort: SettlementPort;
}

export async function applyGatewayStatusToTransaction(
  params: ApplyGatewayStatusParams,
): Promise<Result<TransactionWithDeliveryOutput, DomainError>> {
  if (params.gatewayStatus === 'PENDING') {
    return ok({
      transaction: params.transaction,
      delivery: null,
    });
  }

  if (params.gatewayStatus === 'APPROVED') {
    const settlementResult = await params.settlementPort.settleApprovedTransaction({
      transactionId: params.transaction.id,
      trackingCode: generateReferenceCode('DLV'),
      gatewayTransactionId: params.gatewayTransactionId,
      gatewayStatusMessage: params.gatewayStatusMessage,
      cardBrand: params.cardBrand,
      cardLastFour: params.cardLastFour,
      installments: params.installments,
    });

    return map(settlementResult, (outcome) => ({
      transaction: outcome.transaction,
      delivery: outcome.delivery,
    }));
  }

  const updateResult = await params.transactionRepository.updateStatus({
    transactionId: params.transaction.id,
    status: params.gatewayStatus,
    gatewayTransactionId: params.gatewayTransactionId,
    gatewayStatusMessage: params.gatewayStatusMessage,
    cardBrand: params.cardBrand,
    cardLastFour: params.cardLastFour,
    installments: params.installments,
  });

  return map(updateResult, (updatedTransaction) => ({
    transaction: updatedTransaction,
    delivery: null,
  }));
}
