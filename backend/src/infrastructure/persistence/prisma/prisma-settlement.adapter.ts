import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  SettleApprovedTransactionInput,
  SettlementOutcome,
  SettlementPort,
} from '../../../application/ports/outbound';
import {
  DomainError,
  InsufficientStockError,
  InvalidStateTransitionError,
  NotFoundError,
  PersistenceError,
} from '../../../domain/errors';
import { err, ok, Result } from '../../../shared/rop';
import { mapPrismaError } from './prisma-error.mapper';
import { toDomainDelivery, toDomainTransaction } from './prisma.mappers';
import { PrismaService } from './prisma.service';

class DomainRollbackSignal extends Error {
  public constructor(public readonly domainError: DomainError) {
    super(domainError.message);
  }
}

@Injectable()
export class PrismaSettlementAdapter implements SettlementPort {
  public constructor(private readonly prisma: PrismaService) {}

  public async settleApprovedTransaction(
    input: SettleApprovedTransactionInput,
  ): Promise<Result<SettlementOutcome, DomainError>> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const existing = await tx.transaction.findUnique({
          where: { id: input.transactionId },
        });
        if (!existing) {
          return err(new NotFoundError('Transaction', input.transactionId));
        }

        if (existing.status === 'APPROVED') {
          return this.resolveAlreadySettled(tx, existing.id);
        }

        if (existing.status !== 'PENDING') {
          return err(new InvalidStateTransitionError(existing.status, 'APPROVED'));
        }

        const transitionResult = await tx.transaction.updateMany({
          where: {
            id: existing.id,
            status: 'PENDING',
          },
          data: {
            status: 'APPROVED',
            ...(input.gatewayTransactionId !== undefined
              ? { gatewayTransactionId: input.gatewayTransactionId }
              : {}),
            ...(input.gatewayStatusMessage !== undefined
              ? { gatewayStatusMessage: input.gatewayStatusMessage }
              : {}),
            ...(input.cardBrand !== undefined ? { cardBrand: input.cardBrand } : {}),
            ...(input.cardLastFour !== undefined ? { cardLastFour: input.cardLastFour } : {}),
            ...(input.installments !== undefined ? { installments: input.installments } : {}),
          },
        });

        if (transitionResult.count === 0) {
          const refreshed = await tx.transaction.findUnique({
            where: { id: existing.id },
          });
          if (refreshed?.status === 'APPROVED') {
            return this.resolveAlreadySettled(tx, refreshed.id);
          }
          return err(new InvalidStateTransitionError(refreshed?.status ?? 'UNKNOWN', 'APPROVED'));
        }

        const stockUpdate = await tx.product.updateMany({
          where: {
            id: existing.productId,
            stock: { gte: existing.quantity },
          },
          data: {
            stock: { decrement: existing.quantity },
          },
        });

        if (stockUpdate.count === 0) {
          throw new DomainRollbackSignal(
            new InsufficientStockError(existing.productId, existing.quantity),
          );
        }

        const createdDelivery = await tx.delivery.create({
          data: {
            transactionId: existing.id,
            customerId: existing.customerId,
            productId: existing.productId,
            quantity: existing.quantity,
            address: existing.shippingAddress,
            city: existing.shippingCity,
            region: existing.shippingRegion,
            postalCode: existing.shippingPostalCode,
            status: 'ASSIGNED',
            trackingCode: input.trackingCode,
          },
        });

        const settledTransaction = await tx.transaction.findUniqueOrThrow({
          where: { id: existing.id },
        });

        const mappedTx = toDomainTransaction(settledTransaction);
        if (!mappedTx.ok) {
          throw new DomainRollbackSignal(mappedTx.error);
        }
        const mappedDelivery = toDomainDelivery(createdDelivery);
        if (!mappedDelivery.ok) {
          throw new DomainRollbackSignal(mappedDelivery.error);
        }

        return ok({
          transaction: mappedTx.value,
          delivery: mappedDelivery.value,
          alreadySettled: false,
        });
      });
    } catch (error: unknown) {
      if (error instanceof DomainRollbackSignal) {
        return err(error.domainError);
      }

      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        const concurrentSettled = await this.tryResolveConcurrentSettlement(input.transactionId);
        if (concurrentSettled !== null) {
          return concurrentSettled;
        }
      }

      return err(mapPrismaError(error, 'Settlement.settleApprovedTransaction'));
    }
  }

  private async resolveAlreadySettled(
    tx: Pick<Prisma.TransactionClient, 'transaction' | 'delivery'>,
    transactionId: string,
  ): Promise<Result<SettlementOutcome, DomainError>> {
    const [existingTx, existingDelivery] = await Promise.all([
      tx.transaction.findUnique({ where: { id: transactionId } }),
      tx.delivery.findUnique({ where: { transactionId } }),
    ]);

    if (!existingTx || existingTx.status !== 'APPROVED') {
      return err(new InvalidStateTransitionError(existingTx?.status ?? 'UNKNOWN', 'APPROVED'));
    }
    if (!existingDelivery) {
      return err(
        new PersistenceError('Approved transaction is missing its delivery record', {
          transactionId,
        }),
      );
    }

    const mappedTx = toDomainTransaction(existingTx);
    if (!mappedTx.ok) {
      return mappedTx;
    }
    const mappedDelivery = toDomainDelivery(existingDelivery);
    if (!mappedDelivery.ok) {
      return mappedDelivery;
    }

    return ok({
      transaction: mappedTx.value,
      delivery: mappedDelivery.value,
      alreadySettled: true,
    });
  }

  private async tryResolveConcurrentSettlement(
    transactionId: string,
  ): Promise<Result<SettlementOutcome, DomainError> | null> {
    try {
      const existingTx = await this.prisma.transaction.findUnique({
        where: { id: transactionId },
      });
      if (!existingTx || existingTx.status !== 'APPROVED') {
        return null;
      }

      const existingDelivery = await this.prisma.delivery.findUnique({
        where: { transactionId },
      });
      if (!existingDelivery) {
        return null;
      }

      const mappedTx = toDomainTransaction(existingTx);
      if (!mappedTx.ok) {
        return mappedTx;
      }
      const mappedDelivery = toDomainDelivery(existingDelivery);
      if (!mappedDelivery.ok) {
        return mappedDelivery;
      }

      return ok({
        transaction: mappedTx.value,
        delivery: mappedDelivery.value,
        alreadySettled: true,
      });
    } catch {
      return null;
    }
  }
}
