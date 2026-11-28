export interface FrontendRuntimeConfig {
  readonly apiBaseUrl: string;
  readonly paymentGatewayBaseUrl: string;
  readonly paymentGatewayPublicKey: string;
}

function stripTrailingSlash(url: string): string {
  return url.trim().replace(/\/+$/, '');
}

export function getRuntimeConfig(): FrontendRuntimeConfig {
  const apiBaseUrl = stripTrailingSlash(
    import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api',
  );
  const paymentGatewayBaseUrl = stripTrailingSlash(
    import.meta.env.VITE_PAYMENT_GATEWAY_BASE_URL || '',
  );
  const paymentGatewayPublicKey = (import.meta.env.VITE_PAYMENT_GATEWAY_PUBLIC_KEY || '').trim();

  return {
    apiBaseUrl,
    paymentGatewayBaseUrl,
    paymentGatewayPublicKey,
  };
}
