import { Customer, Delivery, Transaction } from '../../domain/entities';
import { DomainError, NotFoundError } from '../../domain/errors';
import { andThenAsync, err, ok, Result } from '../../shared/rop';
import {
  CustomerRepositoryPort,
  DeliveryRepositoryPort,
  TransactionRepositoryPort,
} from '../ports/outbound';

export interface CustomerDetailsOutput {
  readonly customer: Customer;
  readonly transactions: Transaction[];
  readonly deliveries: Delivery[];
}

export class GetCustomerByIdUseCase {
  public constructor(
    private readonly customerRepository: CustomerRepositoryPort,
    private readonly transactionRepository: TransactionRepositoryPort,
    private readonly deliveryRepository: DeliveryRepositoryPort,
  ) {}

  public async execute(customerId: string): Promise<Result<CustomerDetailsOutput, DomainError>> {
    const customerResult = await this.customerRepository.findById(customerId);
    return andThenAsync(customerResult, async (customer) => {
      if (!customer) {
        return err(new NotFoundError('Customer', customerId));
      }

      const [transactionsResult, deliveriesResult] = await Promise.all([
        this.transactionRepository.findByCustomerId(customer.id),
        this.deliveryRepository.findAll({ customerId: customer.id }),
      ]);

      if (!transactionsResult.ok) {
        return transactionsResult;
      }
      if (!deliveriesResult.ok) {
        return deliveriesResult;
      }

      return ok({
        customer,
        transactions: transactionsResult.value,
        deliveries: deliveriesResult.value,
      });
    });
  }
}
