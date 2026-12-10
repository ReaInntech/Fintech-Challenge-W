import 'dotenv/config';
import { CheckoutConfigPort } from '../../application/ports/outbound';

export interface PaymentGatewayConfig {
  readonly baseUrl: string;
  readonly publicKey: string;
  readonly privateKey: string;
  readonly eventsSecret: string;
  readonly integritySecret: string;
  readonly pollAttempts: number;
  readonly pollIntervalMs: number;
  readonly requestTimeoutMs: number;
}

export interface AppConfig {
  readonly nodeEnv: string;
  readonly port: number;
  readonly databaseUrl: string;
  readonly corsAllowedOrigins: readonly string[];
  readonly checkout: CheckoutConfigPort;
  readonly paymentGateway: PaymentGatewayConfig;
}

export const APP_CONFIG = Symbol('APP_CONFIG');

function requireNonEmpty(env: NodeJS.ProcessEnv, key: string): string {
  const value = env[key]?.trim();
  if (!value) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
  return value;
}

function parseNonNegativeInt(env: NodeJS.ProcessEnv, key: string, fallback: number): number {
  const raw = env[key]?.trim();
  if (!raw) {
    return fallback;
  }
  const parsed = Number(raw);
  if (!Number.isSafeInteger(parsed) || parsed < 0) {
    throw new Error(`Environment variable ${key} must be a non-negative integer`);
  }
  return parsed;
}

function parsePositiveInt(env: NodeJS.ProcessEnv, key: string, fallback: number): number {
  const parsed = parseNonNegativeInt(env, key, fallback);
  if (parsed < 1) {
    throw new Error(`Environment variable ${key} must be a positive integer`);
  }
  return parsed;
}

function parsePercentageInt(env: NodeJS.ProcessEnv, key: string, fallback: number): number {
  const parsed = parseNonNegativeInt(env, key, fallback);
  if (parsed > 100) {
    throw new Error(`Environment variable ${key} must be an integer between 0 and 100`);
  }
  return parsed;
}

export function loadAppConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const port = parsePositiveInt(env, 'PORT', 3000);
  const baseFeeInCents = parseNonNegativeInt(env, 'BASE_FEE_IN_CENTS', 300000);
  const deliveryFeeInCents = parseNonNegativeInt(env, 'DELIVERY_FEE_IN_CENTS', 1200000);
  const vatRatePercent = parsePercentageInt(env, 'VAT_RATE_PERCENT', 19);
  const pollAttempts = parsePositiveInt(env, 'PAYMENT_GATEWAY_POLL_ATTEMPTS', 5);
  const pollIntervalMs = parseNonNegativeInt(env, 'PAYMENT_GATEWAY_POLL_INTERVAL_MS', 1500);
  const requestTimeoutMs = parsePositiveInt(env, 'PAYMENT_GATEWAY_TIMEOUT_MS', 15000);

  const rawBaseUrl = requireNonEmpty(env, 'PAYMENT_GATEWAY_BASE_URL').replace(/\/+$/, '');
  const corsRaw = env.CORS_ALLOWED_ORIGINS?.trim() || 'http://localhost:5173';
  const corsAllowedOrigins = corsRaw
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);

  return {
    nodeEnv: env.NODE_ENV?.trim() || 'development',
    port,
    databaseUrl: requireNonEmpty(env, 'DATABASE_URL'),
    corsAllowedOrigins,
    checkout: {
      currency: 'COP',
      baseFeeInCents,
      deliveryFeeInCents,
      vatRatePercent,
      pollAttempts,
      pollIntervalMs,
    },
    paymentGateway: {
      baseUrl: rawBaseUrl,
      publicKey: requireNonEmpty(env, 'PAYMENT_GATEWAY_PUBLIC_KEY'),
      privateKey: requireNonEmpty(env, 'PAYMENT_GATEWAY_PRIVATE_KEY'),
      eventsSecret: requireNonEmpty(env, 'PAYMENT_GATEWAY_EVENTS_SECRET'),
      integritySecret: requireNonEmpty(env, 'PAYMENT_GATEWAY_INTEGRITY_SECRET'),
      pollAttempts,
      pollIntervalMs,
      requestTimeoutMs,
    },
  };
}
