import {
  CustomerDeliveryInfo,
  NonSensitiveCardSummary,
} from '../../features/checkout/checkout.types';
import { CheckoutFees, ProductItem } from '../../features/products/products.types';
import { COLOMBIA_COUNTRY } from '../../utils/colombia-departments';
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
            <p className="payment-backdrop__eyebrow">Paso 3 de 5</p>
            <h2 id="payment-backdrop-title" className="payment-backdrop__title">
              Resumen de pago
            </h2>
          </div>
          <div className="payment-backdrop__actions">
            <button
              type="button"
              className="payment-backdrop__back-btn"
              onClick={onEditDetails}
              disabled={isSubmitting}
            >
              Editar
            </button>
            <button
              type="button"
              className="payment-backdrop__back-btn payment-backdrop__back-btn--subtle"
              onClick={onCancel}
              disabled={isSubmitting}
            >
              Cancelar
            </button>
          </div>
        </header>

        <div className="payment-backdrop__context">
          <div className="payment-backdrop__product-row">
            <img className="payment-backdrop__thumb" src={product.imageUrl} alt={product.name} />
            <div className="payment-backdrop__product-meta">
              <strong className="payment-backdrop__product-name">{product.name}</strong>
              <span className="payment-backdrop__product-qty">
                Cantidad: {quantity} {quantity === 1 ? 'unidad' : 'unidades'}
              </span>
            </div>
          </div>

          <div className="payment-backdrop__details-grid">
            <div className="payment-backdrop__detail-block">
              <span className="payment-backdrop__detail-label">Método de pago</span>
              {cardSummary ? (
                <div className="payment-backdrop__card-line">
                  <CardBrandLogo brand={cardSummary.cardBrand} />
                  <span>
                    •••• {cardSummary.cardLastFour} ({cardSummary.installments}x)
                  </span>
                </div>
              ) : (
                <span className="payment-backdrop__detail-value">Datos de tarjeta requeridos</span>
              )}
            </div>

            <div className="payment-backdrop__detail-block">
              <span className="payment-backdrop__detail-label">Enviar a</span>
              <span className="payment-backdrop__detail-value">
                {customerDelivery.fullName} — {customerDelivery.address}, {customerDelivery.city},{' '}
                {customerDelivery.region}, {COLOMBIA_COUNTRY}
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="payment-backdrop__sheet">
        <div className="payment-backdrop__handle" aria-hidden="true" />
        <h3 className="payment-backdrop__sheet-title">Desglose del pedido (COP)</h3>

        <div className="payment-backdrop__rows">
          <CostBreakdownRow
            label="Valor del producto"
            subtitle={`${product.name} × ${quantity}`}
            amountInCents={productAmountInCents}
          />
          <CostBreakdownRow
            label="Tarifa base"
            subtitle="Plataforma y procesamiento seguro"
            amountInCents={fees.baseFeeInCents}
          />
          <CostBreakdownRow
            label="Tarifa de envío"
            subtitle="Envío nacional con seguimiento"
            amountInCents={fees.deliveryFeeInCents}
          />
          <CostBreakdownRow label="Total a pagar" amountInCents={totalAmountInCents} isTotal />
        </div>

        {requiresCardReentry && (
          <div className="payment-backdrop__alert payment-backdrop__alert--warning" role="status">
            <Badge tone="warning">Reingreso de tarjeta requerido</Badge>
            <p className="payment-backdrop__alert-text">
              Tus datos de envío se conservaron, pero la sesión de tu tarjeta expiró o no está
              disponible. Reingresa los datos de tu tarjeta para completar el pago.
            </p>
            <Button variant="secondary" fullWidth onClick={onEditDetails}>
              Reingresar datos de tarjeta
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
            Pagar ahora
          </Button>
          <p className="payment-backdrop__security-note">
            Los datos de tu tarjeta se tokenizan directamente con la pasarela de pagos sobre HTTPS.
          </p>
        </div>
      </div>
    </section>
  );
}
