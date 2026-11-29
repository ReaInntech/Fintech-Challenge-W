import {
  createCheckoutTransaction,
  executeCheckoutPayment,
  fetchCheckoutConfig,
  fetchProductsCatalog,
  fetchTransactionStatus,
} from './checkout-api.client';
import { ApiError } from './payment.types';

function makeJsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(body),
  } as Response;
}

describe('checkout-api.client', () => {
  it('fetches products catalog via GET /products', async () => {
    const fetchMock = jest.fn().mockResolvedValue(
      makeJsonResponse({
        items: [],
        fees: { baseFeeInCents: 300000, deliveryFeeInCents: 1200000, currency: 'COP' },
      }),
    );

    const result = await fetchProductsCatalog({ fetchImpl: fetchMock });
    expect(result.fees.currency).toBe('COP');
    expect(fetchMock).toHaveBeenCalledWith(
      'http://localhost:3000/api/products',
      expect.objectContaining({ method: 'GET' }),
    );
  });

  it('fetches checkout config via GET /transactions/config', async () => {
    const fetchMock = jest.fn().mockResolvedValue(
      makeJsonResponse({
        currency: 'COP',
        baseFeeInCents: 300000,
        deliveryFeeInCents: 1200000,
        acceptanceToken: 'acc_123',
        acceptancePermalink: 'https://terms.example.test/privacy',
        personalDataAuthToken: 'pd_456',
        personalDataAuthPermalink: 'https://terms.example.test/data',
      }),
    );

    const result = await fetchCheckoutConfig({ fetchImpl: fetchMock });
    expect(result.acceptanceToken).toBe('acc_123');
    expect(result.personalDataAuthToken).toBe('pd_456');
  });

  it('creates transaction and executes payment with JSON headers', async () => {
    const fetchMock = jest
      .fn()
      .mockResolvedValueOnce(
        makeJsonResponse({ id: 'tx-1', reference: 'ORD-001', status: 'PENDING' }, 201),
      )
      .mockResolvedValueOnce(
        makeJsonResponse({
          transaction: { id: 'tx-1', reference: 'ORD-001', status: 'APPROVED' },
          delivery: { id: 'del-1', trackingCode: 'TRK-001' },
        }),
      );

    const created = await createCheckoutTransaction(
      {
        productId: 'prod-1',
        quantity: 2,
        customer: { fullName: 'Laura Gomez', email: 'laura@example.com', phone: '+573001234567' },
        shippingAddress: {
          address: 'Calle 100 # 15-20',
          city: 'Bogota',
          region: 'Cundinamarca',
          postalCode: '110111',
        },
      },
      { fetchImpl: fetchMock, baseUrl: 'https://api.example.test/api/' },
    );
    expect(created.id).toBe('tx-1');

    const paid = await executeCheckoutPayment(
      'tx-1',
      {
        cardToken: 'tok_test_1',
        acceptanceToken: 'acc_123',
        installments: 1,
        cardBrand: 'VISA',
        cardLastFour: '4242',
      },
      { fetchImpl: fetchMock },
    );
    expect(paid.transaction.status).toBe('APPROVED');
    expect(paid.delivery?.trackingCode).toBe('TRK-001');
  });

  it('fetches transaction status by ID', async () => {
    const fetchMock = jest.fn().mockResolvedValue(
      makeJsonResponse({
        transaction: { id: 'tx-2', reference: 'ORD-002', status: 'DECLINED' },
        delivery: null,
      }),
    );

    const res = await fetchTransactionStatus('tx-2', { fetchImpl: fetchMock });
    expect(res.transaction.status).toBe('DECLINED');
    expect(fetchMock).toHaveBeenCalledWith(
      'http://localhost:3000/api/transactions/tx-2',
      expect.objectContaining({ method: 'GET' }),
    );
  });

  it('parses array validation messages, string errors, non-JSON errors, and network failures into ApiError', async () => {
    const arrayErrFetch = jest
      .fn()
      .mockResolvedValue(makeJsonResponse({ message: ['qty must be >= 1', 'invalid email'] }, 400));
    await expect(fetchProductsCatalog({ fetchImpl: arrayErrFetch })).rejects.toMatchObject({
      name: 'ApiError',
      statusCode: 400,
      message: 'qty must be >= 1. invalid email',
    });

    const stringErrFetch = jest
      .fn()
      .mockResolvedValue(
        makeJsonResponse({ message: 'Insufficient stock', code: 'OUT_OF_STOCK' }, 409),
      );
    await expect(fetchProductsCatalog({ fetchImpl: stringErrFetch })).rejects.toMatchObject({
      statusCode: 409,
      code: 'OUT_OF_STOCK',
      message: 'Insufficient stock',
    });

    const errorFieldFetch = jest
      .fn()
      .mockResolvedValue(makeJsonResponse({ error: 'Bad Gateway' }, 502));
    await expect(fetchProductsCatalog({ fetchImpl: errorFieldFetch })).rejects.toThrow(
      'Bad Gateway',
    );

    const invalidJsonFetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 503,
      json: () => Promise.reject(new Error('not json')),
    } as unknown as Response);
    await expect(fetchProductsCatalog({ fetchImpl: invalidJsonFetch })).rejects.toThrow(
      'La solicitud falló con el código 503.',
    );

    const networkErrFetch = jest.fn().mockRejectedValue(new TypeError('Failed to fetch'));
    await expect(fetchProductsCatalog({ fetchImpl: networkErrFetch })).rejects.toBeInstanceOf(
      ApiError,
    );

    const emptyJsonErr = jest.fn().mockResolvedValue(makeJsonResponse({}, 400));
    await expect(fetchProductsCatalog({ fetchImpl: emptyJsonErr })).rejects.toThrow(
      'La solicitud falló con el código 400.',
    );
  });

  it('uses global fetch and runtime config defaults when options are omitted', async () => {
    const originalFetch = global.fetch;
    global.fetch = jest.fn().mockResolvedValue(
      makeJsonResponse({
        items: [],
        fees: { baseFeeInCents: 300000, deliveryFeeInCents: 1200000, currency: 'COP' },
      }),
    ) as unknown as typeof fetch;

    try {
      const result = await fetchProductsCatalog();
      expect(result.items).toEqual([]);
      expect(global.fetch).toHaveBeenCalledWith(
        'http://localhost:3000/api/products',
        expect.objectContaining({ method: 'GET' }),
      );
    } finally {
      global.fetch = originalFetch;
    }
  });
});
