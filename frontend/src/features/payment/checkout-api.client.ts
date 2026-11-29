import { TransactionRecord } from '../checkout/checkout.types';
import {
  ApiError,
  CheckoutConfigResponse,
  CreateTransactionRequest,
  ProcessPaymentRequest,
  ProductsCatalogResponse,
  TransactionWithDeliveryResponse,
} from './payment.types';
import { getRuntimeConfig } from './runtime-config';

export interface ApiRequestOptions {
  readonly baseUrl?: string;
  readonly fetchImpl?: typeof fetch;
}

interface ErrorResponseShape {
  readonly message?: string | string[];
  readonly error?: string;
  readonly code?: string;
}

async function parseErrorMessage(response: Response): Promise<{ message: string; code?: string }> {
  try {
    const body = (await response.json()) as ErrorResponseShape;
    if (Array.isArray(body.message) && body.message.length > 0) {
      return { message: body.message.join('. '), code: body.code };
    }
    if (typeof body.message === 'string' && body.message.trim()) {
      return { message: body.message, code: body.code };
    }
    if (typeof body.error === 'string' && body.error.trim()) {
      return { message: body.error, code: body.code };
    }
  } catch {
    // Response body is not valid JSON
  }

  return { message: `La solicitud falló con el código ${response.status}.` };
}

async function requestJson<T>(
  path: string,
  init: RequestInit,
  options: ApiRequestOptions = {},
): Promise<T> {
  const baseUrl = (options.baseUrl ?? getRuntimeConfig().apiBaseUrl).replace(/\/+$/, '');
  const fetchFn = options.fetchImpl ?? fetch;
  const headers: Record<string, string> = {
    Accept: 'application/json',
  };

  if (init.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  let response: Response;
  try {
    response = await fetchFn(`${baseUrl}${path}`, {
      ...init,
      headers: {
        ...headers,
        ...(init.headers as Record<string, string> | undefined),
      },
    });
  } catch {
    throw new ApiError(
      'No fue posible conectar con el servidor de pagos. Verifica tu conexión e intenta de nuevo.',
      0,
      'NETWORK_ERROR',
    );
  }

  if (!response.ok) {
    const { message, code } = await parseErrorMessage(response);
    throw new ApiError(message, response.status, code);
  }

  return (await response.json()) as T;
}

export function fetchProductsCatalog(
  options?: ApiRequestOptions,
): Promise<ProductsCatalogResponse> {
  return requestJson<ProductsCatalogResponse>('/products', { method: 'GET' }, options);
}

export function fetchCheckoutConfig(options?: ApiRequestOptions): Promise<CheckoutConfigResponse> {
  return requestJson<CheckoutConfigResponse>('/transactions/config', { method: 'GET' }, options);
}

export function createCheckoutTransaction(
  payload: CreateTransactionRequest,
  options?: ApiRequestOptions,
): Promise<TransactionRecord> {
  return requestJson<TransactionRecord>(
    '/transactions',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    options,
  );
}

export function executeCheckoutPayment(
  transactionId: string,
  payload: ProcessPaymentRequest,
  options?: ApiRequestOptions,
): Promise<TransactionWithDeliveryResponse> {
  return requestJson<TransactionWithDeliveryResponse>(
    `/transactions/${encodeURIComponent(transactionId)}/pay`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    options,
  );
}

export function fetchTransactionStatus(
  transactionId: string,
  options?: ApiRequestOptions,
): Promise<TransactionWithDeliveryResponse> {
  return requestJson<TransactionWithDeliveryResponse>(
    `/transactions/${encodeURIComponent(transactionId)}`,
    { method: 'GET' },
    options,
  );
}
