import type { Meta, StoryObj } from '@storybook/react';
import { CardBrandLogo } from './CardBrandLogo';

const meta: Meta<typeof CardBrandLogo> = {
  title: 'Atoms/CardBrandLogo',
  component: CardBrandLogo,
  tags: ['autodocs'],
};

export default meta;
type Story = StoryObj<typeof CardBrandLogo>;

export const Visa: Story = { args: { brand: 'VISA' } };
export const MasterCard: Story = { args: { brand: 'MASTERCARD' } };
export const Unknown: Story = { args: { brand: null } };
