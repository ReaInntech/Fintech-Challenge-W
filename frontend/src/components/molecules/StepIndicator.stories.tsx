import type { Meta, StoryObj } from '@storybook/react';
import { StepIndicator } from './StepIndicator';

const meta: Meta<typeof StepIndicator> = {
  title: 'Molecules/StepIndicator',
  component: StepIndicator,
  tags: ['autodocs'],
};

export default meta;
type Story = StoryObj<typeof StepIndicator>;

export const CatalogStep: Story = { args: { currentStep: 'PRODUCT_CATALOG' } };
export const CardModalStep: Story = { args: { currentStep: 'PAYMENT_MODAL' } };
export const SummaryStep: Story = { args: { currentStep: 'PAYMENT_SUMMARY' } };
export const ProcessingStep: Story = { args: { currentStep: 'PROCESSING' } };
export const FinalStatusStep: Story = { args: { currentStep: 'FINAL_STATUS' } };
