import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Badge, Button, CardBrandLogo, Input, PriceTag, Spinner } from './index';

describe('Atomic Design — Atoms', () => {
  it('renders Button variants, loading state, and triggers click handler', async () => {
    const user = userEvent.setup();
    const onClick = jest.fn();

    const { rerender } = render(
      <Button variant="primary" fullWidth onClick={onClick}>
        Pay with credit card
      </Button>,
    );
    const button = screen.getByRole('button', { name: 'Pay with credit card' });
    expect(button).toHaveClass('btn', 'btn--primary', 'btn--full');
    await user.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);

    rerender(
      <Button variant="secondary" loading>
        Procesando
      </Button>,
    );
    expect(screen.getByRole('button')).toBeDisabled();
    expect(screen.getByRole('status', { name: 'Cargando' })).toBeInTheDocument();
  });

  it('renders Input error state and end adornment', () => {
    render(
      <Input
        aria-label="Número de tarjeta"
        hasError
        endAdornment={<CardBrandLogo brand="VISA" />}
      />,
    );
    const input = screen.getByLabelText('Número de tarjeta');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveClass('text-input__control--error', 'text-input__control--with-adornment');
    expect(screen.getByLabelText('Visa')).toBeInTheDocument();
  });

  it('renders Badge, Spinner, CardBrandLogo brands, and formatted PriceTag', () => {
    render(
      <div>
        <Badge tone="warning">Solo quedan 2</Badge>
        <Spinner size="lg" label="Esperando" />
        <CardBrandLogo brand="MASTERCARD" />
        <CardBrandLogo brand={null} />
        <PriceTag amountInCents={28900000} size="lg" />
      </div>,
    );

    expect(screen.getByText('Solo quedan 2')).toHaveClass('badge', 'badge--warning');
    expect(screen.getByRole('status', { name: 'Esperando' })).toHaveClass('spinner--lg');
    expect(screen.getByLabelText('MasterCard')).toBeInTheDocument();
    expect(screen.getByLabelText('Tarjeta')).toBeInTheDocument();
    expect(screen.getByText('$289.000 COP')).toHaveClass('price-tag--lg');
  });

  it('renders default props for Badge, Button, PriceTag, and Spinner', () => {
    render(
      <div>
        <Badge>Predeterminado</Badge>
        <Button>Botón predeterminado</Button>
        <PriceTag amountInCents={1500000} />
        <Spinner />
      </div>,
    );

    expect(screen.getByText('Predeterminado')).toHaveClass('badge--neutral');
    expect(screen.getByRole('button', { name: 'Botón predeterminado' })).toHaveClass(
      'btn--primary',
    );
    expect(screen.getByText('$15.000 COP')).toHaveClass('price-tag--md');
    expect(screen.getByRole('status', { name: 'Cargando' })).toHaveClass('spinner--md');
  });
});
