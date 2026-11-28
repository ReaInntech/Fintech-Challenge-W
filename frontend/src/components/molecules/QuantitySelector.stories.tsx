import type { Meta, StoryObj } from '@storybook/react';
import { useState } from 'react';
import { QuantitySelector } from './QuantitySelector';

const meta: Meta<typeof QuantitySelector> = {
  title: 'Molecules/QuantitySelector',
  component: QuantitySelector,
  tags: ['autodocs'],
};

export default meta;
type Story = StoryObj<typeof QuantitySelector>;

function InteractiveQuantityDemo() {
  const [qty, setQty] = useState(1);
  return <QuantitySelector value={qty} max={5} onChange={setQty} />;
}

export const Interactive: Story = {
  render: () => <InteractiveQuantityDemo />,
};

export const OutOfStock: Story = {
  args: {
    value: 0,
    max: 0,
    disabled: true,
    onChange: () => undefined,
  },
};
