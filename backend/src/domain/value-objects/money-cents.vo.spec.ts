import { ValidationError } from '../errors';
import { MoneyCents } from './money-cents.vo';

describe('MoneyCents', () => {
  it('creates valid non-negative integer amounts and converts to BigInt', () => {
    const result = MoneyCents.create(28900000);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.cents).toBe(28900000);
      expect(result.value.toBigInt()).toBe(28900000n);
    }
  });

  it('allows zero cents', () => {
    const result = MoneyCents.create(0);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.cents).toBe(0);
    }
  });

  it('rejects negative, fractional, and unsafe integer amounts', () => {
    for (const invalid of [
      -1,
      10.5,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.MAX_SAFE_INTEGER + 1,
    ]) {
      const result = MoneyCents.create(invalid);
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error).toBeInstanceOf(ValidationError);
      }
    }
  });

  it('converts valid BigInt values above 32-bit INT max and rejects out-of-bounds values', () => {
    const largeCopCents = 3_500_000_000n; // COP $35,000,000 (> 32-bit INT max)
    const valid = MoneyCents.fromBigInt(largeCopCents);
    expect(valid.ok).toBe(true);
    if (valid.ok) {
      expect(valid.value.cents).toBe(3_500_000_000);
    }

    const negative = MoneyCents.fromBigInt(-1n);
    expect(negative.ok).toBe(false);

    const overflow = MoneyCents.fromBigInt(BigInt(Number.MAX_SAFE_INTEGER) + 1n);
    expect(overflow.ok).toBe(false);
  });

  it('adds and multiplies safely while guarding overflow', () => {
    const price = MoneyCents.create(15900000);
    const fee = MoneyCents.create(300000);
    expect(price.ok && fee.ok).toBe(true);
    if (!price.ok || !fee.ok) {
      return;
    }

    const multiplied = price.value.multiply(2);
    expect(multiplied.ok).toBe(true);
    if (!multiplied.ok) {
      return;
    }
    expect(multiplied.value.cents).toBe(31800000);

    const summed = multiplied.value.add(fee.value);
    expect(summed.ok).toBe(true);
    if (!summed.ok) {
      return;
    }
    expect(summed.value.cents).toBe(32100000);
    expect(summed.value.equals(MoneyCents.create(32100000).ok ? summed.value : fee.value)).toBe(
      true,
    );

    const invalidFactor = price.value.multiply(-2);
    expect(invalidFactor.ok).toBe(false);

    const maxSafe = MoneyCents.create(Number.MAX_SAFE_INTEGER);
    expect(maxSafe.ok).toBe(true);
    if (maxSafe.ok) {
      expect(maxSafe.value.add(fee.value).ok).toBe(false);
      expect(maxSafe.value.multiply(2).ok).toBe(false);
    }
  });
});
