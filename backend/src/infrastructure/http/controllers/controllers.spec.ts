import { INestApplication, ServiceUnavailableException } from '@nestjs/common';
import { OpenAPIObject, SwaggerModule } from '@nestjs/swagger';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { Request, Response } from 'express';
import {
  CreateTransactionUseCase,
  GetCheckoutConfigUseCase,
  GetCustomerByIdUseCase,
  GetCustomersUseCase,
  GetDeliveriesUseCase,
  GetDeliveryByIdUseCase,
  GetProductByIdUseCase,
  GetProductsUseCase,
  GetTransactionUseCase,
  HandlePaymentWebhookUseCase,
  ProcessPaymentUseCase,
} from '../../../application/use-cases';
import { Customer, Delivery, Product, Transaction } from '../../../domain/entities';
import { DeliveryAddress, MoneyCents } from '../../../domain/value-objects';
import { ok } from '../../../shared/rop';
import { AppConfig } from '../../config';
import { PrismaService } from '../../persistence/prisma';
import { configureHttpApp } from '../configure-http-app';
import { CreateTransactionDto } from '../dto/create-transaction.dto';
import { PaymentWebhookDto } from '../dto/payment-webhook.dto';
import { ProcessPaymentDto } from '../dto/process-payment.dto';
import { USE_CASE_PROVIDERS } from '../use-cases.providers';
import { CustomersController } from './customers.controller';
import { DeliveriesController } from './deliveries.controller';
import { HealthController } from './health.controller';
import { ProductsController } from './products.controller';
import { TransactionsController } from './transactions.controller';
import { WebhooksController } from './webhooks.controller';

const NOW = new Date('2026-11-28T16:00:00Z');

function makeFixtures() {
  const price = MoneyCents.create(10000000);
  const baseFee = MoneyCents.create(300000);
  const deliveryFee = MoneyCents.create(1200000);
  const total = MoneyCents.create(11500000);
  const address = DeliveryAddress.create({
    address: 'Calle 100 # 15-20',
    city: 'Bogota',
    region: 'Cundinamarca',
    postalCode: '110111',
  });
  if (!price.ok || !baseFee.ok || !deliveryFee.ok || !total.ok || !address.ok) {
    throw new Error('fixture');
  }
  const product = Product.create({
    id: '22222222-2222-2222-2222-222222222222',
    sku: 'TECH-001',
    name: 'Keyboard',
    description: 'Mechanical keyboard',
    priceInCents: price.value,
    imageUrl: '/images/products/tech-001.svg',
    stock: 5,
    createdAt: NOW,
    updatedAt: NOW,
  });
  const customer = Customer.create({
    id: '33333333-3333-3333-3333-333333333333',
    fullName: 'Laura Gomez',
    email: 'laura@example.com',
    phone: '+573001234567',
    createdAt: NOW,
    updatedAt: NOW,
  });
  const tx = Transaction.create({
    id: '11111111-1111-1111-1111-111111111111',
    reference: 'TXN-20261128-ABCDEF12',
    productId: '22222222-2222-2222-2222-222222222222',
    customerId: '33333333-3333-3333-3333-333333333333',
    quantity: 1,
    productAmountInCents: price.value,
    baseFeeInCents: baseFee.value,
    deliveryFeeInCents: deliveryFee.value,
    totalAmountInCents: total.value,
    currency: 'COP',
    status: 'APPROVED',
    gatewayTransactionId: 'gw-1',
    gatewayStatusMessage: 'OK',
    cardBrand: 'VISA',
    cardLastFour: '4242',
    installments: 1,
    shippingAddress: address.value,
    createdAt: NOW,
    updatedAt: NOW,
  });
  const delivery = Delivery.create({
    id: '44444444-4444-4444-4444-444444444444',
    transactionId: '11111111-1111-1111-1111-111111111111',
    customerId: '33333333-3333-3333-3333-333333333333',
    productId: '22222222-2222-2222-2222-222222222222',
    quantity: 1,
    address: address.value,
    status: 'ASSIGNED',
    trackingCode: 'DLV-20261128-99887766',
    createdAt: NOW,
    updatedAt: NOW,
  });
  if (!product.ok || !customer.ok || !tx.ok || !delivery.ok) {
    throw new Error('fixture');
  }
  return {
    product: product.value,
    customer: customer.value,
    transaction: tx.value,
    delivery: delivery.value,
  };
}

describe('HTTP Controllers, DTOs, Providers, and App Configurator', () => {
  const { product, customer, transaction, delivery } = makeFixtures();

  it('HealthController returns ok when DB is up and throws 503 when DB is down', async () => {
    const prisma = {
      checkHealth: jest.fn().mockResolvedValueOnce(true).mockResolvedValueOnce(false),
    } as unknown as PrismaService;
    const controller = new HealthController(prisma);

    const healthy = await controller.getHealth();
    expect(healthy.status).toBe('ok');
    expect(healthy.database).toBe('up');

    await expect(controller.getHealth()).rejects.toThrow(ServiceUnavailableException);
  });

  it('ProductsController serializes catalog and single product responses', async () => {
    const controller = new ProductsController(
      {
        execute: jest.fn().mockResolvedValue(
          ok({
            items: [product],
            fees: {
              baseFeeInCents: 300000,
              deliveryFeeInCents: 1200000,
              vatRatePercent: 19,
              currency: 'COP',
            },
          }),
        ),
      } as unknown as GetProductsUseCase,
      { execute: jest.fn().mockResolvedValue(ok(product)) } as unknown as GetProductByIdUseCase,
    );

    const list = await controller.findAll();
    expect(list.items[0].priceInCents).toBe(10000000);
    const single = await controller.findById(product.id);
    expect(single.sku).toBe('TECH-001');
  });

  it('CustomersController serializes customers and customer history', async () => {
    const controller = new CustomersController(
      { execute: jest.fn().mockResolvedValue(ok([customer])) } as unknown as GetCustomersUseCase,
      {
        execute: jest
          .fn()
          .mockResolvedValue(ok({ customer, transactions: [transaction], deliveries: [delivery] })),
      } as unknown as GetCustomerByIdUseCase,
    );

    const list = await controller.findAll('laura@example.com');
    expect(list.items[0].email).toBe('laura@example.com');
    const detail = await controller.findById(customer.id);
    expect(detail.transactions[0].reference).toBe('TXN-20261128-ABCDEF12');
    expect(detail.deliveries[0].trackingCode).toBe('DLV-20261128-99887766');
  });

  it('TransactionsController delegates config, create, pay, and findById cleanly', async () => {
    const controller = new TransactionsController(
      {
        execute: jest.fn().mockResolvedValue(
          ok({
            currency: 'COP',
            baseFeeInCents: 300000,
            deliveryFeeInCents: 1200000,
            vatRatePercent: 19,
            acceptanceToken: 'acc-1',
            acceptancePermalink: 'https://terms.invalid/a',
            personalDataAuthToken: null,
            personalDataAuthPermalink: null,
          }),
        ),
      } as unknown as GetCheckoutConfigUseCase,
      {
        execute: jest.fn().mockResolvedValue(ok(transaction)),
      } as unknown as CreateTransactionUseCase,
      {
        execute: jest
          .fn()
          .mockResolvedValueOnce(ok({ transaction, delivery }))
          .mockResolvedValueOnce(ok({ transaction, delivery: null })),
      } as unknown as ProcessPaymentUseCase,
      {
        execute: jest
          .fn()
          .mockResolvedValueOnce(ok({ transaction, delivery }))
          .mockResolvedValueOnce(ok({ transaction, delivery: null })),
      } as unknown as GetTransactionUseCase,
    );

    expect((await controller.getConfig()).acceptanceToken).toBe('acc-1');
    const created = await controller.create({
      productId: product.id,
      quantity: 1,
      customer: { fullName: 'Laura Gomez', email: 'laura@example.com', phone: '+573001234567' },
      shippingAddress: {
        address: 'Calle 100 # 15-20',
        city: 'Bogota',
        region: 'Cundinamarca',
        postalCode: '110111',
      },
    });
    expect(created.totalAmountInCents).toBe(11500000);

    const paidWithDelivery = await controller.pay(transaction.id, {
      cardToken: 'tok_1',
      acceptanceToken: 'acc_1',
      installments: 1,
      cardBrand: 'VISA',
      cardLastFour: '4242',
    });
    expect(paidWithDelivery.delivery?.trackingCode).toBe('DLV-20261128-99887766');

    const paidWithoutDelivery = await controller.pay(transaction.id, {
      cardToken: 'tok_1',
      acceptanceToken: 'acc_1',
      installments: 1,
      cardBrand: 'VISA',
      cardLastFour: '4242',
    });
    expect(paidWithoutDelivery.delivery).toBeNull();

    expect((await controller.findById(transaction.id)).delivery?.id).toBe(delivery.id);
    expect((await controller.findById(transaction.id)).delivery).toBeNull();
  });

  it('DeliveriesController and WebhooksController delegate and serialize properly', async () => {
    const deliveriesController = new DeliveriesController(
      { execute: jest.fn().mockResolvedValue(ok([delivery])) } as unknown as GetDeliveriesUseCase,
      { execute: jest.fn().mockResolvedValue(ok(delivery)) } as unknown as GetDeliveryByIdUseCase,
    );
    expect((await deliveriesController.findAll(customer.id, transaction.id)).items).toHaveLength(1);
    expect((await deliveriesController.findById(delivery.id)).trackingCode).toBe(
      'DLV-20261128-99887766',
    );

    const webhooksController = new WebhooksController({
      execute: jest.fn().mockResolvedValue(ok({ received: true, processed: true })),
    } as unknown as HandlePaymentWebhookUseCase);
    const ack = await webhooksController.handlePaymentEvent(
      {
        event: 'transaction.updated',
        data: { transaction: { id: 'gw-1', status: 'APPROVED' } },
        signature: { properties: ['transaction.id'], checksum: 'a'.repeat(64) },
        timestamp: 1732810000,
      },
      'a'.repeat(64),
    );
    expect(ack).toEqual({ received: true, processed: true });
  });

  it('validates DTOs with class-validator rules', async () => {
    const validCreate = plainToInstance(CreateTransactionDto, {
      productId: '22222222-2222-4222-8222-222222222222',
      quantity: 2,
      customer: { fullName: 'Laura Gomez', email: 'laura@example.com', phone: '+573001234567' },
      shippingAddress: {
        address: 'Calle 100 # 15-20',
        city: 'Bogota',
        region: 'Cundinamarca',
        postalCode: '110111',
      },
    });
    expect(await validate(validCreate)).toHaveLength(0);

    const invalidPay = plainToInstance(ProcessPaymentDto, {
      cardToken: '',
      acceptanceToken: 'acc',
      installments: 0,
      cardBrand: 'AMEX',
      cardLastFour: '12',
    });
    expect((await validate(invalidPay)).length).toBeGreaterThan(0);

    const validWebhook = plainToInstance(PaymentWebhookDto, {
      event: 'transaction.updated',
      data: { transaction: { id: 'gw-1' } },
      signature: { properties: ['transaction.id'], checksum: 'a'.repeat(64) },
      timestamp: 1732810000,
    });
    expect(await validate(validWebhook)).toHaveLength(0);
  });

  it('instantiates all USE_CASE_PROVIDERS factories', () => {
    for (const provider of USE_CASE_PROVIDERS) {
      if ('useFactory' in provider && typeof provider.useFactory === 'function') {
        const argCount = provider.inject?.length ?? 0;
        const dummyDeps = Array.from({ length: argCount }, () => ({}));
        const instance = (provider.useFactory as (...args: unknown[]) => unknown)(...dummyDeps);
        expect(instance).toBeDefined();
      }
    }
  });

  it('configureHttpApp sets global prefix, OWASP Helmet routing, strict CORS, and ValidationPipe', () => {
    const createDocSpy = jest
      .spyOn(SwaggerModule, 'createDocument')
      .mockReturnValue({} as OpenAPIObject);
    const setupSpy = jest.spyOn(SwaggerModule, 'setup').mockImplementation(() => undefined);

    const middlewares: Array<(req: Request, res: Response, next: () => void) => void> = [];
    let corsOriginFn:
      | ((origin: string | undefined, cb: (err: Error | null, allow?: boolean) => void) => void)
      | undefined;

    const mockApp = {
      setGlobalPrefix: jest.fn(),
      use: jest.fn((fn: (req: Request, res: Response, next: () => void) => void) => {
        middlewares.push(fn);
      }),
      enableCors: jest.fn(
        (opts: {
          origin: (
            origin: string | undefined,
            cb: (err: Error | null, allow?: boolean) => void,
          ) => void;
        }) => {
          corsOriginFn = opts.origin;
        },
      ),
      useGlobalPipes: jest.fn(),
      getHttpAdapter: jest.fn().mockReturnValue({
        getType: () => 'express',
        getInstance: () => ({ use: jest.fn() }),
        get: jest.fn(),
        useStaticAssets: jest.fn(),
      }),
    } as unknown as INestApplication;

    const config: AppConfig = {
      nodeEnv: 'test',
      port: 3000,
      databaseUrl: 'postgresql://localhost:5433/test',
      corsAllowedOrigins: ['https://allowed.example.com'],
      checkout: {
        currency: 'COP',
        baseFeeInCents: 300000,
        deliveryFeeInCents: 1200000,
        vatRatePercent: 19,
        pollAttempts: 5,
        pollIntervalMs: 0,
      },
      paymentGateway: {
        baseUrl: 'https://sandbox.invalid/v1',
        publicKey: 'pub',
        privateKey: 'prv',
        eventsSecret: 'ev',
        integritySecret: 'int',
        pollAttempts: 5,
        pollIntervalMs: 0,
        requestTimeoutMs: 5000,
      },
    };

    configureHttpApp(mockApp, config);

    expect(mockApp.setGlobalPrefix).toHaveBeenCalledWith('api');
    expect(mockApp.useGlobalPipes).toHaveBeenCalledTimes(1);
    expect(middlewares.length).toBeGreaterThanOrEqual(1);

    // Exercise Helmet middleware for both /api/docs and regular /api/health routes
    const makeRes = () =>
      ({
        setHeader: jest.fn(),
        removeHeader: jest.fn(),
        getHeader: jest.fn(),
      }) as unknown as Response;

    const nextApi = jest.fn();
    middlewares[0]({ path: '/api/health' } as Request, makeRes(), nextApi);
    expect(nextApi).toHaveBeenCalledTimes(1);

    const nextDocs = jest.fn();
    middlewares[0]({ path: '/api/docs' } as Request, makeRes(), nextDocs);
    expect(nextDocs).toHaveBeenCalledTimes(1);

    // Exercise CORS allowlist & rejection
    expect(corsOriginFn).toBeDefined();
    if (corsOriginFn) {
      const allowedCb = jest.fn();
      corsOriginFn('https://allowed.example.com', allowedCb);
      expect(allowedCb).toHaveBeenCalledWith(null, true);

      const noOriginCb = jest.fn();
      corsOriginFn(undefined, noOriginCb);
      expect(noOriginCb).toHaveBeenCalledWith(null, true);

      const blockedCb = jest.fn();
      corsOriginFn('https://evil.example.com', blockedCb);
      expect(blockedCb).toHaveBeenCalledWith(expect.any(Error), false);
    }

    expect(createDocSpy).toHaveBeenCalledTimes(1);
    expect(setupSpy).toHaveBeenCalledWith('api/docs', mockApp, {});
    createDocSpy.mockRestore();
    setupSpy.mockRestore();
  });
});
