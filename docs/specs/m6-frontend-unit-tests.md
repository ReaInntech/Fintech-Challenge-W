# Milestone Spec: M6 — Frontend Jest Unit & Integration Test Suite (>80% Coverage)

> **Status:** Completed — Ready for PR Review  
> **Branch:** `test/frontend-unit-tests`  
> **Parent Plan:** `docs/plan.md`  
> **Technical Decisions:** `docs/decisions.md`  
> **Requirements Reference:** `.agent/rules/requirements.md`

---

## 1. Goal & Scope

Harden and expand the Frontend Jest + React Testing Library test suite so every critical checkout path, error/edge case, refresh-recovery boundary, and Atomic Design component branch is verified deterministically, raising overall coverage well above the mandatory **80%** threshold (targeting **>= 95% statements/functions/lines** and **>= 92% branches** with every individual module `>= 85%`).

### Baseline (Post-M5)
- **Suites:** 10 passed | **Tests:** 36 passed
- **Coverage:** `95.42%` Statements · `86.62%` Branches · `95.65%` Functions · `95.31%` Lines
- **Lowest module branches:** `StorefrontPage.tsx` (`75.47%` branches), `storage.ts` (`76.08%` branches), `atoms` default props (`81.48%` branches), `PaymentSummaryBackdrop.tsx` (`81.81%` branches).

### In Scope
- **`M6.1` — Validators, Storage & Redux Edge-Case Tests (`src/utils/`, `src/features/`):**
  - Expand `storage.spec.ts`: `undefined` storage guard, `setItem`/`removeItem` quota/private-browsing exceptions, malformed JSON, unknown `version`/`step`, `PROCESSING`/`FINAL_STATUS` without `activeTransactionId` fallback, and PII cleanup on return to `PRODUCT_CATALOG`.
  - Expand `checkout.slice.spec.ts` & add `products.slice.spec.ts` covering stock clamping (`>= 0`), failure/retry transitions, and `setCheckoutError` state reversion.
- **`M6.2` — API Client & Direct Tokenizer Edge-Case Tests (`src/features/payment/`):**
  - Cover remaining branches in `checkout-api.client.spec.ts` and `card-tokenizer.client.spec.ts`: custom headers/default base URLs, `brand` omitted (`undefined`), non-4-digit `last_four`, and empty `messages` arrays from gateway errors.
- **`M6.3` — Atomic Design Components & Full 5-Step Flow Integration Tests (`src/components/`):**
  - Expand `atoms.spec.tsx` & `molecules.spec.tsx`: default props (`Badge`, `PriceTag`, `Spinner`), `QuantitySelector` decrement & boundary clamping, `ProductCard` `"Only 1 unit left"` & product-change quantity reset, `FormField` helper text vs. error alert.
  - Expand `organisms.spec.tsx`: `CreditCardDeliveryModal` invalid Luhn, expired date, bad CVC, short cardholder, inline error clearing; `PaymentSummaryBackdrop` null `cardSummary` + Edit/Cancel actions; `TransactionStatusPanel` `VOIDED` and `ERROR` states with null `gatewayStatusMessage` fallback.
  - Expand `StorefrontPage.spec.tsx`:
    - Bounded `PROCESSING` refresh recovery hitting `MAX_RECOVERY_POLLS` (`6` polls while still `PENDING`).
    - Refresh recovery API error handling (exits processing cleanly with error banner).
    - Refresh on Step 3 (`PAYMENT_SUMMARY`) → `requiresCardReentry` banner → click **"Re-enter card details"** → modal opens with preserved delivery details → complete payment.
    - `DECLINED` transaction outcome (verifying catalog stock is not decremented and **"Back to store"** resets cleanly).
    - Catalog load failure + **"Try again"** recovery, modal close/cancel, backdrop Edit & Cancel, and lazy `fetchCheckoutConfig()` fallback when initial mount prefetch fails.

### Out of Scope
- Live browser E2E against real Sandbox Payment Gateway / CloudFront (dedicated milestone **`M7.5`**).
- Production code refactors unless a genuine bug is exposed by a new test.
- AWS CDK infrastructure (`M7`).

---

## 2. Detected Missing Definitions (Resolved)

| # | Missing Definition | Why It Matters | Confirmed Decision |
| :--- | :--- | :--- | :--- |
| **1** | **Jest Global Coverage Threshold (`frontend/jest.config.ts`)** | Requirements mandate `> 80%` across all 4 metrics. | **Confirmed:** Keep `80%` as the documented requirement hard floor in `jest.config.ts` while raising actual coverage above **92%+** across all 4 metrics. |
| **2** | **Testing Strategy for Async Polling Limit (`MAX_RECOVERY_POLLS = 6`)** | Waiting `6 × 2000ms` real time would slow CI by 12 seconds. | **Confirmed:** Use `StorefrontPage`'s injected `deps.pollDelayMs: 1` for deterministic, fast (`< 50ms`) 6-poll ceiling tests. |

---

## 3. Verifiable Acceptance Criteria

1. `cd frontend && npm run lint && npm run format:check && npm run test:cov && npm run build && npm run build-storybook` all pass with 0 errors.
2. Frontend Jest coverage achieves **> 92%** on Statements, Branches, Functions, and Lines (with every individual module `>= 85%`), well above the mandatory `> 80%` threshold.
3. All critical edge cases (refresh on Steps 3 & 4, 6-poll limit, `DECLINED`/`ERROR`/`VOIDED`, card tokenization error, storage quota errors, zero PAN/CVC persistence) are covered by fast, deterministic tests (`< 5s` total runtime).
4. GitHub Actions CI (`4/4` jobs) passes green on PR #9.

---

## 4. Mini-Tasks (Commits on `test/frontend-unit-tests`)

- [x] `M6.0` — `docs(sdd): add M6 frontend unit test suite specification`
- [x] `M6.1` — `test(frontend): expand unit tests for storage resilience, validators, and Redux slices`
- [x] `M6.2` — `test(frontend): expand edge-case unit tests for API client and direct card tokenizer`
- [x] `M6.3` — `test(frontend): expand component and integration tests for Atomic UI and 5-step checkout edge cases`

