import { Delivery } from '../../domain/entities';
import { DomainError, NotFoundError } from '../../domain/errors';
import { andThen, err, ok, Result } from '../../shared/rop';
import { DeliveryRepositoryPort } from '../ports/outbound';

export class GetDeliveryByIdUseCase {
  public constructor(private readonly deliveryRepository: DeliveryRepositoryPort) {}

  public async execute(deliveryId: string): Promise<Result<Delivery, DomainError>> {
    const deliveryResult = await this.deliveryRepository.findById(deliveryId);
    return andThen(deliveryResult, (delivery) =>
      delivery ? ok(delivery) : err(new NotFoundError('Delivery', deliveryId)),
    );
  }
}
