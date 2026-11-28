import { DeliveryRecord, TransactionRecord } from '../../features/checkout/checkout.types';
import { Badge, Button, CardBrandLogo, PriceTag, Spinner } from '../atoms';
import './TransactionStatusPanel.css';

export interface TransactionStatusPanelProps {
  readonly isProcessing: boolean;
  readonly activeTransactionReference: string | null;
  readonly transaction: TransactionRecord | null;
  readonly delivery: DeliveryRecord | null;
  readonly onBackToStore: () => void;
}

export function TransactionStatusPanel({
  isProcessing,
  activeTransactionReference,
  transaction,
  delivery,
  onBackToStore,
}: TransactionStatusPanelProps) {
  if (isProcessing || !transaction || transaction.status === 'PENDING') {
    return (
      <section className="status-panel status-panel--processing" aria-live="polite">
        <Spinner size="lg" label="Processing payment" />
        <Badge tone="neutral">Processing</Badge>
        <h2 className="status-panel__title">Authorizing your payment</h2>
        <p className="status-panel__message">
          Please wait while we confirm your credit card transaction with the payment gateway.
        </p>
        {activeTransactionReference && (
          <p className="status-panel__ref">
            Reference: <strong>{activeTransactionReference}</strong>
          </p>
        )}
      </section>
    );
  }

  const isApproved = transaction.status === 'APPROVED';
  const statusTone = isApproved ? 'success' : 'danger';
  const statusHeading = isApproved
    ? 'Payment approved'
    : transaction.status === 'DECLINED'
      ? 'Payment declined'
      : transaction.status === 'VOIDED'
        ? 'Payment voided'
        : 'Payment could not be completed';

  const statusMessage = isApproved
    ? 'Your order has been confirmed, inventory has been reserved, and delivery has been assigned.'
    : (transaction.gatewayStatusMessage ??
      'The payment gateway declined or could not authorize this transaction. No stock was deducted.');

  return (
    <section
      className={`status-panel ${isApproved ? 'status-panel--approved' : 'status-panel--declined'}`}
      aria-live="polite"
    >
      <div className="status-panel__icon" aria-hidden="true">
        {isApproved ? '✓' : '!'}
      </div>
      <Badge tone={statusTone}>{transaction.status}</Badge>
      <h2 className="status-panel__title">{statusHeading}</h2>
      <p className="status-panel__message">{statusMessage}</p>

      <dl className="status-panel__summary">
        <div className="status-panel__row">
          <dt>Reference</dt>
          <dd>{transaction.reference}</dd>
        </div>
        {transaction.gatewayTransactionId && (
          <div className="status-panel__row">
            <dt>Gateway ID</dt>
            <dd>{transaction.gatewayTransactionId}</dd>
          </div>
        )}
        {transaction.cardBrand && transaction.cardLastFour && (
          <div className="status-panel__row">
            <dt>Card</dt>
            <dd className="status-panel__card-cell">
              <CardBrandLogo brand={transaction.cardBrand} />
              <span>
                •••• {transaction.cardLastFour} ({transaction.installments}x)
              </span>
            </dd>
          </div>
        )}
        <div className="status-panel__row">
          <dt>Total amount</dt>
          <dd>
            <PriceTag amountInCents={transaction.totalAmountInCents} size="md" />
          </dd>
        </div>
      </dl>

      {isApproved && delivery && (
        <div className="status-panel__delivery">
          <div className="status-panel__delivery-header">
            <h3 className="status-panel__delivery-title">Delivery assigned</h3>
            <Badge tone="success">{delivery.status}</Badge>
          </div>
          <p className="status-panel__delivery-code">
            Tracking code: <strong>{delivery.trackingCode}</strong>
          </p>
          <p className="status-panel__delivery-address">
            {delivery.address}, {delivery.city}, {delivery.region} ({delivery.postalCode})
          </p>
        </div>
      )}

      <div className="status-panel__actions">
        <Button variant="primary" fullWidth onClick={onBackToStore}>
          Back to store
        </Button>
      </div>
    </section>
  );
}
