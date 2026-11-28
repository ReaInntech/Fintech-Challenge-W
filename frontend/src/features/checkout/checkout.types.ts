export type CheckoutStep =
  'PRODUCT_CATALOG' | 'PAYMENT_MODAL' | 'PAYMENT_SUMMARY' | 'PROCESSING' | 'FINAL_STATUS';

export type CardBrand = 'VISA' | 'MASTERCARD';

export interface CustomerDeliveryInfo {
  readonly fullName: string;
  readonly email: string;
  readonly phone: string;
  readonly address: string;
  readonly city: string;
  readonly region: string;
  readonly postalCode: string;
}

export interface NonSensitiveCardSummary {
  readonly cardBrand: CardBrand;
  readonly cardLastFour: string;
  readonly installments: number;
}

export interface TransactionRecord {
  readonly id: string;
  readonly reference: string;
  readonly productId: string;
  readonly customerId: string;
  readonly quantity: number;
  readonly productAmountInCents: number;
  readonly baseFeeInCents: number;
  readonly deliveryFeeInCents: number;
  readonly totalAmountInCents: number;
  readonly currency: 'COP';
  readonly status: 'PENDING' | 'APPROVED' | 'DECLINED' | 'ERROR' | 'VOIDED';
  readonly gatewayTransactionId: string | null;
  readonly gatewayStatusMessage: string | null;
  readonly cardBrand: CardBrand | null;
  readonly cardLastFour: string | null;
  readonly installments: number;
}

export interface DeliveryRecord {
  readonly id: string;
  readonly transactionId: string;
  readonly trackingCode: string;
  readonly status: 'ASSIGNED' | 'IN_TRANSIT' | 'DELIVERED';
  readonly address: string;
  readonly city: string;
  readonly region: string;
  readonly postalCode: string;
}

export interface CheckoutState {
  readonly step: CheckoutStep;
  readonly selectedProductId: string | null;
  readonly quantity: number;
  readonly customerDelivery: CustomerDeliveryInfo;
  readonly cardSummary: NonSensitiveCardSummary | null;
  readonly activeTransactionId: string | null;
  readonly activeTransactionReference: string | null;
  readonly transactionResult: TransactionRecord | null;
  readonly deliveryResult: DeliveryRecord | null;
  readonly requiresCardReentry: boolean;
  readonly error: string | null;
}
