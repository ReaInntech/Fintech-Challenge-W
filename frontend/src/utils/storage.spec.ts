import { initialCheckoutState } from '../features/checkout/checkout.slice';
import { CheckoutState } from '../features/checkout/checkout.types';
import {
  CHECKOUT_STORAGE_KEY,
  clearCheckoutState,
  loadCheckoutState,
  saveCheckoutState,
} from './storage';

describe('Safe localStorage persistence', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('persists only non-sensitive checkout fields and flags card reentry on PAYMENT_SUMMARY refresh', () => {
    const stateWithExtraSensitiveAttempt = {
      ...initialCheckoutState,
      step: 'PAYMENT_SUMMARY' as const,
      selectedProductId: 'prod-1',
      quantity: 2,
      customerDelivery: {
        fullName: 'Laura Gomez',
        email: 'laura@example.com',
        phone: '+573001234567',
        address: 'Calle 100 # 15-20',
        city: 'Bogota',
        region: 'Cundinamarca',
        postalCode: '110111',
      },
      cardSummary: {
        cardBrand: 'VISA' as const,
        cardLastFour: '4242',
        installments: 3,
      },
      // Simulate accidental extra sensitive fields attached at runtime
      cardNumber: '4242424242424242',
      cvc: '123',
    } as unknown as CheckoutState;

    saveCheckoutState(stateWithExtraSensitiveAttempt);
    const rawStored = window.localStorage.getItem(CHECKOUT_STORAGE_KEY) ?? '';

    expect(rawStored).not.toContain('4242424242424242');
    expect(rawStored).not.toContain('cardNumber');
    expect(rawStored).not.toContain('"cvc"');

    const restored = loadCheckoutState();
    expect(restored.step).toBe('PAYMENT_SUMMARY');
    expect(restored.selectedProductId).toBe('prod-1');
    expect(restored.quantity).toBe(2);
    expect(restored.customerDelivery.email).toBe('laura@example.com');
    expect(restored.cardSummary).toEqual({
      cardBrand: 'VISA',
      cardLastFour: '4242',
      installments: 3,
    });
    expect(restored.requiresCardReentry).toBe(true);
  });

  it('resets PROCESSING/FINAL_STATUS to PRODUCT_CATALOG if activeTransactionId is missing', () => {
    window.localStorage.setItem(
      CHECKOUT_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        step: 'PROCESSING',
        selectedProductId: 'prod-1',
        quantity: 1,
        customerDelivery: initialCheckoutState.customerDelivery,
        cardSummary: null,
        activeTransactionId: null,
        activeTransactionReference: null,
      }),
    );

    const restored = loadCheckoutState();
    expect(restored.step).toBe('PRODUCT_CATALOG');
  });

  it('handles corrupt JSON, wrong schema versions, and storage errors gracefully', () => {
    window.localStorage.setItem(CHECKOUT_STORAGE_KEY, '{bad-json');
    expect(loadCheckoutState()).toEqual(initialCheckoutState);

    window.localStorage.setItem(CHECKOUT_STORAGE_KEY, JSON.stringify({ version: 99 }));
    expect(loadCheckoutState()).toEqual(initialCheckoutState);

    const brokenStorage = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('quota');
      },
      removeItem: () => {
        throw new Error('blocked');
      },
    } as unknown as Storage;

    expect(() => saveCheckoutState(initialCheckoutState, brokenStorage)).not.toThrow();
    expect(loadCheckoutState(brokenStorage)).toEqual(initialCheckoutState);
    expect(() => clearCheckoutState(brokenStorage)).not.toThrow();

    clearCheckoutState();
    expect(window.localStorage.getItem(CHECKOUT_STORAGE_KEY)).toBeNull();
  });

  it('clears persisted PII from localStorage when returning to PRODUCT_CATALOG', () => {
    saveCheckoutState({
      ...initialCheckoutState,
      step: 'PAYMENT_MODAL',
      selectedProductId: 'prod-1',
      customerDelivery: {
        fullName: 'Laura Gomez',
        email: 'laura@example.com',
        phone: '+573001234567',
        address: 'Calle 100 # 15-20',
        city: 'Bogota',
        region: 'Cundinamarca',
        postalCode: '110111',
      },
    });
    expect(window.localStorage.getItem(CHECKOUT_STORAGE_KEY)).not.toBeNull();

    saveCheckoutState({ ...initialCheckoutState, step: 'PRODUCT_CATALOG' });
    expect(window.localStorage.getItem(CHECKOUT_STORAGE_KEY)).toBeNull();
  });
});
