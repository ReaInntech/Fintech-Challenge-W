import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { createAppStore } from '../../app/store';
import { initialCheckoutState } from '../../features/checkout/checkout.slice';
import { CheckoutState } from '../../features/checkout/checkout.types';
import { ProductItem } from '../../features/products/products.types';
import { CARD_TOKEN_STORAGE_KEY, saveCardToken } from '../../utils/card-token-storage';
import { CHECKOUT_STORAGE_KEY, saveCheckoutState } from '../../utils/storage';
import { StorefrontPage, StorefrontPageDeps } from './StorefrontPage';

const PRODUCT_ID = '11111111-1111-4111-8111-111111111111';

const SAMPLE_PRODUCT: ProductItem = {
  id: PRODUCT_ID,
  sku: 'TECH-KB-001',
  name: 'Apex Mechanical Keyboard',
  description: 'Compact 75% hot-swappable aluminum mechanical keyboard.',
  priceInCents: 38900000,
  imageUrl: '/images/products/tech-kb-001.svg',
  stock: 5,
};

function createMockDeps(overrides: Partial<StorefrontPageDeps> = {}): StorefrontPageDeps {
  return {
    fetchProductsCatalog: jest.fn().mockResolvedValue({
      items: [SAMPLE_PRODUCT],
      fees: { baseFeeInCents: 300000, deliveryFeeInCents: 1200000, currency: 'COP' as const },
    }),
    fetchCheckoutConfig: jest.fn().mockResolvedValue({
      currency: 'COP' as const,
      baseFeeInCents: 300000,
      deliveryFeeInCents: 1200000,
      acceptanceToken: 'acc_tok_1',
      acceptancePermalink: 'https://terms.example.test/terms',
      personalDataAuthToken: 'pd_tok_1',
      personalDataAuthPermalink: 'https://terms.example.test/privacy',
    }),
    tokenizeCardDirect: jest.fn().mockResolvedValue({
      cardToken: 'tok_sandbox_123',
      brand: 'VISA' as const,
      lastFour: '4242',
    }),
    createCheckoutTransaction: jest.fn().mockResolvedValue({
      id: 'tx-100',
      reference: 'ORD-2026-100',
      productId: PRODUCT_ID,
      customerId: 'cust-1',
      quantity: 1,
      productAmountInCents: 38900000,
      baseFeeInCents: 300000,
      deliveryFeeInCents: 1200000,
      totalAmountInCents: 40400000,
      currency: 'COP' as const,
      status: 'PENDING' as const,
      gatewayTransactionId: null,
      gatewayStatusMessage: null,
      cardBrand: null,
      cardLastFour: null,
      installments: 1,
    }),
    executeCheckoutPayment: jest.fn().mockResolvedValue({
      transaction: {
        id: 'tx-100',
        reference: 'ORD-2026-100',
        productId: PRODUCT_ID,
        customerId: 'cust-1',
        quantity: 1,
        productAmountInCents: 38900000,
        baseFeeInCents: 300000,
        deliveryFeeInCents: 1200000,
        totalAmountInCents: 40400000,
        currency: 'COP' as const,
        status: 'APPROVED' as const,
        gatewayTransactionId: 'gw-tx-100',
        gatewayStatusMessage: null,
        cardBrand: 'VISA' as const,
        cardLastFour: '4242',
        installments: 1,
      },
      delivery: {
        id: 'del-100',
        transactionId: 'tx-100',
        trackingCode: 'TRK-BOG-100',
        status: 'ASSIGNED' as const,
        address: 'Calle 100 # 15-20',
        city: 'Bogota',
        region: 'Cundinamarca',
        postalCode: '110111',
      },
    }),
    fetchTransactionStatus: jest.fn(),
    pollDelayMs: 1,
    ...overrides,
  };
}

function fillValidModalForm() {
  fireEvent.change(screen.getByLabelText(/número de tarjeta/i), {
    target: { value: '4242424242424242' },
  });
  fireEvent.change(screen.getByLabelText(/vencimiento/i), { target: { value: '1229' } });
  fireEvent.change(screen.getByLabelText(/cvc/i), { target: { value: '123' } });
  fireEvent.change(screen.getByLabelText(/nombre del titular/i), {
    target: { value: 'Laura Gomez' },
  });
  fireEvent.change(screen.getByLabelText(/nombre completo/i), { target: { value: 'Laura Gomez' } });
  fireEvent.change(screen.getByLabelText(/correo electrónico/i), {
    target: { value: 'laura@example.com' },
  });
  fireEvent.change(screen.getByLabelText(/teléfono/i), { target: { value: '3001234567' } });
  fireEvent.change(screen.getByLabelText(/departamento/i), { target: { value: 'Cundinamarca' } });
  fireEvent.change(screen.getByLabelText(/dirección de envío/i), {
    target: { value: 'Calle 100 # 15-20' },
  });
  fireEvent.change(screen.getByLabelText(/ciudad/i), { target: { value: 'Bogota' } });
  fireEvent.change(screen.getByLabelText(/código postal/i), { target: { value: '110111' } });
  fireEvent.click(screen.getByRole('checkbox'));
}

describe('StorefrontPage 5-step checkout flow', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  it('executes the complete 5-step APPROVED flow tokenizing on Step 2 without ever storing PAN or CVC', async () => {
    const fetchProductsMock = jest
      .fn()
      .mockResolvedValueOnce({
        items: [SAMPLE_PRODUCT],
        fees: { baseFeeInCents: 300000, deliveryFeeInCents: 1200000, currency: 'COP' as const },
      })
      .mockResolvedValue({
        items: [{ ...SAMPLE_PRODUCT, stock: 4 }],
        fees: { baseFeeInCents: 300000, deliveryFeeInCents: 1200000, currency: 'COP' as const },
      });

    const deps = createMockDeps({ fetchProductsCatalog: fetchProductsMock });
    const store = createAppStore(initialCheckoutState);

    render(
      <Provider store={store}>
        <StorefrontPage deps={deps} />
      </Provider>,
    );

    // Step 1: Product catalog loads
    expect(await screen.findByText('Apex Mechanical Keyboard')).toBeInTheDocument();
    expect(screen.getByText('5 unidades disponibles')).toBeInTheDocument();

    // Open Step 2 Modal and verify incremental delivery persistence on blur
    fireEvent.click(screen.getByRole('button', { name: /pagar con tarjeta de crédito/i }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    fillValidModalForm();
    fireEvent.blur(screen.getByLabelText(/correo electrónico/i));
    expect(window.localStorage.getItem(CHECKOUT_STORAGE_KEY) ?? '').toContain('laura@example.com');

    // Step 2 submit tokenizes directly and moves to Step 3 Backdrop
    fireEvent.click(screen.getByRole('button', { name: /continuar al resumen/i }));

    expect(await screen.findByText(/resumen de pago/i)).toBeInTheDocument();
    expect(deps.tokenizeCardDirect).toHaveBeenCalledTimes(1);

    // Verify zero raw PAN/CVC in Redux state, localStorage, or sessionStorage
    const serializedRedux = JSON.stringify(store.getState());
    const serializedLocal = window.localStorage.getItem(CHECKOUT_STORAGE_KEY) ?? '';
    const serializedSession = window.sessionStorage.getItem(CARD_TOKEN_STORAGE_KEY) ?? '';
    expect(serializedRedux).not.toContain('4242424242424242');
    expect(serializedLocal).not.toContain('4242424242424242');
    expect(serializedLocal).not.toContain('"cvc"');
    expect(serializedSession).not.toContain('4242424242424242');
    expect(serializedSession).toContain('tok_sandbox_123');

    // Step 3 -> Step 4 Pay
    fireEvent.click(screen.getByRole('button', { name: /pagar ahora/i }));

    expect(await screen.findByText(/pago aprobado/i)).toBeInTheDocument();
    expect(screen.getByText('ORD-2026-100')).toBeInTheDocument();
    expect(screen.getByText('TRK-BOG-100')).toBeInTheDocument();
    expect(window.sessionStorage.getItem(CARD_TOKEN_STORAGE_KEY)).toBeNull();
    expect(deps.createCheckoutTransaction).toHaveBeenCalledTimes(1);
    expect(deps.createCheckoutTransaction).toHaveBeenCalledWith(
      expect.objectContaining({
        customer: expect.objectContaining({
          phone: '+573001234567',
        }),
      }),
    );
    expect(deps.executeCheckoutPayment).toHaveBeenCalledWith(
      'tx-100',
      expect.objectContaining({
        cardToken: 'tok_sandbox_123',
        acceptanceToken: 'acc_tok_1',
        acceptPersonalAuthToken: 'pd_tok_1',
        cardBrand: 'VISA',
        cardLastFour: '4242',
      }),
    );

    // Step 5: Return to store with updated live stock (4 units)
    fireEvent.click(screen.getByRole('button', { name: /volver a la tienda/i }));
    expect(await screen.findByText('4 unidades disponibles')).toBeInTheDocument();
  });

  it('recovers Step 3 after browser refresh with one-click Pay when valid cardToken is in sessionStorage', async () => {
    saveCardToken('tok_resumed_after_f5');
    saveCheckoutState({
      ...initialCheckoutState,
      step: 'PAYMENT_SUMMARY',
      selectedProductId: PRODUCT_ID,
      quantity: 1,
      cardSummary: { cardBrand: 'VISA', cardLastFour: '4242', installments: 3 },
      customerDelivery: {
        fullName: 'Laura Gomez',
        email: 'laura@example.com',
        phone: '+573001234567',
        address: 'Calle 100 # 15-20',
        city: 'Bogota',
        region: 'Cundinamarca',
        postalCode: '110111',
      },
    });

    const deps = createMockDeps();
    // Simulate a fresh page reload loading persisted state from localStorage + sessionStorage
    const store = createAppStore();

    render(
      <Provider store={store}>
        <StorefrontPage deps={deps} />
      </Provider>,
    );

    expect(await screen.findByText(/resumen de pago/i)).toBeInTheDocument();
    expect(screen.queryByText(/reingreso de tarjeta requerido/i)).not.toBeInTheDocument();
    const payButton = screen.getByRole('button', { name: /pagar ahora/i });
    expect(payButton).toBeEnabled();

    fireEvent.click(payButton);

    expect(await screen.findByText(/pago aprobado/i)).toBeInTheDocument();
    expect(deps.executeCheckoutPayment).toHaveBeenCalledWith(
      'tx-100',
      expect.objectContaining({
        cardToken: 'tok_resumed_after_f5',
        installments: 3,
      }),
    );
  });

  it('retains opaque cardToken on transient pre-payment failure so user can retry Pay without re-entering card', async () => {
    const createTxMock = jest
      .fn()
      .mockRejectedValueOnce(new Error('Temporary backend timeout'))
      .mockResolvedValue({
        id: 'tx-retry',
        reference: 'ORD-RETRY-1',
        productId: PRODUCT_ID,
        customerId: 'cust-1',
        quantity: 1,
        productAmountInCents: 38900000,
        baseFeeInCents: 300000,
        deliveryFeeInCents: 1200000,
        totalAmountInCents: 40400000,
        currency: 'COP' as const,
        status: 'PENDING' as const,
        gatewayTransactionId: null,
        gatewayStatusMessage: null,
        cardBrand: null,
        cardLastFour: null,
        installments: 1,
      });

    const deps = createMockDeps({ createCheckoutTransaction: createTxMock });
    const store = createAppStore(initialCheckoutState);

    render(
      <Provider store={store}>
        <StorefrontPage deps={deps} />
      </Provider>,
    );

    expect(await screen.findByText('Apex Mechanical Keyboard')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /pagar con tarjeta de crédito/i }));
    fillValidModalForm();
    fireEvent.click(screen.getByRole('button', { name: /continuar al resumen/i }));

    expect(await screen.findByText(/resumen de pago/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /pagar ahora/i }));

    expect(await screen.findByText('Temporary backend timeout')).toBeInTheDocument();
    // Token is preserved -> Pay now stays enabled for immediate retry
    const retryPayButton = screen.getByRole('button', { name: /pagar ahora/i });
    expect(retryPayButton).toBeEnabled();

    fireEvent.click(retryPayButton);
    expect(await screen.findByText(/pago aprobado/i)).toBeInTheDocument();
    expect(createTxMock).toHaveBeenCalledTimes(2);
  });

  it('prevents duplicate concurrent Pay submissions and reuses existing PENDING activeTransactionId', async () => {
    saveCardToken('tok_concurrent_guard_1');
    const deps = createMockDeps();
    const store = createAppStore({
      ...initialCheckoutState,
      step: 'PAYMENT_SUMMARY',
      selectedProductId: PRODUCT_ID,
      quantity: 1,
      activeTransactionId: 'tx-existing-pending',
      activeTransactionReference: 'ORD-EXIST-1',
      cardSummary: { cardBrand: 'VISA', cardLastFour: '4242', installments: 1 },
      customerDelivery: {
        fullName: 'Laura Gomez',
        email: 'laura@example.com',
        phone: '+573001234567',
        address: 'Calle 100 # 15-20',
        city: 'Bogota',
        region: 'Cundinamarca',
        postalCode: '110111',
      },
    });

    render(
      <Provider store={store}>
        <StorefrontPage deps={deps} />
      </Provider>,
    );

    const payButton = await screen.findByRole('button', { name: /pagar ahora/i });
    // Fire two rapid synchronous clicks before React re-renders
    fireEvent.click(payButton);
    fireEvent.click(payButton);

    expect(await screen.findByText(/pago aprobado/i)).toBeInTheDocument();
    // Existing PENDING transaction was reused and payment executed exactly once
    expect(deps.createCheckoutTransaction).not.toHaveBeenCalled();
    expect(deps.executeCheckoutPayment).toHaveBeenCalledTimes(1);
    expect(deps.executeCheckoutPayment).toHaveBeenCalledWith(
      'tx-existing-pending',
      expect.objectContaining({ cardToken: 'tok_concurrent_guard_1' }),
    );
  });

  it('recovers from browser refresh during PROCESSING by polling GET /api/transactions/:id', async () => {
    const fetchStatusMock = jest
      .fn()
      .mockResolvedValueOnce({
        transaction: {
          id: 'tx-recover',
          reference: 'ORD-REC-1',
          productId: PRODUCT_ID,
          customerId: 'cust-1',
          quantity: 1,
          productAmountInCents: 38900000,
          baseFeeInCents: 300000,
          deliveryFeeInCents: 1200000,
          totalAmountInCents: 40400000,
          currency: 'COP' as const,
          status: 'PENDING' as const,
          gatewayTransactionId: 'gw-rec-1',
          gatewayStatusMessage: null,
          cardBrand: 'VISA' as const,
          cardLastFour: '4242',
          installments: 1,
        },
        delivery: null,
      })
      .mockResolvedValueOnce({
        transaction: {
          id: 'tx-recover',
          reference: 'ORD-REC-1',
          productId: PRODUCT_ID,
          customerId: 'cust-1',
          quantity: 1,
          productAmountInCents: 38900000,
          baseFeeInCents: 300000,
          deliveryFeeInCents: 1200000,
          totalAmountInCents: 40400000,
          currency: 'COP' as const,
          status: 'APPROVED' as const,
          gatewayTransactionId: 'gw-rec-1',
          gatewayStatusMessage: null,
          cardBrand: 'VISA' as const,
          cardLastFour: '4242',
          installments: 1,
        },
        delivery: {
          id: 'del-rec',
          transactionId: 'tx-recover',
          trackingCode: 'TRK-REC-99',
          status: 'ASSIGNED' as const,
          address: 'Calle 100 # 15-20',
          city: 'Bogota',
          region: 'Cundinamarca',
          postalCode: '110111',
        },
      });

    const preloaded: CheckoutState = {
      ...initialCheckoutState,
      step: 'PROCESSING',
      selectedProductId: PRODUCT_ID,
      activeTransactionId: 'tx-recover',
      activeTransactionReference: 'ORD-REC-1',
    };

    const store = createAppStore(preloaded);
    const deps = createMockDeps({ fetchTransactionStatus: fetchStatusMock });

    render(
      <Provider store={store}>
        <StorefrontPage deps={deps} />
      </Provider>,
    );

    expect(screen.getByText(/autorizando tu pago/i)).toBeInTheDocument();

    expect(await screen.findByText(/pago aprobado/i)).toBeInTheDocument();
    expect(screen.getByText('TRK-REC-99')).toBeInTheDocument();
    expect(fetchStatusMock).toHaveBeenCalledTimes(2);
  });

  it('shows inline error inside Step 2 modal and stores no token when card tokenization fails', async () => {
    const deps = createMockDeps({
      tokenizeCardDirect: jest.fn().mockRejectedValue(new Error('Card declined by tokenizer')),
    });
    const store = createAppStore(initialCheckoutState);

    render(
      <Provider store={store}>
        <StorefrontPage deps={deps} />
      </Provider>,
    );

    expect(await screen.findByText('Apex Mechanical Keyboard')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /pagar con tarjeta de crédito/i }));
    fillValidModalForm();
    fireEvent.click(screen.getByRole('button', { name: /continuar al resumen/i }));

    await waitFor(() => {
      expect(screen.getByText('Card declined by tokenizer')).toBeInTheDocument();
    });
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(window.sessionStorage.getItem(CARD_TOKEN_STORAGE_KEY)).toBeNull();
  });

  it('stops polling after MAX_RECOVERY_POLLS (6) and exits PROCESSING cleanly when transaction stays PENDING', async () => {
    const fetchStatusMock = jest.fn().mockResolvedValue({
      transaction: {
        id: 'tx-stuck',
        reference: 'ORD-STUCK-1',
        productId: PRODUCT_ID,
        customerId: 'cust-1',
        quantity: 1,
        productAmountInCents: 38900000,
        baseFeeInCents: 300000,
        deliveryFeeInCents: 1200000,
        totalAmountInCents: 40400000,
        currency: 'COP' as const,
        status: 'PENDING' as const,
        gatewayTransactionId: 'gw-stuck-1',
        gatewayStatusMessage: null,
        cardBrand: 'VISA' as const,
        cardLastFour: '4242',
        installments: 1,
      },
      delivery: null,
    });

    const store = createAppStore({
      ...initialCheckoutState,
      step: 'PROCESSING',
      selectedProductId: PRODUCT_ID,
      activeTransactionId: 'tx-stuck',
      activeTransactionReference: 'ORD-STUCK-1',
    });

    render(
      <Provider store={store}>
        <StorefrontPage deps={createMockDeps({ fetchTransactionStatus: fetchStatusMock })} />
      </Provider>,
    );

    await waitFor(() => {
      expect(store.getState().checkout.step).toBe('FINAL_STATUS');
    });
    expect(fetchStatusMock).toHaveBeenCalledTimes(6);
    expect(store.getState().checkout.error).toBeNull();
    expect(store.getState().checkout.transactionResult?.status).toBe('PENDING');
    expect(screen.getByText('ORD-STUCK-1')).toBeInTheDocument();

    // Confirm polling remains stopped and does not trigger a 7th poll
    await new Promise((resolve) => window.setTimeout(resolve, 20));
    expect(fetchStatusMock).toHaveBeenCalledTimes(6);
  });

  it('exits PROCESSING cleanly with error when refresh recovery fetch fails', async () => {
    const store = createAppStore({
      ...initialCheckoutState,
      step: 'PROCESSING',
      selectedProductId: PRODUCT_ID,
      activeTransactionId: 'tx-err',
      activeTransactionReference: 'ORD-ERR',
    });

    const deps = createMockDeps({
      fetchTransactionStatus: jest.fn().mockRejectedValue(new Error('Gateway sync failed')),
    });

    render(
      <Provider store={store}>
        <StorefrontPage deps={deps} />
      </Provider>,
    );

    expect(await screen.findByText('Gateway sync failed')).toBeInTheDocument();
    expect(store.getState().checkout.step).toBe('PAYMENT_SUMMARY');
  });

  it('recovers Step 3 refresh with preserved delivery details and lazily fetches checkout config on card re-entry', async () => {
    const fetchConfigMock = jest
      .fn()
      .mockRejectedValueOnce(new Error('Prefetch failed'))
      .mockResolvedValue({
        currency: 'COP' as const,
        baseFeeInCents: 300000,
        deliveryFeeInCents: 1200000,
        acceptanceToken: 'acc_lazy',
        acceptancePermalink: 'https://terms.example.test/terms',
        personalDataAuthToken: null,
        personalDataAuthPermalink: null,
      });

    const deps = createMockDeps({ fetchCheckoutConfig: fetchConfigMock });

    const store = createAppStore({
      ...initialCheckoutState,
      step: 'PAYMENT_SUMMARY',
      selectedProductId: PRODUCT_ID,
      quantity: 1,
      requiresCardReentry: true,
      cardSummary: { cardBrand: 'VISA', cardLastFour: '4242', installments: 1 },
      customerDelivery: {
        fullName: 'Laura Gomez',
        email: 'laura@example.com',
        phone: '+573001234567',
        address: 'Calle 100 # 15-20',
        city: 'Bogota',
        region: 'Cundinamarca',
        postalCode: '110111',
      },
    });

    render(
      <Provider store={store}>
        <StorefrontPage deps={deps} />
      </Provider>,
    );

    expect(await screen.findByText(/reingreso de tarjeta requerido/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /reingresar datos de tarjeta/i }));

    // Delivery details are preserved while card credentials must be re-entered
    expect(screen.getByDisplayValue('laura@example.com')).toBeInTheDocument();
    expect(screen.getByDisplayValue('3001234567')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/número de tarjeta/i), {
      target: { value: '4242424242424242' },
    });
    fireEvent.change(screen.getByLabelText(/vencimiento/i), { target: { value: '1229' } });
    fireEvent.change(screen.getByLabelText(/cvc/i), { target: { value: '123' } });
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: /continuar al resumen/i }));
    fireEvent.click(await screen.findByRole('button', { name: /pagar ahora/i }));

    expect(await screen.findByText(/pago aprobado/i)).toBeInTheDocument();
    expect(fetchConfigMock).toHaveBeenCalledTimes(2);
    expect(deps.executeCheckoutPayment).toHaveBeenCalledWith(
      'tx-100',
      expect.objectContaining({
        acceptanceToken: 'acc_lazy',
        acceptPersonalAuthToken: undefined,
      }),
    );
  });

  it('keeps product stock unchanged in Redux and catalog UI when payment is DECLINED', async () => {
    const fetchProductsMock = jest.fn().mockResolvedValue({
      items: [SAMPLE_PRODUCT],
      fees: { baseFeeInCents: 300000, deliveryFeeInCents: 1200000, currency: 'COP' as const },
    });

    const deps = createMockDeps({
      fetchProductsCatalog: fetchProductsMock,
      executeCheckoutPayment: jest.fn().mockResolvedValue({
        transaction: {
          id: 'tx-100',
          reference: 'ORD-2026-100',
          productId: PRODUCT_ID,
          customerId: 'cust-1',
          quantity: 1,
          productAmountInCents: 38900000,
          baseFeeInCents: 300000,
          deliveryFeeInCents: 1200000,
          totalAmountInCents: 40400000,
          currency: 'COP' as const,
          status: 'DECLINED' as const,
          gatewayTransactionId: 'gw-declined',
          gatewayStatusMessage: 'Fondos insuficientes',
          cardBrand: 'VISA' as const,
          cardLastFour: '4242',
          installments: 1,
        },
        delivery: null,
      }),
    });

    const store = createAppStore(initialCheckoutState);

    render(
      <Provider store={store}>
        <StorefrontPage deps={deps} />
      </Provider>,
    );

    expect(await screen.findByText('5 unidades disponibles')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /pagar con tarjeta de crédito/i }));
    fillValidModalForm();
    fireEvent.click(screen.getByRole('button', { name: /continuar al resumen/i }));
    fireEvent.click(await screen.findByRole('button', { name: /pagar ahora/i }));

    expect(await screen.findByText(/pago rechazado/i)).toBeInTheDocument();
    expect(screen.getByText('Fondos insuficientes')).toBeInTheDocument();
    expect(store.getState().products.items[0].stock).toBe(5);
    expect(fetchProductsMock).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /volver a la tienda/i }));
    expect(await screen.findByText('5 unidades disponibles')).toBeInTheDocument();
    expect(store.getState().products.items[0].stock).toBe(5);
  });

  it('retries catalog load cleanly after an initial fetch failure', async () => {
    const fetchProductsMock = jest
      .fn()
      .mockRejectedValueOnce(new Error('Catalog offline'))
      .mockResolvedValue({
        items: [SAMPLE_PRODUCT],
        fees: { baseFeeInCents: 300000, deliveryFeeInCents: 1200000, currency: 'COP' as const },
      });

    const store = createAppStore(initialCheckoutState);

    render(
      <Provider store={store}>
        <StorefrontPage deps={createMockDeps({ fetchProductsCatalog: fetchProductsMock })} />
      </Provider>,
    );

    expect(await screen.findByText('Catalog offline')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /reintentar/i }));
    expect(await screen.findByText('Apex Mechanical Keyboard')).toBeInTheDocument();
  });

  it('cancels checkout cleanly from both Step 2 modal and Step 3 backdrop', async () => {
    const store = createAppStore(initialCheckoutState);

    render(
      <Provider store={store}>
        <StorefrontPage deps={createMockDeps()} />
      </Provider>,
    );

    expect(await screen.findByText('Apex Mechanical Keyboard')).toBeInTheDocument();

    // Cancel from Step 2 modal
    fireEvent.click(screen.getByRole('button', { name: /pagar con tarjeta de crédito/i }));
    fireEvent.click(screen.getByRole('button', { name: /^cancelar$/i }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(store.getState().checkout.step).toBe('PRODUCT_CATALOG');

    // Cancel from Step 3 backdrop
    fireEvent.click(screen.getByRole('button', { name: /pagar con tarjeta de crédito/i }));
    fillValidModalForm();
    fireEvent.click(screen.getByRole('button', { name: /continuar al resumen/i }));
    expect(await screen.findByText(/resumen de pago/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^cancelar$/i }));
    expect(store.getState().checkout.step).toBe('PRODUCT_CATALOG');
    expect(window.sessionStorage.getItem(CARD_TOKEN_STORAGE_KEY)).toBeNull();
  });
});
