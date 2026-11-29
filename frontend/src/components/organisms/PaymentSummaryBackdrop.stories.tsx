import type { Meta, StoryObj } from '@storybook/react';
import { ProductItem } from '../../features/products/products.types';
import { PaymentSummaryBackdrop } from './PaymentSummaryBackdrop';

const PRODUCT: ProductItem = {
  id: '11111111-1111-4111-8111-111111111111',
  sku: 'TECH-KB-001',
  name: 'Apex Mechanical Keyboard',
  description: 'Compact 75% hot-swappable aluminum mechanical keyboard.',
  priceInCents: 38900000,
  imageUrl: '/images/products/tech-kb-001.svg',
  stock: 10,
};

const meta: Meta<typeof PaymentSummaryBackdrop> = {
  title: 'Organisms/PaymentSummaryBackdrop',
  component: PaymentSummaryBackdrop,
  args: {
    product: PRODUCT,
    quantity: 2,
    fees: {
      baseFeeInCents: 300000,
      deliveryFeeInCents: 1200000,
      currency: 'COP',
    },
    customerDelivery: {
      fullName: 'Laura Gomez',
      email: 'laura@example.com',
      phone: '+573001234567',
      address: 'Calle 100 # 15-20 Apto 402',
      city: 'Bogota',
      region: 'Cundinamarca',
      postalCode: '110111',
    },
    cardSummary: {
      cardBrand: 'VISA',
      cardLastFour: '4242',
      installments: 3,
    },
    requiresCardReentry: false,
    isSubmitting: false,
    error: null,
    onEditDetails: () => undefined,
    onCancel: () => undefined,
    onConfirmPay: () => undefined,
  },
};

export default meta;
type Story = StoryObj<typeof PaymentSummaryBackdrop>;

export const ReadyToPay: Story = {};

export const RequiresCardReentryAfterRefresh: Story = {
  args: {
    requiresCardReentry: true,
  },
};

export const WithPaymentError: Story = {
  args: {
    error: 'La pasarela de pagos no pudo validar la tarjeta. Verifica el CVC e intenta de nuevo.',
  },
};
