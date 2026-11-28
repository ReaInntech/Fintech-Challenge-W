import { DomainError, UnauthorizedWebhookError, ValidationError } from '../../domain/errors';
import { isTransactionStatus } from '../../domain/value-objects';
import { err, ok, Result } from '../../shared/rop';
import { PaymentGatewayPort, SettlementPort, TransactionRepositoryPort } from '../ports/outbound';
import { applyGatewayStatusToTransaction } from './settle-transaction.helper';

export interface PaymentWebhookCommand {
  readonly event: string;
  readonly data: {
    readonly transaction?: {
      readonly id?: string;
      readonly reference?: string;
      readonly status?: string;
      readonly status_message?: string | null;
      readonly amount_in_cents?: number;
    };
    readonly [key: string]: unknown;
  };
  readonly signature: {
    readonly properties: readonly string[];
    readonly checksum: string;
  };
  readonly timestamp: number | string;
  readonly headerChecksum?: string;
}

export interface HandlePaymentWebhookOutput {
  readonly received: true;
  readonly processed: boolean;
}

export class HandlePaymentWebhookUseCase {
  public constructor(
    private readonly paymentGateway: PaymentGatewayPort,
    private readonly transactionRepository: TransactionRepositoryPort,
    private readonly settlementPort: SettlementPort,
  ) {}

  public async execute(
    command: PaymentWebhookCommand,
  ): Promise<Result<HandlePaymentWebhookOutput, DomainError>> {
    const isValidSignature = this.paymentGateway.verifyWebhookChecksum({
      data: command.data,
      signature: command.signature,
      timestamp: command.timestamp,
      headerChecksum: command.headerChecksum,
    });

    if (!isValidSignature) {
      return err(new UnauthorizedWebhookError());
    }

    if (command.event !== 'transaction.updated') {
      return ok({ received: true, processed: false });
    }

    const gatewayTx = command.data.transaction;
    if (!gatewayTx?.id && !gatewayTx?.reference) {
      return err(new ValidationError('Webhook transaction payload must include id or reference'));
    }

    const rawStatus = gatewayTx.status?.toUpperCase();
    if (!rawStatus || !isTransactionStatus(rawStatus)) {
      return err(new ValidationError('Webhook transaction payload has an invalid status'));
    }

    let localTxResult = gatewayTx.id
      ? await this.transactionRepository.findByGatewayTransactionId(gatewayTx.id)
      : ok(null);
    if (!localTxResult.ok) {
      return localTxResult;
    }

    if (!localTxResult.value && gatewayTx.reference) {
      localTxResult = await this.transactionRepository.findByReference(gatewayTx.reference);
      if (!localTxResult.ok) {
        return localTxResult;
      }
    }

    const transaction = localTxResult.value;
    if (!transaction) {
      return ok({ received: true, processed: false });
    }

    if (transaction.isFinal() || rawStatus === 'PENDING') {
      return ok({ received: true, processed: false });
    }

    const applied = await applyGatewayStatusToTransaction({
      transaction,
      gatewayStatus: rawStatus,
      gatewayTransactionId: gatewayTx.id ?? transaction.gatewayTransactionId,
      gatewayStatusMessage: gatewayTx.status_message ?? transaction.gatewayStatusMessage,
      cardBrand: transaction.cardBrand,
      cardLastFour: transaction.cardLastFour,
      installments: transaction.installments,
      transactionRepository: this.transactionRepository,
      settlementPort: this.settlementPort,
    });

    if (!applied.ok) {
      return applied;
    }

    return ok({ received: true, processed: true });
  }
}
