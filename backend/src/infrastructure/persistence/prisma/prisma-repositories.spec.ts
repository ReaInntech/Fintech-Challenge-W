import {
  InvalidStateTransitionError,
  NotFoundError,
  PersistenceError,
  ValidationError,
} from '../../../domain/errors';
import { DeliveryAddress, MoneyCents } from '../../../domain/value-objects';
import { PrismaCustomerRepository } from './prisma-customer.repository';
import { PrismaDeliveryRepository } from './prisma-delivery.repository';
import { PrismaProductRepository } from './prisma-product.repository';
import { PrismaTransactionRepository } from './prisma-transaction.repository';
import { toDomainDelivery, toDomainProduct, toDomainTransaction } from './prisma.mappers';
import { PrismaService } from './prisma.service';

const NOW = new Date('2026-11-28T16:00:00Z');

const PRODUCT_ROW = {
  id: '22222222-2222-2222-2222-222222222222',
  sku: 'TECH-KB-001',
  name: 'Keyboard',
  description: 'Mechanical keyboard',
  priceInCents: 28900000n,
  imageUrl: '/images/products/tech-kb-001.svg',
  stock: 8,
  createdAt: NOW,
  updatedAt: NOW,
};

const CUSTOMER_ROW = {
  id: '33333333-3333-3333-3333-333333333333',
  fullName: 'Laura Gomez',
  email: 'laura@example.com',
  phone: '+573001234567',
  createdAt: NOW,
  updatedAt: NOW,
};

const TX_ROW = {
  id: '11111111-1111-1111-1111-111111111111',
  reference: 'TXN-20261128-ABCDEF12',
  productId: PRODUCT_ROW.id,
  customerId: CUSTOMER_ROW.id,
  quantity: 1,
  productAmountInCents: 28900000n,
  vatAmountInCents: 0n,
  baseFeeInCents: 300000n,
  deliveryFeeInCents: 1200000n,
  totalAmountInCents: 30400000n,
  currency: 'COP',
  status: 'PENDING' as const,
  gatewayTransactionId: null as string | null,
  gatewayStatusMessage: null as string | null,
  cardBrand: null as 'VISA' | 'MASTERCARD' | null,
  cardLastFour: null as string | null,
  installments: 1,
  shippingAddress: 'Calle 100 # 15-20',
  shippingCity: 'Bogota',
  shippingRegion: 'Cundinamarca',
  shippingPostalCode: '110111',
  createdAt: NOW,
  updatedAt: NOW,
};

const DELIVERY_ROW = {
  id: '44444444-4444-4444-4444-444444444444',
  transactionId: TX_ROW.id,
  customerId: CUSTOMER_ROW.id,
  productId: PRODUCT_ROW.id,
  quantity: 1,
  address: 'Calle 100 # 15-20',
  city: 'Bogota',
  region: 'Cundinamarca',
  postalCode: '110111',
  status: 'ASSIGNED' as const,
  trackingCode: 'DLV-20261128-99887766',
  createdAt: NOW,
  updatedAt: NOW,
};

describe('Prisma Repositories & Mappers', () => {
  it('PrismaProductRepository handles findAll, findById, null, and DB errors', async () => {
    const prisma = {
      product: {
        findMany: jest
          .fn()
          .mockResolvedValueOnce([PRODUCT_ROW])
          .mockRejectedValueOnce(new Error('db fail')),
        findUnique: jest
          .fn()
          .mockResolvedValueOnce(PRODUCT_ROW)
          .mockResolvedValueOnce(null)
          .mockRejectedValueOnce(new Error('db fail')),
      },
    } as unknown as PrismaService;

    const repo = new PrismaProductRepository(prisma);
    const list = await repo.findAll();
    expect(list.ok && list.value.length === 1).toBe(true);
    expect((await repo.findAll()).ok).toBe(false);

    const found = await repo.findById(PRODUCT_ROW.id);
    expect(found.ok && found.value?.sku === 'TECH-KB-001').toBe(true);
    const missing = await repo.findById('missing');
    expect(missing.ok && missing.value === null).toBe(true);
    const errRes = await repo.findById('boom');
    expect(!errRes.ok && errRes.error instanceof PersistenceError).toBe(true);
  });

  it('PrismaCustomerRepository handles findAll, findById, upsertByEmail, and errors', async () => {
    const prisma = {
      customer: {
        findMany: jest
          .fn()
          .mockResolvedValueOnce([CUSTOMER_ROW])
          .mockResolvedValueOnce([CUSTOMER_ROW])
          .mockRejectedValueOnce(new Error('db fail')),
        findUnique: jest
          .fn()
          .mockResolvedValueOnce(CUSTOMER_ROW)
          .mockResolvedValueOnce(null)
          .mockRejectedValueOnce(new Error('db fail')),
        upsert: jest
          .fn()
          .mockResolvedValueOnce(CUSTOMER_ROW)
          .mockRejectedValueOnce(new Error('db fail')),
      },
    } as unknown as PrismaService;

    const repo = new PrismaCustomerRepository(prisma);
    expect((await repo.findAll()).ok).toBe(true);
    expect((await repo.findAll(' LAURA@example.com ')).ok).toBe(true);
    expect((await repo.findAll()).ok).toBe(false);

    expect((await repo.findById(CUSTOMER_ROW.id)).ok).toBe(true);
    const missing = await repo.findById('missing');
    expect(missing.ok && missing.value === null).toBe(true);
    expect((await repo.findById('boom')).ok).toBe(false);

    const upserted = await repo.upsertByEmail({
      fullName: ' Laura Gomez ',
      email: ' LAURA@example.com ',
      phone: ' +573001234567 ',
    });
    expect(upserted.ok && upserted.value.email === 'laura@example.com').toBe(true);
    expect(
      (
        await repo.upsertByEmail({
          fullName: 'Laura Gomez',
          email: 'laura@example.com',
          phone: '+573001234567',
        })
      ).ok,
    ).toBe(false);
  });

  it('PrismaTransactionRepository handles CRUD, lookup queries, attach, and guarded status update', async () => {
    const prisma = {
      transaction: {
        create: jest.fn().mockResolvedValueOnce(TX_ROW).mockRejectedValueOnce(new Error('db')),
        findUnique: jest
          .fn()
          .mockResolvedValueOnce(TX_ROW)
          .mockResolvedValueOnce(null)
          .mockRejectedValueOnce(new Error('db'))
          .mockResolvedValueOnce(TX_ROW)
          .mockResolvedValueOnce(null)
          .mockRejectedValueOnce(new Error('db'))
          .mockResolvedValueOnce(TX_ROW)
          .mockResolvedValueOnce(null)
          .mockRejectedValueOnce(new Error('db'))
          // For updateStatus checks:
          .mockResolvedValueOnce({ ...TX_ROW, status: 'DECLINED' as const })
          .mockResolvedValueOnce(null)
          .mockResolvedValueOnce({ ...TX_ROW, status: 'APPROVED' as const }),
        findMany: jest.fn().mockResolvedValueOnce([TX_ROW]).mockRejectedValueOnce(new Error('db')),
        update: jest
          .fn()
          .mockResolvedValueOnce({ ...TX_ROW, gatewayTransactionId: 'gw-1' })
          .mockRejectedValueOnce(new Error('db')),
        updateMany: jest
          .fn()
          .mockResolvedValueOnce({ count: 1 })
          .mockResolvedValueOnce({ count: 0 })
          .mockResolvedValueOnce({ count: 0 })
          .mockRejectedValueOnce(new Error('db')),
      },
    } as unknown as PrismaService;

    const repo = new PrismaTransactionRepository(prisma);
    const pAmt = MoneyCents.create(28900000);
    const bFee = MoneyCents.create(300000);
    const dFee = MoneyCents.create(1200000);
    const tot = MoneyCents.create(30400000);
    const addr = DeliveryAddress.create({
      address: 'Calle 100 # 15-20',
      city: 'Bogota',
      region: 'Cundinamarca',
      postalCode: '110111',
    });
    if (!pAmt.ok || !bFee.ok || !dFee.ok || !tot.ok || !addr.ok) {
      throw new Error('fixture');
    }

    const createInput = {
      reference: TX_ROW.reference,
      productId: TX_ROW.productId,
      customerId: TX_ROW.customerId,
      quantity: 1,
      productAmountInCents: pAmt.value,
      baseFeeInCents: bFee.value,
      deliveryFeeInCents: dFee.value,
      totalAmountInCents: tot.value,
      currency: 'COP' as const,
      shippingAddress: addr.value,
    };
    expect((await repo.create(createInput)).ok).toBe(true);
    expect((await repo.create(createInput)).ok).toBe(false);

    expect((await repo.findById(TX_ROW.id)).ok).toBe(true);
    expect((await repo.findById('missing')).ok).toBe(true);
    expect((await repo.findById('boom')).ok).toBe(false);

    expect((await repo.findByReference(TX_ROW.reference)).ok).toBe(true);
    expect((await repo.findByReference('missing')).ok).toBe(true);
    expect((await repo.findByReference('boom')).ok).toBe(false);

    expect((await repo.findByGatewayTransactionId('gw-1')).ok).toBe(true);
    expect((await repo.findByGatewayTransactionId('missing')).ok).toBe(true);
    expect((await repo.findByGatewayTransactionId('boom')).ok).toBe(false);

    expect((await repo.findByCustomerId(CUSTOMER_ROW.id)).ok).toBe(true);
    expect((await repo.findByCustomerId(CUSTOMER_ROW.id)).ok).toBe(false);

    expect(
      (
        await repo.attachGatewayTransaction({
          transactionId: TX_ROW.id,
          gatewayTransactionId: 'gw-1',
          gatewayStatusMessage: 'Pending',
          cardBrand: 'VISA',
          cardLastFour: '4242',
          installments: 1,
        })
      ).ok,
    ).toBe(true);
    expect(
      (
        await repo.attachGatewayTransaction({
          transactionId: TX_ROW.id,
          gatewayTransactionId: 'gw-1',
        })
      ).ok,
    ).toBe(false);

    expect(
      (
        await repo.updateStatus({
          transactionId: TX_ROW.id,
          status: 'DECLINED',
          gatewayTransactionId: 'gw-1',
          gatewayStatusMessage: 'Declined',
          cardBrand: 'VISA',
          cardLastFour: '4242',
          installments: 1,
        })
      ).ok,
    ).toBe(true);

    const notFoundUpdate = await repo.updateStatus({ transactionId: 'missing', status: 'ERROR' });
    expect(!notFoundUpdate.ok && notFoundUpdate.error instanceof NotFoundError).toBe(true);

    const invalidTransition = await repo.updateStatus({
      transactionId: TX_ROW.id,
      status: 'DECLINED',
    });
    expect(
      !invalidTransition.ok && invalidTransition.error instanceof InvalidStateTransitionError,
    ).toBe(true);

    expect((await repo.updateStatus({ transactionId: TX_ROW.id, status: 'ERROR' })).ok).toBe(false);
  });

  it('PrismaDeliveryRepository handles findAll, findById, findByTransactionId, and errors', async () => {
    const prisma = {
      delivery: {
        findMany: jest
          .fn()
          .mockResolvedValueOnce([DELIVERY_ROW])
          .mockRejectedValueOnce(new Error('db')),
        findUnique: jest
          .fn()
          .mockResolvedValueOnce(DELIVERY_ROW)
          .mockResolvedValueOnce(null)
          .mockRejectedValueOnce(new Error('db'))
          .mockResolvedValueOnce(DELIVERY_ROW)
          .mockResolvedValueOnce(null)
          .mockRejectedValueOnce(new Error('db')),
      },
    } as unknown as PrismaService;

    const repo = new PrismaDeliveryRepository(prisma);
    expect((await repo.findAll({ customerId: CUSTOMER_ROW.id, transactionId: TX_ROW.id })).ok).toBe(
      true,
    );
    expect((await repo.findAll()).ok).toBe(false);

    expect((await repo.findById(DELIVERY_ROW.id)).ok).toBe(true);
    expect((await repo.findById('missing')).ok).toBe(true);
    expect((await repo.findById('boom')).ok).toBe(false);

    expect((await repo.findByTransactionId(TX_ROW.id)).ok).toBe(true);
    expect((await repo.findByTransactionId('missing')).ok).toBe(true);
    expect((await repo.findByTransactionId('boom')).ok).toBe(false);
  });

  it('PrismaService lifecycle hooks and checkHealth work for healthy and degraded DB', async () => {
    const service = new PrismaService();
    const connectSpy = jest.spyOn(service, '$connect').mockResolvedValue(undefined);
    const disconnectSpy = jest.spyOn(service, '$disconnect').mockResolvedValue(undefined);
    const querySpy = jest
      .spyOn(service, '$queryRaw')
      .mockResolvedValueOnce([{ '?column?': 1 }])
      .mockRejectedValueOnce(new Error('down'));

    await service.onModuleInit();
    await service.onModuleDestroy();
    expect(connectSpy).toHaveBeenCalledTimes(1);
    expect(disconnectSpy).toHaveBeenCalledTimes(1);

    await expect(service.checkHealth()).resolves.toBe(true);
    await expect(service.checkHealth()).resolves.toBe(false);
    expect(querySpy).toHaveBeenCalledTimes(2);
  });

  it('prisma mappers reject corrupted DB values cleanly via ValidationError', () => {
    const badPrice = toDomainProduct({ ...PRODUCT_ROW, priceInCents: -10n });
    expect(!badPrice.ok && badPrice.error instanceof ValidationError).toBe(true);

    const badCurrency = toDomainTransaction({ ...TX_ROW, currency: 'USD' });
    expect(!badCurrency.ok && badCurrency.error instanceof ValidationError).toBe(true);

    const badTxStatus = toDomainTransaction({
      ...TX_ROW,
      status: 'INVALID' as unknown as typeof TX_ROW.status,
    });
    expect(!badTxStatus.ok && badTxStatus.error instanceof ValidationError).toBe(true);

    const badDeliveryStatus = toDomainDelivery({
      ...DELIVERY_ROW,
      status: 'LOST' as unknown as typeof DELIVERY_ROW.status,
    });
    expect(!badDeliveryStatus.ok && badDeliveryStatus.error instanceof ValidationError).toBe(true);
  });
});
