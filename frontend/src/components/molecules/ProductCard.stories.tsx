import type { Meta, StoryObj } from '@storybook/react';
import { ProductCard } from './ProductCard';

const meta: Meta<typeof ProductCard> = {
  title: 'Molecules/ProductCard',
  component: ProductCard,
  tags: ['autodocs'],
};

export default meta;
type Story = StoryObj<typeof ProductCard>;

const sampleProduct = {
  id: '22222222-2222-4222-8222-222222222222',
  sku: 'TECH-KB-001',
  name: 'Mechanical Wireless Keyboard',
  description:
    'Compact 75% hot-swappable mechanical keyboard with tactile switches and dual Bluetooth/USB-C connectivity.',
  priceInCents: 28900000,
  imageUrl: '/images/products/tech-kb-001.svg',
  stock: 8,
};

export const InStock: Story = {
  args: {
    product: sampleProduct,
    onPayWithCreditCard: () => undefined,
  },
};

export const LowStock: Story = {
  args: {
    product: {
      ...sampleProduct,
      sku: 'TECH-DK-005',
      name: 'USB-C 8-in-1 Docking Hub',
      imageUrl: '/images/products/tech-dk-005.svg',
      priceInCents: 15900000,
      stock: 2,
    },
    onPayWithCreditCard: () => undefined,
  },
};

export const OutOfStock: Story = {
  args: {
    product: { ...sampleProduct, stock: 0 },
    onPayWithCreditCard: () => undefined,
  },
};
