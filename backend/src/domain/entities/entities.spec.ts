import { ValidationError } from '../errors';
import { DeliveryAddress, MoneyCents } from '../value-objects';
import { Customer } from './customer.entity';
import { Delivery } from './delivery.entity';
import { Product } from './product.entity';

const NOW = new Date('2026-11-28T16:00:00Z');

describe('Domain Entities', () => {
  describe('Product', () => {
    const validPrice = MoneyCents.create(15900000);
    const zeroPrice = MoneyCents.create(0);
    if (!validPrice.ok || !zeroPrice.ok) {
      throw new Error('Invalid fixture');
    }

    const baseProps = {
      id: '22222222-2222-2222-2222-222222222222',
      sku: 'TECH-DK-005',
      name: 'USB-C Hub',
      description: 'Portable hub',
      priceInCents: validPrice.value,
      imageUrl: '/images/products/tech-dk-005.svg',
      stock: 3,
      createdAt: NOW,
      updatedAt: NOW,
    };

    it('creates valid products, checks stock, and calculates subtotals', () => {
      const result = Product.create(baseProps);
      expect(result.ok).toBe(true);
      if (!result.ok) {
        return;
      }

      expect(result.value.hasStockFor(2)).toBe(true);
      expect(result.value.hasStockFor(4)).toBe(false);
      expect(result.value.hasStockFor(0)).toBe(false);

      const subtotal = result.value.calculateSubtotal(2);
      expect(subtotal.ok).toBe(true);
      if (subtotal.ok) {
        expect(subtotal.value.cents).toBe(31800000);
      }

      const invalidSubtotal = result.value.calculateSubtotal(0);
      expect(invalidSubtotal.ok).toBe(false);
    });

    it('rejects invalid product fields', () => {
      const cases = [
        { ...baseProps, id: '' },
        { ...baseProps, sku: '  ' },
        { ...baseProps, name: '' },
        { ...baseProps, description: '' },
        { ...baseProps, priceInCents: zeroPrice.value },
        { ...baseProps, imageUrl: '' },
        { ...baseProps, stock: -1 },
      ];
      for (const props of cases) {
        const result = Product.create(props);
        expect(result.ok).toBe(false);
        if (!result.ok) {
          expect(result.error).toBeInstanceOf(ValidationError);
        }
      }
    });
  });

  describe('Customer', () => {
    const baseProps = {
      id: '33333333-3333-3333-3333-333333333333',
      fullName: '  Laura Gomez ',
      email: ' Laura@Example.COM ',
      phone: ' +573001234567 ',
      createdAt: NOW,
      updatedAt: NOW,
    };

    it('normalizes email and validates customer fields', () => {
      const result = Customer.create(baseProps);
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.value.fullName).toBe('Laura Gomez');
        expect(result.value.email).toBe('laura@example.com');
        expect(result.value.phone).toBe('+573001234567');
      }

      expect(Customer.create({ ...baseProps, id: '' }).ok).toBe(false);
      expect(Customer.create({ ...baseProps, fullName: 'A' }).ok).toBe(false);
      expect(Customer.create({ ...baseProps, email: 'not-an-email' }).ok).toBe(false);
      expect(Customer.create({ ...baseProps, phone: '123' }).ok).toBe(false);
    });
  });

  describe('Delivery', () => {
    const address = DeliveryAddress.create({
      address: 'Calle 100 # 15-20',
      city: 'Bogota',
      region: 'Cundinamarca',
      postalCode: '110111',
    });
    if (!address.ok) {
      throw new Error('Invalid fixture');
    }

    const baseProps = {
      id: '44444444-4444-4444-4444-444444444444',
      transactionId: '11111111-1111-1111-1111-111111111111',
      customerId: '33333333-3333-3333-3333-333333333333',
      productId: '22222222-2222-2222-2222-222222222222',
      quantity: 1,
      address: address.value,
      status: 'ASSIGNED' as const,
      trackingCode: 'DLV-20261128-99887766',
      createdAt: NOW,
      updatedAt: NOW,
    };

    it('validates delivery creation and rejects invalid fields', () => {
      const okDelivery = Delivery.create(baseProps);
      expect(okDelivery.ok).toBe(true);

      expect(Delivery.create({ ...baseProps, id: '' }).ok).toBe(false);
      expect(Delivery.create({ ...baseProps, customerId: '' }).ok).toBe(false);
      expect(Delivery.create({ ...baseProps, quantity: 0 }).ok).toBe(false);
      expect(Delivery.create({ ...baseProps, trackingCode: '  ' }).ok).toBe(false);
    });
  });
});
