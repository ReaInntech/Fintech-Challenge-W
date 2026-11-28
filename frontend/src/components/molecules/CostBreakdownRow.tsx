import { PriceTag } from '../atoms';
import './CostBreakdownRow.css';

export interface CostBreakdownRowProps {
  readonly label: string;
  readonly amountInCents: number;
  readonly isTotal?: boolean;
  readonly subtitle?: string;
}

export function CostBreakdownRow({
  label,
  amountInCents,
  isTotal = false,
  subtitle,
}: CostBreakdownRowProps) {
  return (
    <div className={`cost-row ${isTotal ? 'cost-row--total' : ''}`}>
      <div className="cost-row__info">
        <span className="cost-row__label">{label}</span>
        {subtitle && <span className="cost-row__subtitle">{subtitle}</span>}
      </div>
      <PriceTag amountInCents={amountInCents} size={isTotal ? 'lg' : 'sm'} />
    </div>
  );
}
