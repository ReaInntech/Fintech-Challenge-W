export interface FrontendRuntimeConfig {
  readonly apiBaseUrl: string;
  readonly paymentGatewayBaseUrl: string;
  readonly paymentGatewayPublicKey: string;
}

export function getRuntimeConfig(): FrontendRuntimeConfig {
  return {
    apiBaseUrl: 'http://localhost:3000/api',
    paymentGatewayBaseUrl: 'https://sandbox-gateway.test/v1',
    paymentGatewayPublicKey: 'pub_test_mock_key',
  };
}
