import type { Meta, StoryObj } from '@storybook/react';
import { Input } from '../atoms';
import { FormField } from './FormField';

const meta: Meta<typeof FormField> = {
  title: 'Molecules/FormField',
  component: FormField,
  tags: ['autodocs'],
};

export default meta;
type Story = StoryObj<typeof FormField>;

export const Default: Story = {
  args: {
    htmlFor: 'email',
    label: 'Correo electrónico',
    required: true,
    helperText: 'Enviaremos el comprobante y actualizaciones de tu envío a este correo.',
    children: <Input id="email" type="email" placeholder="Ingresa tu correo electrónico" />,
  },
};

export const WithError: Story = {
  args: {
    htmlFor: 'email-err',
    label: 'Correo electrónico',
    required: true,
    error: 'Ingresa un correo electrónico válido',
    children: (
      <Input id="email-err" type="email" placeholder="Ingresa tu correo electrónico" hasError />
    ),
  },
};
