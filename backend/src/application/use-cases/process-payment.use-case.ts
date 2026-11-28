import { CardBrand } from '../../domain/entities';
import {
  DomainError,
  InsufficientStockError,
  InvalidStateTransitionError,
  NotFoundError,
  ValidationError,
} from '../../domain/errors';
import { andThenAsync, err, Result } from '../../shared/rop';
import {
  CheckoutConfigPort,
  CustomerRepositoryPort,
  GatewayTransactionResult,
  PaymentGatewayPort,
  ProductRepositoryPort,
  SettlementPort,
  TransactionRepositoryPort,
} from '../ports/outbound';
import {
  applyGatewayStatusToTransaction,
  TransactionWithDeliveryOutput,
} from './settle-transaction.helper';

const LAST_FOUR_REGEX = /^\d{4}$/;

export interface ProcessPaymentCommand {
  readonly transactionId: string;
  readonly cardToken: string;
  readonly acceptanceToken: string;
  readonly acceptPersonalAuthToken?: string;
  readonly installments: number;
  readonly cardBrand: CardBrand;
  readonly cardLastFour: string;
}

export type SleepFn = (ms: number) => Promise<void>;

const defaultSleep: SleepFn = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });

export class ProcessPaymentUseCase {
  public constructor(
    private readonly transactionRepository: TransactionRepositoryPort,
    private readonly productRepository: ProductRepositoryPort,
    private readonly customerRepository: CustomerRepositoryPort,
    private readonly paymentGateway: PaymentGatewayPort,
    private readonly settlementPort: SettlementPort,
    private readonly checkoutConfig: CheckoutConfigPort,
    private readonly sleep: SleepFn = defaultSleep,
  ) {}

  public async execute(
    command: ProcessPaymentCommand,
  ): Promise<Result<TransactionWithDeliveryOutput, DomainError>> {
    const validationError = this.validateCommand(command);
    if (validationError) {
      return err(validationError);
    }

    const txResult = await this.transactionRepository.findById(command.transactionId);
    return andThenAsync(txResult, async (transaction) => {
      if (!transaction) {
        return err(new NotFoundError('Transaction', command.transactionId));
      }
      if (transaction.isFinal()) {
        return err(new InvalidStateTransitionError(transaction.status, 'APPROVED'));
      }

      // Double-charge protection (ADR-017): if this PENDING transaction already
      // submitted a charge to the gateway, sync its status instead of charging again.
      if (transaction.gatewayTransactionId) {
        const syncedResult = await this.pollGatewayStatus({
          gatewayTransactionId: transaction.gatewayTransactionId,
          status: 'PENDING',
          statusMessage: transaction.gatewayStatusMessage,
        });
        if (!syncedResult.ok) {
          return syncedResult;
        }

        return applyGatewayStatusToTransaction({
          transaction,
          gatewayStatus: syncedResult.value.status,
          gatewayTransactionId: syncedResult.value.gatewayTransactionId,
          gatewayStatusMessage: syncedResult.value.statusMessage,
          cardBrand: transaction.cardBrand ?? command.cardBrand,
          cardLastFour: transaction.cardLastFour ?? command.cardLastFour,
          installments: transaction.installments,
          transactionRepository: this.transactionRepository,
          settlementPort: this.settlementPort,
        });
      }

      const [productResult, customerResult] = await Promise.all([
        this.productRepository.findById(transaction.productId),
        this.customerRepository.findById(transaction.customerId),
      ]);

      if (!productResult.ok) {
        return productResult;
      }
      if (!productResult.value) {
        return err(new NotFoundError('Product', transaction.productId));
      }
      if (!productResult.value.hasStockFor(transaction.quantity)) {
        return err(
          new InsufficientStockError(
            productResult.value.id,
            transaction.quantity,
            productResult.value.stock,
          ),
        );
      }

      if (!customerResult.ok) {
        return customerResult;
      }
      if (!customerResult.value) {
        return err(new NotFoundError('Customer', transaction.customerId));
      }

      const gatewayChargeResult = await this.paymentGateway.createCardTransaction({
        reference: transaction.reference,
        amountInCents: transaction.totalAmountInCents.cents,
        currency: transaction.currency,
        customerEmail: customerResult.value.email,
        customerFullName: customerResult.value.fullName,
        customerPhone: customerResult.value.phone,
        cardToken: command.cardToken,
        acceptanceToken: command.acceptanceToken,
        acceptPersonalAuthToken: command.acceptPersonalAuthToken,
        installments: command.installments,
        shippingAddress: transaction.shippingAddress,
      });

      if (!gatewayChargeResult.ok) {
        return gatewayChargeResult;
      }

      const attachedResult = await this.transactionRepository.attachGatewayTransaction({
        transactionId: transaction.id,
        gatewayTransactionId: gatewayChargeResult.value.gatewayTransactionId,
        gatewayStatusMessage: gatewayChargeResult.value.statusMessage,
        cardBrand: command.cardBrand,
        cardLastFour: command.cardLastFour,
        installments: command.installments,
      });

      if (!attachedResult.ok) {
        return attachedResult;
      }

      const resolvedGatewayResult =
        gatewayChargeResult.value.status === 'PENDING'
          ? await this.pollGatewayStatus(gatewayChargeResult.value)
          : gatewayChargeResult;

      const finalGateway = resolvedGatewayResult.ok
        ? resolvedGatewayResult.value
        : gatewayChargeResult.value;

      return applyGatewayStatusToTransaction({
        transaction: attachedResult.value,
        gatewayStatus: finalGateway.status,
        gatewayTransactionId: finalGateway.gatewayTransactionId,
        gatewayStatusMessage: finalGateway.statusMessage,
        cardBrand: command.cardBrand,
        cardLastFour: command.cardLastFour,
        installments: command.installments,
        transactionRepository: this.transactionRepository,
        settlementPort: this.settlementPort,
      });
    });
  }

  private async pollGatewayStatus(
    initial: GatewayTransactionResult,
  ): Promise<Result<GatewayTransactionResult, DomainError>> {
    let latest: GatewayTransactionResult = initial;

    for (let attempt = 0; attempt < this.checkoutConfig.pollAttempts; attempt += 1) {
      if (latest.status !== 'PENDING') {
        break;
      }
      if (this.checkoutConfig.pollIntervalMs > 0) {
        await this.sleep(this.checkoutConfig.pollIntervalMs);
      }

      const pollResult = await this.paymentGateway.getTransactionStatus(
        latest.gatewayTransactionId,
      );
      if (!pollResult.ok) {
        return pollResult;
      }
      latest = pollResult.value;
    }

    return { ok: true, value: latest };
  }

  private validateCommand(command: ProcessPaymentCommand): ValidationError | null {
    if (!command.cardToken.trim()) {
      return new ValidationError('cardToken is required');
    }
    if (!command.acceptanceToken.trim()) {
      return new ValidationError('acceptanceToken is required');
    }
    if (
      !Number.isSafeInteger(command.installments) ||
      command.installments < 1 ||
      command.installments > 36
    ) {
      return new ValidationError('installments must be an integer between 1 and 36');
    }
    if (!LAST_FOUR_REGEX.test(command.cardLastFour)) {
      return new ValidationError('cardLastFour must contain exactly 4 digits');
    }
    return null;
  }
}
