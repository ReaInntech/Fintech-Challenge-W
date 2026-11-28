import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import { CheckoutFees, ProductItem, ProductsState } from './products.types';

const initialState: ProductsState = {
  items: [],
  fees: {
    baseFeeInCents: 300000,
    deliveryFeeInCents: 1200000,
    currency: 'COP',
  },
  status: 'idle',
  error: null,
};

const productsSlice = createSlice({
  name: 'products',
  initialState,
  reducers: {
    fetchProductsStart(state) {
      state.status = 'loading';
      state.error = null;
    },
    fetchProductsSuccess(
      state,
      action: PayloadAction<{ items: ProductItem[]; fees: CheckoutFees }>,
    ) {
      state.status = 'succeeded';
      state.items = action.payload.items;
      state.fees = action.payload.fees;
      state.error = null;
    },
    fetchProductsFailure(state, action: PayloadAction<string>) {
      state.status = 'failed';
      state.error = action.payload;
    },
    updateProductStock(state, action: PayloadAction<{ productId: string; stock: number }>) {
      const target = state.items.find((item) => item.id === action.payload.productId);
      if (target) {
        target.stock = Math.max(0, action.payload.stock);
      }
    },
  },
});

export const {
  fetchProductsStart,
  fetchProductsSuccess,
  fetchProductsFailure,
  updateProductStock,
} = productsSlice.actions;

export const productsReducer = productsSlice.reducer;
