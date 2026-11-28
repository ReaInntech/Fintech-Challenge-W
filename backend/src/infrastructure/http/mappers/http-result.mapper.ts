import { HttpException, HttpStatus } from '@nestjs/common';
import { DomainError } from '../../../domain/errors';
import { Result } from '../../../shared/rop';

export function domainErrorToHttpStatus(error: DomainError): HttpStatus {
  switch (error.code) {
    case 'VALIDATION_ERROR':
      return HttpStatus.BAD_REQUEST;
    case 'UNAUTHORIZED_WEBHOOK':
      return HttpStatus.UNAUTHORIZED;
    case 'NOT_FOUND':
      return HttpStatus.NOT_FOUND;
    case 'INSUFFICIENT_STOCK':
    case 'INVALID_STATE_TRANSITION':
    case 'CONFLICT':
      return HttpStatus.CONFLICT;
    case 'PAYMENT_GATEWAY_ERROR':
      return HttpStatus.BAD_GATEWAY;
    case 'PERSISTENCE_ERROR':
    default:
      return HttpStatus.INTERNAL_SERVER_ERROR;
  }
}

export function unwrapResultOrThrow<T>(result: Result<T, DomainError>): T {
  if (result.ok) {
    return result.value;
  }

  const status = domainErrorToHttpStatus(result.error);
  const safeMessage =
    result.error.code === 'PERSISTENCE_ERROR' ? 'Internal server error' : result.error.message;

  throw new HttpException(
    {
      statusCode: status,
      code: result.error.code,
      message: safeMessage,
      ...(result.error.code !== 'PERSISTENCE_ERROR' && result.error.details
        ? { details: result.error.details }
        : {}),
    },
    status,
  );
}
