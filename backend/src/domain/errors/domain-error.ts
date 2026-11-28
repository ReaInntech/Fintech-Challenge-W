export type DomainErrorCode =
  | 'VALIDATION_ERROR'
  | 'UNAUTHORIZED_WEBHOOK'
  | 'NOT_FOUND'
  | 'INSUFFICIENT_STOCK'
  | 'INVALID_STATE_TRANSITION'
  | 'CONFLICT'
  | 'PAYMENT_GATEWAY_ERROR'
  | 'PERSISTENCE_ERROR';

export abstract class DomainError extends Error {
  public readonly code: DomainErrorCode;
  public readonly details?: Readonly<Record<string, unknown>>;

  protected constructor(
    code: DomainErrorCode,
    message: string,
    details?: Readonly<Record<string, unknown>>,
  ) {
    super(message);
    this.name = new.target.name;
    this.code = code;
    this.details = details;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export class ValidationError extends DomainError {
  public constructor(message: string, details?: Readonly<Record<string, unknown>>) {
    super('VALIDATION_ERROR', message, details);
  }
}

export class UnauthorizedWebhookError extends DomainError {
  public constructor(message = 'Invalid webhook event signature') {
    super('UNAUTHORIZED_WEBHOOK', message);
  }
}

export class NotFoundError extends DomainError {
  public constructor(entity: string, identifier: string) {
    super('NOT_FOUND', `${entity} not found`, { entity, identifier });
  }
}

export class InsufficientStockError extends DomainError {
  public constructor(productId: string, requested: number, available?: number) {
    super('INSUFFICIENT_STOCK', 'Insufficient product stock for requested quantity', {
      productId,
      requested,
      ...(available !== undefined ? { available } : {}),
    });
  }
}

export class InvalidStateTransitionError extends DomainError {
  public constructor(from: string, to: string, entity = 'Transaction') {
    super('INVALID_STATE_TRANSITION', `Cannot transition ${entity} from ${from} to ${to}`, {
      entity,
      from,
      to,
    });
  }
}

export class ConflictError extends DomainError {
  public constructor(message: string, details?: Readonly<Record<string, unknown>>) {
    super('CONFLICT', message, details);
  }
}

export class PaymentGatewayError extends DomainError {
  public constructor(message: string, details?: Readonly<Record<string, unknown>>) {
    super('PAYMENT_GATEWAY_ERROR', message, details);
  }
}

export class PersistenceError extends DomainError {
  public constructor(message: string, details?: Readonly<Record<string, unknown>>) {
    super('PERSISTENCE_ERROR', message, details);
  }
}
