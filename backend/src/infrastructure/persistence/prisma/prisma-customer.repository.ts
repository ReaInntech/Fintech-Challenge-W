import { Injectable } from '@nestjs/common';
import { CustomerRepositoryPort, UpsertCustomerInput } from '../../../application/ports/outbound';
import { Customer } from '../../../domain/entities';
import { DomainError } from '../../../domain/errors';
import { combineResults, err, ok, Result } from '../../../shared/rop';
import { mapPrismaError } from './prisma-error.mapper';
import { toDomainCustomer } from './prisma.mappers';
import { PrismaService } from './prisma.service';

@Injectable()
export class PrismaCustomerRepository implements CustomerRepositoryPort {
  public constructor(private readonly prisma: PrismaService) {}

  public async findAll(email?: string): Promise<Result<Customer[], DomainError>> {
    try {
      const normalizedEmail = email?.trim().toLowerCase();
      const rows = await this.prisma.customer.findMany({
        where: normalizedEmail ? { email: normalizedEmail } : undefined,
        orderBy: { createdAt: 'desc' },
      });
      return combineResults(rows.map(toDomainCustomer));
    } catch (error: unknown) {
      return err(mapPrismaError(error, 'Customer.findAll'));
    }
  }

  public async findById(id: string): Promise<Result<Customer | null, DomainError>> {
    try {
      const row = await this.prisma.customer.findUnique({ where: { id } });
      if (!row) {
        return ok(null);
      }
      return toDomainCustomer(row);
    } catch (error: unknown) {
      return err(mapPrismaError(error, 'Customer.findById'));
    }
  }

  public async upsertByEmail(input: UpsertCustomerInput): Promise<Result<Customer, DomainError>> {
    try {
      const normalizedEmail = input.email.trim().toLowerCase();
      const row = await this.prisma.customer.upsert({
        where: { email: normalizedEmail },
        update: {
          fullName: input.fullName.trim(),
          phone: input.phone.trim(),
        },
        create: {
          fullName: input.fullName.trim(),
          email: normalizedEmail,
          phone: input.phone.trim(),
        },
      });
      return toDomainCustomer(row);
    } catch (error: unknown) {
      return err(mapPrismaError(error, 'Customer.upsertByEmail'));
    }
  }
}
