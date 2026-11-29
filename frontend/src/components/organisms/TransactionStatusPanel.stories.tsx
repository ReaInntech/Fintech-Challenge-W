import type { Meta, StoryObj } from '@storybook/react';
import { TransactionStatusPanel } from './TransactionStatusPanel';

const meta: Meta<typeof TransactionStatusPanel> = {
  title: 'Organisms/TransactionStatusPanel',
  component: TransactionStatusPanel,
  args: {
    onBackToStore: () => undefined,
  },
};

export default meta;
type Story = StoryObj<typeof TransactionStatusPanel>;

export const Processing: Story = {
  args: {
    isProcessing: true,
    activeTransactionReference: 'ORD-2026-9901',
    transaction: null,
    delivery: null,
  },
};

export const Approved: Story = {
  args: {
    isProcessing: false,
    activeTransactionReference: 'ORD-2026-9901',
    transaction: {
      id: 'tx-1',
      reference: 'ORD-2026-9901',
      productId: 'prod-1',
      customerId: 'cust-1',
      quantity: 2,
      productAmountInCents: 77800000,
      baseFeeInCents: 300000,
      deliveryFeeInCents: 1200000,
      totalAmountInCents: 79300000,
      currency: 'COP',
      status: 'APPROVED',
      gatewayTransactionId: '15113-1735000000-12345',
      gatewayStatusMessage: null,
      cardBrand: 'VISA',
      cardLastFour: '4242',
      installments: 1,
    },
    delivery: {
      id: 'del-1',
      transactionId: 'tx-1',
      trackingCode: 'TRK-BOG-90812',
      status: 'ASSIGNED',
      address: 'Calle 100 # 15-20 Apto 402',
      city: 'Bogota',
      region: 'Cundinamarca',
      postalCode: '110111',
    },
  },
};

export const Declined: Story = {
  args: {
    isProcessing: false,
    activeTransactionReference: 'ORD-2026-9902',
    transaction: {
      id: 'tx-2',
      reference: 'ORD-2026-9902',
      productId: 'prod-1',
      customerId: 'cust-1',
      quantity: 1,
      productAmountInCents: 38900000,
      baseFeeInCents: 300000,
      deliveryFeeInCents: 1200000,
      totalAmountInCents: 40400000,
      currency: 'COP',
      status: 'DECLINED',
      gatewayTransactionId: '15113-1735000000-99999',
      gatewayStatusMessage: 'Fondos insuficientes en la tarjeta.',
      cardBrand: 'MASTERCARD',
      cardLastFour: '5100',
      installments: 3,
    },
    delivery: null,
  },
};
