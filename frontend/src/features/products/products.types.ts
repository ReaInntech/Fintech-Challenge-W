export interface ProductItem {
  readonly id: string;
  readonly sku: string;
  readonly name: string;
  readonly description: string;
  readonly priceInCents: number;
  readonly imageUrl: string;
  readonly stock: number;
}

export interface CheckoutFees {
  readonly baseFeeInCents: number;
  readonly deliveryFeeInCents: number;
  readonly currency: 'COP';
}

export interface ProductsState {
  readonly items: ProductItem[];
  readonly fees: CheckoutFees;
  readonly status: 'idle' | 'loading' | 'succeeded' | 'failed';
  readonly error: string | null;
}
