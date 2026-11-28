import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import {
  CheckoutState,
  CheckoutStep,
  CustomerDeliveryInfo,
  DeliveryRecord,
  NonSensitiveCardSummary,
  TransactionRecord,
} from './checkout.types';

export const EMPTY_CUSTOMER_DELIVERY: CustomerDeliveryInfo = {
  fullName: '',
  email: '',
  phone: '',
  address: '',
  city: '',
  region: '',
  postalCode: '',
};

export const initialCheckoutState: CheckoutState = {
  step: 'PRODUCT_CATALOG',
  selectedProductId: null,
  quantity: 1,
  customerDelivery: EMPTY_CUSTOMER_DELIVERY,
  cardSummary: null,
  activeTransactionId: null,
  activeTransactionReference: null,
  transactionResult: null,
  deliveryResult: null,
  requiresCardReentry: false,
  error: null,
};

const checkoutSlice = createSlice({
  name: 'checkout',
  initialState: initialCheckoutState,
  reducers: {
    startCheckoutForProduct(state, action: PayloadAction<{ productId: string; quantity: number }>) {
      state.selectedProductId = action.payload.productId;
      state.quantity = Math.max(1, action.payload.quantity);
      state.step = 'PAYMENT_MODAL';
      state.requiresCardReentry = false;
      state.error = null;
    },
    setQuantity(state, action: PayloadAction<number>) {
      state.quantity = Math.max(1, action.payload);
    },
    saveCustomerDelivery(state, action: PayloadAction<CustomerDeliveryInfo>) {
      state.customerDelivery = action.payload;
    },
    proceedToSummary(
      state,
      action: PayloadAction<{
        customerDelivery: CustomerDeliveryInfo;
        cardSummary: NonSensitiveCardSummary;
      }>,
    ) {
      state.customerDelivery = action.payload.customerDelivery;
      state.cardSummary = action.payload.cardSummary;
      state.requiresCardReentry = false;
      state.step = 'PAYMENT_SUMMARY';
      state.error = null;
    },
    setStep(state, action: PayloadAction<CheckoutStep>) {
      state.step = action.payload;
    },
    startPaymentProcessing(state) {
      state.step = 'PROCESSING';
      state.error = null;
    },
    setActiveTransaction(
      state,
      action: PayloadAction<{ transactionId: string; reference: string }>,
    ) {
      state.activeTransactionId = action.payload.transactionId;
      state.activeTransactionReference = action.payload.reference;
    },
    setPaymentOutcome(
      state,
      action: PayloadAction<{
        transaction: TransactionRecord;
        delivery: DeliveryRecord | null;
      }>,
    ) {
      state.transactionResult = action.payload.transaction;
      state.deliveryResult = action.payload.delivery;
      state.activeTransactionId = action.payload.transaction.id;
      state.activeTransactionReference = action.payload.transaction.reference;
      state.step = 'FINAL_STATUS';
      state.error = null;
    },
    setCheckoutError(state, action: PayloadAction<string | null>) {
      state.error = action.payload;
      if (action.payload && state.step === 'PROCESSING') {
        state.step = 'PAYMENT_SUMMARY';
      }
    },
    resetCheckoutToCatalog(state) {
      state.step = 'PRODUCT_CATALOG';
      state.selectedProductId = null;
      state.quantity = 1;
      state.customerDelivery = EMPTY_CUSTOMER_DELIVERY;
      state.cardSummary = null;
      state.activeTransactionId = null;
      state.activeTransactionReference = null;
      state.transactionResult = null;
      state.deliveryResult = null;
      state.requiresCardReentry = false;
      state.error = null;
    },
  },
});

export const {
  startCheckoutForProduct,
  setQuantity,
  saveCustomerDelivery,
  proceedToSummary,
  setStep,
  startPaymentProcessing,
  setActiveTransaction,
  setPaymentOutcome,
  setCheckoutError,
  resetCheckoutToCatalog,
} = checkoutSlice.actions;

export const checkoutReducer = checkoutSlice.reducer;
