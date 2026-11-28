import { Prisma } from '@prisma/client';
import {
  ConflictError,
  DomainError,
  NotFoundError,
  PersistenceError,
  ValidationError,
} from '../../../domain/errors';

export function mapPrismaError(error: unknown, context: string): DomainError {
  if (error instanceof DomainError) {
    return error;
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    switch (error.code) {
      case 'P2002':
        return new ConflictError(`Unique constraint violation during ${context}`, {
          code: error.code,
          target: error.meta?.target,
        });
      case 'P2003':
        return new ConflictError(`Foreign key constraint violation during ${context}`, {
          code: error.code,
          field: error.meta?.field_name,
        });
      case 'P2023':
        return new ValidationError(`Invalid identifier format during ${context}`, {
          code: error.code,
        });
      case 'P2025':
        return new NotFoundError(context, 'unknown');
      default:
        return new PersistenceError(`Database request failed during ${context}`, {
          code: error.code,
        });
    }
  }

  return new PersistenceError(`Unexpected persistence error during ${context}`);
}
