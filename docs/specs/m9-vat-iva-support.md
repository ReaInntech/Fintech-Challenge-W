# Milestone Spec: M9 — VAT (IVA 19%) Support

> **Status:** Approved — In Progress  
> **Branch:** `feat/vat-iva-support` (branched from `main`)  
> **Parent Plan:** `docs/plan.md`  
> **Technical Decisions:** `docs/decisions.md` (`ADR-029`)  
> **Requirements Reference:** `.agent/rules/requirements.md`

---

## 1. Goal & Scope

Add authoritative **19% VAT (IVA)** calculation, persistence, and UI transparency to all product purchases across the full stack while preserving Hexagonal Architecture, Railway Oriented Programming (ROP), integer COP cents arithmetic (`BigInt` / `MoneyCents`), OWASP security controls, `> 80%` Jest coverage, mobile-first (`375 × 667`) usability, and backward compatibility with existing PostgreSQL/RDS transaction records.

### In Scope
- **Database & Prisma (`backend/prisma/`):** Add `vat_amount_in_cents` (`BigInt`, `NOT NULL`, `DEFAULT 0`) column to the `transactions` table via an additive, zero-downtime Prisma migration compatible with historical rows.
- **Backend Domain & Application (`backend/src/`):**
  - Extend `MoneyCents` with deterministic integer percentage calculation (`BigInt` half-up rounding, zero floating-point arithmetic).
  - Extend `Transaction` entity, `TransactionProps`, `CreateTransactionInput`, `CheckoutConfigPort`, and Prisma/HTTP mappers with `vatAmountInCents` and configurable `vatRatePercent` (default `19` via `VAT_RATE_PERCENT`).
  - Update `CreateTransactionUseCase` to compute authoritative server-side VAT and include it in `totalAmountInCents`.
  - Expose `vatRatePercent` in `GET /api/products` (`fees`) and `GET /api/transactions/config`, and `vatAmountInCents` in all `TransactionResponseDto` payloads (`POST /api/transactions`, `POST /api/transactions/:id/pay`, `GET /api/transactions/:id`, `GET /api/customers/:id`).
  - Ensure `ProcessPaymentUseCase` / `PaymentGatewayHttpAdapter` charges and SHA-256 signs the VAT-inclusive `totalAmountInCents` in `amount_in_cents` (structured gateway tax breakdown reporting such as `tax_in_cents` is deferred per `ADR-029`).
- **Frontend SPA (`frontend/src/`):**
  - Extend `CheckoutFees` (`vatRatePercent`), `TransactionRecord` (`vatAmountInCents`), and shared COP/VAT formatting utilities (`frontend/src/utils/currency.ts`).
  - Surface the 19% VAT prior to card tokenization (subtle `+ IVA (19%)` price note in Step 1 `ProductCard`, VAT-inclusive product total in Step 2 `CreditCardDeliveryModal` header), render an explicit **`IVA (19%)`** breakdown row in Step 3 (`PaymentSummaryBackdrop`), and display the persisted **`IVA pagado`** in Step 4/5 (`TransactionStatusPanel`).
  - Update Storybook stories and verify zero horizontal overflow at `375 × 667` (iPhone SE 2020).
- **Infrastructure (`infra/`):** Propagate `VAT_RATE_PERCENT` to `BackendStack` Lambda environment variables and document RDS migration ordering before Lambda rollout.
- **Verification & Documentation:** Update Backend & Frontend Jest tests (`> 80%` across all 4 metrics), E2E Sandbox runner (`scripts/verify-e2e-sandbox.mjs`), `.agent/rules/requirements.md`, `docs/plan.md`, `docs/decisions.md` (`ADR-029`), `docs/postman_collection.json`, and Spanish `README.md`.

### Out of Scope
- External Payment Gateway tax breakdown reporting (`tax_in_cents: { vat }`) — intentionally deferred to a future iteration (tracked in `ADR-029`).
- Per-product tax exemptions, variable VAT brackets (0% / 5% / 19%), or product-level `taxRate` columns (flat 19% applies to all product purchases).
- Electronic invoicing (DIAN / Factura Electrónica) or customer tax ID (NIT / Cédula) fields.
- Retroactively modifying historical `transactions` rows already settled prior to this release (historical records keep `vat_amount_in_cents = 0`).

---

## 2. Resolved Definitions (`ADR-029`)

| # | Definition | Confirmed Resolution | Decision Record |
| :--- | :--- | :--- | :--- |
| **1** | **Tax Base & Pricing Model** | Additive (tax-exclusive) **19% VAT applied exclusively to `productAmountInCents`** (`unitPrice × quantity`). Neither `baseFeeInCents` (commission/platform fee) nor `deliveryFeeInCents` (shipping fee) is taxed. | ADR-029 |
| **2** | **UI Visibility (Pre-Tokenization & Receipt)** | Show `+ IVA (19%)` price note on Step 1 (`ProductCard`), VAT-inclusive product total before tokenization in Step 2 (`CreditCardDeliveryModal`), dedicated `IVA (19%)` row in Step 3 (`PaymentSummaryBackdrop`), and persisted `IVA pagado` in Step 5 (`TransactionStatusPanel`). | ADR-029 |
| **3** | **External Payment Gateway Tax Reporting** | Charge and SHA-256 sign the VAT-inclusive `totalAmountInCents` in `amount_in_cents` only. Structured gateway tax breakdown reporting (`tax_in_cents`) is **not implemented in `M9` and explicitly tracked as pending for a future iteration**. | ADR-029 |
| **4** | **Integer-Cent Rounding & Audit Column** | Deterministic `BigInt` half-up rounding `(base * rate + 50n) / 100n` mirrored identically in Backend & Frontend; persist `vat_amount_in_cents BIGINT NOT NULL DEFAULT 0` only (no separate rate column). | ADR-029 |

---

## 3. Cross-Application Impact Analysis

### 3.1 Database & Backwards Compatibility (`backend/prisma/`)
- **Schema change:** Add `vatAmountInCents BigInt @default(0) @map("vat_amount_in_cents")` to `model Transaction`.
- **Historical rows safety (Local Docker + Live AWS RDS):**
  - Existing settled transactions in PostgreSQL/RDS have `totalAmountInCents = productAmountInCents + baseFeeInCents + deliveryFeeInCents`.
  - Using `DEFAULT 0` ensures existing rows remain valid without backfilling fake tax amounts.
  - **Critical Domain Invariant Rule:** `Transaction.create()` MUST validate the accounting identity:
    `totalAmountInCents === productAmountInCents + vatAmountInCents + baseFeeInCents + deliveryFeeInCents` (with `vatAmountInCents >= 0`).
    It MUST **NOT** hardcode `vatAmountInCents === 19%` inside `Transaction.create()`, otherwise reading pre-IVA transactions via `GET /api/transactions/:id` or `GET /api/customers/:id` would fail in `toDomainTransaction()`!
- **Deployment ordering:** Run `npx prisma migrate deploy` against AWS RDS **before** updating the Lambda function so the new column exists before new code queries it.

### 3.2 Backend Hexagonal Core & API (`backend/src/`)
- **`domain/value-objects/money-cents.vo.ts`:** Add `percentage(ratePercent: number): Result<MoneyCents, ValidationError>` using pure `BigInt` half-up rounding (`(this.toBigInt() * BigInt(ratePercent) + 50n) / 100n`) so floating-point errors can never occur.
- **`domain/entities/transaction.entity.ts`:** Add `vatAmountInCents: MoneyCents` to `TransactionProps`, `Transaction`, and `transitionTo()`; update the total invariant check and error message.
- **`application/ports/outbound/checkout-config.port.ts` & `infrastructure/config/app-config.ts`:** Add `vatRatePercent: number` (parsed from `VAT_RATE_PERCENT`, integer `0..100`, default `19`). Update `backend/.env.example`.
- **`application/use-cases/create-transaction.use-case.ts`:** Compute `vatAmountInCents = productAmount.percentage(vatRatePercent)` and `totalAmountInCents = productAmount + vatAmount + baseFee + deliveryFee`.
- **`application/use-cases/get-products.use-case.ts` & `get-checkout-config.use-case.ts`:** Return `vatRatePercent` so the Frontend derives VAT dynamically from Backend config (single source of truth).
- **`application/use-cases/process-payment.use-case.ts` & `infrastructure/payment-gateway/payment-gateway-http.adapter.ts`:**
  - `amount_in_cents` automatically passes `transaction.totalAmountInCents.cents` (which now includes 19% VAT), and `computeIntegritySignature(reference, amountInCents, 'COP')` automatically signs the VAT-inclusive total.
  - Structured gateway tax reporting (`tax_in_cents`) is **deferred to a future iteration** per `ADR-029` (no adapter payload schema change in `M9`).
- **`infrastructure/persistence/prisma/prisma.mappers.ts` & `prisma-transaction.repository.ts`:** Map `vatAmountInCents` to/from `BigInt` in `create()` and `toDomainTransaction()`.
- **`infrastructure/http/mappers/response.mappers.ts` & Controllers:** Add `vatAmountInCents: number` to `TransactionResponseDto` / `serializeTransaction()`, and `vatRatePercent: number` to `ProductsController.findAll()` return type. Swagger `/api/docs` stays in sync.

### 3.3 Frontend SPA (`frontend/src/`)
- **Types & Redux (`products.types.ts`, `products.slice.ts`, `checkout.types.ts`, `payment.types.ts`):**
  - Add `vatRatePercent: number` to `CheckoutFees` (default `19` before catalog loads) and `CheckoutConfigResponse`.
  - Add `vatAmountInCents: number` to `TransactionRecord`.
- **Shared Math & Formatting (`utils/currency.ts`):**
  - Add `calculateVatInCents(baseAmountInCents: number, vatRatePercent: number): number` mirroring the Backend's exact `BigInt` half-up formula (`Number((BigInt(base) * BigInt(rate) + 50n) / 100n)`), preventing any 1-cent mismatch between Step 3 preview and Backend authoritative total.
  - Note on `formatCopFromCents`: all 5 current seeded products are multiples of `$1,000 COP`, so 19% yields exact whole COP pesos (zero cent truncation mismatch). For future arbitrary prices, rounding display vs. cent totals should remain covered in unit tests.
- **Components & Mobile Viewport (`375 × 667`):**
  - `PaymentSummaryBackdrop.tsx`: Add `CostBreakdownRow` for **`IVA (${fees.vatRatePercent}%)`** (`Impuesto al valor agregado sobre productos`) right after `Valor del producto` and include `vatAmountInCents` in `totalAmountInCents`. Verify vertical fit and zero horizontal overflow on iPhone SE `375 × 667`.
  - `TransactionStatusPanel.tsx`: Display **`IVA pagado`** (`transaction.vatAmountInCents`) alongside `Valor total` (and optionally product subtotal / fees) so the persisted DB tax amount is visible on the final receipt.
  - `ProductCard.tsx` & `CreditCardDeliveryModal.tsx`: Show a subtle `+ IVA (19%)` price note on `ProductCard` and display the VAT-inclusive product total (`productAmountInCents + vatAmountInCents`) in `CreditCardDeliveryModal` header prior to tokenization.
- **Refresh Resilience (`utils/storage.ts`):**
  - `localStorage` (`checkout_app_state_v1`) does **not** persist computed totals or fees; totals are recomputed live in Step 3 from `productsState.fees` and fetched authoritatively via `GET /api/transactions/:id` in Steps 4–5. No breaking `localStorage` schema migration is needed.

### 3.4 Infrastructure (`infra/`) & Pre-Existing Env Var Alignment Note
- **`infra/lib/config.ts` & `infra/lib/backend-stack.ts`:** Add `vatRatePercent` (`VAT_RATE_PERCENT`, default `'19'`) to `InfraDeployConfig` and `CheckoutApiHandler` Lambda environment variables.
- **Important Pre-Existing Finding:** `infra/lib/backend-stack.ts` currently injects `CHECKOUT_BASE_FEE_CENTS` and `CHECKOUT_DELIVERY_FEE_CENTS`, whereas `backend/src/infrastructure/config/app-config.ts` reads `BASE_FEE_IN_CENTS` and `DELIVERY_FEE_IN_CENTS` (falling back to defaults `300000` / `1200000`). For VAT, both `infra/` and `backend/` MUST use the exact same name (`VAT_RATE_PERCENT`), and we should optionally align the fee env var names cleanly while updating `infra/`.

### 3.5 Tests, Storybook, E2E & Documentation
- **Backend Jest (`> 80%` required):** Update existing `Transaction` and `CheckoutConfigPort` fixtures across ~10 spec files and add dedicated tests for 19% VAT calculation, rounding edge cases, `vatAmountInCents = 0` legacy hydration, and invalid sum rejection.
- **Frontend Jest (`> 80%` required):** Add unit tests for `calculateVatInCents`, update Redux slice/API client mocks, and add assertions for the IVA row in `PaymentSummaryBackdrop`, `TransactionStatusPanel`, and `StorefrontPage` integration tests.
- **Storybook (`npm run build-storybook`):** Update `PaymentSummaryBackdrop.stories.tsx` and `TransactionStatusPanel.stories.tsx` fixtures; verify mobile `375 × 667` story rendering.
- **E2E Sandbox Runner (`scripts/verify-e2e-sandbox.mjs`):** Assert `vatRatePercent === 19` in `/products` and `/transactions/config`, and verify `vatAmountInCents` and `totalAmountInCents` on live Sandbox `APPROVED` and `DECLINED` transactions.
- **Docs Sync:** Update `.agent/rules/requirements.md`, `docs/plan.md`, `docs/decisions.md` (`ADR-029`), `docs/postman_collection.json`, and Spanish `README.md` (ER diagram, pricing formula, coverage table).

---

## 4. Proposed Technical Contracts

### 4.1 Database Column (`backend/prisma/schema.prisma`)
```prisma
model Transaction {
  // ...
  productAmountInCents BigInt @map("product_amount_in_cents")
  vatAmountInCents     BigInt @default(0) @map("vat_amount_in_cents")
  baseFeeInCents       BigInt @map("base_fee_in_cents")
  deliveryFeeInCents   BigInt @map("delivery_fee_in_cents")
  totalAmountInCents   BigInt @map("total_amount_in_cents")
  // ...
}
```

### 4.2 Authoritative Pricing Examples (1 Unit, 19% Additive VAT on Product Subtotal)

| SKU | Product | Product Subtotal | IVA (19%) | Base Fee | Delivery Fee | Total Charged (COP) | Total (`cents`) |
| :--- | :--- | ---: | ---: | ---: | ---: | ---: | ---: |
| `TECH-KB-001` | Mechanical Wireless Keyboard | $289.000 | **$54.910** | $3.000 | $12.000 | **$358.910** | `35891000` |
| `TECH-HP-002` | Active Noise-Canceling Headphones | $349.000 | **$66.310** | $3.000 | $12.000 | **$430.310** | `43031000` |
| `TECH-SW-003` | Smart Fitness Watch Pro | $219.000 | **$41.610** | $3.000 | $12.000 | **$275.610** | `27561000` |
| `TECH-MS-004` | Ergonomic Vertical Mouse | $89.000 | **$16.910** | $3.000 | $12.000 | **$120.910** | `12091000` |
| `TECH-DK-005` | USB-C 8-in-1 Docking Hub | $159.000 | **$30.210** | $3.000 | $12.000 | **$204.210** | `20421000` |

### 4.3 Updated API Contracts
- `GET /api/products`:
  ```json
  {
    "items": [...],
    "fees": {
      "baseFeeInCents": 300000,
      "deliveryFeeInCents": 1200000,
      "vatRatePercent": 19,
      "currency": "COP"
    }
  }
  ```
- `GET /api/transactions/config`: adds `"vatRatePercent": 19`.
- `TransactionResponseDto` (`POST /api/transactions`, `POST /api/transactions/:id/pay`, `GET /api/transactions/:id`, `GET /api/customers/:id`): adds `"vatAmountInCents": 5491000` (integer cents).

---

## 5. Verifiable Acceptance Criteria

1. Prisma migration adds `vat_amount_in_cents BIGINT NOT NULL DEFAULT 0` to `transactions` without breaking existing records.
2. `POST /api/transactions` computes authoritative 19% VAT on product subtotal using `BigInt` integer cents, stores `vat_amount_in_cents`, and sets `total_amount_in_cents = product + vat + baseFee + deliveryFee`.
3. `POST /api/transactions/:id/pay` signs and charges the VAT-inclusive `totalAmountInCents` against the Sandbox Payment Gateway and settles stock + delivery atomically on `APPROVED`.
4. Pre-existing transactions with `vat_amount_in_cents = 0` hydrate cleanly via `GET /api/transactions/:id` and `GET /api/customers/:id`.
5. Frontend displays `IVA (19%)` clearly in `PaymentSummaryBackdrop` (Step 3) and `IVA pagado` in `TransactionStatusPanel` (Step 5), matching Backend totals to the exact cent, with zero horizontal overflow at `375 × 667` (iPhone SE 2020).
6. Refreshing the browser on Steps 2, 3, 4, or 5 preserves checkout progress and displays consistent VAT amounts with zero PAN/CVC persisted anywhere.
7. `npm run lint`, `npm run format:check`, `npm run build`, `npm run build-storybook`, `cdk synth`, and Jest `test:cov` (`> 80%` statements, branches, functions, and lines) pass in `backend/`, `frontend/`, and `infra/`.
8. Zero external payment provider brand names or secrets exist anywhere in tracked repository files.

---

## 6. Ordered Mini-Tasks (Atomic Commits on `feat/vat-iva-support`)

- [x] `M9.0` — `docs(sdd): finalize M9 VAT (IVA 19%) spec, requirements update, plan, and ADR-029`
- [x] `M9.1` — `feat(backend): add vat_amount_in_cents Prisma migration and MoneyCents/Transaction VAT domain support`
- [x] `M9.2` — `feat(backend): compute 19% VAT in checkout use cases and expose vatRatePercent/vatAmountInCents in REST API`
- [ ] `M9.3` — `test(backend): update and expand unit tests for 19% VAT calculation, rounding, and legacy transaction compatibility`
- [ ] `M9.4` — `feat(frontend): display 19% VAT breakdown across checkout steps, transaction status, and Storybook stories`
- [ ] `M9.5` — `test(frontend): add unit and integration tests for VAT calculation and UI rendering`
- [ ] `M9.6` — `chore(infra): propagate VAT_RATE_PERCENT in BackendStack, update E2E script, Postman collection, and Spanish README`
