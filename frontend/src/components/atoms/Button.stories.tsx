import type { Meta, StoryObj } from '@storybook/react';
import { Button } from './Button';

const meta: Meta<typeof Button> = {
  title: 'Atoms/Button',
  component: Button,
  tags: ['autodocs'],
};

export default meta;
type Story = StoryObj<typeof Button>;

export const Primary: Story = {
  args: {
    children: 'Pagar con tarjeta de crédito',
    variant: 'primary',
    fullWidth: true,
  },
};

export const Secondary: Story = {
  args: {
    children: 'Volver a la tienda',
    variant: 'secondary',
  },
};

export const Loading: Story = {
  args: {
    children: 'Procesando pago...',
    variant: 'primary',
    loading: true,
    fullWidth: true,
  },
};

export const Disabled: Story = {
  args: {
    children: 'Agotado',
    variant: 'primary',
    disabled: true,
    fullWidth: true,
  },
};
