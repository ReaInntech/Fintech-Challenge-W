import { Product } from '../../domain/entities';
import { DomainError } from '../../domain/errors';
import { map, Result } from '../../shared/rop';
import { CheckoutConfigPort, ProductRepositoryPort } from '../ports/outbound';

export interface ProductCatalogOutput {
  readonly items: Product[];
  readonly fees: {
    readonly baseFeeInCents: number;
    readonly deliveryFeeInCents: number;
    readonly vatRatePercent: number;
    readonly currency: 'COP';
  };
}

export class GetProductsUseCase {
  public constructor(
    private readonly productRepository: ProductRepositoryPort,
    private readonly checkoutConfig: CheckoutConfigPort,
  ) {}

  public async execute(): Promise<Result<ProductCatalogOutput, DomainError>> {
    const productsResult = await this.productRepository.findAll();
    return map(productsResult, (items) => ({
      items,
      fees: {
        baseFeeInCents: this.checkoutConfig.baseFeeInCents,
        deliveryFeeInCents: this.checkoutConfig.deliveryFeeInCents,
        vatRatePercent: this.checkoutConfig.vatRatePercent,
        currency: this.checkoutConfig.currency,
      },
    }));
  }
}
