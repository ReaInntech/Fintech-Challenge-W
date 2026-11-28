import { formatCopFromCents } from '../../utils/currency';
import './PriceTag.css';

export type PriceTagSize = 'sm' | 'md' | 'lg';

export interface PriceTagProps {
  readonly amountInCents: number;
  readonly size?: PriceTagSize;
}

export function PriceTag({ amountInCents, size = 'md' }: PriceTagProps) {
  return (
    <span className={`price-tag price-tag--${size}`}>{formatCopFromCents(amountInCents)}</span>
  );
}
