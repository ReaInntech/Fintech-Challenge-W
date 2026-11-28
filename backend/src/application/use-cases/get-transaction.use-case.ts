import { DomainError, NotFoundError } from '../../domain/errors';
import { andThenAsync, err, ok, Result } from '../../shared/rop';
import {
  DeliveryRepositoryPort,
  PaymentGatewayPort,
  SettlementPort,
  TransactionRepositoryPort,
} from '../ports/outbound';
import {
  applyGatewayStatusToTransaction,
  TransactionWithDeliveryOutput,
} from './settle-transaction.helper';

export class GetTransactionUseCase {
  public constructor(
    private readonly transactionRepository: TransactionRepositoryPort,
    private readonly deliveryRepository: DeliveryRepositoryPort,
    private readonly paymentGateway: PaymentGatewayPort,
    private readonly settlementPort: SettlementPort,
  ) {}

  public async execute(
    transactionId: string,
  ): Promise<Result<TransactionWithDeliveryOutput, DomainError>> {
    const txResult = await this.transactionRepository.findById(transactionId);
    return andThenAsync(txResult, async (transaction) => {
      if (!transaction) {
        return err(new NotFoundError('Transaction', transactionId));
      }

      if (transaction.status === 'PENDING' && transaction.gatewayTransactionId) {
        const gatewayResult = await this.paymentGateway.getTransactionStatus(
          transaction.gatewayTransactionId,
        );
        if (gatewayResult.ok && gatewayResult.value.status !== 'PENDING') {
          return applyGatewayStatusToTransaction({
            transaction,
            gatewayStatus: gatewayResult.value.status,
            gatewayTransactionId: gatewayResult.value.gatewayTransactionId,
            gatewayStatusMessage: gatewayResult.value.statusMessage,
            cardBrand: transaction.cardBrand,
            cardLastFour: transaction.cardLastFour,
            installments: transaction.installments,
            transactionRepository: this.transactionRepository,
            settlementPort: this.settlementPort,
          });
        }

        return ok({ transaction, delivery: null });
      }

      if (transaction.status === 'APPROVED') {
        const deliveryResult = await this.deliveryRepository.findByTransactionId(transaction.id);
        if (!deliveryResult.ok) {
          return deliveryResult;
        }
        return ok({
          transaction,
          delivery: deliveryResult.value,
        });
      }

      return ok({ transaction, delivery: null });
    });
  }
}
