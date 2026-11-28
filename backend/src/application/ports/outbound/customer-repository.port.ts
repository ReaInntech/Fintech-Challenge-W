import { Customer } from '../../../domain/entities';
import { DomainError } from '../../../domain/errors';
import { Result } from '../../../shared/rop';

export interface UpsertCustomerInput {
  readonly fullName: string;
  readonly email: string;
  readonly phone: string;
}

export interface CustomerRepositoryPort {
  findAll(email?: string): Promise<Result<Customer[], DomainError>>;
  findById(id: string): Promise<Result<Customer | null, DomainError>>;
  upsertByEmail(input: UpsertCustomerInput): Promise<Result<Customer, DomainError>>;
}
