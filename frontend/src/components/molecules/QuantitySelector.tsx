import './QuantitySelector.css';

export interface QuantitySelectorProps {
  readonly value: number;
  readonly max: number;
  readonly onChange: (nextQuantity: number) => void;
  readonly disabled?: boolean;
}

export function QuantitySelector({
  value,
  max,
  onChange,
  disabled = false,
}: QuantitySelectorProps) {
  const isDisabled = disabled || max <= 0;
  const canDecrement = !isDisabled && value > 1;
  const canIncrement = !isDisabled && value < max;

  return (
    <div className="quantity-selector" role="group" aria-label="Cantidad del producto">
      <button
        type="button"
        className="quantity-selector__button"
        onClick={() => onChange(Math.max(1, value - 1))}
        disabled={!canDecrement}
        aria-label="Disminuir cantidad"
      >
        −
      </button>
      <span className="quantity-selector__value" aria-live="polite">
        {isDisabled ? 0 : value}
      </span>
      <button
        type="button"
        className="quantity-selector__button"
        onClick={() => onChange(Math.min(max, value + 1))}
        disabled={!canIncrement}
        aria-label="Aumentar cantidad"
      >
        +
      </button>
    </div>
  );
}
