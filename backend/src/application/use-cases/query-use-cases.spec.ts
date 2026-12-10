import { Customer, Delivery, Product, Transaction } from '../../domain/entities';
import { NotFoundError, PaymentGatewayError, PersistenceError } from '../../domain/errors';
import { DeliveryAddress, MoneyCents } from '../../domain/value-objects';
import { err, ok } from '../../shared/rop';
import {
  CheckoutConfigPort,
  CustomerRepositoryPort,
  DeliveryRepositoryPort,
  PaymentGatewayPort,
  ProductRepositoryPort,
  TransactionRepositoryPort,
} from '../ports/outbound';
import { GetCheckoutConfigUseCase } from './get-checkout-config.use-case';
import { GetCustomerByIdUseCase } from './get-customer-by-id.use-case';
import { GetCustomersUseCase } from './get-customers.use-case';
import { GetDeliveriesUseCase } from './get-deliveries.use-case';
import { GetDeliveryByIdUseCase } from './get-delivery-by-id.use-case';
import { GetProductByIdUseCase } from './get-product-by-id.use-case';
import { GetProductsUseCase } from './get-products.use-case';

const NOW = new Date('2026-11-28T16:00:00Z');

function makeProduct(): Product {
  const price = MoneyCents.create(15900000);
  if (!price.ok) {
    throw new Error('Invalid fixture');
  }
  const res = Product.create({
    id: '22222222-2222-2222-2222-222222222222',
    sku: 'TECH-DK-005',
    name: 'USB-C Hub',
    description: 'Hub',
    priceInCents: price.value,
    imageUrl: '/images/products/tech-dk-005.svg',
    stock: 2,
    createdAt: NOW,
    updatedAt: NOW,
  });
  if (!res.ok) {
    throw new Error('Invalid fixture');
  }
  return res.value;
}

function makeCustomer(): Customer {
  const res = Customer.create({
    id: '33333333-3333-3333-3333-333333333333',
    fullName: 'Laura Gomez',
    email: 'laura@example.com',
    phone: '+573001234567',
    createdAt: NOW,
    updatedAt: NOW,
  });
  if (!res.ok) {
    throw new Error('Invalid fixture');
  }
  return res.value;
}

function makeDelivery(): Delivery {
  const addr = DeliveryAddress.create({
    address: 'Calle 100 # 15-20',
    city: 'Bogota',
    region: 'Cundinamarca',
    postalCode: '110111',
  });
  if (!addr.ok) {
    throw new Error('Invalid fixture');
  }
  const res = Delivery.create({
    id: '44444444-4444-4444-4444-444444444444',
    transactionId: '11111111-1111-1111-1111-111111111111',
    customerId: '33333333-3333-3333-3333-333333333333',
    productId: '22222222-2222-2222-2222-222222222222',
    quantity: 1,
    address: addr.value,
    status: 'ASSIGNED',
    trackingCode: 'DLV-20261128-99887766',
    createdAt: NOW,
    updatedAt: NOW,
  });
  if (!res.ok) {
    throw new Error('Invalid fixture');
  }
  return res.value;
}

describe('Query Use Cases', () => {
  const checkoutConfig: CheckoutConfigPort = {
    currency: 'COP',
    baseFeeInCents: 300000,
    deliveryFeeInCents: 1200000,
    vatRatePercent: 19,
    pollAttempts: 5,
    pollIntervalMs: 0,
  };

  it('GetProductsUseCase returns products with authoritative fee config', async () => {
    const product = makeProduct();
    const repo: jest.Mocked<ProductRepositoryPort> = {
      findAll: jest.fn().mockResolvedValue(ok([product])),
      findById: jest.fn(),
    };
    const useCase = new GetProductsUseCase(repo, checkoutConfig);

    const result = await useCase.execute();
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.items).toHaveLength(1);
      expect(result.value.fees).toEqual({
        baseFeeInCents: 300000,
        deliveryFeeInCents: 1200000,
        vatRatePercent: 19,
        currency: 'COP',
      });
    }
  });

  it('GetProductByIdUseCase returns product or NotFoundError', async () => {
    const product = makeProduct();
    const repo: jest.Mocked<ProductRepositoryPort> = {
      findAll: jest.fn(),
      findById: jest.fn().mockResolvedValueOnce(ok(product)).mockResolvedValueOnce(ok(null)),
    };
    const useCase = new GetProductByIdUseCase(repo);

    expect((await useCase.execute(product.id)).ok).toBe(true);
    const missing = await useCase.execute('missing-id');
    expect(missing.ok).toBe(false);
    if (!missing.ok) {
      expect(missing.error).toBeInstanceOf(NotFoundError);
    }
  });

  it('GetCustomersUseCase and GetCustomerByIdUseCase handle success, NotFound, and repo errors', async () => {
    const customer = makeCustomer();
    const delivery = makeDelivery();
    const customerRepo: jest.Mocked<CustomerRepositoryPort> = {
      findAll: jest.fn().mockResolvedValue(ok([customer])),
      findById: jest
        .fn()
        .mockResolvedValueOnce(ok(customer))
        .mockResolvedValueOnce(ok(null))
        .mockResolvedValueOnce(ok(customer))
        .mockResolvedValueOnce(ok(customer)),
      upsertByEmail: jest.fn(),
    };
    const txRepo = {
      findByCustomerId: jest
        .fn()
        .mockResolvedValueOnce(ok([] as Transaction[]))
        .mockResolvedValueOnce(err(new PersistenceError('db')))
        .mockResolvedValueOnce(ok([] as Transaction[])),
    } as unknown as TransactionRepositoryPort;
    const deliveryRepo = {
      findAll: jest
        .fn()
        .mockResolvedValueOnce(ok([delivery]))
        .mockResolvedValueOnce(ok([delivery]))
        .mockResolvedValueOnce(err(new PersistenceError('db'))),
    } as unknown as DeliveryRepositoryPort;

    const listUseCase = new GetCustomersUseCase(customerRepo);
    expect((await listUseCase.execute('laura@example.com')).ok).toBe(true);

    const byIdUseCase = new GetCustomerByIdUseCase(customerRepo, txRepo, deliveryRepo);
    const found = await byIdUseCase.execute(customer.id);
    expect(found.ok).toBe(true);
    if (found.ok) {
      expect(found.value.deliveries).toHaveLength(1);
    }

    const notFound = await byIdUseCase.execute('missing');
    expect(notFound.ok).toBe(false);
    if (!notFound.ok) {
      expect(notFound.error).toBeInstanceOf(NotFoundError);
    }

    expect((await byIdUseCase.execute(customer.id)).ok).toBe(false);
    expect((await byIdUseCase.execute(customer.id)).ok).toBe(false);
  });

  it('GetDeliveriesUseCase and GetDeliveryByIdUseCase return deliveries or NotFoundError', async () => {
    const delivery = makeDelivery();
    const repo: jest.Mocked<DeliveryRepositoryPort> = {
      findAll: jest.fn().mockResolvedValue(ok([delivery])),
      findById: jest.fn().mockResolvedValueOnce(ok(delivery)).mockResolvedValueOnce(ok(null)),
      findByTransactionId: jest.fn(),
    };

    const list = await new GetDeliveriesUseCase(repo).execute({ customerId: delivery.customerId });
    expect(list.ok).toBe(true);

    const byId = new GetDeliveryByIdUseCase(repo);
    expect((await byId.execute(delivery.id)).ok).toBe(true);
    const missing = await byId.execute('missing');
    expect(missing.ok).toBe(false);
    if (!missing.ok) {
      expect(missing.error).toBeInstanceOf(NotFoundError);
    }
  });

  it('GetCheckoutConfigUseCase merges fees with merchant acceptance tokens or propagates gateway error', async () => {
    const gateway: jest.Mocked<PaymentGatewayPort> = {
      getMerchantAcceptance: jest
        .fn()
        .mockResolvedValueOnce(
          ok({
            acceptanceToken: 'acc-1',
            acceptancePermalink: 'https://terms.invalid/a',
            personalDataAuthToken: 'pd-1',
            personalDataAuthPermalink: 'https://terms.invalid/b',
          }),
        )
        .mockResolvedValueOnce(err(new PaymentGatewayError('down'))),
      createCardTransaction: jest.fn(),
      getTransactionStatus: jest.fn(),
      verifyWebhookChecksum: jest.fn(),
    };

    const useCase = new GetCheckoutConfigUseCase(gateway, checkoutConfig);
    const success = await useCase.execute();
    expect(success.ok).toBe(true);
    if (success.ok) {
      expect(success.value.acceptanceToken).toBe('acc-1');
      expect(success.value.baseFeeInCents).toBe(300000);
    }

    const failed = await useCase.execute();
    expect(failed.ok).toBe(false);
  });
});
