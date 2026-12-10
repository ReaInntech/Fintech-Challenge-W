import { loadAppConfig } from './app-config';

describe('loadAppConfig', () => {
  const validEnv: NodeJS.ProcessEnv = {
    DATABASE_URL: 'postgresql://user:pass@127.0.0.1:5433/checkout_db',
    PAYMENT_GATEWAY_BASE_URL: 'https://sandbox.gateway.invalid/v1///',
    PAYMENT_GATEWAY_PUBLIC_KEY: 'pub_test',
    PAYMENT_GATEWAY_PRIVATE_KEY: 'prv_test',
    PAYMENT_GATEWAY_EVENTS_SECRET: 'events_secret',
    PAYMENT_GATEWAY_INTEGRITY_SECRET: 'integrity_secret',
  };

  it('loads defaults and trims trailing slashes from base URL', () => {
    const config = loadAppConfig(validEnv);

    expect(config.nodeEnv).toBe('development');
    expect(config.port).toBe(3000);
    expect(config.corsAllowedOrigins).toEqual(['http://localhost:5173']);
    expect(config.checkout).toEqual({
      currency: 'COP',
      baseFeeInCents: 300000,
      deliveryFeeInCents: 1200000,
      vatRatePercent: 19,
      pollAttempts: 5,
      pollIntervalMs: 1500,
    });
    expect(config.paymentGateway.baseUrl).toBe('https://sandbox.gateway.invalid/v1');
    expect(config.paymentGateway.requestTimeoutMs).toBe(15000);
  });

  it('parses custom overrides and comma-separated CORS origins', () => {
    const config = loadAppConfig({
      ...validEnv,
      NODE_ENV: 'production',
      PORT: '4000',
      BASE_FEE_IN_CENTS: '0',
      DELIVERY_FEE_IN_CENTS: '500000',
      PAYMENT_GATEWAY_POLL_ATTEMPTS: '8',
      PAYMENT_GATEWAY_POLL_INTERVAL_MS: '500',
      PAYMENT_GATEWAY_TIMEOUT_MS: '10000',
      CORS_ALLOWED_ORIGINS: ' https://app.example.com , https://admin.example.com ',
    });

    expect(config.nodeEnv).toBe('production');
    expect(config.port).toBe(4000);
    expect(config.checkout.baseFeeInCents).toBe(0);
    expect(config.checkout.deliveryFeeInCents).toBe(500000);
    expect(config.checkout.pollAttempts).toBe(8);
    expect(config.checkout.pollIntervalMs).toBe(500);
    expect(config.paymentGateway.requestTimeoutMs).toBe(10000);
    expect(config.corsAllowedOrigins).toEqual([
      'https://app.example.com',
      'https://admin.example.com',
    ]);
  });

  it('throws on missing required variables or invalid integer settings', () => {
    expect(() => loadAppConfig({ ...validEnv, DATABASE_URL: '' })).toThrow(
      /Missing required environment variable: DATABASE_URL/,
    );
    expect(() => loadAppConfig({ ...validEnv, PORT: '0' })).toThrow(/positive integer/);
    expect(() => loadAppConfig({ ...validEnv, BASE_FEE_IN_CENTS: '-10' })).toThrow(
      /non-negative integer/,
    );
    expect(() => loadAppConfig({ ...validEnv, PAYMENT_GATEWAY_POLL_ATTEMPTS: 'abc' })).toThrow(
      /non-negative integer/,
    );
  });
});
