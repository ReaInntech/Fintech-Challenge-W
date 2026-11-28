import type { Meta, StoryObj } from '@storybook/react';
import { PriceTag } from './PriceTag';

const meta: Meta<typeof PriceTag> = {
  title: 'Atoms/PriceTag',
  component: PriceTag,
  tags: ['autodocs'],
};

export default meta;
type Story = StoryObj<typeof PriceTag>;

export const Default: Story = {
  args: { amountInCents: 28900000, size: 'md' },
};

export const LargeTotal: Story = {
  args: { amountInCents: 30400000, size: 'lg' },
};
