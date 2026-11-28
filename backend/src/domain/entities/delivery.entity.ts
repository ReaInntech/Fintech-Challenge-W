import { err, ok, Result } from '../../shared/rop';
import { ValidationError } from '../errors';
import { DeliveryAddress, DeliveryStatus } from '../value-objects';

export interface DeliveryProps {
  readonly id: string;
  readonly transactionId: string;
  readonly customerId: string;
  readonly productId: string;
  readonly quantity: number;
  readonly address: DeliveryAddress;
  readonly status: DeliveryStatus;
  readonly trackingCode: string;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export class Delivery {
  public readonly id: string;
  public readonly transactionId: string;
  public readonly customerId: string;
  public readonly productId: string;
  public readonly quantity: number;
  public readonly address: DeliveryAddress;
  public readonly status: DeliveryStatus;
  public readonly trackingCode: string;
  public readonly createdAt: Date;
  public readonly updatedAt: Date;

  private constructor(props: DeliveryProps) {
    this.id = props.id;
    this.transactionId = props.transactionId;
    this.customerId = props.customerId;
    this.productId = props.productId;
    this.quantity = props.quantity;
    this.address = props.address;
    this.status = props.status;
    this.trackingCode = props.trackingCode;
    this.createdAt = props.createdAt;
    this.updatedAt = props.updatedAt;
  }

  public static create(props: DeliveryProps): Result<Delivery, ValidationError> {
    if (!props.id.trim() || !props.transactionId.trim()) {
      return err(new ValidationError('Delivery id and transactionId are required'));
    }
    if (!props.customerId.trim() || !props.productId.trim()) {
      return err(new ValidationError('Delivery customerId and productId are required'));
    }
    if (!Number.isSafeInteger(props.quantity) || props.quantity < 1) {
      return err(new ValidationError('Delivery quantity must be at least 1'));
    }
    if (!props.trackingCode.trim()) {
      return err(new ValidationError('Delivery trackingCode is required'));
    }

    return ok(
      new Delivery({
        ...props,
        trackingCode: props.trackingCode.trim(),
      }),
    );
  }
}
