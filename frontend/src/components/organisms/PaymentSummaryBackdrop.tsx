import {
  CustomerDeliveryInfo,
  NonSensitiveCardSummary,
} from '../../features/checkout/checkout.types';
import { CheckoutFees, ProductItem } from '../../features/products/products.types';
import { Badge, Button, CardBrandLogo } from '../atoms';
import { CostBreakdownRow } from '../molecules';
import './PaymentSummaryBackdrop.css';

export interface PaymentSummaryBackdropProps {
  readonly product: ProductItem;
  readonly quantity: number;
  readonly fees: CheckoutFees;
  readonly customerDelivery: CustomerDeliveryInfo;
  readonly cardSummary: NonSensitiveCardSummary | null;
  readonly requiresCardReentry: boolean;
  readonly isSubmitting?: boolean;
  readonly error: string | null;
  readonly onEditDetails: () => void;
  readonly onCancel: () => void;
  readonly onConfirmPay: () => void;
}

export function PaymentSummaryBackdrop({
  product,
  quantity,
  fees,
  customerDelivery,
  cardSummary,
  requiresCardReentry,
  isSubmitting = false,
  error,
  onEditDetails,
  onCancel,
  onConfirmPay,
}: PaymentSummaryBackdropProps) {
  const productAmountInCents = product.priceInCents * quantity;
  const totalAmountInCents = productAmountInCents + fees.baseFeeInCents + fees.deliveryFeeInCents;

  return (
    <section className="payment-backdrop" aria-labelledby="payment-backdrop-title">
      <div className="payment-backdrop__back-layer">
        <header className="payment-backdrop__top-bar">
          <div>
            <p className="payment-backdrop__eyebrow">Step 3 of 5</p>
            <h2 id="payment-backdrop-title" className="payment-backdrop__title">
              Payment summary
            </h2>
          </div>
          <div className="payment-backdrop__actions">
            <button
              type="button"
              className="payment-backdrop__back-btn"
              onClick={onEditDetails}
              disabled={isSubmitting}
            >
              Edit
            </button>
            <button
              type="button"
              className="payment-backdrop__back-btn payment-backdrop__back-btn--subtle"
              onClick={onCancel}
              disabled={isSubmitting}
            >
              Cancel
            </button>
          </div>
        </header>

        <div className="payment-backdrop__context">
          <div className="payment-backdrop__product-row">
            <img className="payment-backdrop__thumb" src={product.imageUrl} alt={product.name} />
            <div className="payment-backdrop__product-meta">
              <strong className="payment-backdrop__product-name">{product.name}</strong>
              <span className="payment-backdrop__product-qty">
                Quantity: {quantity} {quantity === 1 ? 'unit' : 'units'}
              </span>
            </div>
          </div>

          <div className="payment-backdrop__details-grid">
            <div className="payment-backdrop__detail-block">
              <span className="payment-backdrop__detail-label">Payment method</span>
              {cardSummary ? (
                <div className="payment-backdrop__card-line">
                  <CardBrandLogo brand={cardSummary.cardBrand} />
                  <span>
                    •••• {cardSummary.cardLastFour} ({cardSummary.installments}x)
                  </span>
                </div>
              ) : (
                <span className="payment-backdrop__detail-value">Card details required</span>
              )}
            </div>

            <div className="payment-backdrop__detail-block">
              <span className="payment-backdrop__detail-label">Deliver to</span>
              <span className="payment-backdrop__detail-value">
                {customerDelivery.fullName} — {customerDelivery.address}, {customerDelivery.city},{' '}
                {customerDelivery.region}
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="payment-backdrop__sheet">
        <div className="payment-backdrop__handle" aria-hidden="true" />
        <h3 className="payment-backdrop__sheet-title">Order breakdown (COP)</h3>

        <div className="payment-backdrop__rows">
          <CostBreakdownRow
            label="Product amount"
            subtitle={`${product.name} × ${quantity}`}
            amountInCents={productAmountInCents}
          />
          <CostBreakdownRow
            label="Base fee"
            subtitle="Platform & secure processing fee"
            amountInCents={fees.baseFeeInCents}
          />
          <CostBreakdownRow
            label="Delivery fee"
            subtitle="Tracked national courier shipping"
            amountInCents={fees.deliveryFeeInCents}
          />
          <CostBreakdownRow label="Total to pay" amountInCents={totalAmountInCents} isTotal />
        </div>

        {requiresCardReentry && (
          <div className="payment-backdrop__alert payment-backdrop__alert--warning" role="status">
            <Badge tone="warning">Card re-entry required</Badge>
            <p className="payment-backdrop__alert-text">
              Your delivery details were preserved after refreshing the page, but credit card
              credentials are never saved in the browser. Re-enter your card to complete payment.
            </p>
            <Button variant="secondary" fullWidth onClick={onEditDetails}>
              Re-enter card details
            </Button>
          </div>
        )}

        {error && (
          <div className="payment-backdrop__alert payment-backdrop__alert--error" role="alert">
            <p className="payment-backdrop__alert-text">{error}</p>
          </div>
        )}

        <div className="payment-backdrop__cta">
          <Button
            variant="primary"
            fullWidth
            loading={isSubmitting}
            disabled={requiresCardReentry || isSubmitting}
            onClick={onConfirmPay}
          >
            Pay now
          </Button>
          <p className="payment-backdrop__security-note">
            Card details are tokenized directly with the payment gateway over HTTPS.
          </p>
        </div>
      </div>
    </section>
  );
}
