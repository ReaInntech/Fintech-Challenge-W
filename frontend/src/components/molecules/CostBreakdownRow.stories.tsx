import type { Meta, StoryObj } from '@storybook/react';
import { CostBreakdownRow } from './CostBreakdownRow';

const meta: Meta<typeof CostBreakdownRow> = {
  title: 'Molecules/CostBreakdownRow',
  component: CostBreakdownRow,
  tags: ['autodocs'],
};

export default meta;
type Story = StoryObj<typeof CostBreakdownRow>;

export const LineItem: Story = {
  args: {
    label: 'Valor del producto',
    subtitle: '2 × $159.000 COP',
    amountInCents: 31800000,
  },
};

export const TotalRow: Story = {
  args: {
    label: 'Total a pagar',
    amountInCents: 33300000,
    isTotal: true,
  },
};
