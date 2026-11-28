import { formatCopFromCents } from './currency';
import { validateDeliveryForm } from './delivery.validators';

describe('Delivery Validators & COP Currency Formatter', () => {
  it('formats COP integer cents cleanly with dot thousand separators', () => {
    expect(formatCopFromCents(28900000)).toBe('$289.000 COP');
    expect(formatCopFromCents(300000)).toBe('$3.000 COP');
    expect(formatCopFromCents(0)).toBe('$0 COP');
    expect(formatCopFromCents(-500)).toBe('$0 COP');
    expect(formatCopFromCents(Number.NaN)).toBe('$0 COP');
  });

  it('validates delivery form fields and returns specific errors when invalid', () => {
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
      phone: '123',
      address: '123',
      city: 'X',
      region: 'Y',
      postalCode: '12',
    });
    expect(Object.keys(invalidErrors)).toHaveLength(7);
  });
});
