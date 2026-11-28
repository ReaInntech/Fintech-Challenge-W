import { Product } from '../../domain/entities';
import { DomainError, NotFoundError } from '../../domain/errors';
import { andThen, err, ok, Result } from '../../shared/rop';
import { ProductRepositoryPort } from '../ports/outbound';

export class GetProductByIdUseCase {
  public constructor(private readonly productRepository: ProductRepositoryPort) {}

  public async execute(productId: string): Promise<Result<Product, DomainError>> {
    const productResult = await this.productRepository.findById(productId);
    return andThen(productResult, (product) =>
      product ? ok(product) : err(new NotFoundError('Product', productId)),
    );
  }
}
