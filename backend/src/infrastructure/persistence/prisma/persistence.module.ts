import { Module } from '@nestjs/common';
import {
  CUSTOMER_REPOSITORY_PORT,
  DELIVERY_REPOSITORY_PORT,
  PRODUCT_REPOSITORY_PORT,
  SETTLEMENT_PORT,
  TRANSACTION_REPOSITORY_PORT,
} from '../../../application/ports/outbound';
import { PrismaCustomerRepository } from './prisma-customer.repository';
import { PrismaDeliveryRepository } from './prisma-delivery.repository';
import { PrismaProductRepository } from './prisma-product.repository';
import { PrismaSettlementAdapter } from './prisma-settlement.adapter';
import { PrismaTransactionRepository } from './prisma-transaction.repository';
import { PrismaService } from './prisma.service';

@Module({
  providers: [
    PrismaService,
    {
      provide: PRODUCT_REPOSITORY_PORT,
      useClass: PrismaProductRepository,
    },
    {
      provide: CUSTOMER_REPOSITORY_PORT,
      useClass: PrismaCustomerRepository,
    },
    {
      provide: TRANSACTION_REPOSITORY_PORT,
      useClass: PrismaTransactionRepository,
    },
    {
      provide: DELIVERY_REPOSITORY_PORT,
      useClass: PrismaDeliveryRepository,
    },
    {
      provide: SETTLEMENT_PORT,
      useClass: PrismaSettlementAdapter,
    },
  ],
  exports: [
    PrismaService,
    PRODUCT_REPOSITORY_PORT,
    CUSTOMER_REPOSITORY_PORT,
    TRANSACTION_REPOSITORY_PORT,
    DELIVERY_REPOSITORY_PORT,
    SETTLEMENT_PORT,
  ],
})
export class PersistenceModule {}
