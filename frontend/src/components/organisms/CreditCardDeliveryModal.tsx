import { FormEvent, useEffect, useState } from 'react';
import { CustomerDeliveryInfo } from '../../features/checkout/checkout.types';
import { EphemeralCardInput } from '../../features/payment/payment.types';
import { ProductItem } from '../../features/products/products.types';
import {
  detectCardBrand,
  formatCardNumber,
  formatExpiryInput,
  parseAndValidateExpiry,
  stripDigits,
  validateCardholderName,
  validateCvc,
  validateLuhn,
} from '../../utils/card.validators';
import {
  COLOMBIA_COUNTRY,
  COLOMBIA_DEPARTMENTS,
  COLOMBIA_PHONE_PREFIX,
  extractColombiaLocalPhone,
  formatColombiaFullPhone,
} from '../../utils/colombia-departments';
import { DeliveryFormErrors, validateDeliveryForm } from '../../utils/delivery.validators';
import { Badge, Button, CardBrandLogo, Input, PriceTag } from '../atoms';
import { FormField } from '../molecules';
import './CreditCardDeliveryModal.css';

const INSTALLMENT_OPTIONS = [1, 3, 6, 12, 24, 36] as const;

interface CardFormErrors {
  cardNumber?: string;
  expiry?: string;
  cvc?: string;
  cardHolder?: string;
  acceptedTerms?: string;
}

export interface CreditCardDeliveryModalProps {
  readonly product: ProductItem;
  readonly quantity: number;
  readonly initialDelivery: CustomerDeliveryInfo;
  readonly acceptancePermalink?: string | null;
  readonly personalDataAuthPermalink?: string | null;
  readonly requiresCardReentry?: boolean;
  readonly isSubmitting?: boolean;
  readonly submitError?: string | null;
  readonly onDeliveryBlur?: (delivery: CustomerDeliveryInfo) => void;
  readonly onClose: () => void;
  readonly onSubmit: (payload: {
    readonly card: EphemeralCardInput;
    readonly customerDelivery: CustomerDeliveryInfo;
  }) => void | Promise<void>;
}

export function CreditCardDeliveryModal({
  product,
  quantity,
  initialDelivery,
  acceptancePermalink,
  personalDataAuthPermalink,
  requiresCardReentry = false,
  isSubmitting = false,
  submitError = null,
  onDeliveryBlur,
  onClose,
  onSubmit,
}: CreditCardDeliveryModalProps) {
  const [cardNumber, setCardNumber] = useState('');
  const [expiry, setExpiry] = useState('');
  const [cvc, setCvc] = useState('');
  const [cardHolder, setCardHolder] = useState(initialDelivery.fullName);
  const [installments, setInstallments] = useState<number>(1);
  const [acceptedTerms, setAcceptedTerms] = useState(false);

  const [delivery, setDelivery] = useState<CustomerDeliveryInfo>(initialDelivery);
  const [cardErrors, setCardErrors] = useState<CardFormErrors>({});
  const [deliveryErrors, setDeliveryErrors] = useState<DeliveryFormErrors>({});

  const detectedBrand = detectCardBrand(cardNumber);
  const localPhoneDigits = extractColombiaLocalPhone(delivery.phone);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isSubmitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose, isSubmitting]);

  const updateDeliveryField = <K extends keyof CustomerDeliveryInfo>(key: K, value: string) => {
    setDelivery((prev) => ({ ...prev, [key]: value }));
    if (deliveryErrors[key]) {
      setDeliveryErrors((prev) => ({ ...prev, [key]: undefined }));
    }
  };

  const handleDeliveryBlur = () => {
    onDeliveryBlur?.(delivery);
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const nextCardErrors: CardFormErrors = {};
    const digits = stripDigits(cardNumber);
    const brand = detectCardBrand(digits);

    if (!brand) {
      nextCardErrors.cardNumber = 'Solo se aceptan tarjetas de crédito Visa y MasterCard';
    } else if (!validateLuhn(digits)) {
      nextCardErrors.cardNumber = 'Ingresa un número de tarjeta de crédito válido';
    }

    const expiryCheck = parseAndValidateExpiry(expiry);
    if (!expiryCheck.valid) {
      nextCardErrors.expiry = expiryCheck.error ?? 'Fecha de vencimiento inválida';
    }

    if (!validateCvc(cvc)) {
      nextCardErrors.cvc = 'El CVC debe tener 3 dígitos numéricos';
    }

    if (!validateCardholderName(cardHolder)) {
      nextCardErrors.cardHolder =
        'Ingresa el nombre completo impreso en la tarjeta (mínimo 5 caracteres)';
    }

    if (!acceptedTerms) {
      nextCardErrors.acceptedTerms = 'Debes aceptar los términos de pago para continuar';
    }

    const normalizedPhone = formatColombiaFullPhone(localPhoneDigits);
    const deliveryToValidate: CustomerDeliveryInfo = {
      ...delivery,
      phone: normalizedPhone,
    };
    const nextDeliveryErrors = validateDeliveryForm(deliveryToValidate);

    setCardErrors(nextCardErrors);
    setDeliveryErrors(nextDeliveryErrors);

    if (
      Object.keys(nextCardErrors).length > 0 ||
      Object.keys(nextDeliveryErrors).length > 0 ||
      !brand
    ) {
      return;
    }

    const trimmedDelivery: CustomerDeliveryInfo = {
      fullName: delivery.fullName.trim(),
      email: delivery.email.trim(),
      phone: normalizedPhone,
      address: delivery.address.trim(),
      city: delivery.city.trim(),
      region: delivery.region.trim(),
      postalCode: delivery.postalCode.trim(),
    };

    const ephemeralCard: EphemeralCardInput = {
      number: digits,
      expMonth: expiryCheck.month,
      expYear: expiryCheck.year,
      cvc: cvc.trim(),
      cardHolder: cardHolder.trim().toUpperCase(),
      installments,
      cardBrand: brand,
      cardLastFour: digits.slice(-4),
    };

    void onSubmit({ card: ephemeralCard, customerDelivery: trimmedDelivery });
  };

  return (
    <div className="checkout-modal__overlay" role="presentation">
      <div
        className="checkout-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="checkout-modal-title"
      >
        <header className="checkout-modal__header">
          <div className="checkout-modal__heading">
            <h2 id="checkout-modal-title" className="checkout-modal__title">
              Tarjeta de crédito y envío
            </h2>
            <p className="checkout-modal__subtitle">
              {product.name} × {quantity}
            </p>
          </div>
          <div className="checkout-modal__header-actions">
            <PriceTag amountInCents={product.priceInCents * quantity} size="sm" />
            <Button
              variant="ghost"
              onClick={onClose}
              disabled={isSubmitting}
              aria-label="Cerrar modal de pago"
            >
              ✕
            </Button>
          </div>
        </header>

        <form className="checkout-modal__form" onSubmit={handleSubmit} noValidate>
          <div className="checkout-modal__body">
            {requiresCardReentry && (
              <div className="checkout-modal__notice" role="status">
                <Badge tone="warning">Aviso de seguridad</Badge>
                <p className="checkout-modal__notice-text">
                  Tus datos de envío fueron recuperados. Por tu seguridad, ingresa nuevamente los
                  datos de tu tarjeta de crédito.
                </p>
              </div>
            )}

            {submitError && (
              <div className="checkout-modal__error-banner" role="alert">
                <p className="checkout-modal__error-banner-text">{submitError}</p>
              </div>
            )}

            <fieldset className="checkout-modal__section">
              <legend className="checkout-modal__legend">Datos de la tarjeta</legend>

              <FormField
                htmlFor="checkout-card-number"
                label="Número de tarjeta"
                required
                error={cardErrors.cardNumber}
                helperText="Aceptamos tarjetas Visa y MasterCard"
              >
                <Input
                  id="checkout-card-number"
                  type="text"
                  inputMode="numeric"
                  autoComplete="cc-number"
                  placeholder="Ingresa los dígitos de tu tarjeta"
                  value={cardNumber}
                  hasError={Boolean(cardErrors.cardNumber)}
                  endAdornment={<CardBrandLogo brand={detectedBrand} />}
                  onChange={(event) => {
                    setCardNumber(formatCardNumber(event.target.value));
                    if (cardErrors.cardNumber) {
                      setCardErrors((prev) => ({ ...prev, cardNumber: undefined }));
                    }
                  }}
                />
              </FormField>

              <div className="checkout-modal__row checkout-modal__row--2col">
                <FormField
                  htmlFor="checkout-card-expiry"
                  label="Vencimiento (MM/AA)"
                  required
                  error={cardErrors.expiry}
                >
                  <Input
                    id="checkout-card-expiry"
                    type="text"
                    inputMode="numeric"
                    autoComplete="cc-exp"
                    placeholder="MM/AA"
                    maxLength={5}
                    value={expiry}
                    hasError={Boolean(cardErrors.expiry)}
                    onChange={(event) => {
                      setExpiry(formatExpiryInput(event.target.value));
                      if (cardErrors.expiry) {
                        setCardErrors((prev) => ({ ...prev, expiry: undefined }));
                      }
                    }}
                  />
                </FormField>

                <FormField htmlFor="checkout-card-cvc" label="CVC" required error={cardErrors.cvc}>
                  <Input
                    id="checkout-card-cvc"
                    type="password"
                    inputMode="numeric"
                    autoComplete="cc-csc"
                    placeholder="3 dígitos al reverso"
                    maxLength={3}
                    value={cvc}
                    hasError={Boolean(cardErrors.cvc)}
                    onChange={(event) => {
                      setCvc(stripDigits(event.target.value).slice(0, 3));
                      if (cardErrors.cvc) {
                        setCardErrors((prev) => ({ ...prev, cvc: undefined }));
                      }
                    }}
                  />
                </FormField>
              </div>

              <div className="checkout-modal__row checkout-modal__row--holder">
                <FormField
                  htmlFor="checkout-card-holder"
                  label="Nombre del titular"
                  required
                  error={cardErrors.cardHolder}
                >
                  <Input
                    id="checkout-card-holder"
                    type="text"
                    autoComplete="cc-name"
                    placeholder="Nombre tal como aparece en la tarjeta"
                    value={cardHolder}
                    hasError={Boolean(cardErrors.cardHolder)}
                    onChange={(event) => {
                      setCardHolder(event.target.value);
                      if (cardErrors.cardHolder) {
                        setCardErrors((prev) => ({ ...prev, cardHolder: undefined }));
                      }
                    }}
                  />
                </FormField>

                <FormField htmlFor="checkout-installments" label="Cuotas" required>
                  <select
                    id="checkout-installments"
                    className="checkout-modal__select"
                    value={installments}
                    onChange={(event) => setInstallments(Number(event.target.value))}
                  >
                    {INSTALLMENT_OPTIONS.map((option) => (
                      <option key={option} value={option}>
                        {option === 1 ? '1 cuota' : `${option} cuotas`}
                      </option>
                    ))}
                  </select>
                </FormField>
              </div>
            </fieldset>

            <fieldset className="checkout-modal__section" onBlur={handleDeliveryBlur}>
              <legend className="checkout-modal__legend">Datos del cliente y envío</legend>

              <FormField
                htmlFor="checkout-full-name"
                label="Nombre completo"
                required
                error={deliveryErrors.fullName}
              >
                <Input
                  id="checkout-full-name"
                  type="text"
                  autoComplete="name"
                  placeholder="Ingresa tu nombre y apellido"
                  value={delivery.fullName}
                  hasError={Boolean(deliveryErrors.fullName)}
                  onChange={(event) => updateDeliveryField('fullName', event.target.value)}
                />
              </FormField>

              <div className="checkout-modal__row checkout-modal__row--2col">
                <FormField
                  htmlFor="checkout-email"
                  label="Correo electrónico"
                  required
                  error={deliveryErrors.email}
                >
                  <Input
                    id="checkout-email"
                    type="email"
                    autoComplete="email"
                    placeholder="Ingresa tu correo electrónico"
                    value={delivery.email}
                    hasError={Boolean(deliveryErrors.email)}
                    onChange={(event) => updateDeliveryField('email', event.target.value)}
                  />
                </FormField>

                <FormField
                  htmlFor="checkout-phone"
                  label="Teléfono"
                  required
                  error={deliveryErrors.phone}
                >
                  <div className="checkout-modal__phone-group">
                    <span className="checkout-modal__phone-prefix" aria-hidden="true">
                      {COLOMBIA_PHONE_PREFIX}
                    </span>
                    <Input
                      id="checkout-phone"
                      type="tel"
                      inputMode="numeric"
                      autoComplete="tel-national"
                      placeholder="Ingresa tu número celular"
                      maxLength={10}
                      value={localPhoneDigits}
                      hasError={Boolean(deliveryErrors.phone)}
                      onChange={(event) =>
                        updateDeliveryField('phone', formatColombiaFullPhone(event.target.value))
                      }
                    />
                  </div>
                </FormField>
              </div>

              <div className="checkout-modal__row checkout-modal__row--2col">
                <FormField htmlFor="checkout-country" label="País" required>
                  <Input
                    id="checkout-country"
                    type="text"
                    value={COLOMBIA_COUNTRY}
                    disabled
                    readOnly
                    aria-readonly="true"
                  />
                </FormField>

                <FormField
                  htmlFor="checkout-region"
                  label="Departamento"
                  required
                  error={deliveryErrors.region}
                >
                  <select
                    id="checkout-region"
                    className={`checkout-modal__select ${deliveryErrors.region ? 'checkout-modal__select--error' : ''}`}
                    value={delivery.region}
                    aria-invalid={Boolean(deliveryErrors.region)}
                    onChange={(event) => updateDeliveryField('region', event.target.value)}
                  >
                    <option value="">Selecciona un departamento</option>
                    {COLOMBIA_DEPARTMENTS.map((department) => (
                      <option key={department} value={department}>
                        {department}
                      </option>
                    ))}
                  </select>
                </FormField>
              </div>

              <FormField
                htmlFor="checkout-address"
                label="Dirección de envío"
                required
                error={deliveryErrors.address}
              >
                <Input
                  id="checkout-address"
                  type="text"
                  autoComplete="street-address"
                  placeholder="Ingresa dirección, apartamento o referencias"
                  value={delivery.address}
                  hasError={Boolean(deliveryErrors.address)}
                  onChange={(event) => updateDeliveryField('address', event.target.value)}
                />
              </FormField>

              <div className="checkout-modal__row checkout-modal__row--2col">
                <FormField
                  htmlFor="checkout-city"
                  label="Ciudad"
                  required
                  error={deliveryErrors.city}
                >
                  <Input
                    id="checkout-city"
                    type="text"
                    autoComplete="address-level2"
                    placeholder="Ingresa tu ciudad o municipio"
                    value={delivery.city}
                    hasError={Boolean(deliveryErrors.city)}
                    onChange={(event) => updateDeliveryField('city', event.target.value)}
                  />
                </FormField>

                <FormField
                  htmlFor="checkout-postal-code"
                  label="Código postal"
                  required
                  error={deliveryErrors.postalCode}
                >
                  <Input
                    id="checkout-postal-code"
                    type="text"
                    inputMode="numeric"
                    autoComplete="postal-code"
                    placeholder="Ingresa el código postal"
                    value={delivery.postalCode}
                    hasError={Boolean(deliveryErrors.postalCode)}
                    onChange={(event) => updateDeliveryField('postalCode', event.target.value)}
                  />
                </FormField>
              </div>
            </fieldset>
          </div>

          <footer className="checkout-modal__footer">
            <div className="checkout-modal__terms">
              <label className="checkout-modal__checkbox-label" htmlFor="checkout-terms">
                <input
                  id="checkout-terms"
                  type="checkbox"
                  className="checkout-modal__checkbox"
                  checked={acceptedTerms}
                  onChange={(event) => {
                    setAcceptedTerms(event.target.checked);
                    if (cardErrors.acceptedTerms) {
                      setCardErrors((prev) => ({ ...prev, acceptedTerms: undefined }));
                    }
                  }}
                />
                <span>
                  Acepto los{' '}
                  {acceptancePermalink ? (
                    <a
                      href={acceptancePermalink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="checkout-modal__link"
                    >
                      términos y condiciones de pago
                    </a>
                  ) : (
                    'términos y condiciones de pago'
                  )}
                  {personalDataAuthPermalink ? (
                    <>
                      {' '}
                      y la{' '}
                      <a
                        href={personalDataAuthPermalink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="checkout-modal__link"
                      >
                        política de tratamiento de datos personales
                      </a>
                    </>
                  ) : null}
                  .
                </span>
              </label>
              {cardErrors.acceptedTerms && (
                <p className="checkout-modal__terms-error" role="alert">
                  {cardErrors.acceptedTerms}
                </p>
              )}
            </div>

            <div className="checkout-modal__footer-actions">
              <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
                Cancelar
              </Button>
              <Button type="submit" variant="primary" loading={isSubmitting}>
                Continuar al resumen
              </Button>
            </div>
          </footer>
        </form>
      </div>
    </div>
  );
}
