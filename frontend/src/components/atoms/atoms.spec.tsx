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
        Processing
      </Button>,
    );
    expect(screen.getByRole('button')).toBeDisabled();
    expect(screen.getByRole('status', { name: 'Loading' })).toBeInTheDocument();
  });

  it('renders Input error state and end adornment', () => {
    render(
      <Input aria-label="Card number" hasError endAdornment={<CardBrandLogo brand="VISA" />} />,
    );
    const input = screen.getByLabelText('Card number');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveClass('text-input__control--error', 'text-input__control--with-adornment');
    expect(screen.getByLabelText('Visa')).toBeInTheDocument();
  });

  it('renders Badge, Spinner, CardBrandLogo brands, and formatted PriceTag', () => {
    render(
      <div>
        <Badge tone="warning">Only 2 left</Badge>
        <Spinner size="lg" label="Waiting" />
        <CardBrandLogo brand="MASTERCARD" />
        <CardBrandLogo brand={null} />
        <PriceTag amountInCents={28900000} size="lg" />
      </div>,
    );

    expect(screen.getByText('Only 2 left')).toHaveClass('badge', 'badge--warning');
    expect(screen.getByRole('status', { name: 'Waiting' })).toHaveClass('spinner--lg');
    expect(screen.getByLabelText('MasterCard')).toBeInTheDocument();
    expect(screen.getByLabelText('Card')).toBeInTheDocument();
    expect(screen.getByText('$289.000 COP')).toHaveClass('price-tag--lg');
  });

  it('renders default props for Badge, Button, PriceTag, and Spinner', () => {
    render(
      <div>
        <Badge>Default</Badge>
        <Button>Default button</Button>
        <PriceTag amountInCents={1500000} />
        <Spinner />
      </div>,
    );

    expect(screen.getByText('Default')).toHaveClass('badge--neutral');
    expect(screen.getByRole('button', { name: 'Default button' })).toHaveClass('btn--primary');
    expect(screen.getByText('$15.000 COP')).toHaveClass('price-tag--md');
    expect(screen.getByRole('status', { name: 'Loading' })).toHaveClass('spinner--md');
  });
});
