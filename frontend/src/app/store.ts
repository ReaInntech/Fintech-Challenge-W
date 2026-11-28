import { configureStore } from '@reduxjs/toolkit';
import { checkoutReducer } from '../features/checkout/checkout.slice';
import { CheckoutState } from '../features/checkout/checkout.types';
import { productsReducer } from '../features/products/products.slice';
import { loadCheckoutState, saveCheckoutState } from '../utils/storage';

export function createAppStore(preloadedCheckout?: CheckoutState) {
  const store = configureStore({
    reducer: {
      products: productsReducer,
      checkout: checkoutReducer,
    },
    preloadedState: {
      checkout: preloadedCheckout ?? loadCheckoutState(),
    },
  });

  store.subscribe(() => {
    saveCheckoutState(store.getState().checkout);
  });

  return store;
}

export const store = createAppStore();

export type AppStore = ReturnType<typeof createAppStore>;
export type RootState = ReturnType<AppStore['getState']>;
export type AppDispatch = AppStore['dispatch'];
