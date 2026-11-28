import { CustomerDeliveryInfo } from '../features/checkout/checkout.types';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type DeliveryFormErrors = Partial<Record<keyof CustomerDeliveryInfo, string>>;

export function validateDeliveryForm(info: CustomerDeliveryInfo): DeliveryFormErrors {
  const errors: DeliveryFormErrors = {};

  if (info.fullName.trim().length < 2 || info.fullName.trim().length > 150) {
    errors.fullName = 'Full name must be between 2 and 150 characters';
  }
  if (!EMAIL_REGEX.test(info.email.trim())) {
    errors.email = 'Enter a valid email address';
  }
  if (info.phone.trim().length < 7 || info.phone.trim().length > 30) {
    errors.phone = 'Enter a valid phone number';
  }
  if (info.address.trim().length < 5 || info.address.trim().length > 200) {
    errors.address = 'Address must be at least 5 characters';
  }
  if (info.city.trim().length < 2 || info.city.trim().length > 100) {
    errors.city = 'City is required';
  }
  if (info.region.trim().length < 2 || info.region.trim().length > 100) {
    errors.region = 'Department / Region is required';
  }
  if (info.postalCode.trim().length < 3 || info.postalCode.trim().length > 20) {
    errors.postalCode = 'Postal code must be between 3 and 20 characters';
  }

  return errors;
}
