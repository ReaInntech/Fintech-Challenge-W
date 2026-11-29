import type { Meta, StoryObj } from '@storybook/react';
import { ProductItem } from '../../features/products/products.types';
import { ProductGrid } from './ProductGrid';

const SAMPLE_PRODUCTS: ProductItem[] = [
  {
    id: '11111111-1111-4111-8111-111111111111',
    sku: 'TECH-KB-001',
    name: 'Apex Mechanical Keyboard',
    description: 'Compact 75% hot-swappable aluminum mechanical keyboard with tactile switches.',
    priceInCents: 38900000,
    imageUrl: '/images/products/tech-kb-001.svg',
    stock: 12,
  },
  {
    id: '22222222-2222-4222-8222-222222222222',
    sku: 'TECH-HP-002',
    name: 'Pulse ANC Wireless Headphones',
    description: 'Over-ear hybrid noise cancelling headphones with 40-hour battery.',
    priceInCents: 52900000,
    imageUrl: '/images/products/tech-hp-002.svg',
    stock: 2,
  },
  {
    id: '33333333-3333-4333-8333-333333333333',
    sku: 'TECH-MS-004',
    name: 'Aero Ergonomic Wireless Mouse',
    description: 'Sculpted dual-mode wireless mouse with silent clicks and magnetic scroll.',
    priceInCents: 18500000,
    imageUrl: '/images/products/tech-ms-004.svg',
    stock: 0,
  },
];

const meta: Meta<typeof ProductGrid> = {
  title: 'Organisms/ProductGrid',
  component: ProductGrid,
  args: {
    onRetry: () => undefined,
    onPayWithCreditCard: () => undefined,
  },
};

export default meta;
type Story = StoryObj<typeof ProductGrid>;

export const Populated: Story = {
  args: {
    products: SAMPLE_PRODUCTS,
    status: 'succeeded',
    error: null,
  },
};

export const Loading: Story = {
  args: {
    products: [],
    status: 'loading',
    error: null,
  },
};

export const ErrorState: Story = {
  args: {
    products: [],
    status: 'failed',
    error: 'No fue posible conectar con el servidor de pagos.',
  },
};
