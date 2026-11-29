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

function translateStatusBadge(status: TransactionRecord['status']): string {
  switch (status) {
    case 'APPROVED':
      return 'APROBADO';
    case 'DECLINED':
      return 'RECHAZADO';
    case 'VOIDED':
      return 'ANULADO';
    case 'ERROR':
      return 'ERROR';
    default:
      return 'PENDIENTE';
  }
}

function translateDeliveryStatus(status: DeliveryRecord['status']): string {
  switch (status) {
    case 'ASSIGNED':
      return 'ASIGNADO';
    case 'IN_TRANSIT':
      return 'EN CAMINO';
    case 'DELIVERED':
      return 'ENTREGADO';
  }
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
        <Spinner size="lg" label="Procesando pago" />
        <Badge tone="neutral">Procesando</Badge>
        <h2 className="status-panel__title">Autorizando tu pago</h2>
        <p className="status-panel__message">
          Por favor espera mientras confirmamos tu transacción con la pasarela de pagos.
        </p>
        {activeTransactionReference && (
          <p className="status-panel__ref">
            Referencia: <strong>{activeTransactionReference}</strong>
          </p>
        )}
      </section>
    );
  }

  const isApproved = transaction.status === 'APPROVED';
  const statusTone = isApproved ? 'success' : 'danger';
  const statusHeading = isApproved
    ? 'Pago aprobado'
    : transaction.status === 'DECLINED'
      ? 'Pago rechazado'
      : transaction.status === 'VOIDED'
        ? 'Pago anulado'
        : 'No se pudo completar el pago';

  const statusMessage = isApproved
    ? 'Tu pedido fue confirmado, el inventario fue reservado y tu envío ya fue asignado.'
    : (transaction.gatewayStatusMessage ??
      'La pasarela de pagos rechazó o no pudo autorizar esta transacción. No se descontó inventario.');

  return (
    <section
      className={`status-panel ${isApproved ? 'status-panel--approved' : 'status-panel--declined'}`}
      aria-live="polite"
    >
      <div className="status-panel__icon" aria-hidden="true">
        {isApproved ? '✓' : '!'}
      </div>
      <Badge tone={statusTone}>{translateStatusBadge(transaction.status)}</Badge>
      <h2 className="status-panel__title">{statusHeading}</h2>
      <p className="status-panel__message">{statusMessage}</p>

      <dl className="status-panel__summary">
        <div className="status-panel__row">
          <dt>Referencia</dt>
          <dd>{transaction.reference}</dd>
        </div>
        {transaction.gatewayTransactionId && (
          <div className="status-panel__row">
            <dt>ID de pasarela</dt>
            <dd>{transaction.gatewayTransactionId}</dd>
          </div>
        )}
        {transaction.cardBrand && transaction.cardLastFour && (
          <div className="status-panel__row">
            <dt>Tarjeta</dt>
            <dd className="status-panel__card-cell">
              <CardBrandLogo brand={transaction.cardBrand} />
              <span>
                •••• {transaction.cardLastFour} ({transaction.installments}x)
              </span>
            </dd>
          </div>
        )}
        <div className="status-panel__row">
          <dt>Valor total</dt>
          <dd>
            <PriceTag amountInCents={transaction.totalAmountInCents} size="md" />
          </dd>
        </div>
      </dl>

      {isApproved && delivery && (
        <div className="status-panel__delivery">
          <div className="status-panel__delivery-header">
            <h3 className="status-panel__delivery-title">Envío asignado</h3>
            <Badge tone="success">{translateDeliveryStatus(delivery.status)}</Badge>
          </div>
          <p className="status-panel__delivery-code">
            Código de seguimiento: <strong>{delivery.trackingCode}</strong>
          </p>
          <p className="status-panel__delivery-address">
            {delivery.address}, {delivery.city}, {delivery.region} ({delivery.postalCode})
          </p>
        </div>
      )}

      <div className="status-panel__actions">
        <Button variant="primary" fullWidth onClick={onBackToStore}>
          Volver a la tienda
        </Button>
      </div>
    </section>
  );
}
