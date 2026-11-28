import {
  detectCardBrand,
  formatCardNumber,
  formatExpiryInput,
  parseAndValidateExpiry,
  stripDigits,
  validateCardholderName,
  validateCvc,
  validateLuhn,
} from './card.validators';

describe('Credit Card Validators & Formatters', () => {
  it('detects Visa and MasterCard (51-55 and 2221-2720) brands accurately', () => {
    expect(detectCardBrand('4242 4242 4242 4242')).toBe('VISA');
    expect(detectCardBrand('5424 1800 0000 0000')).toBe('MASTERCARD');
    expect(detectCardBrand('2221 0000 0000 0004')).toBe('MASTERCARD');
    expect(detectCardBrand('3782 822463 10005')).toBeNull();
    expect(detectCardBrand('')).toBeNull();
  });

  it('validates card numbers with Luhn checksum and rejects invalid numbers', () => {
    expect(validateLuhn('4242 4242 4242 4242')).toBe(true);
    expect(validateLuhn('5555 5555 5555 4444')).toBe(true);
    expect(validateLuhn('4242 4242 4242 4243')).toBe(false);
    expect(validateLuhn('1234')).toBe(false);
  });

  it('formats card numbers up to 19 digits and expiry inputs cleanly', () => {
    expect(stripDigits('4242-4242 4242')).toBe('424242424242');
    expect(formatCardNumber('4242424242424242')).toBe('4242 4242 4242 4242');
    expect(formatCardNumber('424242424242424212399')).toBe('4242 4242 4242 4242 123');
    expect(formatExpiryInput('12')).toBe('12');
    expect(formatExpiryInput('1229')).toBe('12/29');
  });

  it('validates card expiration dates against reference date', () => {
    const refDate = new Date(2026, 10, 28); // Nov 2026

    expect(parseAndValidateExpiry('11/26', refDate)).toEqual({
      valid: true,
      month: '11',
      year: '26',
    });
    expect(parseAndValidateExpiry('12/28', refDate).valid).toBe(true);
    expect(parseAndValidateExpiry('10/26', refDate).valid).toBe(false);
    expect(parseAndValidateExpiry('12/25', refDate).valid).toBe(false);
    expect(parseAndValidateExpiry('13/28', refDate).valid).toBe(false);
    expect(parseAndValidateExpiry('1228', refDate).valid).toBe(false);
  });

  it('validates CVC and cardholder name', () => {
    expect(validateCvc('123')).toBe(true);
    expect(validateCvc('12')).toBe(false);
    expect(validateCvc('1234')).toBe(false);
    expect(validateCvc('abc')).toBe(false);

    expect(validateCardholderName('Laura Gomez')).toBe(true);
    expect(validateCardholderName('Ana')).toBe(false);
    expect(validateCardholderName('Laura 1234')).toBe(false);
  });
});
