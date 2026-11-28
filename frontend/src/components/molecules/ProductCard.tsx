import { useState } from 'react';
import { ProductItem } from '../../features/products/products.types';
import { Badge, Button, PriceTag } from '../atoms';
import { QuantitySelector } from './QuantitySelector';
import './ProductCard.css';

export interface ProductCardProps {
  readonly product: ProductItem;
  readonly onPayWithCreditCard: (productId: string, quantity: number) => void;
}

export function ProductCard({ product, onPayWithCreditCard }: ProductCardProps) {
  const [selection, setSelection] = useState<{ productId: string; value: number }>({
    productId: product.id,
    value: 1,
  });

  const baseQuantity = selection.productId === product.id ? selection.value : 1;
  const effectiveQuantity =
    product.stock <= 0 ? 0 : Math.min(Math.max(1, baseQuantity), product.stock);

  const outOfStock = product.stock <= 0;
  const stockTone = outOfStock ? 'danger' : product.stock <= 3 ? 'warning' : 'success';
  const stockLabel = outOfStock
    ? 'Out of stock'
    : product.stock === 1
      ? 'Only 1 unit left'
      : `${product.stock} units available`;

  return (
    <article className={`product-card ${outOfStock ? 'product-card--out-of-stock' : ''}`}>
      <div className="product-card__media">
        <img
          className="product-card__image"
          src={product.imageUrl}
          alt={product.name}
          loading="lazy"
        />
        <div className="product-card__badge">
          <Badge tone={stockTone}>{stockLabel}</Badge>
        </div>
      </div>

      <div className="product-card__body">
        <span className="product-card__sku">{product.sku}</span>
        <h2 className="product-card__title">{product.name}</h2>
        <p className="product-card__description">{product.description}</p>

        <div className="product-card__pricing">
          <PriceTag amountInCents={product.priceInCents} size="lg" />
          <QuantitySelector
            value={effectiveQuantity}
            max={product.stock}
            onChange={(nextValue) => setSelection({ productId: product.id, value: nextValue })}
            disabled={outOfStock}
          />
        </div>

        <Button
          variant="primary"
          fullWidth
          disabled={outOfStock}
          onClick={() => onPayWithCreditCard(product.id, Math.max(1, effectiveQuantity))}
        >
          {outOfStock ? 'Out of stock' : 'Pay with credit card'}
        </Button>
      </div>
    </article>
  );
}
