import { CardBrand } from '../features/checkout/checkout.types';

export function stripDigits(value: string): string {
  return value.replace(/\D/g, '');
}

export function detectCardBrand(rawCardNumber: string): CardBrand | null {
  const digits = stripDigits(rawCardNumber);
  if (!digits) {
    return null;
  }

  if (digits.startsWith('4')) {
    return 'VISA';
  }

  const firstTwo = Number(digits.slice(0, 2));
  if (digits.length >= 2 && firstTwo >= 51 && firstTwo <= 55) {
    return 'MASTERCARD';
  }

  const firstFour = Number(digits.slice(0, 4));
  if (digits.length >= 4 && firstFour >= 2221 && firstFour <= 2720) {
    return 'MASTERCARD';
  }

  return null;
}

export function validateLuhn(rawCardNumber: string): boolean {
  const digits = stripDigits(rawCardNumber);
  if (digits.length < 13 || digits.length > 19) {
    return false;
  }

  let sum = 0;
  let shouldDouble = false;

  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let digit = Number(digits[i]);
    if (shouldDouble) {
      digit *= 2;
      if (digit > 9) {
        digit -= 9;
      }
    }
    sum += digit;
    shouldDouble = !shouldDouble;
  }

  return sum % 10 === 0;
}

export function formatCardNumber(rawValue: string): string {
  const digits = stripDigits(rawValue).slice(0, 19);
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
}

export function formatExpiryInput(rawValue: string): string {
  const digits = stripDigits(rawValue).slice(0, 4);
  if (digits.length <= 2) {
    return digits;
  }
  return `${digits.slice(0, 2)}/${digits.slice(2)}`;
}

export interface ExpiryValidationResult {
  readonly valid: boolean;
  readonly month: string;
  readonly year: string;
  readonly error?: string;
}

export function parseAndValidateExpiry(
  rawExpiry: string,
  now: Date = new Date(),
): ExpiryValidationResult {
  const match = rawExpiry.trim().match(/^(\d{2})\/(\d{2})$/);
  if (!match) {
    return { valid: false, month: '', year: '', error: 'Usa el formato MM/AA' };
  }

  const monthStr = match[1];
  const yearStr = match[2];
  const monthNum = Number(monthStr);
  const fullYear = 2000 + Number(yearStr);

  if (monthNum < 1 || monthNum > 12) {
    return { valid: false, month: monthStr, year: yearStr, error: 'Mes de expiración inválido' };
  }

  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;

  if (fullYear < currentYear || (fullYear === currentYear && monthNum < currentMonth)) {
    return { valid: false, month: monthStr, year: yearStr, error: 'La tarjeta está vencida' };
  }

  return { valid: true, month: monthStr, year: yearStr };
}

export function validateCvc(rawCvc: string): boolean {
  return /^\d{3}$/.test(rawCvc.trim());
}

export function validateCardholderName(name: string): boolean {
  const trimmed = name.trim();
  return trimmed.length >= 5 && trimmed.length <= 120 && /^[A-Za-zÀ-ÿ\s'.-]+$/.test(trimmed);
}
