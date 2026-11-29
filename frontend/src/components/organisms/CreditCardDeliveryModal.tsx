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
      nextCardErrors.cardNumber = 'Only Visa and MasterCard credit cards are supported';
    } else if (!validateLuhn(digits)) {
      nextCardErrors.cardNumber = 'Enter a valid credit card number';
    }

    const expiryCheck = parseAndValidateExpiry(expiry);
    if (!expiryCheck.valid) {
      nextCardErrors.expiry = expiryCheck.error ?? 'Invalid expiration date';
    }

    if (!validateCvc(cvc)) {
      nextCardErrors.cvc = 'CVC must be 3 numeric digits';
    }

    if (!validateCardholderName(cardHolder)) {
      nextCardErrors.cardHolder = 'Enter the full name printed on the card (min 5 characters)';
    }

    if (!acceptedTerms) {
      nextCardErrors.acceptedTerms = 'You must accept the payment terms to continue';
    }

    const nextDeliveryErrors = validateDeliveryForm(delivery);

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
      phone: delivery.phone.trim(),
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
              Credit card &amp; delivery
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
              aria-label="Close payment modal"
            >
              ✕
            </Button>
          </div>
        </header>

        <form className="checkout-modal__form" onSubmit={handleSubmit} noValidate>
          <div className="checkout-modal__body">
            {requiresCardReentry && (
              <div className="checkout-modal__notice" role="status">
                <Badge tone="warning">Security notice</Badge>
                <p className="checkout-modal__notice-text">
                  Your delivery information was restored. For your security, please re-enter your
                  credit card details.
                </p>
              </div>
            )}

            {submitError && (
              <div className="checkout-modal__error-banner" role="alert">
                <p className="checkout-modal__error-banner-text">{submitError}</p>
              </div>
            )}

            <fieldset className="checkout-modal__section">
              <legend className="checkout-modal__legend">Payment card details</legend>

              <FormField
                htmlFor="checkout-card-number"
                label="Card number"
                required
                error={cardErrors.cardNumber}
                helperText="Visa and MasterCard accepted"
              >
                <Input
                  id="checkout-card-number"
                  type="text"
                  inputMode="numeric"
                  autoComplete="cc-number"
                  placeholder="4242 4242 4242 4242"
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
                  label="Expiry (MM/YY)"
                  required
                  error={cardErrors.expiry}
                >
                  <Input
                    id="checkout-card-expiry"
                    type="text"
                    inputMode="numeric"
                    autoComplete="cc-exp"
                    placeholder="12/29"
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
                    placeholder="123"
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
                  label="Cardholder name"
                  required
                  error={cardErrors.cardHolder}
                >
                  <Input
                    id="checkout-card-holder"
                    type="text"
                    autoComplete="cc-name"
                    placeholder="LAURA GOMEZ"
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

                <FormField htmlFor="checkout-installments" label="Installments" required>
                  <select
                    id="checkout-installments"
                    className="checkout-modal__select"
                    value={installments}
                    onChange={(event) => setInstallments(Number(event.target.value))}
                  >
                    {INSTALLMENT_OPTIONS.map((option) => (
                      <option key={option} value={option}>
                        {option === 1 ? '1 installment' : `${option} installments`}
                      </option>
                    ))}
                  </select>
                </FormField>
              </div>
            </fieldset>

            <fieldset className="checkout-modal__section" onBlur={handleDeliveryBlur}>
              <legend className="checkout-modal__legend">Customer &amp; shipping details</legend>

              <FormField
                htmlFor="checkout-full-name"
                label="Full name"
                required
                error={deliveryErrors.fullName}
              >
                <Input
                  id="checkout-full-name"
                  type="text"
                  autoComplete="name"
                  placeholder="Laura Gomez"
                  value={delivery.fullName}
                  hasError={Boolean(deliveryErrors.fullName)}
                  onChange={(event) => updateDeliveryField('fullName', event.target.value)}
                />
              </FormField>

              <div className="checkout-modal__row checkout-modal__row--2col">
                <FormField
                  htmlFor="checkout-email"
                  label="Email"
                  required
                  error={deliveryErrors.email}
                >
                  <Input
                    id="checkout-email"
                    type="email"
                    autoComplete="email"
                    placeholder="laura@example.com"
                    value={delivery.email}
                    hasError={Boolean(deliveryErrors.email)}
                    onChange={(event) => updateDeliveryField('email', event.target.value)}
                  />
                </FormField>

                <FormField
                  htmlFor="checkout-phone"
                  label="Phone"
                  required
                  error={deliveryErrors.phone}
                >
                  <Input
                    id="checkout-phone"
                    type="tel"
                    autoComplete="tel"
                    placeholder="+573001234567"
                    value={delivery.phone}
                    hasError={Boolean(deliveryErrors.phone)}
                    onChange={(event) => updateDeliveryField('phone', event.target.value)}
                  />
                </FormField>
              </div>

              <FormField
                htmlFor="checkout-address"
                label="Shipping address"
                required
                error={deliveryErrors.address}
              >
                <Input
                  id="checkout-address"
                  type="text"
                  autoComplete="street-address"
                  placeholder="Calle 100 # 15-20 Apto 402"
                  value={delivery.address}
                  hasError={Boolean(deliveryErrors.address)}
                  onChange={(event) => updateDeliveryField('address', event.target.value)}
                />
              </FormField>

              <div className="checkout-modal__row checkout-modal__row--3col">
                <FormField
                  htmlFor="checkout-city"
                  label="City"
                  required
                  error={deliveryErrors.city}
                >
                  <Input
                    id="checkout-city"
                    type="text"
                    autoComplete="address-level2"
                    placeholder="Bogota"
                    value={delivery.city}
                    hasError={Boolean(deliveryErrors.city)}
                    onChange={(event) => updateDeliveryField('city', event.target.value)}
                  />
                </FormField>

                <FormField
                  htmlFor="checkout-region"
                  label="Department / Region"
                  required
                  error={deliveryErrors.region}
                >
                  <Input
                    id="checkout-region"
                    type="text"
                    autoComplete="address-level1"
                    placeholder="Cundinamarca"
                    value={delivery.region}
                    hasError={Boolean(deliveryErrors.region)}
                    onChange={(event) => updateDeliveryField('region', event.target.value)}
                  />
                </FormField>

                <FormField
                  htmlFor="checkout-postal-code"
                  label="Postal code"
                  required
                  error={deliveryErrors.postalCode}
                >
                  <Input
                    id="checkout-postal-code"
                    type="text"
                    autoComplete="postal-code"
                    placeholder="110111"
                    value={delivery.postalCode}
                    hasError={Boolean(deliveryErrors.postalCode)}
                    onChange={(event) => updateDeliveryField('postalCode', event.target.value)}
                  />
                </FormField>
              </div>
            </fieldset>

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
                  I accept the{' '}
                  {acceptancePermalink ? (
                    <a
                      href={acceptancePermalink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="checkout-modal__link"
                    >
                      payment terms and conditions
                    </a>
                  ) : (
                    'payment terms and conditions'
                  )}
                  {personalDataAuthPermalink ? (
                    <>
                      {' '}
                      and{' '}
                      <a
                        href={personalDataAuthPermalink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="checkout-modal__link"
                      >
                        personal data policy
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
          </div>

          <footer className="checkout-modal__footer">
            <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={isSubmitting}>
              Continue to summary
            </Button>
          </footer>
        </form>
      </div>
    </div>
  );
}
