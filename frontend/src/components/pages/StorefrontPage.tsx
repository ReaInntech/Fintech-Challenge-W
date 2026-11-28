import { useCallback, useEffect, useRef, useState } from 'react';
import { useAppDispatch, useAppSelector } from '../../app/hooks';
import {
  proceedToSummary,
  resetCheckoutToCatalog,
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
  TokenizedCardResult,
} from '../../features/payment';
import {
  fetchProductsFailure,
  fetchProductsStart,
  fetchProductsSuccess,
} from '../../features/products/products.slice';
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

  // ADR-025: Raw card inputs live strictly in ephemeral component ref memory
  // between Step 2 and Step 3, and are scrubbed in `finally` immediately after tokenization.
  const ephemeralCardRef = useRef<EphemeralCardInput | null>(null);
  const [hasEphemeralCard, setHasEphemeralCard] = useState(false);
  const [checkoutConfig, setCheckoutConfig] = useState<CheckoutConfigResponse | null>(null);
  const [isSubmittingPayment, setIsSubmittingPayment] = useState(false);

  const clearEphemeralCard = useCallback(() => {
    ephemeralCardRef.current = null;
    setHasEphemeralCard(false);
  }, []);

  const loadCatalog = useCallback(async () => {
    dispatch(fetchProductsStart());
    try {
      const catalog = await depsRef.current.fetchProductsCatalog();
      dispatch(fetchProductsSuccess(catalog));
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unable to load store inventory right now.';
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
              : 'Could not verify transaction status after refresh.';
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
    clearEphemeralCard();
    dispatch(startCheckoutForProduct({ productId, quantity }));
    if (!checkoutConfig) {
      void loadCheckoutConfig();
    }
  };

  const handleCloseModal = () => {
    clearEphemeralCard();
    dispatch(resetCheckoutToCatalog());
  };

  const handleModalSubmit = ({
    card,
    customerDelivery,
  }: {
    card: EphemeralCardInput;
    customerDelivery: CustomerDeliveryInfo;
  }) => {
    ephemeralCardRef.current = card;
    setHasEphemeralCard(true);
    dispatch(
      proceedToSummary({
        customerDelivery,
        cardSummary: {
          cardBrand: card.cardBrand,
          cardLastFour: card.cardLastFour,
          installments: card.installments,
        },
      }),
    );
  };

  const handleEditDetails = () => {
    dispatch(setStep('PAYMENT_MODAL'));
  };

  const handleCancelCheckout = () => {
    clearEphemeralCard();
    dispatch(resetCheckoutToCatalog());
  };

  const handleConfirmPay = async () => {
    if (!selectedProduct || !ephemeralCardRef.current || checkout.requiresCardReentry) {
      dispatch(setCheckoutError('Please re-enter your credit card details before paying.'));
      return;
    }

    // Retain only non-sensitive installments across subsequent Backend API calls
    const installments = ephemeralCardRef.current.installments;
    setIsSubmittingPayment(true);
    dispatch(startPaymentProcessing());

    try {
      const config = checkoutConfig ?? (await depsRef.current.fetchCheckoutConfig());
      setCheckoutConfig(config);

      let tokenized: TokenizedCardResult;
      let cardToTokenize: EphemeralCardInput | null = ephemeralCardRef.current;
      if (!cardToTokenize) {
        throw new Error('Please re-enter your credit card details before paying.');
      }
      try {
        tokenized = await depsRef.current.tokenizeCardDirect(cardToTokenize);
      } finally {
        // ADR-025: Immediately release all references to raw PAN/CVC after tokenization attempt
        cardToTokenize = null;
        clearEphemeralCard();
      }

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

      dispatch(
        setActiveTransaction({
          transactionId: createdTransaction.id,
          reference: createdTransaction.reference,
        }),
      );

      const outcome = await depsRef.current.executeCheckoutPayment(createdTransaction.id, {
        cardToken: tokenized.cardToken,
        acceptanceToken: config.acceptanceToken,
        acceptPersonalAuthToken: config.personalDataAuthToken ?? undefined,
        installments,
        cardBrand: tokenized.brand,
        cardLastFour: tokenized.lastFour,
      });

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
      clearEphemeralCard();
      const message =
        error instanceof Error ? error.message : 'Payment could not be processed. Try again.';
      dispatch(setCheckoutError(message));
    } finally {
      setIsSubmittingPayment(false);
    }
  };

  const handleBackToStore = () => {
    clearEphemeralCard();
    dispatch(resetCheckoutToCatalog());
    void loadCatalog();
  };

  const showSummaryBackdrop = checkout.step === 'PAYMENT_SUMMARY' && selectedProduct !== null;
  const showStatusPanel = checkout.step === 'PROCESSING' || checkout.step === 'FINAL_STATUS';
  const effectiveCardReentry = checkout.requiresCardReentry || !hasEphemeralCard;

  return (
    <StorefrontTemplate currentStep={checkout.step}>
      {!showSummaryBackdrop && !showStatusPanel && (
        <div className="storefront-page__catalog">
          <div className="storefront-page__hero">
            <h2 className="storefront-page__hero-title">Featured Hardware &amp; Accessories</h2>
            <p className="storefront-page__hero-subtitle">
              Real-time warehouse inventory with direct credit card checkout and tracked delivery.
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
