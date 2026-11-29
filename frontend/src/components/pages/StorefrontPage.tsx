import { useCallback, useEffect, useRef, useState } from 'react';
import { useAppDispatch, useAppSelector } from '../../app/hooks';
import {
  proceedToSummary,
  resetCheckoutToCatalog,
  saveCustomerDelivery,
  setActiveTransaction,
  setCheckoutError,
  setPaymentOutcome,
  setStep,
  startCheckoutForProduct,
  startPaymentProcessing,
} from '../../features/checkout/checkout.slice';
import { CustomerDeliveryInfo } from '../../features/checkout/checkout.types';
import {
  CheckoutConfigResponse,
  createCheckoutTransaction,
  EphemeralCardInput,
  executeCheckoutPayment,
  fetchCheckoutConfig,
  fetchProductsCatalog,
  fetchTransactionStatus,
  tokenizeCardDirect,
} from '../../features/payment';
import {
  fetchProductsFailure,
  fetchProductsStart,
  fetchProductsSuccess,
} from '../../features/products/products.slice';
import { clearCardToken, loadValidCardToken, saveCardToken } from '../../utils/card-token-storage';
import {
  CreditCardDeliveryModal,
  PaymentSummaryBackdrop,
  ProductGrid,
  TransactionStatusPanel,
} from '../organisms';
import { StorefrontTemplate } from '../templates';
import './StorefrontPage.css';

const MAX_RECOVERY_POLLS = 6;
const DEFAULT_POLL_DELAY_MS = 2000;

export interface StorefrontPageDeps {
  readonly fetchProductsCatalog: typeof fetchProductsCatalog;
  readonly fetchCheckoutConfig: typeof fetchCheckoutConfig;
  readonly createCheckoutTransaction: typeof createCheckoutTransaction;
  readonly executeCheckoutPayment: typeof executeCheckoutPayment;
  readonly fetchTransactionStatus: typeof fetchTransactionStatus;
  readonly tokenizeCardDirect: typeof tokenizeCardDirect;
  readonly pollDelayMs: number;
}

const DEFAULT_DEPS: StorefrontPageDeps = {
  fetchProductsCatalog,
  fetchCheckoutConfig,
  createCheckoutTransaction,
  executeCheckoutPayment,
  fetchTransactionStatus,
  tokenizeCardDirect,
  pollDelayMs: DEFAULT_POLL_DELAY_MS,
};

export interface StorefrontPageProps {
  readonly deps?: Partial<StorefrontPageDeps>;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

export function StorefrontPage({ deps: customDeps }: StorefrontPageProps) {
  const dispatch = useAppDispatch();
  const productsState = useAppSelector((state) => state.products);
  const checkout = useAppSelector((state) => state.checkout);

  const depsRef = useRef<StorefrontPageDeps>({ ...DEFAULT_DEPS, ...customDeps });
  depsRef.current = { ...DEFAULT_DEPS, ...customDeps };

  // ADR-028: Only the opaque, single-use gateway cardToken is stored in tab-scoped sessionStorage.
  // Raw PAN, expiration date, and CVC never leave Step 2 or touch Redux / web storage.
  const [hasValidToken, setHasValidToken] = useState<boolean>(() => Boolean(loadValidCardToken()));
  const [isTokenizingCard, setIsTokenizingCard] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [checkoutConfig, setCheckoutConfig] = useState<CheckoutConfigResponse | null>(null);
  const [isSubmittingPayment, setIsSubmittingPayment] = useState(false);
  const isPaymentInFlightRef = useRef(false);

  const purgeCardToken = useCallback(() => {
    clearCardToken();
    setHasValidToken(false);
  }, []);

  const loadCatalog = useCallback(async () => {
    dispatch(fetchProductsStart());
    try {
      const catalog = await depsRef.current.fetchProductsCatalog();
      dispatch(fetchProductsSuccess(catalog));
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'No se pudo cargar el inventario de la tienda en este momento.';
      dispatch(fetchProductsFailure(message));
    }
  }, [dispatch]);

  const loadCheckoutConfig = useCallback(async (): Promise<CheckoutConfigResponse | null> => {
    try {
      const config = await depsRef.current.fetchCheckoutConfig();
      setCheckoutConfig(config);
      return config;
    } catch {
      return null;
    }
  }, []);

  // Initial load: catalog + non-blocking merchant acceptance config
  useEffect(() => {
    void loadCatalog();
    void loadCheckoutConfig();
  }, [loadCatalog, loadCheckoutConfig]);

  // ADR-026: Bounded refresh recovery when page reloads on PROCESSING or FINAL_STATUS
  useEffect(() => {
    const needsRecovery =
      (checkout.step === 'PROCESSING' || checkout.step === 'FINAL_STATUS') &&
      Boolean(checkout.activeTransactionId) &&
      !checkout.transactionResult &&
      !isSubmittingPayment;

    if (!needsRecovery || !checkout.activeTransactionId) {
      return;
    }

    let cancelled = false;
    const txId = checkout.activeTransactionId;

    const recoverTransaction = async () => {
      for (let attempt = 0; attempt < MAX_RECOVERY_POLLS; attempt += 1) {
        if (cancelled) {
          return;
        }
        try {
          const response = await depsRef.current.fetchTransactionStatus(txId);
          if (cancelled) {
            return;
          }
          if (response.transaction.status !== 'PENDING' || attempt === MAX_RECOVERY_POLLS - 1) {
            dispatch(
              setPaymentOutcome({
                transaction: response.transaction,
                delivery: response.delivery,
              }),
            );
            if (response.transaction.status === 'APPROVED') {
              void loadCatalog();
            }
            return;
          }
          await sleep(depsRef.current.pollDelayMs);
        } catch (error) {
          if (cancelled) {
            return;
          }
          const message =
            error instanceof Error
              ? error.message
              : 'No se pudo verificar el estado de la transacción tras recargar.';
          dispatch(setCheckoutError(message));
          return;
        }
      }
    };

    void recoverTransaction();

    return () => {
      cancelled = true;
    };
  }, [
    checkout.step,
    checkout.activeTransactionId,
    checkout.transactionResult,
    isSubmittingPayment,
    dispatch,
    loadCatalog,
  ]);

  const selectedProduct =
    productsState.items.find((item) => item.id === checkout.selectedProductId) ?? null;

  const handlePayWithCreditCard = (productId: string, quantity: number) => {
    purgeCardToken();
    setModalError(null);
    dispatch(startCheckoutForProduct({ productId, quantity }));
    if (!checkoutConfig) {
      void loadCheckoutConfig();
    }
  };

  const handleCloseModal = () => {
    purgeCardToken();
    setModalError(null);
    dispatch(resetCheckoutToCatalog());
  };

  const handleDeliveryBlur = (draft: CustomerDeliveryInfo) => {
    dispatch(saveCustomerDelivery(draft));
  };

  const handleModalSubmit = async ({
    card,
    customerDelivery,
  }: {
    card: EphemeralCardInput;
    customerDelivery: CustomerDeliveryInfo;
  }) => {
    dispatch(saveCustomerDelivery(customerDelivery));
    setIsTokenizingCard(true);
    setModalError(null);

    try {
      const tokenized = await depsRef.current.tokenizeCardDirect(card);
      saveCardToken(tokenized.cardToken);
      setHasValidToken(true);
      dispatch(
        proceedToSummary({
          customerDelivery,
          cardSummary: {
            cardBrand: tokenized.brand,
            cardLastFour: tokenized.lastFour,
            installments: card.installments,
          },
        }),
      );
    } catch (error) {
      purgeCardToken();
      const message =
        error instanceof Error
          ? error.message
          : 'No se pudo validar la tarjeta con la pasarela de pagos. Intenta de nuevo.';
      setModalError(message);
    } finally {
      setIsTokenizingCard(false);
    }
  };

  const handleEditDetails = () => {
    setModalError(null);
    dispatch(setStep('PAYMENT_MODAL'));
  };

  const handleCancelCheckout = () => {
    purgeCardToken();
    setModalError(null);
    dispatch(resetCheckoutToCatalog());
  };

  const handleConfirmPay = async () => {
    if (isPaymentInFlightRef.current) {
      return;
    }

    const cardToken = loadValidCardToken();
    if (!selectedProduct || !checkout.cardSummary || !cardToken) {
      purgeCardToken();
      dispatch(
        setCheckoutError(
          'La sesión de tu tarjeta expiró. Por favor ingresa nuevamente los datos de tu tarjeta.',
        ),
      );
      return;
    }

    const { cardBrand, cardLastFour, installments } = checkout.cardSummary;
    isPaymentInFlightRef.current = true;
    setIsSubmittingPayment(true);
    dispatch(startPaymentProcessing());

    try {
      const config = checkoutConfig ?? (await depsRef.current.fetchCheckoutConfig());
      setCheckoutConfig(config);

      // Reuse existing PENDING activeTransactionId if retrying the same checkout,
      // preventing duplicate PENDING transactions in PostgreSQL.
      let transactionId = checkout.transactionResult ? null : checkout.activeTransactionId;
      if (!transactionId) {
        const createdTransaction = await depsRef.current.createCheckoutTransaction({
          productId: selectedProduct.id,
          quantity: checkout.quantity,
          customer: {
            fullName: checkout.customerDelivery.fullName,
            email: checkout.customerDelivery.email,
            phone: checkout.customerDelivery.phone,
          },
          shippingAddress: {
            address: checkout.customerDelivery.address,
            city: checkout.customerDelivery.city,
            region: checkout.customerDelivery.region,
            postalCode: checkout.customerDelivery.postalCode,
          },
        });

        transactionId = createdTransaction.id;
        dispatch(
          setActiveTransaction({
            transactionId: createdTransaction.id,
            reference: createdTransaction.reference,
          }),
        );
      }

      // Token is preserved across transient pre-payment errors above, and purged
      // immediately once submitted to the gateway's single-use payment endpoint.
      // Also clear cached checkoutConfig so consecutive purchases always receive
      // a fresh single-use merchant acceptanceToken.
      let outcome;
      try {
        outcome = await depsRef.current.executeCheckoutPayment(transactionId, {
          cardToken,
          acceptanceToken: config.acceptanceToken,
          acceptPersonalAuthToken: config.personalDataAuthToken ?? undefined,
          installments,
          cardBrand,
          cardLastFour,
        });
      } finally {
        purgeCardToken();
        setCheckoutConfig(null);
      }

      dispatch(
        setPaymentOutcome({
          transaction: outcome.transaction,
          delivery: outcome.delivery,
        }),
      );

      if (outcome.transaction.status === 'APPROVED') {
        void loadCatalog();
      }
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'No se pudo procesar el pago. Intenta de nuevo.';
      dispatch(setCheckoutError(message));
    } finally {
      isPaymentInFlightRef.current = false;
      setIsSubmittingPayment(false);
    }
  };

  const handleBackToStore = () => {
    purgeCardToken();
    setModalError(null);
    dispatch(resetCheckoutToCatalog());
    void loadCatalog();
  };

  const showSummaryBackdrop = checkout.step === 'PAYMENT_SUMMARY' && selectedProduct !== null;
  const showStatusPanel = checkout.step === 'PROCESSING' || checkout.step === 'FINAL_STATUS';
  const effectiveCardReentry = checkout.requiresCardReentry || !hasValidToken;

  return (
    <StorefrontTemplate currentStep={checkout.step}>
      {!showSummaryBackdrop && !showStatusPanel && (
        <div className="storefront-page__catalog">
          <div className="storefront-page__hero">
            <h2 className="storefront-page__hero-title">Hardware y Accesorios Destacados</h2>
            <p className="storefront-page__hero-subtitle">
              Inventario en tiempo real con pago directo con tarjeta de crédito y envío rastreado en
              Colombia.
            </p>
          </div>
          <ProductGrid
            products={productsState.items}
            status={productsState.status}
            error={productsState.error}
            onRetry={() => void loadCatalog()}
            onPayWithCreditCard={handlePayWithCreditCard}
          />
        </div>
      )}

      {checkout.step === 'PAYMENT_MODAL' && selectedProduct && (
        <CreditCardDeliveryModal
          product={selectedProduct}
          quantity={checkout.quantity}
          initialDelivery={checkout.customerDelivery}
          acceptancePermalink={checkoutConfig?.acceptancePermalink}
          personalDataAuthPermalink={checkoutConfig?.personalDataAuthPermalink}
          requiresCardReentry={effectiveCardReentry && Boolean(checkout.cardSummary)}
          isSubmitting={isTokenizingCard}
          submitError={modalError}
          onDeliveryBlur={handleDeliveryBlur}
          onClose={handleCloseModal}
          onSubmit={handleModalSubmit}
        />
      )}

      {showSummaryBackdrop && selectedProduct && (
        <PaymentSummaryBackdrop
          product={selectedProduct}
          quantity={checkout.quantity}
          fees={productsState.fees}
          customerDelivery={checkout.customerDelivery}
          cardSummary={checkout.cardSummary}
          requiresCardReentry={effectiveCardReentry}
          isSubmitting={isSubmittingPayment}
          error={checkout.error}
          onEditDetails={handleEditDetails}
          onCancel={handleCancelCheckout}
          onConfirmPay={() => void handleConfirmPay()}
        />
      )}

      {showStatusPanel && (
        <TransactionStatusPanel
          isProcessing={checkout.step === 'PROCESSING'}
          activeTransactionReference={checkout.activeTransactionReference}
          transaction={checkout.transactionResult}
          delivery={checkout.deliveryResult}
          onBackToStore={handleBackToStore}
        />
      )}
    </StorefrontTemplate>
  );
}
