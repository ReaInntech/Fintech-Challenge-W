import { err, ok, Result } from '../../shared/rop';
import { ValidationError } from '../errors';
import { MoneyCents } from '../value-objects';

export interface ProductProps {
  readonly id: string;
  readonly sku: string;
  readonly name: string;
  readonly description: string;
  readonly priceInCents: MoneyCents;
  readonly imageUrl: string;
  readonly stock: number;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export class Product {
  public readonly id: string;
  public readonly sku: string;
  public readonly name: string;
  public readonly description: string;
  public readonly priceInCents: MoneyCents;
  public readonly imageUrl: string;
  public readonly stock: number;
  public readonly createdAt: Date;
  public readonly updatedAt: Date;

  private constructor(props: ProductProps) {
    this.id = props.id;
    this.sku = props.sku;
    this.name = props.name;
    this.description = props.description;
    this.priceInCents = props.priceInCents;
    this.imageUrl = props.imageUrl;
    this.stock = props.stock;
    this.createdAt = props.createdAt;
    this.updatedAt = props.updatedAt;
  }

  public static create(props: ProductProps): Result<Product, ValidationError> {
    const sku = props.sku.trim();
    const name = props.name.trim();
    const description = props.description.trim();
    const imageUrl = props.imageUrl.trim();

    if (!props.id.trim()) {
      return err(new ValidationError('Product id is required'));
    }
    if (!sku) {
      return err(new ValidationError('Product SKU is required'));
    }
    if (!name) {
      return err(new ValidationError('Product name is required'));
    }
    if (!description) {
      return err(new ValidationError('Product description is required'));
    }
    if (props.priceInCents.cents <= 0) {
      return err(new ValidationError('Product price must be greater than zero'));
    }
    if (!imageUrl) {
      return err(new ValidationError('Product image URL is required'));
    }
    if (!Number.isSafeInteger(props.stock) || props.stock < 0) {
      return err(new ValidationError('Product stock must be a non-negative integer'));
    }

    return ok(
      new Product({
        ...props,
        sku,
        name,
        description,
        imageUrl,
      }),
    );
  }

  public hasStockFor(quantity: number): boolean {
    return Number.isSafeInteger(quantity) && quantity >= 1 && this.stock >= quantity;
  }

  public calculateSubtotal(quantity: number): Result<MoneyCents, ValidationError> {
    if (!Number.isSafeInteger(quantity) || quantity < 1) {
      return err(new ValidationError('Quantity must be a positive integer', { quantity }));
    }
    return this.priceInCents.multiply(quantity);
  }
}
