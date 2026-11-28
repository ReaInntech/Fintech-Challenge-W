import { ProductItem } from '../../features/products/products.types';
import { Button, Spinner } from '../atoms';
import { ProductCard } from '../molecules';
import './ProductGrid.css';

export interface ProductGridProps {
  readonly products: ProductItem[];
  readonly status: 'idle' | 'loading' | 'succeeded' | 'failed';
  readonly error: string | null;
  readonly onRetry: () => void;
  readonly onPayWithCreditCard: (productId: string, quantity: number) => void;
}

export function ProductGrid({
  products,
  status,
  error,
  onRetry,
  onPayWithCreditCard,
}: ProductGridProps) {
  if ((status === 'loading' || status === 'idle') && products.length === 0) {
    return (
      <section className="product-grid__state" aria-label="Loading catalog">
        <Spinner size="lg" label="Loading products" />
        <p className="product-grid__state-text">Loading store inventory...</p>
      </section>
    );
  }

  if (status === 'failed' && products.length === 0) {
    return (
      <section className="product-grid__state product-grid__state--error" role="alert">
        <h2 className="product-grid__state-title">Unable to load products</h2>
        <p className="product-grid__state-text">
          {error ?? 'Something went wrong while fetching store inventory.'}
        </p>
        <Button variant="primary" onClick={onRetry}>
          Try again
        </Button>
      </section>
    );
  }

  if (products.length === 0) {
    return (
      <section className="product-grid__state">
        <h2 className="product-grid__state-title">No products available</h2>
        <p className="product-grid__state-text">Check back soon for restocked inventory.</p>
      </section>
    );
  }

  return (
    <section className="product-grid" aria-label="Product catalog">
      <div className="product-grid__items">
        {products.map((product) => (
          <ProductCard
            key={product.id}
            product={product}
            onPayWithCreditCard={onPayWithCreditCard}
          />
        ))}
      </div>
    </section>
  );
}
