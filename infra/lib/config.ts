export interface InfraDeployConfig {
  readonly region: string;
  readonly account?: string;
  readonly environmentName: string;
  readonly corsAllowedOrigins: string;
  readonly paymentGatewayBaseUrl: string;
  readonly paymentGatewayOrigin: string;
  readonly paymentGatewayPublicKey: string;
  readonly paymentGatewayPrivateKey: string;
  readonly paymentGatewayEventsSecret: string;
  readonly paymentGatewayIntegritySecret: string;
  readonly checkoutBaseFeeCents: string;
  readonly checkoutDeliveryFeeCents: string;
}

export function extractOrigin(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    return parsed.origin;
  } catch {
    return 'https://api-sandbox.example.invalid';
  }
}

export function loadInfraConfig(env: NodeJS.ProcessEnv = process.env): InfraDeployConfig {
  const region = env.CDK_DEFAULT_REGION ?? env.AWS_REGION ?? 'us-east-1';
  const account = env.CDK_DEFAULT_ACCOUNT ?? env.AWS_ACCOUNT_ID;
  const environmentName = (env.ENVIRONMENT_NAME ?? 'prod').trim();

  const paymentGatewayBaseUrl = (
    env.PAYMENT_GATEWAY_BASE_URL ?? 'https://api-sandbox.example.invalid/v1'
  ).replace(/\/+$/, '');

  return {
    region,
    account,
    environmentName,
    corsAllowedOrigins: (env.CORS_ALLOWED_ORIGINS ?? 'https://example.cloudfront.net').trim(),
    paymentGatewayBaseUrl,
    paymentGatewayOrigin: extractOrigin(paymentGatewayBaseUrl),
    paymentGatewayPublicKey: (env.PAYMENT_GATEWAY_PUBLIC_KEY ?? 'pub_placeholder_synth').trim(),
    paymentGatewayPrivateKey: (env.PAYMENT_GATEWAY_PRIVATE_KEY ?? 'prv_placeholder_synth').trim(),
    paymentGatewayEventsSecret: (
      env.PAYMENT_GATEWAY_EVENTS_SECRET ?? 'events_placeholder_synth'
    ).trim(),
    paymentGatewayIntegritySecret: (
      env.PAYMENT_GATEWAY_INTEGRITY_SECRET ?? 'integrity_placeholder_synth'
    ).trim(),
    checkoutBaseFeeCents: (env.CHECKOUT_BASE_FEE_CENTS ?? '300000').trim(),
    checkoutDeliveryFeeCents: (env.CHECKOUT_DELIVERY_FEE_CENTS ?? '1200000').trim(),
  };
}
