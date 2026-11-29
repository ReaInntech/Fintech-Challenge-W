import { ReactNode } from 'react';
import { CheckoutStep } from '../../features/checkout/checkout.types';
import { StepIndicator } from '../molecules';
import './StorefrontTemplate.css';

export interface StorefrontTemplateProps {
  readonly currentStep: CheckoutStep;
  readonly children: ReactNode;
}

export function StorefrontTemplate({ currentStep, children }: StorefrontTemplateProps) {
  return (
    <div className="storefront-layout">
      <header className="storefront-layout__header">
        <div className="storefront-layout__header-inner">
          <div className="storefront-layout__brand">
            <span className="storefront-layout__logo" aria-hidden="true">
              NG
            </span>
            <div className="storefront-layout__brand-copy">
              <h1 className="storefront-layout__brand-title">NovaGear Store</h1>
              <p className="storefront-layout__brand-subtitle">Catálogo Tecnológico · Colombia</p>
            </div>
          </div>

          <div className="storefront-layout__steps">
            <StepIndicator currentStep={currentStep} />
          </div>
        </div>
      </header>

      <main className="storefront-layout__main">
        <div className="storefront-layout__container">{children}</div>
      </main>

      <footer className="storefront-layout__footer">
        <div className="storefront-layout__container">
          <p className="storefront-layout__footer-text">
            NovaGear Store · Pago Seguro con Tarjeta de Crédito (Modo Sandbox)
          </p>
        </div>
      </footer>
    </div>
  );
}
