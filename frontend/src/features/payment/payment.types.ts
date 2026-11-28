import { CardBrand, DeliveryRecord, TransactionRecord } from '../checkout/checkout.types';
import { CheckoutFees, ProductItem } from '../products/products.types';

/**
 * Ephemeral credit card input kept strictly inside a React useRef between Step 2 and Step 3.
 * Never persisted to Redux or localStorage, and scrubbed immediately after tokenization.
 */
export interface EphemeralCardInput {
  readonly number: string;
  readonly expMonth: string;
  readonly expYear: string;
  readonly cvc: string;
  readonly cardHolder: string;
  readonly installments: number;
  readonly cardBrand: CardBrand;
  readonly cardLastFour: string;
}

export interface ProductsCatalogResponse {
  readonly items: ProductItem[];
  readonly fees: CheckoutFees;
}

export interface CheckoutConfigResponse {
  readonly currency: 'COP';
  readonly baseFeeInCents: number;
  readonly deliveryFeeInCents: number;
  readonly acceptanceToken: string;
  readonly acceptancePermalink: string;
  readonly personalDataAuthToken: string | null;
  readonly personalDataAuthPermalink: string | null;
}

export interface CreateTransactionRequest {
  readonly productId: string;
  readonly quantity: number;
  readonly customer: {
    readonly fullName: string;
    readonly email: string;
    readonly phone: string;
  };
  readonly shippingAddress: {
    readonly address: string;
    readonly city: string;
    readonly region: string;
    readonly postalCode: string;
  };
}

export interface ProcessPaymentRequest {
  readonly cardToken: string;
  readonly acceptanceToken: string;
  readonly acceptPersonalAuthToken?: string;
  readonly installments: number;
  readonly cardBrand: CardBrand;
  readonly cardLastFour: string;
}

export interface TransactionWithDeliveryResponse {
  readonly transaction: TransactionRecord;
  readonly delivery: DeliveryRecord | null;
}

export interface TokenizedCardResult {
  readonly cardToken: string;
  readonly brand: CardBrand;
  readonly lastFour: string;
}

export class ApiError extends Error {
  public readonly statusCode: number;
  public readonly code?: string;

  public constructor(message: string, statusCode: number, code?: string) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.code = code;
  }
}
