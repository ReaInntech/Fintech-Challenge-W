# Milestone Spec: M5 — Frontend 5-Step Checkout Flow & Gateway Tokenization

> **Status:** Completed — Ready for PR Review  
> **Branch:** `feat/frontend-checkout-flow`  
> **Parent Plan:** `docs/plan.md`  
> **Technical Decisions:** `docs/decisions.md` (`ADR-025`, `ADR-026`)  
> **Requirements Reference:** `.agent/rules/requirements.md`

---

## 1. Goal & Scope

Assemble the complete 5-step mobile-first e-commerce checkout flow in `frontend/`: typed Backend REST API client, direct Frontend Payment Gateway card tokenizer (using Public Key only — PAN/CVC never touch our Backend), Atomic Design **Organisms** (`ProductGrid`, `CreditCardDeliveryModal`, `PaymentSummaryBackdrop`, `TransactionStatusPanel`), **Template** (`StorefrontTemplate`), and **Page** (`StorefrontPage`) with browser refresh recovery, Storybook stories, and unit tests keeping GitHub Actions CI (`>= 80%` coverage) green.

### In Scope
- **M5.1 — API Client & Direct Payment Gateway Card Tokenizer (`src/features/payment/`):**
  - `runtime-config.ts` isolating `import.meta.env.VITE_*` (cleanly mocked in Jest via `jest.config.ts`).
  - `checkout-api.client.ts`: typed `fetch` calls for `GET /products`, `GET /transactions/config`, `POST /transactions`, `POST /transactions/:id/pay`, and `GET /transactions/:id` with structured error parsing.
  - `card-tokenizer.client.ts`: direct `POST {VITE_PAYMENT_GATEWAY_BASE_URL}/tokens/cards` authenticated solely with `VITE_PAYMENT_GATEWAY_PUBLIC_KEY` (returns short-lived `cardToken`, `brand`, `lastFour`).
- **M5.2 — Catalog & Card/Delivery Modal Organisms (`src/components/organisms/`):**
  - `ProductGrid` (`.product-grid`, responsive CSS Grid: 1 column at `375px` mobile, 2 columns tablet, 3 columns desktop; loading/error/empty states).
  - `CreditCardDeliveryModal` (`.checkout-modal`, accessible dialog fitting `375×667` without horizontal overflow):
    - Real-time card number formatting (up to 19 digits), Luhn validation, automatic **Visa** / **MasterCard** logo (`CardBrandLogo`), expiry `MM/YY`, CVC, cardholder name, installments (`1`–`36`).
    - Customer & Delivery fields (`fullName`, `email`, `phone`, `address`, `city`, `region`, `postalCode`).
    - Acceptance terms checkbox linking to the gateway's `acceptancePermalink` (and optional personal data policy permalink).
  - Storybook stories for both organisms.
- **M5.3 — Material-Style Backdrop & Final Status Organisms (`src/components/organisms/`):**
  - `PaymentSummaryBackdrop` (`.payment-backdrop`, Material Design 2 Backdrop pattern):
    - **Back Layer** (dark teal brand surface): header with Edit/Close action, selected product & quantity summary, masked card info (`VISA •••• 4242`), and delivery destination.
    - **Front Elevated Sheet**: full COP breakdown (`Product amount`, `Base fee`, `Delivery fee`, `Total amount`), refresh card re-entry prompt if `requiresCardReentry` is true, error banner, and final **"Pay"** CTA.
  - `TransactionStatusPanel` (`.status-panel`): displays `PROCESSING` spinner state, `APPROVED` confirmation (reference, gateway ID, delivery tracking code, shipping address, paid total), or `DECLINED`/`ERROR`/`VOIDED` state with clear message and **"Back to store"** CTA returning to Step 5 with refreshed stock.
  - Storybook stories for all states (`Ready`, `RequiresCardReentry`, `Processing`, `Approved`, `Declined`).
- **M5.4 — Template, StorefrontPage & Full 5-Step Flow Integration (`src/components/templates/`, `src/components/pages/`, `src/App.tsx`):**
  - `StorefrontTemplate` (`.storefront-layout`: sticky header with brand & `StepIndicator`, main responsive container, footer).
  - `StorefrontPage`: orchestrates Steps 1–5 with Redux Toolkit, ephemeral `useRef` card memory (wiped immediately after tokenization in `finally`), automatic `GET /api/transactions/:id` recovery on refresh, and live stock refresh on returning to catalog.
  - Wire `<Provider store={store}>` + `<StorefrontPage />` in `src/App.tsx`.
  - Co-delivered Jest/RTL unit tests so GitHub Actions `frontend-ci` (`>= 80%`) stays green on PR #8.

### Out of Scope
- Deepening full integration & edge-case coverage pass (`M6`).
- AWS CDK CloudFront/S3/Lambda/RDS deployment (`M7`).
- Full live End-to-End Sandbox & CloudFront verification (`M7.5`, dedicated milestone after core development & deployment).

---

## 2. Detected Missing Definitions (Resolved)

| # | Missing Definition | Why It Matters | Confirmed Decision |
| :--- | :--- | :--- | :--- |
| **1** | **Ephemeral Card Data Storage Between Step 2 and Step 3** | Raw PAN/CVC must NEVER enter Redux state (DevTools exposure) or `localStorage`, yet Step 3 ("Pay") happens after closing Step 2's modal. | **Confirmed (`ADR-025`):** Keep raw card fields strictly in a React `useRef<EphemeralCardInput | null>(null)` inside `StorefrontPage` and wipe `cardRef.current = null` inside a `finally` block immediately after tokenization. If refreshed on Step 3, `requiresCardReentry` prompts re-entering card details while keeping delivery info pre-filled. |
| **2** | **Frontend `import.meta.env` Isolation for Jest Compatibility** | `ts-jest` runs in CommonJS mode where `import.meta.env` fails to compile unless isolated. | **Confirmed (`ADR-026`):** Encapsulate all `import.meta.env.VITE_*` reads inside `src/features/payment/runtime-config.ts` and map it to `frontend/__mocks__/runtimeConfigMock.ts` in `jest.config.ts`. |
| **3** | **Client-Side Polling on Refresh Recovery (`PENDING` Transaction)** | If a user refreshes mid-payment while the gateway transaction is still `PENDING`, one single `GET /api/transactions/:id` may still return `PENDING`. | **Confirmed (`ADR-026`):** On mount when `step === 'PROCESSING'` and `activeTransactionId` exists, call `GET /api/transactions/:id` with bounded frontend retries (up to 6 polls × 2s) until a terminal status arrives or show current status cleanly. |
| **4** | **End-to-End Sandbox Verification Scope** | Running real Sandbox E2E tests makes more sense once the complete app & cloud deployment are ready. | **Confirmed (`M7.5`):** Moved full End-to-End Sandbox & live integration verification into a dedicated milestone (`M7.5 — test/e2e-sandbox-verification`) after core development and deployment. M5 verifies full flow via automated unit/component tests, build, and Storybook. |

---

## 3. Verifiable Acceptance Criteria

1. `cd frontend && npm run lint && npm run format:check && npm run build && npm run build-storybook && npm run test:cov` all pass with 0 errors and `>= 80%` coverage across all 4 metrics.
2. Full 5-step checkout flow works end-to-end (Catalog → Credit Card/Delivery Modal → Material Backdrop Summary → Processing/Final Status → Return to Catalog with refreshed stock).
3. Raw PAN/CVC never appear in Redux store state, `localStorage`, or backend request payloads (only `cardToken` + `cardBrand` + `cardLastFour` + `installments` are sent to Backend).
4. Refreshing on Step 2, Step 3 (`requiresCardReentry`), Step 4 (`PROCESSING`/`FINAL_STATUS`) recovers cleanly.
5. All organisms & pages render cleanly at **iPhone SE (2020) `375×667`** with zero horizontal overflow.
6. GitHub Actions CI (4/4 jobs) passes green on PR #8.
7. Zero external payment provider brand names or real credentials exist in any tracked file.

---

## 4. Mini-Tasks (Commits on `feat/frontend-checkout-flow`)

- [x] `M5.0` — `docs(sdd): finalize M5 checkout flow spec, ADRs, and separate E2E milestone`
- [x] `M5.1` — `feat(frontend): add Backend API client and direct Payment Gateway card tokenizer`
- [x] `M5.2` — `feat(frontend): build ProductGrid and CreditCardDeliveryModal organisms with stories`
- [x] `M5.3` — `feat(frontend): build Material-style PaymentSummaryBackdrop and TransactionStatusPanel organisms with stories`
- [x] `M5.4` — `feat(frontend): assemble StorefrontTemplate and StorefrontPage with 5-step flow and refresh recovery`

