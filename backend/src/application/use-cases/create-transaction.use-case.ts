import { Customer, Transaction } from '../../domain/entities';
import {
  DomainError,
  InsufficientStockError,
  NotFoundError,
  ValidationError,
} from '../../domain/errors';
import {
  DeliveryAddress,
  DeliveryAddressProps,
  generateReferenceCode,
  MoneyCents,
} from '../../domain/value-objects';
import { andThenAsync, err, ok, Result } from '../../shared/rop';
import {
  CheckoutConfigPort,
  CustomerRepositoryPort,
  ProductRepositoryPort,
  TransactionRepositoryPort,
} from '../ports/outbound';

export interface CreateTransactionCommand {
  readonly productId: string;
  readonly quantity: number;
  readonly customer: {
    readonly fullName: string;
    readonly email: string;
    readonly phone: string;
  };
  readonly shippingAddress: DeliveryAddressProps;
}

export class CreateTransactionUseCase {
  public constructor(
    private readonly productRepository: ProductRepositoryPort,
    private readonly customerRepository: CustomerRepositoryPort,
    private readonly transactionRepository: TransactionRepositoryPort,
    private readonly checkoutConfig: CheckoutConfigPort,
  ) {}

  public async execute(
    command: CreateTransactionCommand,
  ): Promise<Result<Transaction, DomainError>> {
    if (!Number.isSafeInteger(command.quantity) || command.quantity < 1) {
      return err(new ValidationError('Quantity must be a positive integer'));
    }

    const addressResult = DeliveryAddress.create(command.shippingAddress);
    if (!addressResult.ok) {
      return addressResult;
    }

    const now = new Date();
    const customerValidation = Customer.create({
      id: 'pending-upsert',
      fullName: command.customer.fullName,
      email: command.customer.email,
      phone: command.customer.phone,
      createdAt: now,
      updatedAt: now,
    });
    if (!customerValidation.ok) {
      return customerValidation;
    }

    const baseFeeResult = MoneyCents.create(this.checkoutConfig.baseFeeInCents);
    if (!baseFeeResult.ok) {
      return baseFeeResult;
    }
    const deliveryFeeResult = MoneyCents.create(this.checkoutConfig.deliveryFeeInCents);
    if (!deliveryFeeResult.ok) {
      return deliveryFeeResult;
    }

    const productResult = await this.productRepository.findById(command.productId);
    return andThenAsync(productResult, async (product) => {
      if (!product) {
        return err(new NotFoundError('Product', command.productId));
      }
      if (!product.hasStockFor(command.quantity)) {
        return err(new InsufficientStockError(product.id, command.quantity, product.stock));
      }

      const productAmountResult = product.calculateSubtotal(command.quantity);
      if (!productAmountResult.ok) {
        return productAmountResult;
      }

      const vatAmountResult = productAmountResult.value.percentage(
        this.checkoutConfig.vatRatePercent,
      );
      if (!vatAmountResult.ok) {
        return vatAmountResult;
      }

      const productWithVat = productAmountResult.value.add(vatAmountResult.value);
      if (!productWithVat.ok) {
        return productWithVat;
      }

      const subtotalWithBase = productWithVat.value.add(baseFeeResult.value);
      if (!subtotalWithBase.ok) {
        return subtotalWithBase;
      }
      const totalAmountResult = subtotalWithBase.value.add(deliveryFeeResult.value);
      if (!totalAmountResult.ok) {
        return totalAmountResult;
      }

      const customerResult = await this.customerRepository.upsertByEmail({
        fullName: customerValidation.value.fullName,
        email: customerValidation.value.email,
        phone: customerValidation.value.phone,
      });

      return andThenAsync(customerResult, async (customer) => {
        const reference = generateReferenceCode('TXN');
        const createdResult = await this.transactionRepository.create({
          reference,
          productId: product.id,
          customerId: customer.id,
          quantity: command.quantity,
          productAmountInCents: productAmountResult.value,
          vatAmountInCents: vatAmountResult.value,
          baseFeeInCents: baseFeeResult.value,
          deliveryFeeInCents: deliveryFeeResult.value,
          totalAmountInCents: totalAmountResult.value,
          currency: this.checkoutConfig.currency,
          shippingAddress: addressResult.value,
        });

        return createdResult.ok ? ok(createdResult.value) : createdResult;
      });
    });
  }
}
