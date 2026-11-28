import { err, ok, Result } from '../../shared/rop';
import { ValidationError } from '../errors';

const MAX_SAFE_BIGINT = BigInt(Number.MAX_SAFE_INTEGER);

export class MoneyCents {
  public readonly cents: number;

  private constructor(cents: number) {
    this.cents = cents;
  }

  public static create(cents: number): Result<MoneyCents, ValidationError> {
    if (!Number.isSafeInteger(cents) || cents < 0) {
      return err(
        new ValidationError('Money amount in cents must be a non-negative safe integer', { cents }),
      );
    }
    return ok(new MoneyCents(cents));
  }

  public static fromBigInt(value: bigint): Result<MoneyCents, ValidationError> {
    if (value < 0n || value > MAX_SAFE_BIGINT) {
      return err(
        new ValidationError('Money amount in cents exceeds safe integer bounds', {
          value: value.toString(),
        }),
      );
    }
    return ok(new MoneyCents(Number(value)));
  }

  public toBigInt(): bigint {
    return BigInt(this.cents);
  }

  public add(other: MoneyCents): Result<MoneyCents, ValidationError> {
    const sum = this.toBigInt() + other.toBigInt();
    return MoneyCents.fromBigInt(sum);
  }

  public multiply(factor: number): Result<MoneyCents, ValidationError> {
    if (!Number.isSafeInteger(factor) || factor < 0) {
      return err(new ValidationError('Multiplier must be a non-negative safe integer', { factor }));
    }
    const product = this.toBigInt() * BigInt(factor);
    return MoneyCents.fromBigInt(product);
  }

  public equals(other: MoneyCents): boolean {
    return this.cents === other.cents;
  }
}
