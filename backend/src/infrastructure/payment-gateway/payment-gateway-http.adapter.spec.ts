import { createHash } from 'node:crypto';
import { PaymentGatewayError } from '../../domain/errors';
import { DeliveryAddress } from '../../domain/value-objects';
import { AppConfig } from '../config';
import { PaymentGatewayHttpAdapter } from './payment-gateway-http.adapter';

function buildConfig(): AppConfig {
  return {
    nodeEnv: 'test',
    port: 3000,
    databaseUrl: 'postgresql://localhost:5433/test',
    corsAllowedOrigins: ['http://localhost:5173'],
    checkout: {
      currency: 'COP',
      baseFeeInCents: 300000,
      deliveryFeeInCents: 1200000,
      vatRatePercent: 19,
      pollAttempts: 3,
      pollIntervalMs: 0,
    },
    paymentGateway: {
      baseUrl: 'https://sandbox.gateway.invalid/v1',
      publicKey: 'pub_test_123',
      privateKey: 'prv_test_456',
      eventsSecret: 'events_secret_xyz',
      integritySecret: 'integrity_secret_abc',
      pollAttempts: 3,
      pollIntervalMs: 0,
      requestTimeoutMs: 5000,
    },
  };
}

describe('PaymentGatewayHttpAdapter', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('computes SHA-256 integrity signature deterministically', () => {
    const adapter = new PaymentGatewayHttpAdapter(buildConfig());
    const signature = adapter.computeIntegritySignature('TXN-20261128-ABCDEF12', 30400000, 'COP');
    const expected = createHash('sha256')
      .update('TXN-20261128-ABCDEF1230400000COPintegrity_secret_abc', 'utf8')
      .digest('hex');

    expect(signature).toBe(expected);
  });

  it('verifies valid SHA-256 webhook checksums and rejects tampered or unsafe payloads', () => {
    const adapter = new PaymentGatewayHttpAdapter(buildConfig());
    const data = {
      transaction: {
        id: 'gw-tx-99',
        status: 'APPROVED',
        amount_in_cents: 30400000,
      },
    };
    const timestamp = 1732810000;
    const checksum = createHash('sha256')
      .update(`gw-tx-99APPROVED30400000${timestamp}events_secret_xyz`, 'utf8')
      .digest('hex');

    expect(
      adapter.verifyWebhookChecksum({
        data,
        signature: {
          properties: ['transaction.id', 'transaction.status', 'transaction.amount_in_cents'],
          checksum,
        },
        timestamp,
        headerChecksum: checksum.toUpperCase(),
      }),
    ).toBe(true);

    // Tampered amount
    expect(
      adapter.verifyWebhookChecksum({
        data: { transaction: { ...data.transaction, amount_in_cents: 100 } },
        signature: {
          properties: ['transaction.id', 'transaction.status', 'transaction.amount_in_cents'],
          checksum,
        },
        timestamp,
      }),
    ).toBe(false);

    // Mismatched header checksum
    expect(
      adapter.verifyWebhookChecksum({
        data,
        signature: {
          properties: ['transaction.id', 'transaction.status', 'transaction.amount_in_cents'],
          checksum,
        },
        timestamp,
        headerChecksum: '0'.repeat(64),
      }),
    ).toBe(false);

    // Prototype pollution guard
    expect(
      adapter.verifyWebhookChecksum({
        data,
        signature: {
          properties: ['__proto__.toString'],
          checksum,
        },
        timestamp,
      }),
    ).toBe(false);
  });

  it('fetches merchant acceptance tokens cleanly', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      text: jest.fn().mockResolvedValue(
        JSON.stringify({
          data: {
            presigned_acceptance: {
              acceptance_token: 'acc-tok-1',
              permalink: 'https://terms.invalid/acceptance',
            },
            presigned_personal_data_auth: {
              acceptance_token: 'pd-tok-2',
              permalink: 'https://terms.invalid/privacy',
            },
          },
        }),
      ),
    });

    const adapter = new PaymentGatewayHttpAdapter(buildConfig());
    const result = await adapter.getMerchantAcceptance();

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.acceptanceToken).toBe('acc-tok-1');
      expect(result.value.personalDataAuthToken).toBe('pd-tok-2');
    }
  });

  it('submits card transactions and maps HTTP errors into PaymentGatewayError', async () => {
    const address = DeliveryAddress.create({
      address: 'Calle 100 # 15-20',
      city: 'Bogota',
      region: 'Cundinamarca',
      postalCode: '110111',
    });
    expect(address.ok).toBe(true);
    if (!address.ok) {
      return;
    }

    global.fetch = jest.fn().mockResolvedValueOnce({
      ok: true,
      status: 201,
      text: jest.fn().mockResolvedValue(
        JSON.stringify({
          data: { id: 'gw-tx-100', status: 'PENDING', status_message: null },
        }),
      ),
    });

    const adapter = new PaymentGatewayHttpAdapter(buildConfig());
    const success = await adapter.createCardTransaction({
      reference: 'TXN-20261128-ABCDEF12',
      amountInCents: 30400000,
      currency: 'COP',
      customerEmail: 'laura@example.com',
      customerFullName: 'Laura Gomez',
      customerPhone: '+573001234567',
      cardToken: 'tok_test_1',
      acceptanceToken: 'acc_test_1',
      installments: 1,
      shippingAddress: address.value,
    });

    expect(success.ok).toBe(true);
    if (success.ok) {
      expect(success.value.gatewayTransactionId).toBe('gw-tx-100');
      expect(success.value.status).toBe('PENDING');
    }

    global.fetch = jest.fn().mockResolvedValueOnce({
      ok: false,
      status: 422,
      statusText: 'Unprocessable Entity',
      text: jest
        .fn()
        .mockResolvedValue(JSON.stringify({ error: { reason: 'Invalid card token' } })),
    });

    const failed = await adapter.getTransactionStatus('gw-tx-100');
    expect(failed.ok).toBe(false);
    if (!failed.ok) {
      expect(failed.error).toBeInstanceOf(PaymentGatewayError);
    }
  });

  it('handles missing acceptance token, non-JSON responses, timeouts, and unsupported statuses', async () => {
    const adapter = new PaymentGatewayHttpAdapter(buildConfig());

    // Missing acceptance token
    global.fetch = jest.fn().mockResolvedValueOnce({
      ok: true,
      status: 200,
      text: jest.fn().mockResolvedValue(JSON.stringify({ data: {} })),
    });
    expect((await adapter.getMerchantAcceptance()).ok).toBe(false);

    // Non-JSON body
    global.fetch = jest.fn().mockResolvedValueOnce({
      ok: true,
      status: 200,
      text: jest.fn().mockResolvedValue('not-json'),
    });
    expect((await adapter.getTransactionStatus('gw-1')).ok).toBe(false);

    // Unsupported gateway status
    global.fetch = jest.fn().mockResolvedValueOnce({
      ok: true,
      status: 200,
      text: jest.fn().mockResolvedValue(JSON.stringify({ data: { id: 'gw-1', status: 'WEIRD' } })),
    });
    expect((await adapter.getTransactionStatus('gw-1')).ok).toBe(false);

    // Timeout and generic network errors
    const timeoutError = new Error('Request timed out');
    timeoutError.name = 'TimeoutError';
    global.fetch = jest.fn().mockRejectedValueOnce(timeoutError);
    const timedOut = await adapter.getTransactionStatus('gw-1');
    expect(!timedOut.ok && timedOut.error instanceof PaymentGatewayError).toBe(true);

    global.fetch = jest.fn().mockRejectedValueOnce(new Error('ECONNREFUSED'));
    const networkErr = await adapter.getTransactionStatus('gw-1');
    expect(!networkErr.ok && networkErr.error instanceof PaymentGatewayError).toBe(true);

    // Webhook invalid checksums / empty properties / missing or non-primitive property
    expect(
      adapter.verifyWebhookChecksum({
        data: {},
        signature: { properties: [], checksum: 'a'.repeat(64) },
        timestamp: 1,
      }),
    ).toBe(false);
    expect(
      adapter.verifyWebhookChecksum({
        data: { a: '1' },
        signature: { properties: ['a'], checksum: 'not-hex' },
        timestamp: 1,
      }),
    ).toBe(false);
    expect(
      adapter.verifyWebhookChecksum({
        data: { nested: { obj: {} } },
        signature: { properties: ['nested.obj'], checksum: 'a'.repeat(64) },
        timestamp: 1,
      }),
    ).toBe(false);
    expect(
      adapter.verifyWebhookChecksum({
        data: { a: '1' },
        signature: { properties: ['a'], checksum: 'a'.repeat(64) },
        timestamp: 1,
        headerChecksum: 'bad-hex',
      }),
    ).toBe(false);
  });
});
