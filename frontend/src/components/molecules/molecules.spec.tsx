import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Input } from '../atoms';
import { CostBreakdownRow, FormField, ProductCard, QuantitySelector, StepIndicator } from './index';

const SAMPLE_PRODUCT = {
  id: '22222222-2222-4222-8222-222222222222',
  sku: 'TECH-DK-005',
  name: 'USB-C 8-in-1 Docking Hub',
  description: 'Portable aluminum USB-C hub.',
  priceInCents: 15900000,
  imageUrl: '/images/products/tech-dk-005.svg',
  stock: 2,
};

describe('Atomic Design — Molecules', () => {
  it('renders FormField with helper text and switches to alert error when invalid', () => {
    const { rerender } = render(
      <FormField htmlFor="city" label="City" required helperText="Shipping city">
        <Input id="city" />
      </FormField>,
    );
    expect(screen.getByText('Shipping city')).toBeInTheDocument();

    rerender(
      <FormField htmlFor="city" label="City" required error="City is required">
        <Input id="city" hasError />
      </FormField>,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('City is required');
  });

  it('bounds QuantitySelector increments/decrements between 1 and max', async () => {
    const user = userEvent.setup();
    const onChange = jest.fn();

    const { rerender } = render(<QuantitySelector value={1} max={3} onChange={onChange} />);
    expect(screen.getByRole('button', { name: 'Disminuir cantidad' })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Aumentar cantidad' }));
    expect(onChange).toHaveBeenCalledWith(2);

    rerender(<QuantitySelector value={3} max={3} onChange={onChange} />);
    expect(screen.getByRole('button', { name: 'Aumentar cantidad' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Disminuir cantidad' }));
    expect(onChange).toHaveBeenLastCalledWith(2);
  });

  it('renders ProductCard, single-unit warning, resets quantity on product change, and disables CTA when out of stock', async () => {
    const user = userEvent.setup();
    const onPay = jest.fn();

    const { rerender } = render(
      <ProductCard product={{ ...SAMPLE_PRODUCT, stock: 1 }} onPayWithCreditCard={onPay} />,
    );
    expect(screen.getByText('Solo queda 1 unidad')).toBeInTheDocument();

    rerender(<ProductCard product={SAMPLE_PRODUCT} onPayWithCreditCard={onPay} />);
    expect(screen.getByText('2 unidades disponibles')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Aumentar cantidad' }));
    await user.click(screen.getByRole('button', { name: 'Pagar con tarjeta de crédito' }));
    expect(onPay).toHaveBeenCalledWith(SAMPLE_PRODUCT.id, 2);

    // Switching to another product resets quantity back to 1 cleanly without useEffect
    rerender(
      <ProductCard
        product={{ ...SAMPLE_PRODUCT, id: '33333333-3333-4333-8333-333333333333', stock: 5 }}
        onPayWithCreditCard={onPay}
      />,
    );
    await user.click(screen.getByRole('button', { name: 'Pagar con tarjeta de crédito' }));
    expect(onPay).toHaveBeenLastCalledWith('33333333-3333-4333-8333-333333333333', 1);

    rerender(<ProductCard product={{ ...SAMPLE_PRODUCT, stock: 0 }} onPayWithCreditCard={onPay} />);
    expect(screen.getByRole('button', { name: 'Agotado' })).toBeDisabled();
  });

  it('renders CostBreakdownRow and 5-step StepIndicator across checkout states', () => {
    const { rerender } = render(
      <div>
        <CostBreakdownRow
          label="Valor del producto"
          subtitle="2 unidades"
          amountInCents={31800000}
        />
        <CostBreakdownRow label="Total a pagar" amountInCents={33300000} isTotal />
        <StepIndicator currentStep="PAYMENT_SUMMARY" />
      </div>,
    );

    expect(screen.getByText('$318.000 COP')).toBeInTheDocument();
    expect(screen.getByText('$333.000 COP')).toBeInTheDocument();
    expect(screen.getByText('Resumen').closest('li')).toHaveAttribute('aria-current', 'step');

    rerender(<StepIndicator currentStep="PROCESSING" />);
    expect(screen.getByText('Pagando').closest('li')).toHaveAttribute('aria-current', 'step');

    rerender(<StepIndicator currentStep="FINAL_STATUS" />);
    expect(screen.getByText('Listo').closest('li')).toHaveAttribute('aria-current', 'step');
  });
});
