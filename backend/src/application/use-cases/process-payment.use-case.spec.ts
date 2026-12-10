import { Customer, Delivery, Product, Transaction } from '../../domain/entities';
import { InsufficientStockError, InvalidStateTransitionError } from '../../domain/errors';
import { DeliveryAddress, MoneyCents, TransactionStatus } from '../../domain/value-objects';
import { ok } from '../../shared/rop';
import {
  CheckoutConfigPort,
  CustomerRepositoryPort,
  PaymentGatewayPort,
  ProductRepositoryPort,
  SettlementPort,
  TransactionRepositoryPort,
} from '../ports/outbound';
import { ProcessPaymentUseCase } from './process-payment.use-case';

const NOW = new Date('2026-11-28T16:00:00Z');

function makeTransaction(
  status: TransactionStatus = 'PENDING',
  gatewayTransactionId: string | null = null,
): Transaction {
  const productAmount = MoneyCents.create(10000000);
  const baseFee = MoneyCents.create(300000);
  const deliveryFee = MoneyCents.create(1200000);
  const total = MoneyCents.create(11500000);
  const address = DeliveryAddress.create({
    address: 'Calle 100 # 15-20',
    city: 'Bogota',
    region: 'Cundinamarca',
    postalCode: '110111',
  });
  if (!productAmount.ok || !baseFee.ok || !deliveryFee.ok || !total.ok || !address.ok) {
    throw new Error('Invalid fixture');
  }
  const tx = Transaction.create({
    id: '11111111-1111-1111-1111-111111111111',
    reference: 'TXN-20261128-ABCDEF12',
    productId: '22222222-2222-2222-2222-222222222222',
    customerId: '33333333-3333-3333-3333-333333333333',
    quantity: 1,
    productAmountInCents: productAmount.value,
    baseFeeInCents: baseFee.value,
    deliveryFeeInCents: deliveryFee.value,
    totalAmountInCents: total.value,
    currency: 'COP',
    status,
    gatewayTransactionId,
    gatewayStatusMessage: null,
    cardBrand: 'VISA',
    cardLastFour: '4242',
    installments: 1,
    shippingAddress: address.value,
    createdAt: NOW,
    updatedAt: NOW,
  });
  if (!tx.ok) {
    throw new Error('Invalid fixture');
  }
  return tx.value;
}

function makeProduct(stock = 5): Product {
  const price = MoneyCents.create(10000000);
  if (!price.ok) {
    throw new Error('Invalid fixture');
  }
  const product = Product.create({
    id: '22222222-2222-2222-2222-222222222222',
    sku: 'TECH-001',
    name: 'Keyboard',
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

function makeDelivery(): Delivery {
  const address = DeliveryAddress.create({
    address: 'Calle 100 # 15-20',
    city: 'Bogota',
    region: 'Cundinamarca',
    postalCode: '110111',
  });
  if (!address.ok) {
    throw new Error('Invalid fixture');
  }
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
  if (!delivery.ok) {
    throw new Error('Invalid fixture');
  }
  return delivery.value;
}

describe('ProcessPaymentUseCase', () => {
  const checkoutConfig: CheckoutConfigPort = {
    currency: 'COP',
    baseFeeInCents: 300000,
    deliveryFeeInCents: 1200000,
    vatRatePercent: 19,
    pollAttempts: 2,
    pollIntervalMs: 0,
  };

  const command = {
    transactionId: '11111111-1111-1111-1111-111111111111',
    cardToken: 'tok_test_1',
    acceptanceToken: 'acc_test_1',
    installments: 1,
    cardBrand: 'VISA' as const,
    cardLastFour: '4242',
  };

  it('charges card, polls PENDING -> APPROVED, and settles atomically', async () => {
    const txRepo: jest.Mocked<TransactionRepositoryPort> = {
      create: jest.fn(),
      findById: jest.fn().mockResolvedValue(ok(makeTransaction('PENDING', null))),
      findByReference: jest.fn(),
      findByGatewayTransactionId: jest.fn(),
      findByCustomerId: jest.fn(),
      attachGatewayTransaction: jest
        .fn()
        .mockResolvedValue(ok(makeTransaction('PENDING', 'gw-tx-1'))),
      updateStatus: jest.fn(),
    };
    const productRepo = {
      findById: jest.fn().mockResolvedValue(ok(makeProduct(5))),
    } as unknown as ProductRepositoryPort;
    const customerRepo = {
      findById: jest.fn().mockResolvedValue(ok(makeCustomer())),
    } as unknown as CustomerRepositoryPort;
    const gateway: jest.Mocked<PaymentGatewayPort> = {
      getMerchantAcceptance: jest.fn(),
      createCardTransaction: jest
        .fn()
        .mockResolvedValue(
          ok({ gatewayTransactionId: 'gw-tx-1', status: 'PENDING', statusMessage: null }),
        ),
      getTransactionStatus: jest
        .fn()
        .mockResolvedValue(
          ok({ gatewayTransactionId: 'gw-tx-1', status: 'APPROVED', statusMessage: 'OK' }),
        ),
      verifyWebhookChecksum: jest.fn(),
    };
    const settlement: jest.Mocked<SettlementPort> = {
      settleApprovedTransaction: jest.fn().mockResolvedValue(
        ok({
          transaction: makeTransaction('APPROVED', 'gw-tx-1'),
          delivery: makeDelivery(),
          alreadySettled: false,
        }),
      ),
    };

    const useCase = new ProcessPaymentUseCase(
      txRepo,
      productRepo,
      customerRepo,
      gateway,
      settlement,
      checkoutConfig,
      jest.fn().mockResolvedValue(undefined),
    );
    const result = await useCase.execute(command);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.transaction.status).toBe('APPROVED');
      expect(result.value.delivery?.trackingCode).toBe('DLV-20261128-99887766');
    }
    expect(txRepo.attachGatewayTransaction).toHaveBeenCalledTimes(1);
    expect(settlement.settleApprovedTransaction).toHaveBeenCalledTimes(1);
  });

  it('prevents double-charging when PENDING transaction already has gatewayTransactionId', async () => {
    const txRepo = {
      findById: jest.fn().mockResolvedValue(ok(makeTransaction('PENDING', 'gw-existing'))),
      updateStatus: jest.fn().mockResolvedValue(ok(makeTransaction('DECLINED', 'gw-existing'))),
    } as unknown as TransactionRepositoryPort;
    const gateway: jest.Mocked<PaymentGatewayPort> = {
      getMerchantAcceptance: jest.fn(),
      createCardTransaction: jest.fn(),
      getTransactionStatus: jest.fn().mockResolvedValue(
        ok({
          gatewayTransactionId: 'gw-existing',
          status: 'DECLINED',
          statusMessage: 'Declined',
        }),
      ),
      verifyWebhookChecksum: jest.fn(),
    };
    const settlement = { settleApprovedTransaction: jest.fn() } as unknown as SettlementPort;

    const useCase = new ProcessPaymentUseCase(
      txRepo,
      {} as ProductRepositoryPort,
      {} as CustomerRepositoryPort,
      gateway,
      settlement,
      checkoutConfig,
      jest.fn().mockResolvedValue(undefined),
    );
    const result = await useCase.execute(command);

    expect(result.ok).toBe(true);
    expect(gateway.createCardTransaction).not.toHaveBeenCalled();
    expect(gateway.getTransactionStatus).toHaveBeenCalledWith('gw-existing');
    expect(settlement.settleApprovedTransaction).not.toHaveBeenCalled();
  });

  it('blocks already-final transactions and out-of-stock products before calling gateway', async () => {
    const finalTxRepo = {
      findById: jest.fn().mockResolvedValue(ok(makeTransaction('APPROVED', 'gw-1'))),
    } as unknown as TransactionRepositoryPort;
    const gateway = { createCardTransaction: jest.fn() } as unknown as PaymentGatewayPort;

    const finalUseCase = new ProcessPaymentUseCase(
      finalTxRepo,
      {} as ProductRepositoryPort,
      {} as CustomerRepositoryPort,
      gateway,
      {} as SettlementPort,
      checkoutConfig,
    );
    const finalResult = await finalUseCase.execute(command);
    expect(finalResult.ok).toBe(false);
    if (!finalResult.ok) {
      expect(finalResult.error).toBeInstanceOf(InvalidStateTransitionError);
    }

    const outOfStockUseCase = new ProcessPaymentUseCase(
      {
        findById: jest.fn().mockResolvedValue(ok(makeTransaction('PENDING', null))),
      } as unknown as TransactionRepositoryPort,
      {
        findById: jest.fn().mockResolvedValue(ok(makeProduct(0))),
      } as unknown as ProductRepositoryPort,
      {
        findById: jest.fn().mockResolvedValue(ok(makeCustomer())),
      } as unknown as CustomerRepositoryPort,
      gateway,
      {} as SettlementPort,
      checkoutConfig,
    );
    const stockResult = await outOfStockUseCase.execute(command);
    expect(stockResult.ok).toBe(false);
    if (!stockResult.ok) {
      expect(stockResult.error).toBeInstanceOf(InsufficientStockError);
    }
    expect(gateway.createCardTransaction).not.toHaveBeenCalled();
  });

  it('validates command fields and returns PENDING when polling exhausts attempts', async () => {
    const noopUseCase = new ProcessPaymentUseCase(
      {} as TransactionRepositoryPort,
      {} as ProductRepositoryPort,
      {} as CustomerRepositoryPort,
      {} as PaymentGatewayPort,
      {} as SettlementPort,
      checkoutConfig,
    );

    expect((await noopUseCase.execute({ ...command, cardToken: ' ' })).ok).toBe(false);
    expect((await noopUseCase.execute({ ...command, acceptanceToken: ' ' })).ok).toBe(false);
    expect((await noopUseCase.execute({ ...command, installments: 0 })).ok).toBe(false);
    expect((await noopUseCase.execute({ ...command, cardLastFour: '12' })).ok).toBe(false);

    const pendingTx = makeTransaction('PENDING', 'gw-still-pending');
    const pollingUseCase = new ProcessPaymentUseCase(
      {
        findById: jest.fn().mockResolvedValue(ok(makeTransaction('PENDING', null))),
        attachGatewayTransaction: jest.fn().mockResolvedValue(ok(pendingTx)),
      } as unknown as TransactionRepositoryPort,
      {
        findById: jest.fn().mockResolvedValue(ok(makeProduct(3))),
      } as unknown as ProductRepositoryPort,
      {
        findById: jest.fn().mockResolvedValue(ok(makeCustomer())),
      } as unknown as CustomerRepositoryPort,
      {
        createCardTransaction: jest.fn().mockResolvedValue(
          ok({
            gatewayTransactionId: 'gw-still-pending',
            status: 'PENDING',
            statusMessage: null,
          }),
        ),
        getTransactionStatus: jest.fn().mockResolvedValue(
          ok({
            gatewayTransactionId: 'gw-still-pending',
            status: 'PENDING',
            statusMessage: null,
          }),
        ),
      } as unknown as PaymentGatewayPort,
      { settleApprovedTransaction: jest.fn() },
      { ...checkoutConfig, pollAttempts: 2, pollIntervalMs: 1 },
      jest.fn().mockResolvedValue(undefined),
    );

    const res = await pollingUseCase.execute(command);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.value.transaction.status).toBe('PENDING');
      expect(res.value.delivery).toBeNull();
    }

    // Missing transaction, product, customer, and gateway failure branches
    const missingTx = await new ProcessPaymentUseCase(
      { findById: jest.fn().mockResolvedValue(ok(null)) } as unknown as TransactionRepositoryPort,
      {} as ProductRepositoryPort,
      {} as CustomerRepositoryPort,
      {} as PaymentGatewayPort,
      {} as SettlementPort,
      checkoutConfig,
    ).execute(command);
    expect(missingTx.ok).toBe(false);

    const missingProduct = await new ProcessPaymentUseCase(
      {
        findById: jest.fn().mockResolvedValue(ok(makeTransaction('PENDING', null))),
      } as unknown as TransactionRepositoryPort,
      { findById: jest.fn().mockResolvedValue(ok(null)) } as unknown as ProductRepositoryPort,
      {
        findById: jest.fn().mockResolvedValue(ok(makeCustomer())),
      } as unknown as CustomerRepositoryPort,
      {} as PaymentGatewayPort,
      {} as SettlementPort,
      checkoutConfig,
    ).execute(command);
    expect(missingProduct.ok).toBe(false);

    const missingCustomer = await new ProcessPaymentUseCase(
      {
        findById: jest.fn().mockResolvedValue(ok(makeTransaction('PENDING', null))),
      } as unknown as TransactionRepositoryPort,
      {
        findById: jest.fn().mockResolvedValue(ok(makeProduct(5))),
      } as unknown as ProductRepositoryPort,
      { findById: jest.fn().mockResolvedValue(ok(null)) } as unknown as CustomerRepositoryPort,
      {} as PaymentGatewayPort,
      {} as SettlementPort,
      checkoutConfig,
    ).execute(command);
    expect(missingCustomer.ok).toBe(false);
  });
});
