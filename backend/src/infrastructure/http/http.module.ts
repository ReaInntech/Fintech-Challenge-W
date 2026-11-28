import { Module } from '@nestjs/common';
import { PaymentGatewayModule } from '../payment-gateway';
import { PersistenceModule } from '../persistence/prisma';
import { CustomersController } from './controllers/customers.controller';
import { DeliveriesController } from './controllers/deliveries.controller';
import { HealthController } from './controllers/health.controller';
import { ProductsController } from './controllers/products.controller';
import { TransactionsController } from './controllers/transactions.controller';
import { WebhooksController } from './controllers/webhooks.controller';
import { USE_CASE_PROVIDERS } from './use-cases.providers';

@Module({
  imports: [PersistenceModule, PaymentGatewayModule],
  controllers: [
    HealthController,
    ProductsController,
    CustomersController,
    TransactionsController,
    DeliveriesController,
    WebhooksController,
  ],
  providers: [...USE_CASE_PROVIDERS],
})
export class HttpModule {}
