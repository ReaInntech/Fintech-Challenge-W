import { Prisma } from '@prisma/client';
import {
  ConflictError,
  InsufficientStockError,
  InvalidStateTransitionError,
  NotFoundError,
} from '../../../domain/errors';
import { PrismaSettlementAdapter } from './prisma-settlement.adapter';
import { PrismaService } from './prisma.service';

const NOW = new Date('2026-11-28T16:00:00Z');

function makeTxRow(status: 'PENDING' | 'APPROVED' | 'DECLINED' = 'PENDING') {
  return {
    id: '11111111-1111-1111-1111-111111111111',
    reference: 'TXN-20261128-ABCDEF12',
    productId: '22222222-2222-2222-2222-222222222222',
    customerId: '33333333-3333-3333-3333-333333333333',
    quantity: 2,
    productAmountInCents: 31800000n,
    vatAmountInCents: 0n,
    baseFeeInCents: 300000n,
    deliveryFeeInCents: 1200000n,
    totalAmountInCents: 33300000n,
    currency: 'COP',
    status,
    gatewayTransactionId: status === 'APPROVED' ? 'gw-123' : null,
    gatewayStatusMessage: status === 'APPROVED' ? 'Approved' : null,
    cardBrand: status === 'APPROVED' ? ('VISA' as const) : null,
    cardLastFour: status === 'APPROVED' ? '4242' : null,
    installments: 1,
    shippingAddress: 'Calle 100 # 15-20',
    shippingCity: 'Bogota',
    shippingRegion: 'Cundinamarca',
    shippingPostalCode: '110111',
    createdAt: NOW,
    updatedAt: NOW,
  };
}

function makeDeliveryRow() {
  return {
    id: '44444444-4444-4444-4444-444444444444',
    transactionId: '11111111-1111-1111-1111-111111111111',
    customerId: '33333333-3333-3333-3333-333333333333',
    productId: '22222222-2222-2222-2222-222222222222',
    quantity: 2,
    address: 'Calle 100 # 15-20',
    city: 'Bogota',
    region: 'Cundinamarca',
    postalCode: '110111',
    status: 'ASSIGNED' as const,
    trackingCode: 'DLV-20261128-99887766',
    createdAt: NOW,
    updatedAt: NOW,
  };
}

describe('PrismaSettlementAdapter', () => {
  const baseInput = {
    transactionId: '11111111-1111-1111-1111-111111111111',
    trackingCode: 'DLV-20261128-99887766',
    gatewayTransactionId: 'gw-123',
    gatewayStatusMessage: 'Approved',
    cardBrand: 'VISA' as const,
    cardLastFour: '4242',
    installments: 1,
  };

  function createMockPrisma(
    txMock: Record<string, unknown>,
    rootOverrides: Record<string, unknown> = {},
  ) {
    return {
      $transaction: jest.fn((cb: (tx: unknown) => Promise<unknown>) => cb(txMock)),
      transaction: {
        findUnique: jest.fn(),
      },
      delivery: {
        findUnique: jest.fn(),
      },
      ...rootOverrides,
    } as unknown as PrismaService;
  }

  it('settles a PENDING transaction, decrements stock conditionally, and creates delivery', async () => {
    const txMock = {
      transaction: {
        findUnique: jest.fn().mockResolvedValue(makeTxRow('PENDING')),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        findUniqueOrThrow: jest.fn().mockResolvedValue(makeTxRow('APPROVED')),
      },
      product: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      delivery: {
        create: jest.fn().mockResolvedValue(makeDeliveryRow()),
      },
    };
    const adapter = new PrismaSettlementAdapter(createMockPrisma(txMock));

    const result = await adapter.settleApprovedTransaction(baseInput);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.alreadySettled).toBe(false);
      expect(result.value.transaction.status).toBe('APPROVED');
      expect(result.value.delivery.trackingCode).toBe('DLV-20261128-99887766');
    }
    expect(txMock.product.updateMany).toHaveBeenCalledWith({
      where: {
        id: '22222222-2222-2222-2222-222222222222',
        stock: { gte: 2 },
      },
      data: {
        stock: { decrement: 2 },
      },
    });
  });

  it('returns alreadySettled=true idempotently when transaction is already APPROVED', async () => {
    const txMock = {
      transaction: {
        findUnique: jest.fn().mockResolvedValue(makeTxRow('APPROVED')),
      },
      delivery: {
        findUnique: jest.fn().mockResolvedValue(makeDeliveryRow()),
      },
    };
    const adapter = new PrismaSettlementAdapter(createMockPrisma(txMock));

    const result = await adapter.settleApprovedTransaction(baseInput);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.alreadySettled).toBe(true);
      expect(result.value.delivery.id).toBe('44444444-4444-4444-4444-444444444444');
    }
  });

  it('rolls back and returns InsufficientStockError when conditional stock decrement matches 0 rows', async () => {
    const txMock = {
      transaction: {
        findUnique: jest.fn().mockResolvedValue(makeTxRow('PENDING')),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      product: {
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      delivery: {
        create: jest.fn(),
      },
    };
    const adapter = new PrismaSettlementAdapter(createMockPrisma(txMock));

    const result = await adapter.settleApprovedTransaction(baseInput);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toBeInstanceOf(InsufficientStockError);
    }
    expect(txMock.delivery.create).not.toHaveBeenCalled();
  });

  it('recovers idempotently when a concurrent settlement raises P2002', async () => {
    const p2002 = new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
      code: 'P2002',
      clientVersion: '6.19.3',
      meta: { target: ['transaction_id'] },
    });
    const mockPrisma = createMockPrisma(
      {},
      {
        $transaction: jest.fn().mockRejectedValue(p2002),
        transaction: {
          findUnique: jest.fn().mockResolvedValue(makeTxRow('APPROVED')),
        },
        delivery: {
          findUnique: jest.fn().mockResolvedValue(makeDeliveryRow()),
        },
      },
    );
    const adapter = new PrismaSettlementAdapter(mockPrisma);

    const result = await adapter.settleApprovedTransaction(baseInput);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.alreadySettled).toBe(true);
      expect(result.value.transaction.status).toBe('APPROVED');
    }
  });

  it('returns ConflictError on P2002 when the transaction is not already APPROVED', async () => {
    const p2002 = new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
      code: 'P2002',
      clientVersion: '6.19.3',
      meta: { target: ['tracking_code'] },
    });
    const mockPrisma = createMockPrisma(
      {},
      {
        $transaction: jest.fn().mockRejectedValue(p2002),
        transaction: {
          findUnique: jest.fn().mockResolvedValue(makeTxRow('PENDING')),
        },
        delivery: {
          findUnique: jest.fn().mockResolvedValue(null),
        },
      },
    );
    const adapter = new PrismaSettlementAdapter(mockPrisma);

    const result = await adapter.settleApprovedTransaction(baseInput);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toBeInstanceOf(ConflictError);
    }
  });

  it('returns NotFoundError or InvalidStateTransitionError for missing or DECLINED transactions', async () => {
    const notFoundAdapter = new PrismaSettlementAdapter(
      createMockPrisma({
        transaction: { findUnique: jest.fn().mockResolvedValue(null) },
      }),
    );
    const notFoundResult = await notFoundAdapter.settleApprovedTransaction(baseInput);
    expect(notFoundResult.ok).toBe(false);
    if (!notFoundResult.ok) {
      expect(notFoundResult.error).toBeInstanceOf(NotFoundError);
    }

    const declinedAdapter = new PrismaSettlementAdapter(
      createMockPrisma({
        transaction: { findUnique: jest.fn().mockResolvedValue(makeTxRow('DECLINED')) },
      }),
    );
    const declinedResult = await declinedAdapter.settleApprovedTransaction(baseInput);
    expect(declinedResult.ok).toBe(false);
    if (!declinedResult.ok) {
      expect(declinedResult.error).toBeInstanceOf(InvalidStateTransitionError);
    }
  });

  it('handles transitionResult.count === 0 race both when concurrently APPROVED and when DECLINED', async () => {
    const racedApprovedAdapter = new PrismaSettlementAdapter(
      createMockPrisma({
        transaction: {
          findUnique: jest
            .fn()
            .mockResolvedValueOnce(makeTxRow('PENDING'))
            .mockResolvedValueOnce(makeTxRow('APPROVED'))
            .mockResolvedValueOnce(makeTxRow('APPROVED')),
          updateMany: jest.fn().mockResolvedValue({ count: 0 }),
        },
        delivery: {
          findUnique: jest.fn().mockResolvedValue(makeDeliveryRow()),
        },
      }),
    );
    const racedApproved = await racedApprovedAdapter.settleApprovedTransaction(baseInput);
    expect(racedApproved.ok && racedApproved.value.alreadySettled).toBe(true);

    const racedDeclinedAdapter = new PrismaSettlementAdapter(
      createMockPrisma({
        transaction: {
          findUnique: jest
            .fn()
            .mockResolvedValueOnce(makeTxRow('PENDING'))
            .mockResolvedValueOnce(makeTxRow('DECLINED')),
          updateMany: jest.fn().mockResolvedValue({ count: 0 }),
        },
        delivery: {
          findUnique: jest.fn().mockResolvedValue(null),
        },
      }),
    );
    const racedDeclined = await racedDeclinedAdapter.settleApprovedTransaction(baseInput);
    expect(!racedDeclined.ok && racedDeclined.error instanceof InvalidStateTransitionError).toBe(
      true,
    );

    const missingDeliveryAdapter = new PrismaSettlementAdapter(
      createMockPrisma({
        transaction: {
          findUnique: jest.fn().mockResolvedValue(makeTxRow('APPROVED')),
        },
        delivery: {
          findUnique: jest.fn().mockResolvedValue(null),
        },
      }),
    );
    expect((await missingDeliveryAdapter.settleApprovedTransaction(baseInput)).ok).toBe(false);
  });
});
