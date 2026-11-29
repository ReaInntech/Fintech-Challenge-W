import { CustomerDeliveryInfo } from '../features/checkout/checkout.types';
import { extractColombiaLocalPhone } from './colombia-departments';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type DeliveryFormErrors = Partial<Record<keyof CustomerDeliveryInfo, string>>;

export function validateDeliveryForm(info: CustomerDeliveryInfo): DeliveryFormErrors {
  const errors: DeliveryFormErrors = {};

  if (info.fullName.trim().length < 2 || info.fullName.trim().length > 150) {
    errors.fullName = 'El nombre completo debe tener entre 2 y 150 caracteres';
  }
  if (!EMAIL_REGEX.test(info.email.trim())) {
    errors.email = 'Ingresa un correo electrónico válido';
  }
  const localPhone = extractColombiaLocalPhone(info.phone);
  if (localPhone.length < 7 || localPhone.length > 10) {
    errors.phone = 'Ingresa un número de teléfono colombiano válido (7 a 10 dígitos)';
  }
  if (info.address.trim().length < 5 || info.address.trim().length > 200) {
    errors.address = 'La dirección debe tener al menos 5 caracteres';
  }
  if (info.city.trim().length < 2 || info.city.trim().length > 100) {
    errors.city = 'La ciudad es obligatoria';
  }
  if (info.region.trim().length < 2 || info.region.trim().length > 100) {
    errors.region = 'Selecciona un departamento';
  }
  if (info.postalCode.trim().length < 3 || info.postalCode.trim().length > 20) {
    errors.postalCode = 'El código postal debe tener entre 3 y 20 caracteres';
  }

  return errors;
}
