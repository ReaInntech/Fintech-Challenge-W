import type { Meta, StoryObj } from '@storybook/react';
import { Badge } from './Badge';

const meta: Meta<typeof Badge> = {
  title: 'Atoms/Badge',
  component: Badge,
  tags: ['autodocs'],
};

export default meta;
type Story = StoryObj<typeof Badge>;

export const InStock: Story = {
  args: {
    tone: 'success',
    children: '8 unidades disponibles',
  },
};

export const LowStock: Story = {
  args: {
    tone: 'warning',
    children: 'Solo quedan 2 unidades',
  },
};

export const OutOfStock: Story = {
  args: {
    tone: 'danger',
    children: 'Agotado',
  },
};
