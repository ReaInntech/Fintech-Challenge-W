import type { Meta, StoryObj } from '@storybook/react';
import { Button } from './Button';

const meta: Meta<typeof Button> = {
  title: 'Atoms/Button',
  component: Button,
  tags: ['autodocs'],
};

export default meta;
type Story = StoryObj<typeof Button>;

export const Primary: Story = {
  args: {
    children: 'Pay with credit card',
    variant: 'primary',
    fullWidth: true,
  },
};

export const Secondary: Story = {
  args: {
    children: 'Back to store',
    variant: 'secondary',
  },
};

export const Loading: Story = {
  args: {
    children: 'Processing payment...',
    variant: 'primary',
    loading: true,
    fullWidth: true,
  },
};

export const Disabled: Story = {
  args: {
    children: 'Out of stock',
    variant: 'primary',
    disabled: true,
    fullWidth: true,
  },
};
