import { Injectable } from '@nestjs/common';
import { ProductRepositoryPort } from '../../../application/ports/outbound';
import { Product } from '../../../domain/entities';
import { DomainError } from '../../../domain/errors';
import { combineResults, err, ok, Result } from '../../../shared/rop';
import { mapPrismaError } from './prisma-error.mapper';
import { toDomainProduct } from './prisma.mappers';
import { PrismaService } from './prisma.service';

@Injectable()
export class PrismaProductRepository implements ProductRepositoryPort {
  public constructor(private readonly prisma: PrismaService) {}

  public async findAll(): Promise<Result<Product[], DomainError>> {
    try {
      const rows = await this.prisma.product.findMany({
        orderBy: { createdAt: 'asc' },
      });
      return combineResults(rows.map(toDomainProduct));
    } catch (error: unknown) {
      return err(mapPrismaError(error, 'Product.findAll'));
    }
  }

  public async findById(id: string): Promise<Result<Product | null, DomainError>> {
    try {
      const row = await this.prisma.product.findUnique({ where: { id } });
      if (!row) {
        return ok(null);
      }
      return toDomainProduct(row);
    } catch (error: unknown) {
      return err(mapPrismaError(error, 'Product.findById'));
    }
  }
}
