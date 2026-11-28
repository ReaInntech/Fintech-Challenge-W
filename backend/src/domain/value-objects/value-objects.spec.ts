import { ValidationError } from '../errors';
import { DeliveryAddress } from './delivery-address.vo';
import { isDeliveryStatus } from './delivery-status.vo';
import { generateReferenceCode, isValidReferenceCode } from './reference-code.vo';
import {
  canTransitionTransactionStatus,
  isFinalTransactionStatus,
  isTransactionStatus,
} from './transaction-status.vo';

describe('Domain Value Objects', () => {
  describe('DeliveryAddress', () => {
    const valid = {
      address: '  Calle 100 # 15-20  ',
      city: ' Bogota ',
      region: ' Cundinamarca ',
      postalCode: ' 110111 ',
    };

    it('trims and validates valid shipping addresses', () => {
      const result = DeliveryAddress.create(valid);
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.value.address).toBe('Calle 100 # 15-20');
        expect(result.value.city).toBe('Bogota');
        expect(result.value.region).toBe('Cundinamarca');
        expect(result.value.postalCode).toBe('110111');
      }
    });

    it('rejects out-of-range address, city, region, or postalCode', () => {
      const cases = [
        { ...valid, address: '123' },
        { ...valid, city: 'A' },
        { ...valid, region: 'B' },
        { ...valid, postalCode: '12' },
      ];
      for (const payload of cases) {
        const result = DeliveryAddress.create(payload);
        expect(result.ok).toBe(false);
        if (!result.ok) {
          expect(result.error).toBeInstanceOf(ValidationError);
        }
      }
    });
  });

  describe('ReferenceCode', () => {
    it('generates and validates TXN and DLV reference codes', () => {
      const date = new Date('2026-11-28T15:00:00Z');
      const txn = generateReferenceCode('TXN', date, 'abcdef12');
      const dlv = generateReferenceCode('DLV', date);

      expect(txn).toBe('TXN-20261128-ABCDEF12');
      expect(isValidReferenceCode('TXN', txn)).toBe(true);
      expect(isValidReferenceCode('DLV', txn)).toBe(false);
      expect(isValidReferenceCode('DLV', dlv)).toBe(true);
      expect(isValidReferenceCode('TXN', 'INVALID')).toBe(false);
    });
  });

  describe('TransactionStatus and DeliveryStatus', () => {
    it('validates known statuses and allowed transitions', () => {
      expect(isTransactionStatus('PENDING')).toBe(true);
      expect(isTransactionStatus('APPROVED')).toBe(true);
      expect(isTransactionStatus('UNKNOWN')).toBe(false);

      expect(isFinalTransactionStatus('PENDING')).toBe(false);
      expect(isFinalTransactionStatus('APPROVED')).toBe(true);
      expect(isFinalTransactionStatus('VOIDED')).toBe(true);

      expect(canTransitionTransactionStatus('PENDING', 'APPROVED')).toBe(true);
      expect(canTransitionTransactionStatus('PENDING', 'DECLINED')).toBe(true);
      expect(canTransitionTransactionStatus('PENDING', 'PENDING')).toBe(false);
      expect(canTransitionTransactionStatus('APPROVED', 'DECLINED')).toBe(false);

      expect(isDeliveryStatus('ASSIGNED')).toBe(true);
      expect(isDeliveryStatus('DELIVERED')).toBe(true);
      expect(isDeliveryStatus('CANCELLED')).toBe(false);
    });
  });
});
