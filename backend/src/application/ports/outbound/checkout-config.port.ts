export interface CheckoutConfigPort {
  readonly currency: 'COP';
  readonly baseFeeInCents: number;
  readonly deliveryFeeInCents: number;
  readonly vatRatePercent: number;
  readonly pollAttempts: number;
  readonly pollIntervalMs: number;
}
