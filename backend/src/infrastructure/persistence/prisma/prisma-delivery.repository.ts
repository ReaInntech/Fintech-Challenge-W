import { Injectable } from '@nestjs/common';
import { DeliveryFilter, DeliveryRepositoryPort } from '../../../application/ports/outbound';
import { Delivery } from '../../../domain/entities';
import { DomainError } from '../../../domain/errors';
import { combineResults, err, ok, Result } from '../../../shared/rop';
import { mapPrismaError } from './prisma-error.mapper';
import { toDomainDelivery } from './prisma.mappers';
import { PrismaService } from './prisma.service';

@Injectable()
export class PrismaDeliveryRepository implements DeliveryRepositoryPort {
  public constructor(private readonly prisma: PrismaService) {}

  public async findAll(filter?: DeliveryFilter): Promise<Result<Delivery[], DomainError>> {
    try {
      const rows = await this.prisma.delivery.findMany({
        where: {
          ...(filter?.customerId ? { customerId: filter.customerId } : {}),
          ...(filter?.transactionId ? { transactionId: filter.transactionId } : {}),
        },
        orderBy: { createdAt: 'desc' },
      });
      return combineResults(rows.map(toDomainDelivery));
    } catch (error: unknown) {
      return err(mapPrismaError(error, 'Delivery.findAll'));
    }
  }

  public async findById(id: string): Promise<Result<Delivery | null, DomainError>> {
    try {
      const row = await this.prisma.delivery.findUnique({ where: { id } });
      if (!row) {
        return ok(null);
      }
      return toDomainDelivery(row);
    } catch (error: unknown) {
      return err(mapPrismaError(error, 'Delivery.findById'));
    }
  }

  public async findByTransactionId(
    transactionId: string,
  ): Promise<Result<Delivery | null, DomainError>> {
    try {
      const row = await this.prisma.delivery.findUnique({ where: { transactionId } });
      if (!row) {
        return ok(null);
      }
      return toDomainDelivery(row);
    } catch (error: unknown) {
      return err(mapPrismaError(error, 'Delivery.findByTransactionId'));
    }
  }
}
