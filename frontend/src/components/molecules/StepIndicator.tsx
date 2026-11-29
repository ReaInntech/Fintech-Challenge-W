import { CheckoutStep } from '../../features/checkout/checkout.types';
import './StepIndicator.css';

interface StepMeta {
  readonly index: number;
  readonly label: string;
}

const STEPS: readonly StepMeta[] = [
  { index: 1, label: 'Producto' },
  { index: 2, label: 'Tarjeta' },
  { index: 3, label: 'Resumen' },
  { index: 4, label: 'Pagando' },
  { index: 5, label: 'Listo' },
];

function stepToIndex(step: CheckoutStep): number {
  switch (step) {
    case 'PRODUCT_CATALOG':
      return 1;
    case 'PAYMENT_MODAL':
      return 2;
    case 'PAYMENT_SUMMARY':
      return 3;
    case 'PROCESSING':
      return 4;
    case 'FINAL_STATUS':
      return 5;
  }
}

export interface StepIndicatorProps {
  readonly currentStep: CheckoutStep;
}

export function StepIndicator({ currentStep }: StepIndicatorProps) {
  const activeIndex = stepToIndex(currentStep);

  return (
    <nav className="step-indicator" aria-label="Progreso de compra">
      <ol className="step-indicator__list">
        {STEPS.map((item) => {
          const isCompleted = item.index < activeIndex;
          const isActive = item.index === activeIndex;
          const modifier = isActive
            ? 'step-indicator__item--active'
            : isCompleted
              ? 'step-indicator__item--completed'
              : '';

          return (
            <li
              key={item.index}
              className={`step-indicator__item ${modifier}`}
              aria-current={isActive ? 'step' : undefined}
            >
              <span className="step-indicator__dot">{isCompleted ? '✓' : item.index}</span>
              <span className="step-indicator__label">{item.label}</span>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
