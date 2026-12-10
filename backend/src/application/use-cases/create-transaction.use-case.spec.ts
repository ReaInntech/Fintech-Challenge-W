import { Customer, Product, Transaction } from '../../domain/entities';
import { InsufficientStockError, NotFoundError, ValidationError } from '../../domain/errors';
import { DeliveryAddress, MoneyCents } from '../../domain/value-objects';
import { ok } from '../../shared/rop';
import {
  CheckoutConfigPort,
  CreateTransactionInput,
  CustomerRepositoryPort,
  ProductRepositoryPort,
  TransactionRepositoryPort,
} from '../ports/outbound';
import { CreateTransactionUseCase } from './create-transaction.use-case';

const NOW = new Date('2026-11-28T16:00:00Z');

function makeProduct(stock = 5): Product {
  const price = MoneyCents.create(10000000);
  if (!price.ok) {
    throw new Error('Invalid fixture');
  }
  const product = Product.create({
    id: '22222222-2222-2222-2222-222222222222',
    sku: 'TECH-001',
    name: 'Test Keyboard',
    description: 'Mechanical keyboard',
    priceInCents: price.value,
    imageUrl: '/images/products/tech-001.svg',
    stock,
    createdAt: NOW,
    updatedAt: NOW,
  });
  if (!product.ok) {
    throw new Error('Invalid fixture');
  }
  return product.value;
}

function makeCustomer(): Customer {
  const customer = Customer.create({
    id: '33333333-3333-3333-3333-333333333333',
    fullName: 'Laura Gomez',
    email: 'laura@example.com',
    phone: '+573001234567',
    createdAt: NOW,
    updatedAt: NOW,
  });
  if (!customer.ok) {
    throw new Error('Invalid fixture');
  }
  return customer.value;
}

describe('CreateTransactionUseCase', () => {
  const checkoutConfig: CheckoutConfigPort = {
    currency: 'COP',
    baseFeeInCents: 300000,
    deliveryFeeInCents: 1200000,
    vatRatePercent: 19,
    pollAttempts: 3,
    pollIntervalMs: 0,
  };

  const validCommand = {
    productId: '22222222-2222-2222-2222-222222222222',
    quantity: 2,
    customer: {
      fullName: 'Laura Gomez',
      email: 'Laura@Example.com',
      phone: '+573001234567',
    },
    shippingAddress: {
      address: 'Calle 100 # 15-20',
      city: 'Bogota',
      region: 'Cundinamarca',
      postalCode: '110111',
    },
  };

  it('computes authoritative COP totals and creates a PENDING transaction', async () => {
    const productRepo: jest.Mocked<ProductRepositoryPort> = {
      findAll: jest.fn(),
      findById: jest.fn().mockResolvedValue(ok(makeProduct(5))),
    };
    const customerRepo: jest.Mocked<CustomerRepositoryPort> = {
      findAll: jest.fn(),
      findById: jest.fn(),
      upsertByEmail: jest.fn().mockResolvedValue(ok(makeCustomer())),
    };
    const txRepo: jest.Mocked<TransactionRepositoryPort> = {
      create: jest.fn().mockImplementation((input: CreateTransactionInput) => {
        const address = DeliveryAddress.create(validCommand.shippingAddress);
        if (!address.ok) {
          throw new Error('Invalid fixture');
        }
        const tx = Transaction.create({
          id: '11111111-1111-1111-1111-111111111111',
          reference: input.reference,
          productId: input.productId,
          customerId: input.customerId,
          quantity: input.quantity,
          productAmountInCents: input.productAmountInCents,
          vatAmountInCents: input.vatAmountInCents,
          baseFeeInCents: input.baseFeeInCents,
          deliveryFeeInCents: input.deliveryFeeInCents,
          totalAmountInCents: input.totalAmountInCents,
          currency: 'COP',
          status: 'PENDING',
          gatewayTransactionId: null,
          gatewayStatusMessage: null,
          cardBrand: null,
          cardLastFour: null,
          installments: 1,
          shippingAddress: address.value,
          createdAt: NOW,
          updatedAt: NOW,
        });
        return Promise.resolve(tx);
      }),
      findById: jest.fn(),
      findByReference: jest.fn(),
      findByGatewayTransactionId: jest.fn(),
      findByCustomerId: jest.fn(),
      attachGatewayTransaction: jest.fn(),
      updateStatus: jest.fn(),
    };

    const useCase = new CreateTransactionUseCase(productRepo, customerRepo, txRepo, checkoutConfig);
    const result = await useCase.execute(validCommand);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.productAmountInCents.cents).toBe(20000000);
      expect(result.value.vatAmountInCents.cents).toBe(3800000);
      expect(result.value.baseFeeInCents.cents).toBe(300000);
      expect(result.value.deliveryFeeInCents.cents).toBe(1200000);
      expect(result.value.totalAmountInCents.cents).toBe(25300000);
      expect(result.value.reference).toMatch(/^TXN-\d{8}-[0-9A-F]{8}$/);
      expect(result.value.status).toBe('PENDING');
    }
  });

  it('rejects insufficient stock without creating a customer or transaction', async () => {
    const productRepo: jest.Mocked<ProductRepositoryPort> = {
      findAll: jest.fn(),
      findById: jest.fn().mockResolvedValue(ok(makeProduct(1))),
    };
    const customerRepo = { upsertByEmail: jest.fn() } as unknown as CustomerRepositoryPort;
    const txRepo = { create: jest.fn() } as unknown as TransactionRepositoryPort;

    const useCase = new CreateTransactionUseCase(productRepo, customerRepo, txRepo, checkoutConfig);
    const result = await useCase.execute(validCommand);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toBeInstanceOf(InsufficientStockError);
    }
    expect(customerRepo.upsertByEmail).not.toHaveBeenCalled();
  });

  it('returns NotFoundError when product does not exist and ValidationError for invalid input', async () => {
    const productRepo: jest.Mocked<ProductRepositoryPort> = {
      findAll: jest.fn(),
      findById: jest.fn().mockResolvedValue(ok(null)),
    };
    const customerRepo = {} as CustomerRepositoryPort;
    const txRepo = {} as TransactionRepositoryPort;

    const useCase = new CreateTransactionUseCase(productRepo, customerRepo, txRepo, checkoutConfig);

    const missing = await useCase.execute(validCommand);
    expect(missing.ok).toBe(false);
    if (!missing.ok) {
      expect(missing.error).toBeInstanceOf(NotFoundError);
    }

    const badQty = await useCase.execute({ ...validCommand, quantity: 0 });
    expect(badQty.ok).toBe(false);
    if (!badQty.ok) {
      expect(badQty.error).toBeInstanceOf(ValidationError);
    }

    const badAddr = await useCase.execute({
      ...validCommand,
      shippingAddress: { ...validCommand.shippingAddress, address: '12' },
    });
    expect(badAddr.ok).toBe(false);

    const badEmail = await useCase.execute({
      ...validCommand,
      customer: { ...validCommand.customer, email: 'invalid-email' },
    });
    expect(badEmail.ok).toBe(false);

    const badFeeUseCase = new CreateTransactionUseCase(productRepo, customerRepo, txRepo, {
      ...checkoutConfig,
      baseFeeInCents: -1,
    });
    expect((await badFeeUseCase.execute(validCommand)).ok).toBe(false);

    const badDeliveryFeeUseCase = new CreateTransactionUseCase(productRepo, customerRepo, txRepo, {
      ...checkoutConfig,
      deliveryFeeInCents: -1,
    });
    expect((await badDeliveryFeeUseCase.execute(validCommand)).ok).toBe(false);
  });
});
