import { Delivery } from '../../domain/entities';
import { DomainError } from '../../domain/errors';
import { Result } from '../../shared/rop';
import { DeliveryFilter, DeliveryRepositoryPort } from '../ports/outbound';

export class GetDeliveriesUseCase {
  public constructor(private readonly deliveryRepository: DeliveryRepositoryPort) {}

  public async execute(filter?: DeliveryFilter): Promise<Result<Delivery[], DomainError>> {
    return this.deliveryRepository.findAll(filter);
  }
}
