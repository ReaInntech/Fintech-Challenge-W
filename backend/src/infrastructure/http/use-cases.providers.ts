import { Provider } from '@nestjs/common';
import {
  CHECKOUT_CONFIG_PORT,
  CheckoutConfigPort,
  CUSTOMER_REPOSITORY_PORT,
  CustomerRepositoryPort,
  DELIVERY_REPOSITORY_PORT,
  DeliveryRepositoryPort,
  PAYMENT_GATEWAY_PORT,
  PaymentGatewayPort,
  PRODUCT_REPOSITORY_PORT,
  ProductRepositoryPort,
  SETTLEMENT_PORT,
  SettlementPort,
  TRANSACTION_REPOSITORY_PORT,
  TransactionRepositoryPort,
} from '../../application/ports/outbound';
import {
  CreateTransactionUseCase,
  GetCheckoutConfigUseCase,
  GetCustomerByIdUseCase,
  GetCustomersUseCase,
  GetDeliveriesUseCase,
  GetDeliveryByIdUseCase,
  GetProductByIdUseCase,
  GetProductsUseCase,
  GetTransactionUseCase,
  HandlePaymentWebhookUseCase,
  ProcessPaymentUseCase,
} from '../../application/use-cases';

export const USE_CASE_PROVIDERS: Provider[] = [
  {
    provide: GetProductsUseCase,
    useFactory: (productRepo: ProductRepositoryPort, config: CheckoutConfigPort) =>
      new GetProductsUseCase(productRepo, config),
    inject: [PRODUCT_REPOSITORY_PORT, CHECKOUT_CONFIG_PORT],
  },
  {
    provide: GetProductByIdUseCase,
    useFactory: (productRepo: ProductRepositoryPort) => new GetProductByIdUseCase(productRepo),
    inject: [PRODUCT_REPOSITORY_PORT],
  },
  {
    provide: GetCustomersUseCase,
    useFactory: (customerRepo: CustomerRepositoryPort) => new GetCustomersUseCase(customerRepo),
    inject: [CUSTOMER_REPOSITORY_PORT],
  },
  {
    provide: GetCustomerByIdUseCase,
    useFactory: (
      customerRepo: CustomerRepositoryPort,
      txRepo: TransactionRepositoryPort,
      deliveryRepo: DeliveryRepositoryPort,
    ) => new GetCustomerByIdUseCase(customerRepo, txRepo, deliveryRepo),
    inject: [CUSTOMER_REPOSITORY_PORT, TRANSACTION_REPOSITORY_PORT, DELIVERY_REPOSITORY_PORT],
  },
  {
    provide: GetDeliveriesUseCase,
    useFactory: (deliveryRepo: DeliveryRepositoryPort) => new GetDeliveriesUseCase(deliveryRepo),
    inject: [DELIVERY_REPOSITORY_PORT],
  },
  {
    provide: GetDeliveryByIdUseCase,
    useFactory: (deliveryRepo: DeliveryRepositoryPort) => new GetDeliveryByIdUseCase(deliveryRepo),
    inject: [DELIVERY_REPOSITORY_PORT],
  },
  {
    provide: GetCheckoutConfigUseCase,
    useFactory: (gateway: PaymentGatewayPort, config: CheckoutConfigPort) =>
      new GetCheckoutConfigUseCase(gateway, config),
    inject: [PAYMENT_GATEWAY_PORT, CHECKOUT_CONFIG_PORT],
  },
  {
    provide: CreateTransactionUseCase,
    useFactory: (
      productRepo: ProductRepositoryPort,
      customerRepo: CustomerRepositoryPort,
      txRepo: TransactionRepositoryPort,
      config: CheckoutConfigPort,
    ) => new CreateTransactionUseCase(productRepo, customerRepo, txRepo, config),
    inject: [
      PRODUCT_REPOSITORY_PORT,
      CUSTOMER_REPOSITORY_PORT,
      TRANSACTION_REPOSITORY_PORT,
      CHECKOUT_CONFIG_PORT,
    ],
  },
  {
    provide: ProcessPaymentUseCase,
    useFactory: (
      txRepo: TransactionRepositoryPort,
      productRepo: ProductRepositoryPort,
      customerRepo: CustomerRepositoryPort,
      gateway: PaymentGatewayPort,
      settlement: SettlementPort,
      config: CheckoutConfigPort,
    ) => new ProcessPaymentUseCase(txRepo, productRepo, customerRepo, gateway, settlement, config),
    inject: [
      TRANSACTION_REPOSITORY_PORT,
      PRODUCT_REPOSITORY_PORT,
      CUSTOMER_REPOSITORY_PORT,
      PAYMENT_GATEWAY_PORT,
      SETTLEMENT_PORT,
      CHECKOUT_CONFIG_PORT,
    ],
  },
  {
    provide: GetTransactionUseCase,
    useFactory: (
      txRepo: TransactionRepositoryPort,
      deliveryRepo: DeliveryRepositoryPort,
      gateway: PaymentGatewayPort,
      settlement: SettlementPort,
    ) => new GetTransactionUseCase(txRepo, deliveryRepo, gateway, settlement),
    inject: [
      TRANSACTION_REPOSITORY_PORT,
      DELIVERY_REPOSITORY_PORT,
      PAYMENT_GATEWAY_PORT,
      SETTLEMENT_PORT,
    ],
  },
  {
    provide: HandlePaymentWebhookUseCase,
    useFactory: (
      gateway: PaymentGatewayPort,
      txRepo: TransactionRepositoryPort,
      settlement: SettlementPort,
    ) => new HandlePaymentWebhookUseCase(gateway, txRepo, settlement),
    inject: [PAYMENT_GATEWAY_PORT, TRANSACTION_REPOSITORY_PORT, SETTLEMENT_PORT],
  },
];
