# Technical Decisions Log (Lightweight ADRs)

> **Purpose:** Record architectural and tooling decisions along with their rationale and trade-offs so every choice is traceable during development and technical review.

---

## ADR-001: Monorepo with Isolated `npm` Packages (No Workspace Hoisting)
- **Status:** Accepted (`M0`)
- **Decision:** Organize the repository as a single monorepo (`backend/`, `frontend/`, `infra/`, `docs/`) using **`npm`** with independent `package.json` and `package-lock.json` files per directory instead of npm workspaces hoisting.
- **Context:** The local toolchain uses `npm 10.9.9` and the Backend deploys to AWS Lambda with Prisma ORM native query engine binaries while the Frontend bundles with Vite and Infrastructure runs on AWS CDK.
- **Justification:** Hoisted `node_modules` frequently causes subtle dependency resolution and Prisma binary packaging failures in AWS Lambda / CDK bundles and Jest/Storybook configs. Isolated packages guarantee deterministic builds, clean Docker/Lambda packaging, and zero cross-package version conflicts.

## ADR-002: Standardize Runtime on Node.js 22 LTS
- **Status:** Accepted (`M0`)
- **Decision:** Standardize on **Node.js 22 LTS** across local development (`.nvmrc` = `22`), `backend/`, `frontend/`, `infra/`, and AWS Lambda (`NODEJS_22_X`).
- **Context:** Local development runs Node `v22.23.4`; AWS Lambda officially supports `nodejs22.x`.
- **Justification:** Matching local and cloud runtimes eliminates version-drift bugs (native `fetch`, crypto behavior, ESM/CJS edge cases) and keeps the project on the active LTS track.

## ADR-003: Root `.editorconfig` Formatting Baseline
- **Status:** Accepted (`M0`)
- **Decision:** Enforce UTF-8 encoding, LF line endings, 2-space indentation, trailing whitespace trimming, and final newline via root `.editorconfig`.
- **Justification:** Prevents noisy formatting diffs across editors/OSes and keeps PR diffs focused on meaningful code changes.

## ADR-004: Local PostgreSQL 16 via Docker Compose Bound to Loopback
- **Status:** Accepted (`M0`)
- **Decision:** Run PostgreSQL `16-alpine` locally via `docker-compose.yml` bound strictly to `127.0.0.1:${POSTGRES_PORT:-5433}` with healthcheck and persistent volume; unit tests mock repositories instead of requiring a second test container.
- **Justification:** Matches the RDS PostgreSQL 16 engine in AWS (`M7`), avoids exposing local DB ports on the LAN, defaults to `5433` (overridable via `POSTGRES_PORT`) to prevent collisions with host PostgreSQL instances on `5432`, and keeps local setup zero-friction.

## ADR-005: Frontend Stack — React + TypeScript + Redux Toolkit + Vite
- **Status:** Accepted (`Sub 0`)
- **Decision:** Build the SPA with React, TypeScript, Vite, and Redux Toolkit (Flux architecture) with safe `localStorage` persistence for non-sensitive checkout progress.
- **Justification:** Satisfies the React/Vue + Redux/Vuex requirement with strict type safety, fast HMR/builds via Vite, clean state slicing for the 5-step checkout flow, and predictable Jest/React Testing Library testing.

## ADR-006: Frontend UI Architecture — Atomic Design + BEM CSS + Tailwind Tokens + Storybook
- **Status:** Accepted (`Sub 0`)
- **Decision:** Structure components using **Atomic Design** (`atoms/`, `molecules/`, `organisms/`, `templates/`, `pages/`), author component styles with **BEM** (`block__element--modifier`) over Flexbox/CSS Grid paired with Tailwind base/tokens, and document/test UI states in **Storybook** (including iPhone SE `375×667` viewport).
- **Justification:** Enforces clear visual modularity, predictable CSS specificity without runtime CSS-in-JS overhead in Jest, mobile-first viewport verification, and living component documentation.

## ADR-007: Backend Architecture — NestJS + Hexagonal (Ports & Adapters) + ROP
- **Status:** Accepted (`Sub 0`)
- **Decision:** Build the REST API with NestJS + TypeScript strictly separated into `domain/`, `application/` (Use Cases + Inbound/Outbound Ports), and `infrastructure/` (Prisma, Payment Gateway, HTTP adapters), implementing Use Cases with **Railway Oriented Programming (`Result<T, E>`)**.
- **Justification:** Keeps controllers thin with zero business logic, makes domain rules and failure branches explicit and type-safe without exception-driven control flow, and enables fast >80% unit test coverage by mocking outbound ports cleanly.

## ADR-008: Persistence — PostgreSQL + Prisma ORM with COP Integer Cents
- **Status:** Accepted (`Sub 0`)
- **Decision:** Model `Product`, `Customer`, `Transaction`, and `Delivery` in PostgreSQL via Prisma ORM, storing all monetary values in **COP integer cents** (`amount_in_cents`) and executing stock decrement + delivery creation inside a single Prisma `$transaction` with conditional `WHERE stock >= quantity`.
- **Justification:** Eliminates floating-point rounding bugs, matches the Payment Gateway's integer-cents contract, and prevents overselling / race conditions under concurrent checkouts.

## ADR-009: Direct Frontend Card Tokenization + Backend SHA-256, Bounded Polling & Verified Webhook
- **Status:** Accepted (`Sub 0`)
- **Decision:** Tokenize credit cards directly from the Frontend against the Payment Gateway using the **Public Key**; send only `cardToken` + `acceptanceToken` + non-sensitive metadata (`cardBrand`, `cardLastFour`, `installments`) to Backend. Backend computes the SHA-256 integrity signature, executes the payment with the **Private Key**, resolves final status via bounded polling + `GET` sync, and supports SHA-256 checksum-verified webhooks.
- **Justification:** Raw PAN and CVC never touch our Backend API, logs, database, or `localStorage` (strongest OWASP/PCI posture), while combining bounded polling, on-demand sync, and idempotent webhooks guarantees reliable settlement even across browser refreshes or async gateway delays.

## ADR-010: AWS Cloud & IaC — AWS CDK (TypeScript), S3+CloudFront, Lambda+HTTP API Gateway, RDS TLS ($0 NAT)
- **Status:** Accepted (`Sub 0`)
- **Decision:** Provision AWS infrastructure via **AWS CDK (TypeScript)** (`DatabaseStack`, `BackendStack`, `FrontendStack`) with Lambda deployed **outside a private VPC** connecting over mandatory SSL/TLS (`rds.force_ssl=1`, `sslmode=require`) to Free Tier RDS PostgreSQL with Secrets Manager credentials.
- **Justification:** Keeps the entire monorepo in TypeScript, provides native HTTPS and OWASP security headers on CloudFront + API Gateway, allows direct outbound HTTPS from Lambda to the external Payment Gateway, and avoids the ~$32–$35/month non-Free-Tier AWS NAT Gateway cost.

## ADR-011: Prisma v6 LTS with Native and AWS Lambda Binary Targets
- **Status:** Accepted (`M1`)
- **Decision:** Use **Prisma v6 (`^6.19.x`)** with `binaryTargets = ["native", "rhel-openssl-3.0.x"]` in `backend/prisma/schema.prisma`.
- **Justification:** Avoids Prisma v7 breaking configuration/driver-adapter changes while providing first-class support for NestJS, Node.js 22 LTS, local macOS development (`native`), and AWS Lambda Amazon Linux 2023 (`rhel-openssl-3.0.x`).

## ADR-012: PostgreSQL `BIGINT` for COP Cents Mapped to Safe Domain `MoneyCents`
- **Status:** Accepted (`M1`)
- **Decision:** Store all monetary columns (`*InCents`) as PostgreSQL `BIGINT` (`BigInt` in Prisma) and map them at the persistence boundary to validated JavaScript safe integers inside the `MoneyCents` value object (`0 <= cents <= Number.MAX_SAFE_INTEGER`).
- **Justification:** Prevents 32-bit `INT` overflow in Colombian Pesos (COP cents overflow 32-bit `INT` above `$21,474,836.47 COP`) while keeping domain arithmetic and REST JSON responses clean without raw `BigInt` serialization issues.

## ADR-013: Pure TypeScript Interfaces + `Symbol` Injection Tokens for Hexagonal Ports
- **Status:** Accepted (`M1`)
- **Decision:** Declare all outbound ports in `backend/src/application/ports/outbound/` as pure TypeScript `interface` definitions paired with `Symbol` injection tokens (`PRODUCT_REPOSITORY_PORT`, etc.), bound inside NestJS infrastructure modules.
- **Justification:** Keeps `domain/` and `application/` 100% decoupled from `@nestjs/*` decorators and frameworks, preserving strict Hexagonal Architecture purity.

## ADR-014: End-to-End ROP Repository Error Boundary
- **Status:** Accepted (`M1`)
- **Decision:** Outbound repository ports return `Promise<Result<T, DomainError>>`. Prisma adapters translate known database errors (`P2002` → `ConflictError`, `P2025` → `NotFoundError`, unexpected errors → `PersistenceError`) into typed `Err` results.
- **Justification:** Keeps Application Use Cases (`M2`) as pure, `try/catch`-free Railway Oriented Programming pipelines with deterministic HTTP status mapping.

## ADR-015: Immutable Rich Domain Entities with ROP Factory Methods
- **Status:** Accepted (`M1`)
- **Decision:** Model `Product`, `Customer`, `Transaction`, `Delivery`, and value objects (`MoneyCents`, `DeliveryAddress`, `TransactionStatus`) as immutable classes exposing static ROP factory methods (`Entity.create(...) -> Result<Entity, ValidationError>`) and domain behavior methods (`hasStockFor(qty)`, `canTransitionTo(next)`).
- **Justification:** Guarantees no invalid entity can ever be constructed in memory, encapsulates business invariants inside the domain layer, and makes domain unit testing concise and expressive.

## ADR-016: Local Product SVG Assets, Idempotent COP Seed & Atomic Conditional Settlement
- **Status:** Accepted (`M1`)
- **Decision:** Store relative SPA paths (`/images/products/<sku>.svg`) for `Product.imageUrl`; seed 5 COP products idempotently via `upsert` by `sku` (including a low-stock item with `stock: 2`); generate `TXN-YYYYMMDD-<8HEX>` and `DLV-YYYYMMDD-<8HEX>` codes; settle `APPROVED` transactions inside a single Prisma `$transaction` enforcing both `status = 'PENDING'` (idempotency) and `stock >= quantity` (preventing negative stock).
- **Justification:** Supports strict OWASP CSP (`img-src 'self'`), repeatable seeding, readable references compatible with SHA-256 integrity hashing, and race-safe inventory integrity under concurrent checkouts.

## ADR-017: Double-Charge Prevention via Early `gatewayTransactionId` Persistence
- **Status:** Accepted (`M2`)
- **Decision:** Persist `gatewayTransactionId` immediately after submitting a card payment to the Payment Gateway; if a retry arrives on a `PENDING` transaction that already has a `gatewayTransactionId`, skip re-submitting a new charge and synchronize status via `GET /transactions/:gatewayTransactionId` instead.
- **Justification:** Protects customers from duplicate card charges caused by double-clicks, client retries, or mid-flight network timeouts.

## ADR-018: Bounded Synchronous Polling Plus Async Sync and Webhook Settlement
- **Status:** Accepted (`M2`)
- **Decision:** Configure bounded status polling on `POST /api/transactions/:id/pay` with env-tunable defaults (`PAYMENT_GATEWAY_POLL_ATTEMPTS=5`, `PAYMENT_GATEWAY_POLL_INTERVAL_MS=1500`, ~7.5s max), returning `200 OK` with `status: 'PENDING'` if not yet settled so on-demand `GET /api/transactions/:id` sync and `POST /api/webhooks/payment` complete settlement idempotently.
- **Justification:** Fits safely within AWS HTTP API Gateway's 29-second timeout while giving fast UX for typical 1–4s sandbox settlements and resilient recovery across browser refreshes.

## ADR-019: Dual Merchant Acceptance Tokens (`presigned_acceptance` & `presigned_personal_data_auth`)
- **Status:** Accepted (`M2`)
- **Decision:** Return both merchant acceptance and personal data authorization tokens/permalinks from `GET /api/transactions/config` and accept optional `acceptPersonalAuthToken` on `POST /api/transactions/:id/pay`.
- **Justification:** Matches the Colombia Sandbox gateway's merchant compliance contract without hardcoding terms URLs in the Frontend.

## ADR-020: Strict OWASP Helmet Headers Globally with Swagger-Scoped CSP on `/api/docs*`
- **Status:** Accepted (`M2`)
- **Decision:** Enforce strict Helmet OWASP headers across `/api/*` and apply a narrowly scoped CSP (`'unsafe-inline'` scripts/styles, `data:` images) only on `/api/docs*`, paired with global `@nestjs/throttler` (`60 req/min` default, `10 req/min` on transaction creation and payment execution).
- **Justification:** Keeps API responses strictly hardened under OWASP guidelines while allowing public interactive Swagger UI documentation to render cleanly.

## ADR-021: `@codegenie/serverless-express` Cached Lambda Adapter and Co-Delivered Core Tests
- **Status:** Accepted (`M2`)
- **Decision:** Expose a shared `configureHttpApp()` function used by both `src/main.ts` and `src/lambda.ts` (`@codegenie/serverless-express` with cached warm handler), and ship targeted Jest unit tests for high-risk payment/crypto/webhook logic inside `M2` prior to the >80% full coverage pass in `M3`.
- **Justification:** Guarantees local/Lambda HTTP parity (Helmet, CORS, ValidationPipe, Swagger), minimizes Lambda warm-start latency, and catches security/correctness regressions immediately at PR review time.

## ADR-022: Strict Unfiltered Coverage Thresholds & Pure Port-Mocked Unit Tests
- **Status:** Accepted (`M3`)
- **Decision:** Keep `backend/jest.config.ts` strict coverage collection (excluding only entrypoints `main.ts`, `lambda.ts`, `*.module.ts`, and `index.ts` barrels) with enforced global `>= 80%` thresholds across statements, branches, functions, and lines, using pure port/Prisma mocks without requiring a live Docker database.
- **Justification:** Ensures controllers, DTOs, config, repositories, use cases, domain entities, and ROP helpers are all genuinely covered above 80% while running deterministically in under 5 seconds in local dev and GitHub Actions CI.

## ADR-023: Shared ESLint/Prettier Standards with Hexagonal Boundary Guard & GitHub Actions CI
- **Status:** Accepted (`M3.5`)
- **Decision:** Standardize monorepo formatting via root `.prettierrc` (`singleQuote`, `trailingComma: 'all'`, `semi`, `printWidth: 100`, `endOfLine: 'lf'`), enforce strict ESLint rules (`eqeqeq`, `curly`, `prefer-const`, `no-var`, `no-console`, `no-explicit-any`, `no-floating-promises`) plus automated `no-restricted-imports` Hexagonal Architecture boundary checks, and run a least-privilege (`permissions: contents: read`) GitHub Actions CI pipeline (`.github/workflows/ci.yml`) covering `security-hygiene`, `backend-ci`, and auto-activating `frontend-ci` / `infra-ci` jobs on Node.js 22.
- **Justification:** Automates code-quality, architectural-boundary, secret-hygiene, production dependency (`npm audit --omit=dev --audit-level=high`), and `>= 80%` Jest coverage gates on every Pull Request before merge.

## ADR-024: React 18.3 + Vite 6 + Tailwind v3.4 Tokens + BEM CSS + Storybook 8 + Jest 29
- **Status:** Accepted (`M4`)
- **Decision:** Scaffold the Frontend SPA with **React 18.3**, **TypeScript 5.7**, **Vite 6**, **Redux Toolkit 2.x**, **Tailwind CSS v3.4** base/tokens paired with semantic **BEM** component stylesheets, **Storybook 8** (`@storybook/react-vite` with iPhone SE `375×667` viewport preset), **Jest 29** (`jest-environment-jsdom` + React Testing Library), and 5 local vector SVG product assets in `frontend/public/images/products/`.
- **Justification:** Guarantees zero-friction interoperability across Jest 29, Testing Library, Storybook 8, and GitHub Actions CI while preserving strict OWASP CSP (`img-src 'self'`), predictable BEM CSS specificity, touch-friendly `>= 44px` mobile targets, and immediate >80% unit-test enforcement in CI.

## ADR-025: Ephemeral `useRef` Card Memory Between Step 2 and Step 3 (Zero PAN/CVC in Redux or `localStorage`)
- **Status:** Accepted (`M5`)
- **Context:** In our 5-step checkout flow, the customer enters credit card details (PAN, expiration date, CVC, cardholder name, installments) together with delivery details in **Step 2 (Modal)**, closes the modal to inspect the authoritative COP breakdown in **Step 3 (Material Backdrop)**, and triggers direct Frontend card tokenization + backend payment execution only when clicking **"Pay"** in Step 3. This creates an architectural tension: card inputs must survive the UI transition from Step 2 to Step 3 while complying strictly with OWASP and PCI-DSS sensitive data minimization rules.
- **Decision:** Store raw credit card inputs (`number`, `expMonth`, `expYear`, `cvc`, `cardHolder`) exclusively in an ephemeral, mutable React `useRef<EphemeralCardInput | null>(null)` scoped inside `StorefrontPage`, and explicitly overwrite and clear `ephemeralCardRef.current = null` inside a `finally` block immediately after the direct Frontend card tokenization attempt (whether tokenization succeeds or fails), as well as when the user resets or returns to the catalog. Only non-sensitive metadata (`cardBrand`, `cardLastFour`, `installments`) is dispatched to Redux and persisted to `localStorage`. If the user refreshes the browser while on Step 3 (`PAYMENT_SUMMARY`), `loadCheckoutState()` preserves the selected product, quantity, and customer/delivery info while setting `requiresCardReentry = true` so the user is prompted to re-enter their card details before clicking **Pay**.
- **Security & Threat Model Justification:**
  1. **Zero Redux / DevTools / Telemetry Exposure:** Redux Toolkit stores are routinely serialized by Redux DevTools, crash reporters, time-travel debuggers, and persistence subscribers (`store.subscribe`). Keeping raw PAN/CVC out of Redux eliminates any risk of accidental serialization, state diff logging, or middleware leakage.
  2. **Zero Browser Persistence Exposure (`localStorage` / `sessionStorage`):** Any value written to web storage persists across tabs/restarts on disk and becomes a high-value target for XSS exfiltration or shared-device inspection. By persisting only an explicit allowlist of non-sensitive fields (`storage.ts`), raw PAN and CVC never touch disk storage.
  3. **Minimal In-Memory Lifetime & Deterministic Scrubbing:** Storing the object in a single `useRef` (rather than `useState` across parent/child React Fiber trees) avoids redundant re-renders and duplicate snapshots across React's double-buffered current/work-in-progress fiber nodes. Scrubbing the ref inside `finally` guarantees the sensitive fields are released immediately after tokenization completes, regardless of network errors or gateway rejections.
  4. **Clear Refresh UX Trade-Off:** Refreshing on Step 3 preserves 100% of the tedious customer/shipping address fields and product selection, asking the customer only to re-enter their card details via a clear callout (`requiresCardReentry`). This matches industry-standard fintech checkout security UX.
- **Alternatives Considered & Rejected:**
  - *Storing PAN/CVC in Redux (excluded from `localStorage`):* Rejected because Redux DevTools, action history logs, and React DevTools would still retain raw card numbers in memory for the entire session.
  - *Tokenizing immediately on Step 2 ("Continue to summary") before showing Step 3:* Rejected because payment gateway card tokens are short-lived and single-use; users frequently review the final total in Step 3, go back to edit details, or abandon checkout, which would cause stale/expired tokens or unnecessary gateway tokenization calls before explicit payment intent ("Pay").

## ADR-026: Isolated Vite `runtime-config.ts` Module & Bounded `PROCESSING` Refresh Recovery Polling
- **Status:** Accepted (`M5`)
- **Decision:**
  1. Isolate all `import.meta.env.VITE_*` reads inside `frontend/src/features/payment/runtime-config.ts` and map it via `jest.config.ts` `moduleNameMapper` to `frontend/__mocks__/runtimeConfigMock.ts` for Jest CommonJS execution.
  2. On `StorefrontPage` mount, when persisted Redux state recovers on `step === 'PROCESSING'` or `step === 'FINAL_STATUS'` with an `activeTransactionId`, call `GET /api/transactions/:id` with bounded polling (up to 6 attempts × 2,000 ms) while status remains `PENDING`, stopping immediately on any terminal state (`APPROVED`, `DECLINED`, `ERROR`, `VOIDED`) or unmount.
- **Justification:** Keeps `frontend/package.json` cleanly compatible with Jest 29 + `ts-jest` + Vite 6 + Storybook 8 without fragile Babel/ESM shims, and ensures users who refresh mid-payment automatically converge to the authoritative Backend transaction outcome without infinite network polling.

## ADR-027: 3-Stack AWS CDK Topology (`x86_64` Lambda, Forced-SSL RDS, CloudFront OAC + Gateway-Aware CSP)
- **Status:** Accepted (`M7`)
- **Decision:** Structure `infra/` into three AWS CDK v2 TypeScript stacks defaulting to `us-east-1` (overridable via `CDK_DEFAULT_REGION` / `AWS_REGION`):
  1. **`DatabaseStack`**: Free Tier RDS PostgreSQL 16 (`db.t4g.micro`, encrypted 20 GB `gp3`), custom `ParameterGroup` enforcing `rds.force_ssl = 1`, and auto-generated **AWS Secrets Manager** credentials, publicly reachable on TCP `5432` with mandatory TLS so Lambda runs outside VPC (`$0` NAT Gateway, `ADR-008`).
  2. **`BackendStack`**: AWS Lambda (`Node.js 22.x`, **`Architecture.X86_64`** matching Prisma's `rhel-openssl-3.0.x` engine binary) outside VPC exposed via **HTTP API Gateway v2 (HTTPS)**, resolving RDS password via CloudFormation Secrets Manager dynamic reference (`sslmode=require`) and reading Payment Gateway keys strictly from deploy-time environment variables (zero secrets in Git or synthesized templates).
  3. **`FrontendStack`**: Private S3 bucket (`BlockPublicAccess.BLOCK_ALL`, `S3_MANAGED` encryption, `enforceSSL: true`) behind **CloudFront with Origin Access Control (OAC)**, HTTPS redirect, SPA `403/404 -> /index.html` fallback, and an OWASP `ResponseHeadersPolicy` whose `Content-Security-Policy` explicitly allows `connect-src 'self'` plus the exact Backend API Gateway origin and Payment Gateway origin (enabling direct browser card tokenization).
  4. **CORS / CSP Dependency Ordering**: `FrontendStack` depends on `BackendStack` (to wire the exact API origin into CloudFront CSP), while `scripts/deploy-aws.sh` performs a fast post-CloudFront config pass setting `BackendStack`'s `CORS_ALLOWED_ORIGINS` to the exact `https://<dist>.cloudfront.net` domain.
- **Justification:** Eliminates circular CloudFormation stack dependencies, avoids Docker-in-Docker requirements during `cdk synth` in CI, guarantees binary compatibility with Prisma Linux engines, stays within AWS Free Tier / zero NAT cost, and enforces strict OWASP security headers end-to-end.

## ADR-028: Early Direct Card Tokenization at Step 2 + Tab-Scoped `sessionStorage` Opaque Token (Supersedes `ADR-025`)
- **Status:** Accepted (`M5.5`) — Supersedes `ADR-025`
- **Context:** Under `ADR-025`, raw card credentials lived in a React `useRef` between Step 2 and Step 3, which forced customers to re-enter their card after a browser reload (F5) on Step 3 or after a transient payment error. While secure against PAN/CVC persistence, this degraded the mandatory refresh-resilience user experience.
- **Decision:**
  1. Execute direct Frontend card tokenization (`POST {gatewayBaseUrl}/tokens/cards` with Public Key only) when the user submits **Step 2 (`Continue to summary`)**, showing a loading state and immediate gateway validation feedback inside `CreditCardDeliveryModal`.
  2. Immediately clear raw card inputs (`number`, `expiry`, `cvc`) upon modal transition; raw PAN/CVC never leave Step 2 and are never stored in `useRef`, Redux, `localStorage`, or `sessionStorage`.
  3. Persist ONLY the returned **opaque, single-use `cardToken`** (`tok_...`) alongside a short client-side expiration timestamp (`expiresAt`, default 15 minutes) in tab-scoped **`sessionStorage`** (`checkout_card_token_v1`), and clear it immediately when payment completes, when the gateway consumes/rejects the token, or when the user cancels/returns to the catalog.
  4. Persist non-sensitive `customerDelivery` fields incrementally (`onBlur`) during Step 2 into Redux/`localStorage` so reloading mid-form in Step 2 restores entered delivery fields as well.
  5. When hydrating `PAYMENT_SUMMARY` after a browser refresh, set `requiresCardReentry = false` if a valid, unexpired `cardToken` exists in `sessionStorage` — enabling one-click **"Pay now"** without re-entering card credentials. Only prompt card re-entry if `sessionStorage` has no valid token (e.g., tab closed/reopened, TTL expired, or token consumed).
- **Security Justification:**
  - **PCI-DSS & OWASP Compliant:** Zero raw PAN, expiration date, or CVC ever touches Redux, `localStorage`, `sessionStorage`, Backend memory, or PostgreSQL.
  - **Opaque & Bounded Exposure:** The gateway `cardToken` is irreversible, merchant-scoped, short-lived, and useless without the Backend's `Private Key` and server-computed SHA-256 integrity signature (`reference + amountInCents + "COP" + integritySecret`).
  - **Tab-Scoped Lifetime:** Using `sessionStorage` (instead of `localStorage`) guarantees automatic browser purge on tab close, paired with explicit deletion upon settlement or cancellation.

## ADR-029: 19% Product-Only VAT (IVA), Integer-Cent Rounding, Legacy Compatibility & Deferred Gateway Tax Breakdown
- **Status:** Accepted (`M9`)
- **Context:** All product purchases must include Colombia's standard **19% VAT (IVA)**, persist the paid VAT amount in the `transactions` table, and display it transparently in the Frontend UI without breaking historical PostgreSQL/RDS transaction records or introducing floating-point rounding errors.
- **Decision:**
  1. **Tax Base (Products Only):** Apply 19% VAT (configurable via `VAT_RATE_PERCENT`, default `19`) **additively and exclusively** to `productAmountInCents` (`unitPrice × quantity`). Platform/base fee (`baseFeeInCents`) and delivery fee (`deliveryFeeInCents`) are NOT taxed.
  2. **Deterministic Integer-Cent Rounding (`BigInt`):** Calculate `vatAmountInCents` using pure integer half-up rounding `(productAmountInCents * vatRatePercent + 50n) / 100n` in both Backend (`MoneyCents.percentage()`) and Frontend (`calculateVatInCents()`), preventing floating-point drift and guaranteeing exact cent parity between UI previews and server-authoritative totals.
  3. **Persistence & Historical Row Compatibility:** Add `vat_amount_in_cents BIGINT NOT NULL DEFAULT 0` to `transactions` (storing the paid VAT amount only; no extra `vat_rate_percent` column in this iteration). `Transaction.create()` enforces only the accounting identity `totalAmountInCents === productAmountInCents + vatAmountInCents + baseFeeInCents + deliveryFeeInCents` (with `vatAmountInCents >= 0`) rather than hardcoding 19%, so pre-IVA transactions (`vat_amount_in_cents = 0`) continue to hydrate cleanly via `GET /api/transactions/:id` and `GET /api/customers/:id`.
  4. **Pre-Tokenization & Receipt Transparency:** Display VAT-inclusive totals before card tokenization (subtle `+ IVA (19%)` price note in Step 1 `ProductCard`, VAT-inclusive product amount in Step 2 `CreditCardDeliveryModal` header, explicit `IVA (19%)` row in Step 3 `PaymentSummaryBackdrop`), and show the persisted `IVA pagado` in Step 5 (`TransactionStatusPanel`).
  5. **Payment Gateway Charge & Deferred Tax Reporting (Pending Next Iteration):** Include the 19% VAT in `totalAmountInCents` sent as `amount_in_cents` (and signed via SHA-256) to the external Payment Gateway. **Pending for a future iteration:** Sending a structured tax breakdown field (such as `tax_in_cents: { vat }`) to the external Payment Gateway is intentionally excluded from `M9` and deferred to a subsequent iteration.
- **Justification:** Guarantees server-authoritative COP cent precision, preserves zero-downtime compatibility with existing AWS RDS records, gives buyers clear visibility of the 19% VAT prior to tokenization and on the final receipt, and cleanly scopes optional gateway tax-reporting metadata for a follow-up milestone.
