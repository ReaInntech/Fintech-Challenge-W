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
    label: 'Email address',
    required: true,
    helperText: 'Receipt and delivery updates will be sent here.',
    children: <Input id="email" type="email" placeholder="laura@example.com" />,
  },
};

export const WithError: Story = {
  args: {
    htmlFor: 'email-err',
    label: 'Email address',
    required: true,
    error: 'Enter a valid email address',
    children: <Input id="email-err" type="email" defaultValue="bad-email" hasError />,
  },
};
