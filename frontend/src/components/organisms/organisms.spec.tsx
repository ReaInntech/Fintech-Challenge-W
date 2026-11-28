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
    expect(screen.getByText(/loading store inventory/i)).toBeInTheDocument();

    rerender(
      <ProductGrid
        products={[]}
        status="failed"
        error="Server down"
        onRetry={onRetry}
        onPayWithCreditCard={onPay}
      />,
    );
    expect(screen.getByText('Server down')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /try again/i }));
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
    expect(screen.getByText(/no products available/i)).toBeInTheDocument();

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

  it('validates CreditCardDeliveryModal inputs and emits ephemeral card + delivery on valid submit', () => {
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

    expect(screen.getByText(/security notice/i)).toBeInTheDocument();

    // Empty submission triggers validation errors
    fireEvent.click(screen.getByRole('button', { name: /continue to summary/i }));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByText(/only visa and mastercard/i)).toBeInTheDocument();
    expect(screen.getByText(/accept the payment terms/i)).toBeInTheDocument();

    // Fill valid Visa card + delivery details
    fireEvent.change(screen.getByLabelText(/card number/i), {
      target: { value: '4242424242424242' },
    });
    expect(screen.getByLabelText('Visa')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/expiry/i), { target: { value: '1229' } });
    fireEvent.change(screen.getByLabelText(/cvc/i), { target: { value: '123' } });
    fireEvent.change(screen.getByLabelText(/cardholder name/i), {
      target: { value: 'Laura Gomez' },
    });
    fireEvent.change(screen.getByLabelText(/installments/i), { target: { value: '3' } });

    fireEvent.change(screen.getByLabelText(/^full name/i), { target: { value: 'Laura Gomez' } });
    fireEvent.change(screen.getByLabelText(/email/i), { target: { value: 'laura@example.com' } });
    fireEvent.change(screen.getByLabelText(/phone/i), { target: { value: '+573001234567' } });
    fireEvent.change(screen.getByLabelText(/shipping address/i), {
      target: { value: 'Calle 100 # 15-20' },
    });
    fireEvent.change(screen.getByLabelText(/city/i), { target: { value: 'Bogota' } });
    fireEvent.change(screen.getByLabelText(/department/i), { target: { value: 'Cundinamarca' } });
    fireEvent.change(screen.getByLabelText(/postal code/i), { target: { value: '110111' } });
    fireEvent.click(screen.getByRole('checkbox'));

    fireEvent.click(screen.getByRole('button', { name: /continue to summary/i }));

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
        city: 'Bogota',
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
        error="Card token expired"
        onEditDetails={onEdit}
        onCancel={onCancel}
        onConfirmPay={onPay}
      />,
    );

    expect(screen.getByText(/card re-entry required/i)).toBeInTheDocument();
    expect(screen.getByText('Card token expired')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /pay now/i })).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: /re-enter card details/i }));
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

    fireEvent.click(screen.getByRole('button', { name: /pay now/i }));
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
    expect(screen.getByText(/authorizing your payment/i)).toBeInTheDocument();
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
    expect(screen.getByText(/payment approved/i)).toBeInTheDocument();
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
          gatewayStatusMessage: 'Insufficient funds',
          cardBrand: 'MASTERCARD',
          cardLastFour: '5100',
          installments: 1,
        }}
        delivery={null}
        onBackToStore={onBack}
      />,
    );
    expect(screen.getByText(/payment declined/i)).toBeInTheDocument();
    expect(screen.getByText('Insufficient funds')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /back to store/i }));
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
    fireEvent.change(screen.getByLabelText(/card number/i), {
      target: { value: '4242424242424241' },
    });
    fireEvent.change(screen.getByLabelText(/expiry/i), { target: { value: '0120' } });
    fireEvent.change(screen.getByLabelText(/cvc/i), { target: { value: '12' } });
    fireEvent.change(screen.getByLabelText(/cardholder name/i), { target: { value: 'Ana' } });
    fireEvent.click(screen.getByRole('button', { name: /continue to summary/i }));

    expect(screen.getByText(/enter a valid credit card number/i)).toBeInTheDocument();
    expect(screen.getByText(/card has expired/i)).toBeInTheDocument();
    expect(screen.getByText(/cvc must be 3 numeric digits/i)).toBeInTheDocument();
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
    expect(screen.getByText(/card details required/i)).toBeInTheDocument();
    expect(screen.getByText(/quantity: 2 units/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^cancel$/i }));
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
    expect(screen.getByText(/payment voided/i)).toBeInTheDocument();
    expect(screen.getByText(/no stock was deducted/i)).toBeInTheDocument();

    rerender(
      <TransactionStatusPanel
        isProcessing={false}
        activeTransactionReference="ORD-E"
        transaction={{ ...baseTx, status: 'ERROR' }}
        delivery={null}
        onBackToStore={jest.fn()}
      />,
    );
    expect(screen.getByText(/payment could not be completed/i)).toBeInTheDocument();
  });
});
