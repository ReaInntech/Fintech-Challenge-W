import { InvalidStateTransitionError, ValidationError } from '../errors';
import { DeliveryAddress, MoneyCents, TransactionStatus } from '../value-objects';
import { Transaction, TransactionProps } from './transaction.entity';

function buildValidProps(overrides: Partial<TransactionProps> = {}): TransactionProps {
  const productAmount = MoneyCents.create(28900000);
  const baseFee = MoneyCents.create(300000);
  const deliveryFee = MoneyCents.create(1200000);
  const totalAmount = MoneyCents.create(30400000);
  const address = DeliveryAddress.create({
    address: 'Calle 100 # 15-20',
    city: 'Bogota',
    region: 'Cundinamarca',
    postalCode: '110111',
  });

  if (!productAmount.ok || !baseFee.ok || !deliveryFee.ok || !totalAmount.ok || !address.ok) {
    throw new Error('Failed to build test fixture');
  }

  return {
    id: '11111111-1111-1111-1111-111111111111',
    reference: 'TXN-20261128-ABCDEF12',
    productId: '22222222-2222-2222-2222-222222222222',
    customerId: '33333333-3333-3333-3333-333333333333',
    quantity: 1,
    productAmountInCents: productAmount.value,
    baseFeeInCents: baseFee.value,
    deliveryFeeInCents: deliveryFee.value,
    totalAmountInCents: totalAmount.value,
    currency: 'COP',
    status: 'PENDING',
    gatewayTransactionId: null,
    gatewayStatusMessage: null,
    cardBrand: null,
    cardLastFour: null,
    installments: 1,
    shippingAddress: address.value,
    createdAt: new Date('2026-11-28T16:00:00Z'),
    updatedAt: new Date('2026-11-28T16:00:00Z'),
    ...overrides,
  };
}

describe('Transaction', () => {
  it('creates a valid PENDING transaction', () => {
    const result = Transaction.create(buildValidProps());

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.status).toBe('PENDING');
      expect(result.value.isFinal()).toBe(false);
      expect(result.value.canTransitionTo('APPROVED')).toBe(true);
      expect(result.value.canTransitionTo('PENDING')).toBe(false);
    }
  });

  it('rejects mismatched totalAmountInCents', () => {
    const wrongTotal = MoneyCents.create(99999999);
    expect(wrongTotal.ok).toBe(true);
    if (!wrongTotal.ok) {
      return;
    }

    const result = Transaction.create(buildValidProps({ totalAmountInCents: wrongTotal.value }));

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toBeInstanceOf(ValidationError);
    }
  });

  it('rejects invalid quantity, installments, and cardLastFour', () => {
    expect(Transaction.create(buildValidProps({ quantity: 0 })).ok).toBe(false);
    expect(Transaction.create(buildValidProps({ installments: 0 })).ok).toBe(false);
    expect(Transaction.create(buildValidProps({ installments: 37 })).ok).toBe(false);
    expect(Transaction.create(buildValidProps({ cardLastFour: '12ab' })).ok).toBe(false);
  });

  it('transitions from PENDING to terminal states and blocks further transitions', () => {
    const pending = Transaction.create(buildValidProps());
    expect(pending.ok).toBe(true);
    if (!pending.ok) {
      return;
    }

    const approved = pending.value.transitionTo('APPROVED', {
      gatewayTransactionId: 'gw-tx-100',
      gatewayStatusMessage: 'Approved',
      cardBrand: 'VISA',
      cardLastFour: '4242',
      installments: 3,
    });

    expect(approved.ok).toBe(true);
    if (!approved.ok) {
      return;
    }
    expect(approved.value.status).toBe('APPROVED');
    expect(approved.value.isFinal()).toBe(true);
    expect(approved.value.cardBrand).toBe('VISA');
    expect(approved.value.cardLastFour).toBe('4242');
    expect(approved.value.installments).toBe(3);

    const terminalTargets: TransactionStatus[] = ['PENDING', 'APPROVED', 'DECLINED', 'ERROR'];
    for (const next of terminalTargets) {
      const retry = approved.value.transitionTo(next);
      expect(retry.ok).toBe(false);
      if (!retry.ok) {
        expect(retry.error).toBeInstanceOf(InvalidStateTransitionError);
      }
    }
  });
});
