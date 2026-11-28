import { Delivery, Transaction } from '../../domain/entities';
import { NotFoundError, PaymentGatewayError, PersistenceError } from '../../domain/errors';
import { DeliveryAddress, MoneyCents, TransactionStatus } from '../../domain/value-objects';
import { err, ok } from '../../shared/rop';
import {
  DeliveryRepositoryPort,
  PaymentGatewayPort,
  SettlementPort,
  TransactionRepositoryPort,
} from '../ports/outbound';
import { GetTransactionUseCase } from './get-transaction.use-case';

const NOW = new Date('2026-11-28T16:00:00Z');

function makeTx(
  status: TransactionStatus,
  gatewayTransactionId: string | null = 'gw-1',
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

describe('GetTransactionUseCase', () => {
  it('returns NotFoundError when transaction does not exist', async () => {
    const useCase = new GetTransactionUseCase(
      { findById: jest.fn().mockResolvedValue(ok(null)) } as unknown as TransactionRepositoryPort,
      {} as DeliveryRepositoryPort,
      {} as PaymentGatewayPort,
      {} as SettlementPort,
    );

    const res = await useCase.execute('missing');
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error).toBeInstanceOf(NotFoundError);
    }
  });

  it('syncs PENDING transaction with gateway and settles on APPROVED', async () => {
    const txRepo = {
      findById: jest.fn().mockResolvedValue(ok(makeTx('PENDING', 'gw-1'))),
    } as unknown as TransactionRepositoryPort;
    const gateway = {
      getTransactionStatus: jest
        .fn()
        .mockResolvedValue(
          ok({ gatewayTransactionId: 'gw-1', status: 'APPROVED', statusMessage: 'OK' }),
        ),
    } as unknown as PaymentGatewayPort;
    const settlement: jest.Mocked<SettlementPort> = {
      settleApprovedTransaction: jest.fn().mockResolvedValue(
        ok({
          transaction: makeTx('APPROVED', 'gw-1'),
          delivery: makeDelivery(),
          alreadySettled: false,
        }),
      ),
    };

    const res = await new GetTransactionUseCase(
      txRepo,
      {} as DeliveryRepositoryPort,
      gateway,
      settlement,
    ).execute('11111111-1111-1111-1111-111111111111');

    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.value.transaction.status).toBe('APPROVED');
      expect(res.value.delivery?.trackingCode).toBe('DLV-20261128-99887766');
    }
  });

  it('keeps local PENDING gracefully if gateway sync fails transiently or stays PENDING', async () => {
    const txRepo = {
      findById: jest.fn().mockResolvedValue(ok(makeTx('PENDING', 'gw-1'))),
    } as unknown as TransactionRepositoryPort;
    const gateway = {
      getTransactionStatus: jest
        .fn()
        .mockResolvedValueOnce(err(new PaymentGatewayError('timeout')))
        .mockResolvedValueOnce(
          ok({ gatewayTransactionId: 'gw-1', status: 'PENDING', statusMessage: null }),
        ),
    } as unknown as PaymentGatewayPort;

    const useCase = new GetTransactionUseCase(
      txRepo,
      {} as DeliveryRepositoryPort,
      gateway,
      {} as SettlementPort,
    );

    const res1 = await useCase.execute('11111111-1111-1111-1111-111111111111');
    expect(res1.ok).toBe(true);
    if (res1.ok) {
      expect(res1.value.transaction.status).toBe('PENDING');
    }

    const res2 = await useCase.execute('11111111-1111-1111-1111-111111111111');
    expect(res2.ok).toBe(true);
    if (res2.ok) {
      expect(res2.value.delivery).toBeNull();
    }
  });

  it('fetches delivery for APPROVED transactions and returns null delivery for DECLINED', async () => {
    const txRepo = {
      findById: jest
        .fn()
        .mockResolvedValueOnce(ok(makeTx('APPROVED', 'gw-1')))
        .mockResolvedValueOnce(ok(makeTx('APPROVED', 'gw-1')))
        .mockResolvedValueOnce(ok(makeTx('DECLINED', 'gw-1'))),
    } as unknown as TransactionRepositoryPort;
    const deliveryRepo = {
      findByTransactionId: jest
        .fn()
        .mockResolvedValueOnce(ok(makeDelivery()))
        .mockResolvedValueOnce(err(new PersistenceError('db'))),
    } as unknown as DeliveryRepositoryPort;

    const useCase = new GetTransactionUseCase(
      txRepo,
      deliveryRepo,
      {} as PaymentGatewayPort,
      {} as SettlementPort,
    );

    const approved = await useCase.execute('11111111-1111-1111-1111-111111111111');
    expect(approved.ok).toBe(true);
    if (approved.ok) {
      expect(approved.value.delivery?.id).toBe('44444444-4444-4444-4444-444444444444');
    }

    expect((await useCase.execute('11111111-1111-1111-1111-111111111111')).ok).toBe(false);

    const declined = await useCase.execute('11111111-1111-1111-1111-111111111111');
    expect(declined.ok).toBe(true);
    if (declined.ok) {
      expect(declined.value.delivery).toBeNull();
    }
  });
});
