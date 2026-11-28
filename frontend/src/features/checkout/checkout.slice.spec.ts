import { createAppStore } from '../../app/store';
import {
  fetchProductsFailure,
  fetchProductsStart,
  fetchProductsSuccess,
  updateProductStock,
} from '../products/products.slice';
import {
  proceedToSummary,
  resetCheckoutToCatalog,
  saveCustomerDelivery,
  setActiveTransaction,
  setCheckoutError,
  setPaymentOutcome,
  setQuantity,
  setStep,
  startCheckoutForProduct,
  startPaymentProcessing,
} from './checkout.slice';

describe('Redux Store & Slices', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('manages product catalog loading, errors, and live stock updates', () => {
    const store = createAppStore();

    store.dispatch(fetchProductsStart());
    expect(store.getState().products.status).toBe('loading');

    store.dispatch(
      fetchProductsSuccess({
        items: [
          {
            id: 'p-1',
            sku: 'TECH-KB-001',
            name: 'Keyboard',
            description: 'Compact mechanical keyboard',
            priceInCents: 28900000,
            imageUrl: '/images/products/tech-kb-001.svg',
            stock: 8,
          },
        ],
        fees: { baseFeeInCents: 300000, deliveryFeeInCents: 1200000, currency: 'COP' },
      }),
    );
    expect(store.getState().products.items).toHaveLength(1);

    store.dispatch(updateProductStock({ productId: 'p-1', stock: 6 }));
    expect(store.getState().products.items[0].stock).toBe(6);

    store.dispatch(fetchProductsFailure('Network error'));
    expect(store.getState().products.status).toBe('failed');
    expect(store.getState().products.error).toBe('Network error');
  });

  it('transitions checkout across the 5-step flow and persists progress safely', () => {
    const store = createAppStore();

    store.dispatch(startCheckoutForProduct({ productId: 'p-1', quantity: 2 }));
    expect(store.getState().checkout.step).toBe('PAYMENT_MODAL');
    expect(store.getState().checkout.quantity).toBe(2);

    store.dispatch(setQuantity(3));
    expect(store.getState().checkout.quantity).toBe(3);

    const customerDelivery = {
      fullName: 'Laura Gomez',
      email: 'laura@example.com',
      phone: '+573001234567',
      address: 'Calle 100 # 15-20',
      city: 'Bogota',
      region: 'Cundinamarca',
      postalCode: '110111',
    };
    store.dispatch(saveCustomerDelivery(customerDelivery));
    store.dispatch(
      proceedToSummary({
        customerDelivery,
        cardSummary: { cardBrand: 'MASTERCARD', cardLastFour: '5555', installments: 2 },
      }),
    );
    expect(store.getState().checkout.step).toBe('PAYMENT_SUMMARY');

    store.dispatch(startPaymentProcessing());
    expect(store.getState().checkout.step).toBe('PROCESSING');

    store.dispatch(setCheckoutError('Gateway timeout'));
    expect(store.getState().checkout.step).toBe('PAYMENT_SUMMARY');
    expect(store.getState().checkout.error).toBe('Gateway timeout');

    store.dispatch(setStep('PROCESSING'));
    store.dispatch(
      setActiveTransaction({ transactionId: 'tx-1', reference: 'TXN-20261128-ABCDEF12' }),
    );
    store.dispatch(
      setPaymentOutcome({
        transaction: {
          id: 'tx-1',
          reference: 'TXN-20261128-ABCDEF12',
          productId: 'p-1',
          customerId: 'c-1',
          quantity: 3,
          productAmountInCents: 86700000,
          baseFeeInCents: 300000,
          deliveryFeeInCents: 1200000,
          totalAmountInCents: 88200000,
          currency: 'COP',
          status: 'APPROVED',
          gatewayTransactionId: 'gw-1',
          gatewayStatusMessage: 'Approved',
          cardBrand: 'MASTERCARD',
          cardLastFour: '5555',
          installments: 2,
        },
        delivery: {
          id: 'd-1',
          transactionId: 'tx-1',
          trackingCode: 'DLV-20261128-11223344',
          status: 'ASSIGNED',
          address: 'Calle 100 # 15-20',
          city: 'Bogota',
          region: 'Cundinamarca',
          postalCode: '110111',
        },
      }),
    );
    expect(store.getState().checkout.step).toBe('FINAL_STATUS');
    expect(store.getState().checkout.deliveryResult?.trackingCode).toBe('DLV-20261128-11223344');

    store.dispatch(resetCheckoutToCatalog());
    expect(store.getState().checkout.step).toBe('PRODUCT_CATALOG');
    expect(store.getState().checkout.customerDelivery.email).toBe('');
    expect(window.localStorage.getItem('checkout_app_state_v1')).toBeNull();
  });

  it('clamps non-positive quantities to 1 and preserves step when clearing checkout error', () => {
    const store = createAppStore();

    store.dispatch(startCheckoutForProduct({ productId: 'p-1', quantity: 0 }));
    expect(store.getState().checkout.quantity).toBe(1);

    store.dispatch(setQuantity(-3));
    expect(store.getState().checkout.quantity).toBe(1);

    store.dispatch(setCheckoutError('Temporary error'));
    expect(store.getState().checkout.step).toBe('PAYMENT_MODAL');
    expect(store.getState().checkout.error).toBe('Temporary error');

    store.dispatch(setCheckoutError(null));
    expect(store.getState().checkout.step).toBe('PAYMENT_MODAL');
    expect(store.getState().checkout.error).toBeNull();
  });
});
