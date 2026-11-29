import {
  COLOMBIA_COUNTRY,
  COLOMBIA_DEPARTMENTS,
  COLOMBIA_PHONE_PREFIX,
  extractColombiaLocalPhone,
  formatColombiaFullPhone,
} from './colombia-departments';
import { formatCopFromCents } from './currency';
import { validateDeliveryForm } from './delivery.validators';

describe('Delivery Validators, Colombia Helpers & COP Currency Formatter', () => {
  it('formats COP integer cents cleanly with dot thousand separators', () => {
    expect(formatCopFromCents(28900000)).toBe('$289.000 COP');
    expect(formatCopFromCents(300000)).toBe('$3.000 COP');
    expect(formatCopFromCents(0)).toBe('$0 COP');
    expect(formatCopFromCents(-500)).toBe('$0 COP');
    expect(formatCopFromCents(Number.NaN)).toBe('$0 COP');
  });

  it('exposes all 33 Colombian departments and normalizes +57 local phone numbers', () => {
    expect(COLOMBIA_COUNTRY).toBe('Colombia');
    expect(COLOMBIA_PHONE_PREFIX).toBe('+57');
    expect(COLOMBIA_DEPARTMENTS).toHaveLength(33);
    expect(COLOMBIA_DEPARTMENTS).toContain('Bogotá D.C.');
    expect(COLOMBIA_DEPARTMENTS).toContain('Cundinamarca');
    expect(COLOMBIA_DEPARTMENTS).toContain('Antioquia');

    expect(extractColombiaLocalPhone('+573001234567')).toBe('3001234567');
    expect(extractColombiaLocalPhone('573001234567')).toBe('3001234567');
    expect(extractColombiaLocalPhone('300 123-456799')).toBe('3001234567');
    expect(formatColombiaFullPhone('3001234567')).toBe('+573001234567');
    expect(formatColombiaFullPhone('   ')).toBe('');
  });

  it('validates delivery form fields and returns specific Spanish errors when invalid', () => {
    const validErrors = validateDeliveryForm({
      fullName: 'Laura Gomez',
      email: 'laura@example.com',
      phone: '+573001234567',
      address: 'Calle 100 # 15-20',
      city: 'Bogota',
      region: 'Cundinamarca',
      postalCode: '110111',
    });
    expect(validErrors).toEqual({});

    const invalidErrors = validateDeliveryForm({
      fullName: 'A',
      email: 'bad-email',
      phone: '+57123',
      address: '123',
      city: 'X',
      region: '',
      postalCode: '12',
    });
    expect(Object.keys(invalidErrors)).toHaveLength(7);
    expect(invalidErrors.phone).toMatch(/teléfono colombiano válido/i);
    expect(invalidErrors.region).toMatch(/selecciona un departamento/i);
  });
});
