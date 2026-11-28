import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AppConfigModule } from './infrastructure/config';
import { HttpModule } from './infrastructure/http';
import { PaymentGatewayModule } from './infrastructure/payment-gateway';
import { PersistenceModule } from './infrastructure/persistence/prisma';

@Module({
  imports: [
    AppConfigModule,
    ThrottlerModule.forRoot([
      {
        ttl: 60000,
        limit: 60,
      },
    ]),
    PersistenceModule,
    PaymentGatewayModule,
    HttpModule,
  ],
  providers: [
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
  ],
})
export class AppModule {}
