import { err, ok, Result } from '../../shared/rop';
import { ValidationError } from '../errors';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface CustomerProps {
  readonly id: string;
  readonly fullName: string;
  readonly email: string;
  readonly phone: string;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export class Customer {
  public readonly id: string;
  public readonly fullName: string;
  public readonly email: string;
  public readonly phone: string;
  public readonly createdAt: Date;
  public readonly updatedAt: Date;

  private constructor(props: CustomerProps) {
    this.id = props.id;
    this.fullName = props.fullName;
    this.email = props.email;
    this.phone = props.phone;
    this.createdAt = props.createdAt;
    this.updatedAt = props.updatedAt;
  }

  public static create(props: CustomerProps): Result<Customer, ValidationError> {
    const fullName = props.fullName.trim();
    const email = props.email.trim().toLowerCase();
    const phone = props.phone.trim();

    if (!props.id.trim()) {
      return err(new ValidationError('Customer id is required'));
    }
    if (fullName.length < 2 || fullName.length > 150) {
      return err(new ValidationError('Customer full name must be between 2 and 150 characters'));
    }
    if (!EMAIL_REGEX.test(email)) {
      return err(new ValidationError('Customer email must be a valid email address'));
    }
    if (phone.length < 7 || phone.length > 30) {
      return err(new ValidationError('Customer phone must be between 7 and 30 characters'));
    }

    return ok(
      new Customer({
        ...props,
        fullName,
        email,
        phone,
      }),
    );
  }
}
