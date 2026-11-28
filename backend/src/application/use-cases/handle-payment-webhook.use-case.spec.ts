import { Delivery, Transaction } from '../../domain/entities';
import { UnauthorizedWebhookError } from '../../domain/errors';
import { DeliveryAddress, MoneyCents, TransactionStatus } from '../../domain/value-objects';
import { ok } from '../../shared/rop';
import { PaymentGatewayPort, SettlementPort, TransactionRepositoryPort } from '../ports/outbound';
import { HandlePaymentWebhookUseCase } from './handle-payment-webhook.use-case';

const NOW = new Date('2026-11-28T16:00:00Z');

function makeTx(status: TransactionStatus): Transaction {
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
    gatewayTransactionId: 'gw-1',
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

describe('HandlePaymentWebhookUseCase', () => {
  const baseCommand = {
    event: 'transaction.updated',
    data: {
      transaction: {
        id: 'gw-1',
        reference: 'TXN-20261128-ABCDEF12',
        status: 'APPROVED',
        status_message: 'Approved',
      },
    },
    signature: {
      properties: ['transaction.id', 'transaction.status'],
      checksum: 'a'.repeat(64),
    },
    timestamp: 1732810000,
  };

  it('rejects webhooks with invalid SHA-256 signature', async () => {
    const gateway = {
      verifyWebhookChecksum: jest.fn().mockReturnValue(false),
    } as unknown as PaymentGatewayPort;

    const useCase = new HandlePaymentWebhookUseCase(
      gateway,
      {} as TransactionRepositoryPort,
      {} as SettlementPort,
    );
    const result = await useCase.execute(baseCommand);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toBeInstanceOf(UnauthorizedWebhookError);
    }
  });

  it('settles a PENDING transaction when verified APPROVED webhook arrives', async () => {
    const gateway = {
      verifyWebhookChecksum: jest.fn().mockReturnValue(true),
    } as unknown as PaymentGatewayPort;
    const txRepo = {
      findByGatewayTransactionId: jest.fn().mockResolvedValue(ok(makeTx('PENDING'))),
    } as unknown as TransactionRepositoryPort;
    const settlement: jest.Mocked<SettlementPort> = {
      settleApprovedTransaction: jest.fn().mockResolvedValue(
        ok({
          transaction: makeTx('APPROVED'),
          delivery: {} as Delivery,
          alreadySettled: false,
        }),
      ),
    };

    const useCase = new HandlePaymentWebhookUseCase(gateway, txRepo, settlement);
    const result = await useCase.execute(baseCommand);

    expect(result).toEqual(ok({ received: true, processed: true }));
    expect(settlement.settleApprovedTransaction).toHaveBeenCalledTimes(1);
  });

  it('acknowledges idempotently without re-settling when transaction is already final', async () => {
    const gateway = {
      verifyWebhookChecksum: jest.fn().mockReturnValue(true),
    } as unknown as PaymentGatewayPort;
    const txRepo = {
      findByGatewayTransactionId: jest.fn().mockResolvedValue(ok(makeTx('APPROVED'))),
    } as unknown as TransactionRepositoryPort;
    const settlement = { settleApprovedTransaction: jest.fn() } as unknown as SettlementPort;

    const useCase = new HandlePaymentWebhookUseCase(gateway, txRepo, settlement);
    const result = await useCase.execute(baseCommand);

    expect(result).toEqual(ok({ received: true, processed: false }));
    expect(settlement.settleApprovedTransaction).not.toHaveBeenCalled();
  });

  it('handles non-transaction events, missing identifiers, invalid status, and reference fallback', async () => {
    const gateway = {
      verifyWebhookChecksum: jest.fn().mockReturnValue(true),
    } as unknown as PaymentGatewayPort;
    const txRepo = {
      findByGatewayTransactionId: jest.fn().mockResolvedValue(ok(null)),
      findByReference: jest
        .fn()
        .mockResolvedValueOnce(ok(makeTx('PENDING')))
        .mockResolvedValueOnce(ok(null)),
      updateStatus: jest.fn().mockResolvedValue(ok(makeTx('DECLINED'))),
    } as unknown as TransactionRepositoryPort;
    const settlement = { settleApprovedTransaction: jest.fn() } as unknown as SettlementPort;

    const useCase = new HandlePaymentWebhookUseCase(gateway, txRepo, settlement);

    expect(await useCase.execute({ ...baseCommand, event: 'payment_source.updated' })).toEqual(
      ok({ received: true, processed: false }),
    );

    expect((await useCase.execute({ ...baseCommand, data: { transaction: {} } })).ok).toBe(false);

    expect(
      (
        await useCase.execute({
          ...baseCommand,
          data: { transaction: { id: 'gw-1', status: 'BOGUS' } },
        })
      ).ok,
    ).toBe(false);

    const fallbackDeclined = await useCase.execute({
      ...baseCommand,
      data: {
        transaction: {
          id: 'gw-new',
          reference: 'TXN-20261128-ABCDEF12',
          status: 'DECLINED',
        },
      },
    });
    expect(fallbackDeclined).toEqual(ok({ received: true, processed: true }));

    const unknownTx = await useCase.execute({
      ...baseCommand,
      data: {
        transaction: {
          id: 'gw-unknown',
          reference: 'TXN-UNKNOWN',
          status: 'APPROVED',
        },
      },
    });
    expect(unknownTx).toEqual(ok({ received: true, processed: false }));
  });
});
