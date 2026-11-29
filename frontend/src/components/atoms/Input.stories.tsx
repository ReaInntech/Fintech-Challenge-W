import type { Meta, StoryObj } from '@storybook/react';
import { CardBrandLogo } from './CardBrandLogo';
import { Input } from './Input';

const meta: Meta<typeof Input> = {
  title: 'Atoms/Input',
  component: Input,
  tags: ['autodocs'],
};

export default meta;
type Story = StoryObj<typeof Input>;

export const Default: Story = {
  args: {
    placeholder: 'Ingresa el nombre tal como aparece en la tarjeta',
  },
};

export const WithVisaLogo: Story = {
  args: {
    defaultValue: '4242 4242 4242 4242',
    endAdornment: <CardBrandLogo brand="VISA" />,
  },
};

export const ErrorState: Story = {
  args: {
    defaultValue: '1234',
    hasError: true,
  },
};
