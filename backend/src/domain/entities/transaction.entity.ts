import { err, ok, Result } from '../../shared/rop';
import { InvalidStateTransitionError, ValidationError } from '../errors';
import {
  canTransitionTransactionStatus,
  DeliveryAddress,
  isFinalTransactionStatus,
  MoneyCents,
  TransactionStatus,
} from '../value-objects';

export type CardBrand = 'VISA' | 'MASTERCARD';

const LAST_FOUR_REGEX = /^\d{4}$/;

export interface TransactionProps {
  readonly id: string;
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
  readonly status: TransactionStatus;
  readonly gatewayTransactionId: string | null;
  readonly gatewayStatusMessage: string | null;
  readonly cardBrand: CardBrand | null;
  readonly cardLastFour: string | null;
  readonly installments: number;
  readonly shippingAddress: DeliveryAddress;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface TransactionTransitionMetadata {
  readonly gatewayTransactionId?: string | null;
  readonly gatewayStatusMessage?: string | null;
  readonly cardBrand?: CardBrand | null;
  readonly cardLastFour?: string | null;
  readonly installments?: number;
  readonly updatedAt?: Date;
}

export class Transaction {
  public readonly id: string;
  public readonly reference: string;
  public readonly productId: string;
  public readonly customerId: string;
  public readonly quantity: number;
  public readonly productAmountInCents: MoneyCents;
  public readonly vatAmountInCents: MoneyCents;
  public readonly baseFeeInCents: MoneyCents;
  public readonly deliveryFeeInCents: MoneyCents;
  public readonly totalAmountInCents: MoneyCents;
  public readonly currency: 'COP';
  public readonly status: TransactionStatus;
  public readonly gatewayTransactionId: string | null;
  public readonly gatewayStatusMessage: string | null;
  public readonly cardBrand: CardBrand | null;
  public readonly cardLastFour: string | null;
  public readonly installments: number;
  public readonly shippingAddress: DeliveryAddress;
  public readonly createdAt: Date;
  public readonly updatedAt: Date;

  private constructor(
    props: Omit<TransactionProps, 'vatAmountInCents'> & { readonly vatAmountInCents: MoneyCents },
  ) {
    this.id = props.id;
    this.reference = props.reference;
    this.productId = props.productId;
    this.customerId = props.customerId;
    this.quantity = props.quantity;
    this.productAmountInCents = props.productAmountInCents;
    this.vatAmountInCents = props.vatAmountInCents;
    this.baseFeeInCents = props.baseFeeInCents;
    this.deliveryFeeInCents = props.deliveryFeeInCents;
    this.totalAmountInCents = props.totalAmountInCents;
    this.currency = props.currency;
    this.status = props.status;
    this.gatewayTransactionId = props.gatewayTransactionId;
    this.gatewayStatusMessage = props.gatewayStatusMessage;
    this.cardBrand = props.cardBrand;
    this.cardLastFour = props.cardLastFour;
    this.installments = props.installments;
    this.shippingAddress = props.shippingAddress;
    this.createdAt = props.createdAt;
    this.updatedAt = props.updatedAt;
  }

  public static create(props: TransactionProps): Result<Transaction, ValidationError> {
    if (!props.id.trim() || !props.reference.trim()) {
      return err(new ValidationError('Transaction id and reference are required'));
    }
    if (!props.productId.trim() || !props.customerId.trim()) {
      return err(new ValidationError('Transaction productId and customerId are required'));
    }
    if (!Number.isSafeInteger(props.quantity) || props.quantity < 1) {
      return err(new ValidationError('Transaction quantity must be at least 1'));
    }
    if (
      !Number.isSafeInteger(props.installments) ||
      props.installments < 1 ||
      props.installments > 36
    ) {
      return err(new ValidationError('Installments must be an integer between 1 and 36'));
    }
    if (props.cardLastFour !== null && !LAST_FOUR_REGEX.test(props.cardLastFour)) {
      return err(new ValidationError('cardLastFour must contain exactly 4 digits'));
    }

    const vatAmountInCents = props.vatAmountInCents ?? MoneyCents.zero();

    const productPlusVat = props.productAmountInCents.add(vatAmountInCents);
    if (!productPlusVat.ok) {
      return productPlusVat;
    }
    const subtotalPlusBase = productPlusVat.value.add(props.baseFeeInCents);
    if (!subtotalPlusBase.ok) {
      return subtotalPlusBase;
    }
    const expectedTotal = subtotalPlusBase.value.add(props.deliveryFeeInCents);
    if (!expectedTotal.ok) {
      return expectedTotal;
    }
    if (!expectedTotal.value.equals(props.totalAmountInCents)) {
      return err(
        new ValidationError(
          'Transaction totalAmountInCents must equal productAmount + vatAmount + baseFee + deliveryFee',
        ),
      );
    }

    return ok(
      new Transaction({
        ...props,
        vatAmountInCents,
      }),
    );
  }

  public canTransitionTo(nextStatus: TransactionStatus): boolean {
    return canTransitionTransactionStatus(this.status, nextStatus);
  }

  public isFinal(): boolean {
    return isFinalTransactionStatus(this.status);
  }

  public transitionTo(
    nextStatus: TransactionStatus,
    metadata: TransactionTransitionMetadata = {},
  ): Result<Transaction, InvalidStateTransitionError | ValidationError> {
    if (!this.canTransitionTo(nextStatus)) {
      return err(new InvalidStateTransitionError(this.status, nextStatus));
    }

    return Transaction.create({
      id: this.id,
      reference: this.reference,
      productId: this.productId,
      customerId: this.customerId,
      quantity: this.quantity,
      productAmountInCents: this.productAmountInCents,
      vatAmountInCents: this.vatAmountInCents,
      baseFeeInCents: this.baseFeeInCents,
      deliveryFeeInCents: this.deliveryFeeInCents,
      totalAmountInCents: this.totalAmountInCents,
      currency: this.currency,
      status: nextStatus,
      gatewayTransactionId:
        metadata.gatewayTransactionId !== undefined
          ? metadata.gatewayTransactionId
          : this.gatewayTransactionId,
      gatewayStatusMessage:
        metadata.gatewayStatusMessage !== undefined
          ? metadata.gatewayStatusMessage
          : this.gatewayStatusMessage,
      cardBrand: metadata.cardBrand !== undefined ? metadata.cardBrand : this.cardBrand,
      cardLastFour: metadata.cardLastFour !== undefined ? metadata.cardLastFour : this.cardLastFour,
      installments: metadata.installments ?? this.installments,
      shippingAddress: this.shippingAddress,
      createdAt: this.createdAt,
      updatedAt: metadata.updatedAt ?? new Date(),
    });
  }
}
