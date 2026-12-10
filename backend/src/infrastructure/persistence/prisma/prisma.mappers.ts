import {
  Customer as PrismaCustomer,
  Delivery as PrismaDelivery,
  Product as PrismaProduct,
  Transaction as PrismaTransaction,
} from '@prisma/client';
import { CardBrand, Customer, Delivery, Product, Transaction } from '../../../domain/entities';
import { ValidationError } from '../../../domain/errors';
import {
  DeliveryAddress,
  DeliveryStatus,
  isDeliveryStatus,
  isTransactionStatus,
  MoneyCents,
} from '../../../domain/value-objects';
import { err, Result } from '../../../shared/rop';

export function toDomainProduct(row: PrismaProduct): Result<Product, ValidationError> {
  const priceResult = MoneyCents.fromBigInt(row.priceInCents);
  if (!priceResult.ok) {
    return priceResult;
  }

  return Product.create({
    id: row.id,
    sku: row.sku,
    name: row.name,
    description: row.description,
    priceInCents: priceResult.value,
    imageUrl: row.imageUrl,
    stock: row.stock,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  });
}

export function toDomainCustomer(row: PrismaCustomer): Result<Customer, ValidationError> {
  return Customer.create({
    id: row.id,
    fullName: row.fullName,
    email: row.email,
    phone: row.phone,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  });
}

export function toDomainTransaction(row: PrismaTransaction): Result<Transaction, ValidationError> {
  const productAmount = MoneyCents.fromBigInt(row.productAmountInCents);
  if (!productAmount.ok) {
    return productAmount;
  }

  const vatAmount = MoneyCents.fromBigInt(row.vatAmountInCents);
  if (!vatAmount.ok) {
    return vatAmount;
  }

  const baseFee = MoneyCents.fromBigInt(row.baseFeeInCents);
  if (!baseFee.ok) {
    return baseFee;
  }

  const deliveryFee = MoneyCents.fromBigInt(row.deliveryFeeInCents);
  if (!deliveryFee.ok) {
    return deliveryFee;
  }

  const totalAmount = MoneyCents.fromBigInt(row.totalAmountInCents);
  if (!totalAmount.ok) {
    return totalAmount;
  }

  const address = DeliveryAddress.create({
    address: row.shippingAddress,
    city: row.shippingCity,
    region: row.shippingRegion,
    postalCode: row.shippingPostalCode,
  });
  if (!address.ok) {
    return address;
  }

  if (!isTransactionStatus(row.status)) {
    return err(new ValidationError(`Unsupported transaction status: ${String(row.status)}`));
  }

  if (row.currency !== 'COP') {
    return err(new ValidationError(`Unsupported transaction currency: ${row.currency}`));
  }

  const cardBrand: CardBrand | null =
    row.cardBrand === 'VISA' || row.cardBrand === 'MASTERCARD' ? row.cardBrand : null;

  return Transaction.create({
    id: row.id,
    reference: row.reference,
    productId: row.productId,
    customerId: row.customerId,
    quantity: row.quantity,
    productAmountInCents: productAmount.value,
    vatAmountInCents: vatAmount.value,
    baseFeeInCents: baseFee.value,
    deliveryFeeInCents: deliveryFee.value,
    totalAmountInCents: totalAmount.value,
    currency: 'COP',
    status: row.status,
    gatewayTransactionId: row.gatewayTransactionId,
    gatewayStatusMessage: row.gatewayStatusMessage,
    cardBrand,
    cardLastFour: row.cardLastFour,
    installments: row.installments,
    shippingAddress: address.value,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  });
}

export function toDomainDelivery(row: PrismaDelivery): Result<Delivery, ValidationError> {
  const address = DeliveryAddress.create({
    address: row.address,
    city: row.city,
    region: row.region,
    postalCode: row.postalCode,
  });
  if (!address.ok) {
    return address;
  }

  if (!isDeliveryStatus(row.status)) {
    return err(new ValidationError(`Unsupported delivery status: ${String(row.status)}`));
  }

  const status: DeliveryStatus = row.status;

  return Delivery.create({
    id: row.id,
    transactionId: row.transactionId,
    customerId: row.customerId,
    productId: row.productId,
    quantity: row.quantity,
    address: address.value,
    status,
    trackingCode: row.trackingCode,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  });
}
