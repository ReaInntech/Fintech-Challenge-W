import { Prisma } from '@prisma/client';
import {
  ConflictError,
  NotFoundError,
  PersistenceError,
  ValidationError,
} from '../../../domain/errors';
import { mapPrismaError } from './prisma-error.mapper';

function makeKnownError(
  code: string,
  meta?: Record<string, unknown>,
): Prisma.PrismaClientKnownRequestError {
  return new Prisma.PrismaClientKnownRequestError(`Prisma error ${code}`, {
    code,
    clientVersion: '6.19.3',
    meta,
  });
}

describe('mapPrismaError', () => {
  it('returns an existing DomainError untouched', () => {
    const existing = new NotFoundError('Product', 'p-1');
    expect(mapPrismaError(existing, 'Product.findById')).toBe(existing);
  });

  it('maps P2002 and P2003 to ConflictError', () => {
    expect(
      mapPrismaError(makeKnownError('P2002', { target: ['email'] }), 'Customer'),
    ).toBeInstanceOf(ConflictError);
    expect(
      mapPrismaError(makeKnownError('P2003', { field_name: 'product_id' }), 'Tx'),
    ).toBeInstanceOf(ConflictError);
  });

  it('maps P2023 to ValidationError and P2025 to NotFoundError', () => {
    expect(mapPrismaError(makeKnownError('P2023'), 'Product.findById')).toBeInstanceOf(
      ValidationError,
    );
    expect(mapPrismaError(makeKnownError('P2025'), 'Transaction')).toBeInstanceOf(NotFoundError);
  });

  it('maps unknown Prisma and generic errors to PersistenceError', () => {
    expect(mapPrismaError(makeKnownError('P2099'), 'Unknown')).toBeInstanceOf(PersistenceError);
    expect(mapPrismaError(new Error('Connection reset'), 'Unknown')).toBeInstanceOf(
      PersistenceError,
    );
  });
});
