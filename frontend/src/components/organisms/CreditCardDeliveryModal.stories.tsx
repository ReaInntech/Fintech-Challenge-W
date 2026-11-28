import type { Meta, StoryObj } from '@storybook/react';
import { EMPTY_CUSTOMER_DELIVERY } from '../../features/checkout/checkout.slice';
import { ProductItem } from '../../features/products/products.types';
import { CreditCardDeliveryModal } from './CreditCardDeliveryModal';

const PRODUCT: ProductItem = {
  id: '11111111-1111-4111-8111-111111111111',
  sku: 'TECH-KB-001',
  name: 'Apex Mechanical Keyboard',
  description: 'Compact 75% hot-swappable mechanical keyboard.',
  priceInCents: 38900000,
  imageUrl: '/images/products/tech-kb-001.svg',
  stock: 10,
};

const meta: Meta<typeof CreditCardDeliveryModal> = {
  title: 'Organisms/CreditCardDeliveryModal',
  component: CreditCardDeliveryModal,
  args: {
    product: PRODUCT,
    quantity: 2,
    initialDelivery: EMPTY_CUSTOMER_DELIVERY,
    acceptancePermalink: 'https://terms.example.invalid/payment-terms',
    personalDataAuthPermalink: 'https://terms.example.invalid/privacy',
    onClose: () => undefined,
    onSubmit: () => undefined,
  },
};

export default meta;
type Story = StoryObj<typeof CreditCardDeliveryModal>;

export const Default: Story = {};

export const RefreshedCardReentry: Story = {
  args: {
    requiresCardReentry: true,
    initialDelivery: {
      fullName: 'Laura Gomez',
      email: 'laura@example.com',
      phone: '+573001234567',
      address: 'Calle 100 # 15-20 Apto 402',
      city: 'Bogota',
      region: 'Cundinamarca',
      postalCode: '110111',
    },
  },
};
