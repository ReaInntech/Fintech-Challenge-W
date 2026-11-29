import { CardBrand } from '../../features/checkout/checkout.types';
import './CardBrandLogo.css';

export interface CardBrandLogoProps {
  readonly brand: CardBrand | null;
}

export function CardBrandLogo({ brand }: CardBrandLogoProps) {
  if (brand === 'VISA') {
    return (
      <span className="card-brand-logo card-brand-logo--visa" aria-label="Visa">
        <svg viewBox="0 0 48 30" className="card-brand-logo__svg" aria-hidden="true">
          <rect width="48" height="30" rx="5" fill="#1A1F71" />
          <text
            x="24"
            y="20"
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize="12"
            fontWeight="800"
            fontStyle="italic"
            fontFamily="sans-serif"
          >
            VISA
          </text>
        </svg>
      </span>
    );
  }

  if (brand === 'MASTERCARD') {
    return (
      <span className="card-brand-logo card-brand-logo--mastercard" aria-label="MasterCard">
        <svg viewBox="0 0 48 30" className="card-brand-logo__svg" aria-hidden="true">
          <rect width="48" height="30" rx="5" fill="#0F172A" />
          <circle cx="19" cy="15" r="8" fill="#EB001B" />
          <circle cx="29" cy="15" r="8" fill="#F79E1B" fillOpacity="0.9" />
        </svg>
      </span>
    );
  }

  return (
    <span className="card-brand-logo card-brand-logo--unknown" aria-label="Tarjeta">
      <svg viewBox="0 0 48 30" className="card-brand-logo__svg" aria-hidden="true">
        <rect width="48" height="30" rx="5" fill="#E2E8F0" />
        <rect x="6" y="8" width="36" height="5" rx="1" fill="#94A3B8" />
        <rect x="6" y="18" width="14" height="4" rx="1" fill="#CBD5E1" />
      </svg>
    </span>
  );
}
