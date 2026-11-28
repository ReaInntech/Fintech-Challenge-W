import { Product } from '../../../domain/entities';
import { DomainError } from '../../../domain/errors';
import { Result } from '../../../shared/rop';

export interface ProductRepositoryPort {
  findAll(): Promise<Result<Product[], DomainError>>;
  findById(id: string): Promise<Result<Product | null, DomainError>>;
}
