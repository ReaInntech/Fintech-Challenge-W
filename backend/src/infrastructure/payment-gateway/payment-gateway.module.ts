import { Module } from '@nestjs/common';
import { PAYMENT_GATEWAY_PORT } from '../../application/ports/outbound';
import { PaymentGatewayHttpAdapter } from './payment-gateway-http.adapter';

@Module({
  providers: [
    PaymentGatewayHttpAdapter,
    {
      provide: PAYMENT_GATEWAY_PORT,
      useExisting: PaymentGatewayHttpAdapter,
    },
  ],
  exports: [PAYMENT_GATEWAY_PORT, PaymentGatewayHttpAdapter],
})
export class PaymentGatewayModule {}
