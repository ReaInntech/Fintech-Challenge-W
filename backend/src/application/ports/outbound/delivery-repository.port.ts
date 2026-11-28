import { Delivery } from '../../../domain/entities';
import { DomainError } from '../../../domain/errors';
import { Result } from '../../../shared/rop';

export interface DeliveryFilter {
  readonly customerId?: string;
  readonly transactionId?: string;
}

export interface DeliveryRepositoryPort {
  findAll(filter?: DeliveryFilter): Promise<Result<Delivery[], DomainError>>;
  findById(id: string): Promise<Result<Delivery | null, DomainError>>;
  findByTransactionId(transactionId: string): Promise<Result<Delivery | null, DomainError>>;
}
