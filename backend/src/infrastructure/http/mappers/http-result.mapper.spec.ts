import { HttpException, HttpStatus } from '@nestjs/common';
import {
  ConflictError,
  InsufficientStockError,
  InvalidStateTransitionError,
  NotFoundError,
  PaymentGatewayError,
  PersistenceError,
  UnauthorizedWebhookError,
  ValidationError,
} from '../../../domain/errors';
import { err, ok } from '../../../shared/rop';
import { domainErrorToHttpStatus, unwrapResultOrThrow } from './http-result.mapper';

describe('http-result.mapper', () => {
  it('maps every DomainError to the expected HTTP status code', () => {
    expect(domainErrorToHttpStatus(new ValidationError('bad'))).toBe(HttpStatus.BAD_REQUEST);
    expect(domainErrorToHttpStatus(new UnauthorizedWebhookError())).toBe(HttpStatus.UNAUTHORIZED);
    expect(domainErrorToHttpStatus(new NotFoundError('Product', '1'))).toBe(HttpStatus.NOT_FOUND);
    expect(domainErrorToHttpStatus(new InsufficientStockError('p-1', 2, 1))).toBe(
      HttpStatus.CONFLICT,
    );
    expect(domainErrorToHttpStatus(new InvalidStateTransitionError('APPROVED', 'DECLINED'))).toBe(
      HttpStatus.CONFLICT,
    );
    expect(domainErrorToHttpStatus(new ConflictError('dup'))).toBe(HttpStatus.CONFLICT);
    expect(domainErrorToHttpStatus(new PaymentGatewayError('down'))).toBe(HttpStatus.BAD_GATEWAY);
    expect(domainErrorToHttpStatus(new PersistenceError('secret db detail'))).toBe(
      HttpStatus.INTERNAL_SERVER_ERROR,
    );
  });

  it('unwraps Ok values and hides internal details for PersistenceError', () => {
    expect(unwrapResultOrThrow(ok({ hello: 'world' }))).toEqual({ hello: 'world' });

    try {
      unwrapResultOrThrow(err(new PersistenceError('raw sql failure', { sql: 'SELECT *' })));
      fail('Expected HttpException to be thrown');
    } catch (caught: unknown) {
      expect(caught).toBeInstanceOf(HttpException);
      const exception = caught as HttpException;
      expect(exception.getStatus()).toBe(HttpStatus.INTERNAL_SERVER_ERROR);
      expect(exception.getResponse()).toEqual({
        statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
        code: 'PERSISTENCE_ERROR',
        message: 'Internal server error',
      });
    }
  });
});

