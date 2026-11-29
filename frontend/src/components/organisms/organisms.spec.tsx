import { fireEvent, render, screen } from '@testing-library/react';
import { EMPTY_CUSTOMER_DELIVERY } from '../../features/checkout/checkout.slice';
import { ProductItem } from '../../features/products/products.types';
import {
  CreditCardDeliveryModal,
  PaymentSummaryBackdrop,
  ProductGrid,
  TransactionStatusPanel,
} from './index';

const PRODUCT: ProductItem = {
  id: '11111111-1111-4111-8111-111111111111',
  sku: 'TECH-KB-001',
  name: 'Apex Mechanical Keyboard',
  description: 'Compact 75% hot-swappable mechanical keyboard.',
  priceInCents: 38900000,
  imageUrl: '/images/products/tech-kb-001.svg',
  stock: 8,
};

describe('Atomic Design Organisms', () => {
  it('renders ProductGrid loading, error retry, empty, and populated states', () => {
    const onRetry = jest.fn();
    const onPay = jest.fn();

    const { rerender } = render(
      <ProductGrid
        products={[]}
        status="loading"
        error={null}
        onRetry={onRetry}
        onPayWithCreditCard={onPay}
      />,
    );
    expect(screen.getByText(/cargando inventario de la tienda/i)).toBeInTheDocument();

    rerender(
      <ProductGrid
        products={[]}
        status="failed"
        error="Servidor no disponible"
        onRetry={onRetry}
        onPayWithCreditCard={onPay}
      />,
    );
    expect(screen.getByText('Servidor no disponible')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /reintentar/i }));
    expect(onRetry).toHaveBeenCalledTimes(1);

    rerender(
      <ProductGrid
        products={[]}
        status="succeeded"
        error={null}
        onRetry={onRetry}
        onPayWithCreditCard={onPay}
      />,
    );
    expect(screen.getByText(/no hay productos disponibles/i)).toBeInTheDocument();

    rerender(
      <ProductGrid
        products={[PRODUCT]}
        status="succeeded"
        error={null}
        onRetry={onRetry}
        onPayWithCreditCard={onPay}
      />,
    );
    expect(screen.getByText('Apex Mechanical Keyboard')).toBeInTheDocument();
  });

  it('validates CreditCardDeliveryModal inputs, enforces Colombia country/+57 phone/department dropdown, and emits payload on valid submit', () => {
    const onClose = jest.fn();
    const onSubmit = jest.fn();

    render(
      <CreditCardDeliveryModal
        product={PRODUCT}
        quantity={2}
        initialDelivery={EMPTY_CUSTOMER_DELIVERY}
        acceptancePermalink="https://terms.example.test/terms"
        personalDataAuthPermalink="https://terms.example.test/privacy"
        requiresCardReentry
        onClose={onClose}
        onSubmit={onSubmit}
      />,
    );

    expect(screen.getByText(/aviso de seguridad/i)).toBeInTheDocument();

    // Country is pre-selected to Colombia and locked (non-editable)
    const countryInput = screen.getByLabelText(/país/i);
    expect(countryInput).toHaveValue('Colombia');
    expect(countryInput).toBeDisabled();

    // Fixed +57 phone prefix is rendered next to the local phone input
    expect(screen.getByText('+57')).toBeInTheDocument();

    // Terms and conditions checkbox is pinned inside the fixed footer above the action buttons
    const termsCheckbox = screen.getByRole('checkbox');
    expect(termsCheckbox.closest('footer')).toHaveClass('checkout-modal__footer');
    expect(termsCheckbox.closest('.checkout-modal__body')).toBeNull();

    // Placeholders are instructional and contain zero test/fake card or personal data
    expect(screen.getByLabelText(/número de tarjeta/i)).toHaveAttribute(
      'placeholder',
      'Ingresa los dígitos de tu tarjeta',
    );

    // Empty submission triggers Spanish validation errors
    fireEvent.click(screen.getByRole('button', { name: /continuar al resumen/i }));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(
      screen.getByText(/solo se aceptan tarjetas de crédito visa y mastercard/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/debes aceptar los términos de pago/i)).toBeInTheDocument();

    // Fill valid Visa card + Colombian delivery details (local 10-digit phone + department select)
    fireEvent.change(screen.getByLabelText(/número de tarjeta/i), {
      target: { value: '4242424242424242' },
    });
    expect(screen.getByLabelText('Visa')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/vencimiento/i), { target: { value: '1229' } });
    fireEvent.change(screen.getByLabelText(/cvc/i), { target: { value: '123' } });
    fireEvent.change(screen.getByLabelText(/nombre del titular/i), {
      target: { value: 'Laura Gomez' },
    });
    fireEvent.change(screen.getByLabelText(/cuotas/i), { target: { value: '3' } });

    fireEvent.change(screen.getByLabelText(/nombre completo/i), {
      target: { value: 'Laura Gomez' },
    });
    fireEvent.change(screen.getByLabelText(/correo electrónico/i), {
      target: { value: 'laura@example.com' },
    });
    fireEvent.change(screen.getByLabelText(/teléfono/i), { target: { value: '3001234567' } });
    fireEvent.change(screen.getByLabelText(/departamento/i), {
      target: { value: 'Cundinamarca' },
    });
    fireEvent.change(screen.getByLabelText(/dirección de envío/i), {
      target: { value: 'Calle 100 # 15-20' },
    });
    fireEvent.change(screen.getByLabelText(/ciudad/i), { target: { value: 'Bogota' } });
    fireEvent.change(screen.getByLabelText(/código postal/i), { target: { value: '110111' } });
    fireEvent.click(screen.getByRole('checkbox'));

    fireEvent.click(screen.getByRole('button', { name: /continuar al resumen/i }));

    expect(onSubmit).toHaveBeenCalledWith({
      card: expect.objectContaining({
        cardBrand: 'VISA',
        cardLastFour: '4242',
        expMonth: '12',
        expYear: '29',
        installments: 3,
      }),
      customerDelivery: expect.objectContaining({
        fullName: 'Laura Gomez',
        phone: '+573001234567',
        city: 'Bogota',
        region: 'Cundinamarca',
      }),
    });

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('renders PaymentSummaryBackdrop cost breakdown, card re-entry guard, and Pay CTA', () => {
    const onEdit = jest.fn();
    const onCancel = jest.fn();
    const onPay = jest.fn();

    const { rerender } = render(
      <PaymentSummaryBackdrop
        product={PRODUCT}
        quantity={1}
        fees={{ baseFeeInCents: 300000, deliveryFeeInCents: 1200000, currency: 'COP' }}
        customerDelivery={{
          fullName: 'Laura Gomez',
          email: 'laura@example.com',
          phone: '+573001234567',
          address: 'Calle 100 # 15-20',
          city: 'Bogota',
          region: 'Cundinamarca',
          postalCode: '110111',
        }}
        cardSummary={{ cardBrand: 'VISA', cardLastFour: '4242', installments: 1 }}
        requiresCardReentry
        error="El token de la tarjeta expiró"
        onEditDetails={onEdit}
        onCancel={onCancel}
        onConfirmPay={onPay}
      />,
    );

    expect(screen.getByText(/reingreso de tarjeta requerido/i)).toBeInTheDocument();
    expect(screen.getByText('El token de la tarjeta expiró')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /pagar ahora/i })).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: /reingresar datos de tarjeta/i }));
    expect(onEdit).toHaveBeenCalledTimes(1);

    rerender(
      <PaymentSummaryBackdrop
        product={PRODUCT}
        quantity={1}
        fees={{ baseFeeInCents: 300000, deliveryFeeInCents: 1200000, currency: 'COP' }}
        customerDelivery={{
          fullName: 'Laura Gomez',
          email: 'laura@example.com',
          phone: '+573001234567',
          address: 'Calle 100 # 15-20',
          city: 'Bogota',
          region: 'Cundinamarca',
          postalCode: '110111',
        }}
        cardSummary={{ cardBrand: 'VISA', cardLastFour: '4242', installments: 1 }}
        requiresCardReentry={false}
        error={null}
        onEditDetails={onEdit}
        onCancel={onCancel}
        onConfirmPay={onPay}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /pagar ahora/i }));
    expect(onPay).toHaveBeenCalledTimes(1);
  });

  it('renders TransactionStatusPanel for processing, approved, and declined outcomes', () => {
    const onBack = jest.fn();

    const { rerender } = render(
      <TransactionStatusPanel
        isProcessing
        activeTransactionReference="ORD-100"
        transaction={null}
        delivery={null}
        onBackToStore={onBack}
      />,
    );
    expect(screen.getByText(/autorizando tu pago/i)).toBeInTheDocument();
    expect(screen.getByText('ORD-100')).toBeInTheDocument();

    rerender(
      <TransactionStatusPanel
        isProcessing={false}
        activeTransactionReference="ORD-100"
        transaction={{
          id: 'tx-1',
          reference: 'ORD-100',
          productId: PRODUCT.id,
          customerId: 'cust-1',
          quantity: 1,
          productAmountInCents: 38900000,
          baseFeeInCents: 300000,
          deliveryFeeInCents: 1200000,
          totalAmountInCents: 40400000,
          currency: 'COP',
          status: 'APPROVED',
          gatewayTransactionId: 'gw-1',
          gatewayStatusMessage: null,
          cardBrand: 'VISA',
          cardLastFour: '4242',
          installments: 1,
        }}
        delivery={{
          id: 'del-1',
          transactionId: 'tx-1',
          trackingCode: 'TRK-555',
          status: 'ASSIGNED',
          address: 'Calle 100 # 15-20',
          city: 'Bogota',
          region: 'Cundinamarca',
          postalCode: '110111',
        }}
        onBackToStore={onBack}
      />,
    );
    expect(screen.getByText(/pago aprobado/i)).toBeInTheDocument();
    expect(screen.getByText('APROBADO')).toBeInTheDocument();
    expect(screen.getByText('ASIGNADO')).toBeInTheDocument();
    expect(screen.getByText('TRK-555')).toBeInTheDocument();

    rerender(
      <TransactionStatusPanel
        isProcessing={false}
        activeTransactionReference="ORD-101"
        transaction={{
          id: 'tx-2',
          reference: 'ORD-101',
          productId: PRODUCT.id,
          customerId: 'cust-1',
          quantity: 1,
          productAmountInCents: 38900000,
          baseFeeInCents: 300000,
          deliveryFeeInCents: 1200000,
          totalAmountInCents: 40400000,
          currency: 'COP',
          status: 'DECLINED',
          gatewayTransactionId: 'gw-2',
          gatewayStatusMessage: 'Fondos insuficientes',
          cardBrand: 'MASTERCARD',
          cardLastFour: '5100',
          installments: 1,
        }}
        delivery={null}
        onBackToStore={onBack}
      />,
    );
    expect(screen.getByText(/pago rechazado/i)).toBeInTheDocument();
    expect(screen.getByText('RECHAZADO')).toBeInTheDocument();
    expect(screen.getByText('Fondos insuficientes')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /volver a la tienda/i }));
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('covers CreditCardDeliveryModal invalid Luhn/expiry/CVC, PaymentSummaryBackdrop null card, and VOIDED/ERROR panels', () => {
    const onClose = jest.fn();
    const onSubmit = jest.fn();

    const { unmount: unmountModal } = render(
      <CreditCardDeliveryModal
        product={PRODUCT}
        quantity={1}
        initialDelivery={EMPTY_CUSTOMER_DELIVERY}
        onClose={onClose}
        onSubmit={onSubmit}
      />,
    );

    // Non-Escape key does not close modal
    fireEvent.keyDown(window, { key: 'Enter' });
    expect(onClose).not.toHaveBeenCalled();

    // Invalid Luhn Visa, expired card, short CVC & cardholder name
    fireEvent.change(screen.getByLabelText(/número de tarjeta/i), {
      target: { value: '4242424242424241' },
    });
    fireEvent.change(screen.getByLabelText(/vencimiento/i), { target: { value: '0120' } });
    fireEvent.change(screen.getByLabelText(/cvc/i), { target: { value: '12' } });
    fireEvent.change(screen.getByLabelText(/nombre del titular/i), { target: { value: 'Ana' } });
    fireEvent.click(screen.getByRole('button', { name: /continuar al resumen/i }));

    expect(screen.getByText(/ingresa un número de tarjeta de crédito válido/i)).toBeInTheDocument();
    expect(screen.getByText(/la tarjeta está vencida/i)).toBeInTheDocument();
    expect(screen.getByText(/el cvc debe tener 3 dígitos numéricos/i)).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
    unmountModal();

    // PaymentSummaryBackdrop with null cardSummary & plural quantity
    const onCancel = jest.fn();
    const { unmount: unmountBackdrop } = render(
      <PaymentSummaryBackdrop
        product={PRODUCT}
        quantity={2}
        fees={{ baseFeeInCents: 300000, deliveryFeeInCents: 1200000, currency: 'COP' }}
        customerDelivery={{
          fullName: 'Laura Gomez',
          email: 'laura@example.com',
          phone: '+573001234567',
          address: 'Calle 100 # 15-20',
          city: 'Bogota',
          region: 'Cundinamarca',
          postalCode: '110111',
        }}
        cardSummary={null}
        requiresCardReentry={false}
        error={null}
        onEditDetails={jest.fn()}
        onCancel={onCancel}
        onConfirmPay={jest.fn()}
      />,
    );
    expect(screen.getByText(/datos de tarjeta requeridos/i)).toBeInTheDocument();
    expect(screen.getByText(/cantidad: 2 unidades/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^cancelar$/i }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    unmountBackdrop();

    // TransactionStatusPanel VOIDED & ERROR states with fallback message
    const baseTx = {
      id: 'tx-v',
      reference: 'ORD-V',
      productId: PRODUCT.id,
      customerId: 'cust-1',
      quantity: 1,
      productAmountInCents: 38900000,
      baseFeeInCents: 300000,
      deliveryFeeInCents: 1200000,
      totalAmountInCents: 40400000,
      currency: 'COP' as const,
      gatewayTransactionId: null,
      gatewayStatusMessage: null,
      cardBrand: null,
      cardLastFour: null,
      installments: 1,
    };

    const { rerender } = render(
      <TransactionStatusPanel
        isProcessing={false}
        activeTransactionReference="ORD-V"
        transaction={{ ...baseTx, status: 'VOIDED' }}
        delivery={null}
        onBackToStore={jest.fn()}
      />,
    );
    expect(screen.getByText(/pago anulado/i)).toBeInTheDocument();
    expect(screen.getByText(/no se descontó inventario/i)).toBeInTheDocument();

    rerender(
      <TransactionStatusPanel
        isProcessing={false}
        activeTransactionReference="ORD-E"
        transaction={{ ...baseTx, status: 'ERROR' }}
        delivery={null}
        onBackToStore={jest.fn()}
      />,
    );
    expect(screen.getByText(/no se pudo completar el pago/i)).toBeInTheDocument();
  });
});
