import {
  fetchProductsFailure,
  fetchProductsStart,
  fetchProductsSuccess,
  productsReducer,
  updateProductStock,
} from './products.slice';

describe('productsSlice', () => {
  it('returns default COP fees and idle status initially', () => {
    const state = productsReducer(undefined, { type: 'unknown' });
    expect(state.status).toBe('idle');
    expect(state.items).toEqual([]);
    expect(state.fees).toEqual({
      baseFeeInCents: 300000,
      deliveryFeeInCents: 1200000,
      currency: 'COP',
    });
  });

  it('handles loading, success, stock clamping, unknown product stock update, and failure', () => {
    let state = productsReducer(undefined, fetchProductsStart());
    expect(state.status).toBe('loading');
    expect(state.error).toBeNull();

    state = productsReducer(
      state,
      fetchProductsSuccess({
        items: [
          {
            id: 'prod-1',
            sku: 'TECH-KB-001',
            name: 'Mechanical Keyboard',
            description: 'Tactile switches',
            priceInCents: 38900000,
            imageUrl: '/images/products/tech-kb-001.svg',
            stock: 4,
          },
        ],
        fees: { baseFeeInCents: 300000, deliveryFeeInCents: 1200000, currency: 'COP' },
      }),
    );
    expect(state.status).toBe('succeeded');
    expect(state.items[0].stock).toBe(4);

    // Clamps negative stock to 0
    state = productsReducer(state, updateProductStock({ productId: 'prod-1', stock: -5 }));
    expect(state.items[0].stock).toBe(0);

    // Ignores unknown productId cleanly
    state = productsReducer(state, updateProductStock({ productId: 'missing', stock: 10 }));
    expect(state.items[0].stock).toBe(0);

    state = productsReducer(state, fetchProductsFailure('Database unreachable'));
    expect(state.status).toBe('failed');
    expect(state.error).toBe('Database unreachable');
  });
});
