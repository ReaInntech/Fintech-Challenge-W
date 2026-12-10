import { Customer, Delivery, Product, Transaction } from '../../../domain/entities';

export interface ProductResponseDto {
  readonly id: string;
  readonly sku: string;
  readonly name: string;
  readonly description: string;
  readonly priceInCents: number;
  readonly imageUrl: string;
  readonly stock: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface CustomerResponseDto {
  readonly id: string;
  readonly fullName: string;
  readonly email: string;
  readonly phone: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface TransactionResponseDto {
  readonly id: string;
  readonly reference: string;
  readonly productId: string;
  readonly customerId: string;
  readonly quantity: number;
  readonly productAmountInCents: number;
  readonly vatAmountInCents: number;
  readonly baseFeeInCents: number;
  readonly deliveryFeeInCents: number;
  readonly totalAmountInCents: number;
  readonly currency: 'COP';
  readonly status: string;
  readonly gatewayTransactionId: string | null;
  readonly gatewayStatusMessage: string | null;
  readonly cardBrand: string | null;
  readonly cardLastFour: string | null;
  readonly installments: number;
  readonly shippingAddress: {
    readonly address: string;
    readonly city: string;
    readonly region: string;
    readonly postalCode: string;
  };
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface DeliveryResponseDto {
  readonly id: string;
  readonly transactionId: string;
  readonly customerId: string;
  readonly productId: string;
  readonly quantity: number;
  readonly address: string;
  readonly city: string;
  readonly region: string;
  readonly postalCode: string;
  readonly status: string;
  readonly trackingCode: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export function serializeProduct(product: Product): ProductResponseDto {
  return {
    id: product.id,
    sku: product.sku,
    name: product.name,
    description: product.description,
    priceInCents: product.priceInCents.cents,
    imageUrl: product.imageUrl,
    stock: product.stock,
    createdAt: product.createdAt.toISOString(),
    updatedAt: product.updatedAt.toISOString(),
  };
}

export function serializeCustomer(customer: Customer): CustomerResponseDto {
  return {
    id: customer.id,
    fullName: customer.fullName,
    email: customer.email,
    phone: customer.phone,
    createdAt: customer.createdAt.toISOString(),
    updatedAt: customer.updatedAt.toISOString(),
  };
}

export function serializeTransaction(transaction: Transaction): TransactionResponseDto {
  return {
    id: transaction.id,
    reference: transaction.reference,
    productId: transaction.productId,
    customerId: transaction.customerId,
    quantity: transaction.quantity,
    productAmountInCents: transaction.productAmountInCents.cents,
    vatAmountInCents: transaction.vatAmountInCents.cents,
    baseFeeInCents: transaction.baseFeeInCents.cents,
    deliveryFeeInCents: transaction.deliveryFeeInCents.cents,
    totalAmountInCents: transaction.totalAmountInCents.cents,
    currency: transaction.currency,
    status: transaction.status,
    gatewayTransactionId: transaction.gatewayTransactionId,
    gatewayStatusMessage: transaction.gatewayStatusMessage,
    cardBrand: transaction.cardBrand,
    cardLastFour: transaction.cardLastFour,
    installments: transaction.installments,
    shippingAddress: {
      address: transaction.shippingAddress.address,
      city: transaction.shippingAddress.city,
      region: transaction.shippingAddress.region,
      postalCode: transaction.shippingAddress.postalCode,
    },
    createdAt: transaction.createdAt.toISOString(),
    updatedAt: transaction.updatedAt.toISOString(),
  };
}

export function serializeDelivery(delivery: Delivery): DeliveryResponseDto {
  return {
    id: delivery.id,
    transactionId: delivery.transactionId,
    customerId: delivery.customerId,
    productId: delivery.productId,
    quantity: delivery.quantity,
    address: delivery.address.address,
    city: delivery.address.city,
    region: delivery.address.region,
    postalCode: delivery.address.postalCode,
    status: delivery.status,
    trackingCode: delivery.trackingCode,
    createdAt: delivery.createdAt.toISOString(),
    updatedAt: delivery.updatedAt.toISOString(),
  };
}
