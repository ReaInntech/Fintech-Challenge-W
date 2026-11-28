import { Customer } from '../../domain/entities';
import { DomainError } from '../../domain/errors';
import { Result } from '../../shared/rop';
import { CustomerRepositoryPort } from '../ports/outbound';

export class GetCustomersUseCase {
  public constructor(private readonly customerRepository: CustomerRepositoryPort) {}

  public async execute(email?: string): Promise<Result<Customer[], DomainError>> {
    return this.customerRepository.findAll(email);
  }
}
