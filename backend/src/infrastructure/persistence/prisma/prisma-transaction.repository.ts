import { Injectable } from '@nestjs/common';
import {
  AttachGatewayTransactionInput,
  CreateTransactionInput,
  TransactionRepositoryPort,
  UpdateTransactionStatusInput,
} from '../../../application/ports/outbound';
import { Transaction } from '../../../domain/entities';
import { DomainError, InvalidStateTransitionError, NotFoundError } from '../../../domain/errors';
import { MoneyCents } from '../../../domain/value-objects';
import { combineResults, err, ok, Result } from '../../../shared/rop';
import { mapPrismaError } from './prisma-error.mapper';
import { toDomainTransaction } from './prisma.mappers';
import { PrismaService } from './prisma.service';

@Injectable()
export class PrismaTransactionRepository implements TransactionRepositoryPort {
  public constructor(private readonly prisma: PrismaService) {}

  public async create(input: CreateTransactionInput): Promise<Result<Transaction, DomainError>> {
    try {
      const row = await this.prisma.transaction.create({
        data: {
          reference: input.reference,
          productId: input.productId,
          customerId: input.customerId,
          quantity: input.quantity,
          productAmountInCents: input.productAmountInCents.toBigInt(),
          vatAmountInCents: (input.vatAmountInCents ?? MoneyCents.zero()).toBigInt(),
          baseFeeInCents: input.baseFeeInCents.toBigInt(),
          deliveryFeeInCents: input.deliveryFeeInCents.toBigInt(),
          totalAmountInCents: input.totalAmountInCents.toBigInt(),
          currency: input.currency,
          status: 'PENDING',
          shippingAddress: input.shippingAddress.address,
          shippingCity: input.shippingAddress.city,
          shippingRegion: input.shippingAddress.region,
          shippingPostalCode: input.shippingAddress.postalCode,
        },
      });
      return toDomainTransaction(row);
    } catch (error: unknown) {
      return err(mapPrismaError(error, 'Transaction.create'));
    }
  }

  public async findById(id: string): Promise<Result<Transaction | null, DomainError>> {
    try {
      const row = await this.prisma.transaction.findUnique({ where: { id } });
      if (!row) {
        return ok(null);
      }
      return toDomainTransaction(row);
    } catch (error: unknown) {
      return err(mapPrismaError(error, 'Transaction.findById'));
    }
  }

  public async findByReference(
    reference: string,
  ): Promise<Result<Transaction | null, DomainError>> {
    try {
      const row = await this.prisma.transaction.findUnique({ where: { reference } });
      if (!row) {
        return ok(null);
      }
      return toDomainTransaction(row);
    } catch (error: unknown) {
      return err(mapPrismaError(error, 'Transaction.findByReference'));
    }
  }

  public async findByGatewayTransactionId(
    gatewayTransactionId: string,
  ): Promise<Result<Transaction | null, DomainError>> {
    try {
      const row = await this.prisma.transaction.findUnique({
        where: { gatewayTransactionId },
      });
      if (!row) {
        return ok(null);
      }
      return toDomainTransaction(row);
    } catch (error: unknown) {
      return err(mapPrismaError(error, 'Transaction.findByGatewayTransactionId'));
    }
  }

  public async findByCustomerId(customerId: string): Promise<Result<Transaction[], DomainError>> {
    try {
      const rows = await this.prisma.transaction.findMany({
        where: { customerId },
        orderBy: { createdAt: 'desc' },
      });
      return combineResults(rows.map(toDomainTransaction));
    } catch (error: unknown) {
      return err(mapPrismaError(error, 'Transaction.findByCustomerId'));
    }
  }

  public async attachGatewayTransaction(
    input: AttachGatewayTransactionInput,
  ): Promise<Result<Transaction, DomainError>> {
    try {
      const row = await this.prisma.transaction.update({
        where: { id: input.transactionId },
        data: {
          gatewayTransactionId: input.gatewayTransactionId,
          ...(input.gatewayStatusMessage !== undefined
            ? { gatewayStatusMessage: input.gatewayStatusMessage }
            : {}),
          ...(input.cardBrand !== undefined ? { cardBrand: input.cardBrand } : {}),
          ...(input.cardLastFour !== undefined ? { cardLastFour: input.cardLastFour } : {}),
          ...(input.installments !== undefined ? { installments: input.installments } : {}),
        },
      });
      return toDomainTransaction(row);
    } catch (error: unknown) {
      return err(mapPrismaError(error, 'Transaction.attachGatewayTransaction'));
    }
  }

  public async updateStatus(
    input: UpdateTransactionStatusInput,
  ): Promise<Result<Transaction, DomainError>> {
    try {
      const updated = await this.prisma.transaction.updateMany({
        where: {
          id: input.transactionId,
          status: 'PENDING',
        },
        data: {
          status: input.status,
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

      const current = await this.prisma.transaction.findUnique({
        where: { id: input.transactionId },
      });
      if (!current) {
        return err(new NotFoundError('Transaction', input.transactionId));
      }
      if (updated.count === 0) {
        return err(new InvalidStateTransitionError(current.status, input.status));
      }

      return toDomainTransaction(current);
    } catch (error: unknown) {
      return err(mapPrismaError(error, 'Transaction.updateStatus'));
    }
  }
}
