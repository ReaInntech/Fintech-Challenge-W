import { err, ok, Result } from '../../shared/rop';
import { ValidationError } from '../errors';

export interface DeliveryAddressProps {
  readonly address: string;
  readonly city: string;
  readonly region: string;
  readonly postalCode: string;
}

export class DeliveryAddress {
  public readonly address: string;
  public readonly city: string;
  public readonly region: string;
  public readonly postalCode: string;

  private constructor(props: DeliveryAddressProps) {
    this.address = props.address;
    this.city = props.city;
    this.region = props.region;
    this.postalCode = props.postalCode;
  }

  public static create(props: DeliveryAddressProps): Result<DeliveryAddress, ValidationError> {
    const address = props.address.trim();
    const city = props.city.trim();
    const region = props.region.trim();
    const postalCode = props.postalCode.trim();

    if (address.length < 5 || address.length > 200) {
      return err(new ValidationError('Shipping address must be between 5 and 200 characters'));
    }
    if (city.length < 2 || city.length > 100) {
      return err(new ValidationError('Shipping city must be between 2 and 100 characters'));
    }
    if (region.length < 2 || region.length > 100) {
      return err(new ValidationError('Shipping region must be between 2 and 100 characters'));
    }
    if (postalCode.length < 3 || postalCode.length > 20) {
      return err(new ValidationError('Postal code must be between 3 and 20 characters'));
    }

    return ok(new DeliveryAddress({ address, city, region, postalCode }));
  }
}
