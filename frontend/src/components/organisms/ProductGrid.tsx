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
      <section className="product-grid__state" aria-label="Cargando catálogo">
        <Spinner size="lg" label="Cargando productos" />
        <p className="product-grid__state-text">Cargando inventario de la tienda...</p>
      </section>
    );
  }

  if (status === 'failed' && products.length === 0) {
    return (
      <section className="product-grid__state product-grid__state--error" role="alert">
        <h2 className="product-grid__state-title">No se pudieron cargar los productos</h2>
        <p className="product-grid__state-text">
          {error ?? 'Ocurrió un problema al consultar el inventario de la tienda.'}
        </p>
        <Button variant="primary" onClick={onRetry}>
          Reintentar
        </Button>
      </section>
    );
  }

  if (products.length === 0) {
    return (
      <section className="product-grid__state">
        <h2 className="product-grid__state-title">No hay productos disponibles</h2>
        <p className="product-grid__state-text">Vuelve pronto para consultar nuevo inventario.</p>
      </section>
    );
  }

  return (
    <section className="product-grid" aria-label="Catálogo de productos">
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
