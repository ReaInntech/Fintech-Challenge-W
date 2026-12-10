import { DomainError } from '../../domain/errors';
import { map, Result } from '../../shared/rop';
import { CheckoutConfigPort, PaymentGatewayPort } from '../ports/outbound';

export interface CheckoutConfigOutput {
  readonly currency: 'COP';
  readonly baseFeeInCents: number;
  readonly deliveryFeeInCents: number;
  readonly vatRatePercent: number;
  readonly acceptanceToken: string;
  readonly acceptancePermalink: string;
  readonly personalDataAuthToken: string | null;
  readonly personalDataAuthPermalink: string | null;
}

export class GetCheckoutConfigUseCase {
  public constructor(
    private readonly paymentGateway: PaymentGatewayPort,
    private readonly checkoutConfig: CheckoutConfigPort,
  ) {}

  public async execute(): Promise<Result<CheckoutConfigOutput, DomainError>> {
    const acceptanceResult = await this.paymentGateway.getMerchantAcceptance();
    return map(acceptanceResult, (acceptance) => ({
      currency: this.checkoutConfig.currency,
      baseFeeInCents: this.checkoutConfig.baseFeeInCents,
      deliveryFeeInCents: this.checkoutConfig.deliveryFeeInCents,
      vatRatePercent: this.checkoutConfig.vatRatePercent,
      acceptanceToken: acceptance.acceptanceToken,
      acceptancePermalink: acceptance.acceptancePermalink,
      personalDataAuthToken: acceptance.personalDataAuthToken,
      personalDataAuthPermalink: acceptance.personalDataAuthPermalink,
    }));
  }
}
