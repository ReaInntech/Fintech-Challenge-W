import {
  CheckoutState,
  CheckoutStep,
  CustomerDeliveryInfo,
  NonSensitiveCardSummary,
} from '../features/checkout/checkout.types';
import { EMPTY_CUSTOMER_DELIVERY, initialCheckoutState } from '../features/checkout/checkout.slice';
import { clearCardToken, loadValidCardToken } from './card-token-storage';

export const CHECKOUT_STORAGE_KEY = 'checkout_app_state_v1';

interface PersistedCheckoutPayload {
  readonly version: 1;
  readonly step: CheckoutStep;
  readonly selectedProductId: string | null;
  readonly quantity: number;
  readonly customerDelivery: CustomerDeliveryInfo;
  readonly cardSummary: NonSensitiveCardSummary | null;
  readonly activeTransactionId: string | null;
  readonly activeTransactionReference: string | null;
}

const VALID_STEPS: ReadonlySet<CheckoutStep> = new Set<CheckoutStep>([
  'PRODUCT_CATALOG',
  'PAYMENT_MODAL',
  'PAYMENT_SUMMARY',
  'PROCESSING',
  'FINAL_STATUS',
]);

/**
 * Persists strictly non-sensitive checkout progress to localStorage.
 * Raw PAN, CVC, and expiration dates are NEVER accepted or written to storage.
 */
export function saveCheckoutState(
  state: CheckoutState,
  storage: Storage | undefined = getSafeStorage(),
): void {
  if (!storage) {
    return;
  }

  // Minimize PII retention: once checkout finishes or returns to catalog with no active
  // transaction, clear persisted customer/delivery details from localStorage.
  if (state.step === 'PRODUCT_CATALOG' && !state.activeTransactionId) {
    clearCheckoutState(storage);
    return;
  }

  const sanitized: PersistedCheckoutPayload = {
    version: 1,
    step: state.step,
    selectedProductId: state.selectedProductId,
    quantity: Math.max(1, state.quantity),
    customerDelivery: {
      fullName: state.customerDelivery.fullName,
      email: state.customerDelivery.email,
      phone: state.customerDelivery.phone,
      address: state.customerDelivery.address,
      city: state.customerDelivery.city,
      region: state.customerDelivery.region,
      postalCode: state.customerDelivery.postalCode,
    },
    cardSummary: state.cardSummary
      ? {
          cardBrand: state.cardSummary.cardBrand,
          cardLastFour: state.cardSummary.cardLastFour,
          installments: state.cardSummary.installments,
        }
      : null,
    activeTransactionId: state.activeTransactionId,
    activeTransactionReference: state.activeTransactionReference,
  };

  try {
    storage.setItem(CHECKOUT_STORAGE_KEY, JSON.stringify(sanitized));
  } catch {
    // Gracefully ignore storage quota or private-browsing errors
  }
}

export function loadCheckoutState(storage: Storage | undefined = getSafeStorage()): CheckoutState {
  if (!storage) {
    return initialCheckoutState;
  }

  try {
    const raw = storage.getItem(CHECKOUT_STORAGE_KEY);
    if (!raw) {
      return initialCheckoutState;
    }

    const parsed = JSON.parse(raw) as Partial<PersistedCheckoutPayload>;
    if (parsed.version !== 1 || !parsed.step || !VALID_STEPS.has(parsed.step)) {
      return initialCheckoutState;
    }

    const customerDelivery: CustomerDeliveryInfo = {
      fullName: asString(parsed.customerDelivery?.fullName),
      email: asString(parsed.customerDelivery?.email),
      phone: asString(parsed.customerDelivery?.phone),
      address: asString(parsed.customerDelivery?.address),
      city: asString(parsed.customerDelivery?.city),
      region: asString(parsed.customerDelivery?.region),
      postalCode: asString(parsed.customerDelivery?.postalCode),
    };

    const cardSummary: NonSensitiveCardSummary | null =
      parsed.cardSummary &&
      (parsed.cardSummary.cardBrand === 'VISA' || parsed.cardSummary.cardBrand === 'MASTERCARD') &&
      /^\d{4}$/.test(asString(parsed.cardSummary.cardLastFour)) &&
      Number.isSafeInteger(parsed.cardSummary.installments) &&
      parsed.cardSummary.installments >= 1
        ? {
            cardBrand: parsed.cardSummary.cardBrand,
            cardLastFour: parsed.cardSummary.cardLastFour,
            installments: parsed.cardSummary.installments,
          }
        : null;

    // Under ADR-028, only an opaque gateway cardToken (never PAN/CVC) is held in
    // tab-scoped sessionStorage. Require card re-entry on PAYMENT_SUMMARY refresh ONLY
    // when no valid unexpired cardToken exists in sessionStorage.
    const requiresCardReentry = parsed.step === 'PAYMENT_SUMMARY' && !loadValidCardToken();

    // If refreshed on PROCESSING/FINAL_STATUS without an active transaction ID,
    // return cleanly to the product catalog.
    const activeTransactionId =
      typeof parsed.activeTransactionId === 'string' && parsed.activeTransactionId.trim()
        ? parsed.activeTransactionId
        : null;
    const step: CheckoutStep =
      (parsed.step === 'PROCESSING' || parsed.step === 'FINAL_STATUS') && !activeTransactionId
        ? 'PRODUCT_CATALOG'
        : parsed.step;

    return {
      ...initialCheckoutState,
      step,
      selectedProductId:
        typeof parsed.selectedProductId === 'string' ? parsed.selectedProductId : null,
      quantity:
        typeof parsed.quantity === 'number' &&
        Number.isSafeInteger(parsed.quantity) &&
        parsed.quantity >= 1
          ? parsed.quantity
          : 1,
      customerDelivery: { ...EMPTY_CUSTOMER_DELIVERY, ...customerDelivery },
      cardSummary,
      activeTransactionId,
      activeTransactionReference:
        typeof parsed.activeTransactionReference === 'string'
          ? parsed.activeTransactionReference
          : null,
      requiresCardReentry,
    };
  } catch {
    return initialCheckoutState;
  }
}

export function clearCheckoutState(storage: Storage | undefined = getSafeStorage()): void {
  clearCardToken();
  if (!storage) {
    return;
  }
  try {
    storage.removeItem(CHECKOUT_STORAGE_KEY);
  } catch {
    // Ignore storage removal errors
  }
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function getSafeStorage(): Storage | undefined {
  try {
    return typeof window !== 'undefined' ? window.localStorage : undefined;
  } catch {
    return undefined;
  }
}
