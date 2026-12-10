# Implementation Plan

> **Status:** Active — Milestone & Commit Execution Plan  
> **Source of Truth:** `.agent/rules/requirements.md`

---

## 1. Goal & Scope

Build, test, and deploy a full-stack e-commerce checkout onboarding application that executes a 5-step credit card payment workflow against an external Sandbox Payment Gateway, atomically updates inventory, records deliveries, recovers gracefully from browser refreshes, and meets >80% Jest coverage and OWASP security baselines.

### In Scope
- **Monorepo** (`backend/`, `frontend/`, `infra/`, `docs/`, `docker-compose.yml`) synced with `origin/main`.
- **Backend REST API** (NestJS, TypeScript, Hexagonal Architecture, Railway Oriented Programming, Prisma + PostgreSQL, Swagger `/api/docs`, Postman collection, Jest >80%).
- **Frontend SPA** (React, TypeScript, Vite, Redux Toolkit, Atomic Design, BEM CSS + Tailwind tokens, Storybook, mobile-first ≥ 375×667 px, `localStorage` refresh resilience without PAN/CVC, Jest >80%).
- **Sandbox Payment Gateway Integration** (direct Frontend card tokenization, Backend merchant acceptance lookup, SHA-256 integrity signature, transaction execution, bounded status polling, `GET` status sync, verified webhook endpoint).
- **AWS Infrastructure as Code** (`infra/` with AWS CDK TypeScript: S3 + CloudFront, Lambda + HTTP API Gateway, RDS PostgreSQL Free Tier with mandatory TLS and $0 NAT topology).
- **Spanish `README.md`** containing architecture overview, ER data model diagram, Swagger & Postman links, Jest coverage results, live AWS URLs, and setup instructions.

### Out of Scope
- User authentication / login / registration accounts (guest checkout onboarding only).
- Product creation/editing admin panel (products are seeded via Prisma seed script).
- Real-money / production payment gateway processing (Sandbox UAT only).
- Multi-currency conversion or shopping cart with multiple distinct products per transaction (single product with selectable quantity `1..stock` per checkout).

---

## 2. Repository & Monorepo Structure

```text
Fintech-Challenge-W/
├── .agent/
│   └── rules/
│       ├── requirements.md
│       └── sdd.md
├── docs/
│   ├── plan.md
│   └── postman_collection.json
├── backend/
│   ├── prisma/
│   │   ├── schema.prisma
│   │   ├── migrations/
│   │   └── seed.ts
│   ├── src/
│   │   ├── shared/
│   │   │   └── rop/                 # Result<T, E>, DomainError, railway helpers
│   │   ├── domain/
│   │   │   ├── entities/            # Product, Customer, Transaction, Delivery
│   │   │   ├── value-objects/       # MoneyCents, TransactionStatus, DeliveryAddress
│   │   │   └── errors/              # Explicit domain error types
│   │   ├── application/
│   │   │   ├── ports/
│   │   │   │   ├── inbound/         # Use case interfaces
│   │   │   │   └── outbound/        # Repositories, PaymentGatewayPort, Clock/Id ports
│   │   │   └── use-cases/           # ROP pipelines (Products, Customers, Transactions, Deliveries, Webhook)
│   │   ├── infrastructure/
│   │   │   ├── config/              # Env validation & fee constants
│   │   │   ├── persistence/prisma/  # PrismaService + Repository Adapters
│   │   │   ├── payment-gateway/     # HTTP adapter (integrity hash, transactions, polling, webhook verification)
│   │   │   └── http/
│   │   │       ├── controllers/     # Thin REST controllers (zero business logic)
│   │   │       ├── dto/             # class-validator DTOs + Swagger decorators
│   │   │       └── mappers/         # Result -> HTTP response / status code mapper
│   │   ├── app.module.ts
│   │   ├── main.ts                  # Local NestJS bootstrap + Helmet + Swagger
│   │   └── lambda.ts                # AWS Lambda HTTP adapter entrypoint
│   ├── test/
│   ├── .env.example
│   ├── jest.config.ts
│   └── package.json
├── frontend/
│   ├── .storybook/                  # Storybook config + iPhone SE 375x667 viewport preset
│   ├── src/
│   │   ├── app/                     # Redux store, typed hooks, persistence middleware
│   │   ├── features/
│   │   │   ├── products/            # productsSlice + async thunks
│   │   │   ├── checkout/            # checkoutSlice (step, delivery, cardMeta, transaction)
│   │   │   └── payment/             # API clients (Backend API + Payment Gateway Tokenizer)
│   │   ├── components/
│   │   │   ├── atoms/               # Button, Input, Badge, Spinner, CardBrandLogo, PriceTag
│   │   │   ├── molecules/           # QuantitySelector, ProductCard, CostRow, FormField, StepIndicator
│   │   │   ├── organisms/           # ProductGrid, CheckoutModal, PaymentSummaryBackdrop, TransactionResultCard
│   │   │   ├── templates/           # StoreLayoutTemplate
│   │   │   └── pages/               # StorefrontPage
│   │   ├── utils/                   # Luhn validator, card brand detector, COP formatter, localStorage guard
│   │   ├── styles/                  # Tailwind base/tokens + shared CSS variables
│   │   └── main.tsx
│   ├── .env.example
│   ├── jest.config.ts
│   └── package.json
├── infra/
│   ├── bin/app.ts
│   ├── lib/
│   │   ├── database-stack.ts        # RDS PostgreSQL Free Tier (TLS enforced)
│   │   ├── backend-stack.ts         # Lambda (NestJS) + HTTP API Gateway (HTTPS)
│   │   └── frontend-stack.ts        # S3 private bucket + CloudFront + Security Headers Policy
│   ├── cdk.json
│   └── package.json
├── docker-compose.yml               # Local PostgreSQL 16
├── .gitignore
├── LICENSE
└── README.md                        # Spanish documentation (deliverable)
```

---

## 3. Data Model (PostgreSQL + Prisma)

All monetary amounts are stored as **integers in COP cents** (`amount_in_cents`) to eliminate floating-point precision bugs and match the Payment Gateway contract.

### Entities & Relationships

```mermaid
erDiagram
    PRODUCT ||--o{ TRANSACTION : "purchased in"
    CUSTOMER ||--o{ TRANSACTION : "initiates"
    CUSTOMER ||--o{ DELIVERY : "receives"
    TRANSACTION ||--o| DELIVERY : "fulfills"

    PRODUCT {
        uuid id PK
        string sku UK
        string name
        text description
        bigint priceInCents
        string imageUrl
        int stock
        datetime createdAt
        datetime updatedAt
    }

    CUSTOMER {
        uuid id PK
        string fullName
        string email UK
        string phone
        datetime createdAt
        datetime updatedAt
    }

    TRANSACTION {
        uuid id PK
        string reference UK
        uuid productId FK
        uuid customerId FK
        int quantity
        bigint productAmountInCents
        bigint vatAmountInCents "default 0 (19% on productAmount)"
        bigint baseFeeInCents
        bigint deliveryFeeInCents
        bigint totalAmountInCents
        string currency
        enum status "PENDING | APPROVED | DECLINED | ERROR | VOIDED"
        string gatewayTransactionId UK "nullable"
        string gatewayStatusMessage "nullable"
        string cardBrand "nullable (VISA | MASTERCARD)"
        string cardLastFour "nullable"
        int installments "default 1"
        string shippingAddress
        string shippingCity
        string shippingRegion
        string shippingPostalCode
        datetime createdAt
        datetime updatedAt
    }

    DELIVERY {
        uuid id PK
        uuid transactionId FK, UK
        uuid customerId FK
        uuid productId FK
        int quantity
        string address
        string city
        string region
        string postalCode
        enum status "ASSIGNED | IN_TRANSIT | DELIVERED"
        string trackingCode UK
        datetime createdAt
        datetime updatedAt
    }
```

### Critical Data Integrity Rules
1. **Atomic Stock Decrement (Prevent Overselling):** On `APPROVED`, execute inside a Prisma interactive `$transaction`:
   - Conditional update: `UPDATE products SET stock = stock - :qty WHERE id = :productId AND stock >= :qty`.
   - If `count === 0`, mark discrepancy/conflict cleanly without allowing negative stock.
   - Guard idempotency: only decrement stock & create `Delivery` when transitioning from `PENDING` → `APPROVED` (never double-decrement on repeated polling or duplicate webhook events).
2. **Zero Sensitive Card Persistence:** `Transaction` stores ONLY `cardBrand`, `cardLastFour`, `installments`, and `gatewayTransactionId`. Never PAN, expiration, or CVC.
3. **Seeded Products:** 5 realistic tech/lifestyle products in COP (e.g., Mechanical Keyboard, Wireless Headphones, Smart Watch, Ergonomic Mouse, USB-C Dock) with stock ranging from `3` to `15` units (plus 1 low-stock item to easily test stock exhaustion).

---

## 4. Backend Architecture (Hexagonal + ROP)

### Railway Oriented Programming (`src/shared/rop/`)
- `Result<T, E>` discriminated union: `Ok<T>` | `Err<E>`.
- Combinators: `ok(value)`, `err(error)`, `andThen(fn)`, `andThenAsync(fn)`, `map(fn)`, `match({ ok, err })`.
- Typed `DomainError` hierarchy mapped deterministically in the HTTP layer:
  - `NotFoundError` → `404`
  - `ValidationError` → `400`
  - `InsufficientStockError` / `InvalidStateTransitionError` / `ConflictError` → `409`
  - `PaymentGatewayError` → `502` / `504`

### REST API Endpoints

| Method | Path | Purpose | Status Codes |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Health check (API + DB connectivity) | `200`, `503` |
| `GET` | `/api/products` | List all products with live stock & fee config | `200` |
| `GET` | `/api/products/:id` | Get single product detail & stock | `200`, `404` |
| `GET` | `/api/customers` | List customers (or filter by `?email=`) | `200` |
| `GET` | `/api/customers/:id` | Get customer with transactions & deliveries | `200`, `404` |
| `GET` | `/api/transactions/config` | Return non-sensitive checkout config (base fee, delivery fee, currency, gateway merchant acceptance token & terms URL) | `200`, `502` |
| `POST` | `/api/transactions` | **Step 4.1:** Validate product & stock, upsert customer, compute authoritative fees/total, create `PENDING` transaction, return transaction + unique `reference` | `201`, `400`, `404`, `409` |
| `POST` | `/api/transactions/:id/pay` | **Step 4.2 & 4.3:** Guard `PENDING` state, compute SHA-256 integrity signature, call Payment Gateway Sandbox (`POST /transactions`), poll until settled (bounded backoff), update transaction, and if `APPROVED` atomically decrement stock + create `Delivery` | `200`, `400`, `404`, `409`, `502` |
| `GET` | `/api/transactions/:id` | Fetch transaction (if still `PENDING` with `gatewayTransactionId`, sync latest status from gateway and apply settlement idempotently) | `200`, `404` |
| `GET` | `/api/deliveries` | List deliveries (filterable by `?customerId=` or `?transactionId=`) | `200` |
| `GET` | `/api/deliveries/:id` | Get delivery record by ID | `200`, `404` |
| `POST` | `/api/webhooks/payment` | Receive async Payment Gateway event notifications, verify SHA-256 checksum with `PAYMENT_GATEWAY_EVENTS_SECRET`, idempotently settle transaction + stock + delivery | `200`, `400`, `401` |

### Payment Gateway Settlement Sequence (Resilient M5.5 / ADR-028 Flow)

```mermaid
sequenceDiagram
    actor User
    participant FE as Frontend SPA (React + Redux)
    participant ST as Browser Storage (localStorage + sessionStorage)
    participant GW as Payment Gateway (Sandbox API v1)
    participant BE as Backend API (NestJS + Prisma)

    Note over FE,BE: Step 1 — Catalog & Merchant Legal Acceptance
    FE->>BE: GET /api/products & GET /api/transactions/config
    BE->>GW: GET /v1/merchants/{publicKey}
    GW-->>BE: presigned_acceptance + presigned_personal_data_auth
    BE-->>FE: Products + COP fees + acceptanceToken & terms permalinks

    Note over User,GW: Step 2 — Card & Delivery Modal (Early Tokenization)
    User->>FE: Fill Card + Delivery Modal & Accept Terms
    FE->>ST: localStorage: save customerDelivery incrementally on blur (zero PAN/CVC)
    User->>FE: Click "Continue to summary"
    FE->>GW: POST /v1/tokens/cards (Public Key + PAN/CVC/Expiry)
    GW-->>FE: Opaque cardToken ("tok_..."), brand, last_four
    FE->>FE: Scrub raw PAN/CVC immediately inside Step 2
    FE->>ST: sessionStorage: save opaque cardToken (15m TTL) + localStorage: step=PAYMENT_SUMMARY

    Note over User,ST: Step 3 — Material Backdrop Summary (F5 Refresh Resilient)
    FE-->>User: Show COP breakdown (Product + VAT 19% + Base Fee + Delivery Fee = Total)
    Note right of ST: On F5 reload, localStorage restores summary & sessionStorage restores valid cardToken

    Note over User,BE: Step 4 — Authoritative Transaction, SHA-256 Signature & Atomic Settlement
    User->>FE: Click "Pay now"
    FE->>BE: POST /api/transactions (productId, qty, customer, shippingAddress)
    Note right of ST: Transient pre-payment errors retain cardToken in sessionStorage for 1-click retry
    BE-->>FE: 201 Created (transactionId, reference, PENDING, authoritative COP totals)

    FE->>BE: POST /api/transactions/:id/pay (cardToken, acceptanceToken, installments, cardMeta)
    FE->>ST: Purge single-use cardToken from sessionStorage in finally
    BE->>BE: Compute SHA-256(reference + totalCents + "COP" + integritySecret)
    BE->>GW: POST /v1/transactions (Private Key + cardToken + signature + installments)
    GW-->>BE: gatewayTransactionId (PENDING/APPROVED/DECLINED)
    loop Bounded Poll (max ~10s while PENDING)
        BE->>GW: GET /v1/transactions/{gatewayTransactionId} (Private Key)
        GW-->>BE: Final Status (APPROVED / DECLINED / ERROR / VOIDED)
    end
    alt APPROVED
        BE->>BE: Prisma $transaction: update Transaction + atomic stock decrement + create Delivery
    else DECLINED / ERROR / VOIDED
        BE->>BE: Update Transaction status + gatewayStatusMessage (stock untouched)
    end
    BE-->>FE: 200 OK (final transaction + delivery if approved)

    Note over GW,BE: Async Backup Channel — Verified Webhook
    GW--)BE: POST /api/webhooks/payment (event + X-Event-Checksum)
    BE->>BE: Verify SHA-256(properties + timestamp + eventsSecret) via timingSafeEqual & settle idempotently
    BE--)GW: 200 OK

    Note over User,FE: Step 5 — Final Status & Return to Catalog
    FE->>User: Show Final Status -> Click "Back to store" -> Refresh live stock
```

### Pricing & Fee Rules (Server-Authoritative)
- Currency: `COP` (integer cents).
- `productAmountInCents = product.priceInCents * quantity`
- `vatRatePercent = 19` (configurable via `VAT_RATE_PERCENT`, applied exclusively to `productAmountInCents`; fees are not taxed)
- `vatAmountInCents = (productAmountInCents * vatRatePercent + 50) / 100` (`BigInt` half-up integer rounding in COP cents)
- `baseFeeInCents = 300000` (COP $3,000 — always applied, configurable via env)
- `deliveryFeeInCents = 1200000` (COP $12,000 — configurable via env)
- `totalAmountInCents = productAmountInCents + vatAmountInCents + baseFeeInCents + deliveryFeeInCents`

### Security & OWASP Controls
- `helmet()` with explicit CSP, HSTS, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`.
- Strict CORS origin allowlist via `CORS_ALLOWED_ORIGINS`.
- Rate limiting via `@nestjs/throttler` (tighter limits on `POST /api/transactions` and `POST /api/transactions/:id/pay`).
- Global `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true })`.
- No raw card data logging; structured logger redacting sensitive headers/fields.

---

## 5. Frontend Architecture (React + Redux Toolkit + Atomic Design + BEM + Storybook)

### 5-Step UI State Machine (`checkoutSlice`)
- `step`: `'PRODUCT_CATALOG' | 'PAYMENT_MODAL' | 'PAYMENT_SUMMARY' | 'PROCESSING' | 'FINAL_STATUS'`
- Persisted safely across refreshes:
  - **`localStorage`** (schema-versioned key `checkout_app_state_v1`, strictly non-sensitive):
    - `selectedProductId`, `quantity`, `step`
    - `customerDelivery` (`fullName`, `email`, `phone`, `address`, `city`, `region`, `postalCode`) — saved incrementally on blur in Step 2 so partial form input survives a browser reload
    - `cardSummary` (`cardBrand`, `cardLastFour`, `installments`)
    - `activeTransactionId` & `activeTransactionReference` (if refreshed during `PROCESSING` or `FINAL_STATUS`, automatically resumes by polling `GET /api/transactions/:id`)
  - **`sessionStorage`** (tab-scoped key `checkout_card_token_v1`, short TTL):
    - Stores ONLY the opaque, single-use **`cardToken`** (`tok_...`) returned directly by the Payment Gateway when the user confirms Step 2 (`Continue to summary`), plus its expiration timestamp (`expiresAt`).
    - Enables full browser-refresh resilience on Step 3 (`PAYMENT_SUMMARY`) and safe retries after transient network/backend errors without forcing card re-entry — cleared immediately after payment completion, cancellation, or token expiration/consumption.
- **Strict Security Rule (`ADR-028`):** Raw card number (PAN), expiration date, and CVC NEVER enter Redux state, `localStorage`, `sessionStorage`, or Backend payloads; they are scrubbed inside Step 2 immediately upon direct gateway tokenization.

### Atomic Design + BEM CSS + Tailwind Tokens
- **CSS Convention:** Each component defines semantic **BEM** classes (`.product-card`, `.product-card__stock--low`, `.checkout-modal__field`, `.payment-backdrop__sheet--expanded`) in colocated `.css` files using Flexbox/CSS Grid and shared CSS custom properties + Tailwind base/theme tokens.
- **Component Hierarchy:**
  - **Atoms:** `Button`, `Input`, `Badge`, `Spinner`, `CardBrandLogo` (Visa / MasterCard SVG detection), `PriceTag`
  - **Molecules:** `FormField`, `QuantitySelector`, `ProductCard`, `CostBreakdownRow`, `StepIndicator`
  - **Organisms:** `ProductGrid`, `CreditCardDeliveryModal`, `PaymentSummaryBackdrop` (Material 2 Backdrop pattern: back layer with product/delivery context + front elevated sheet with cost breakdown & Pay CTA), `TransactionStatusPanel`
  - **Templates:** `StorefrontTemplate`
  - **Pages:** `StorefrontPage`
- **Storybook (`.storybook/`):**
  - Configured with `@storybook/react-vite` and default viewport presets including **iPhone SE (2020) — 375 × 667 px**.
  - Stories for every Atom, Molecule, and Organism covering normal, validation error, loading, out-of-stock, Visa/MasterCard detected, and approved/declined states.
- **Mobile-First Verification:** Tested at `375 × 667` (iPhone SE 2020), tablet (`768 × 1024`), and desktop (`1280 × 800`) with zero horizontal overflow.

---

## 6. Cloud Infrastructure (AWS CDK TypeScript — `infra/`)

1. **`DatabaseStack`**:
   - AWS RDS PostgreSQL (`db.t4g.micro` / Free Tier eligible, `postgres 16`, 20 GB gp2/gp3).
   - Publicly accessible with Security Group restricted to port `5432` and RDS parameter `rds.force_ssl = 1` + auto-generated Secrets Manager password (enables Lambda outside VPC → **$0 NAT Gateway** and direct HTTPS outbound to the Sandbox Payment Gateway).
2. **`BackendStack`**:
   - AWS Lambda (`Node.js 22`, bundled NestJS + Prisma Linux engine binary) exposed via **HTTP API Gateway (v2)** over HTTPS.
   - Environment variables injected securely from deployment env / SSM / Secrets Manager (`DATABASE_URL` with `sslmode=require`, `PAYMENT_GATEWAY_*`, `CORS_ALLOWED_ORIGINS`).
3. **`FrontendStack`**:
   - Private S3 bucket (`BlockPublicAccess.BLOCK_ALL`) hosting built Vite SPA assets.
   - CloudFront Distribution (Origin Access Control, HTTPS redirect, custom error response `403/404 -> /index.html`, CloudFront **ResponseHeadersPolicy** enforcing HSTS, CSP, X-Frame-Options, X-Content-Type-Options, Referrer-Policy).

---

## 7. Verifiable Acceptance Criteria

1. **End-to-End 5-Step Flow:** User selects a product + quantity, completes validated credit card (Visa/MasterCard logo detected) + delivery modal, reviews Material Backdrop cost summary, completes Sandbox Payment Gateway transaction, sees final status (both `APPROVED` and `DECLINED` test flows verified), and returns to product catalog with updated stock.
2. **Refresh Resilience:** Refreshing at Step 2, Step 3, Step 4 (`PROCESSING`/`FINAL_STATUS`) recovers progress cleanly from `localStorage` + `GET /api/transactions/:id` without ever storing PAN or CVC in `localStorage`.
3. **Architecture Compliance:**
   - Backend controllers contain zero business logic; Domain, Application (Use Cases + ROP `Result`), and Infrastructure adapters are strictly separated.
   - Frontend uses Redux Toolkit, Atomic Design folders, BEM classes, Flexbox/Grid, Material Backdrop, and builds Storybook cleanly (`npm run build-storybook`).
4. **Test Coverage:** Jest passes with **>80%** statements, branches, functions, and lines on **both** `backend/` and `frontend/`.
5. **Security & Compliance:**
   - Zero occurrences of the external payment provider's company name across the entire repository (`git grep`).
   - Zero committed API keys, passwords, or `.env` files.
   - OWASP security headers verified on API and CloudFront responses.
6. **Documentation & Cloud Deployment:**
   - Swagger UI accessible at `/api/docs` and `docs/postman_collection.json` valid & complete.
   - AWS CDK synthesizes cleanly (`cdk synth`) and deploys working Frontend (CloudFront HTTPS) connected to Backend (API Gateway + Lambda + RDS).
   - `README.md` in Spanish with architecture summary, ER diagram, Swagger/Postman links, Jest coverage outputs, and live AWS URLs.

---

## 8. Milestones, Feature Branches & Mini-Tasks (Commits)

Each **Milestone (`Sub 0`, `M0`–`M8`)** corresponds to one feature branch merged into `main`, and each **Mini-Task** maps **1:1 to an atomic Conventional Commit** (in English). This ensures a clean, verifiable, organic Git history where every commit compiles and delivers a cohesive unit of work.

### Sub 0 — SDD Specification, Requirements & Milestone Plan
- **Branch:** `docs/sdd-plan-requirements`
- **Mini-tasks (Commits):**
  - [x] `S0.1` — `docs(sdd): add project requirements, SDD workflow, and milestone plan` (`.agent/rules/` and `docs/plan.md`)
- **Verification Gate:** PR opened against `main` and reviewed by GitHub Copilot before starting `M0`.

### M0 — Monorepo Foundation & Local Database
- **Branch:** `chore/monorepo-setup`
- **Spec:** `docs/specs/m0-monorepo-setup.md`
- **Mini-tasks (Commits):**
  - [x] `M0.1` — `chore(repo): configure root .gitignore for monorepo and secrets hygiene` (ignore `.env*`, `node_modules`, build/coverage outputs, CDK staging)
  - [x] `M0.2` — `docs(sdd): add technical decisions log and M0 milestone spec` (`docs/decisions.md`, `docs/specs/m0-monorepo-setup.md`, updated SDD workflow)
  - [x] `M0.3` — `chore(repo): add Node 22 .nvmrc and root .editorconfig`
  - [x] `M0.4` — `chore(infra): add local PostgreSQL docker-compose setup` (PostgreSQL 16 + healthcheck + persistent volume)
- **Verification Gate:** Clean `git status`, `.gitignore` blocks `.env*`, `.nvmrc` = `22`, `.editorconfig` present, local PostgreSQL container boots healthy.

### M1 — Backend Domain Core, ROP & Prisma Persistence
- **Branch:** `feat/backend-domain-prisma`
- **Spec:** `docs/specs/m1-backend-domain-prisma.md`
- **Mini-tasks (Commits):**
  - [x] `M1.1` — `chore(backend): scaffold NestJS TypeScript project with strict lint and Jest config`
  - [x] `M1.2` — `feat(backend): implement ROP Result/Either utilities and domain error hierarchy`
  - [x] `M1.3` — `feat(backend): define core domain entities and value objects` (`Product`, `Customer`, `Transaction`, `Delivery`, `MoneyCents`, `TransactionStatus`)
  - [x] `M1.4` — `feat(backend): configure Prisma PostgreSQL schema, initial migration, and COP product seed` (5 dummy COP products)
  - [x] `M1.5` — `feat(backend): implement outbound repository ports and Prisma persistence adapters` (including atomic conditional stock decrement)
- **Verification Gate:** `prisma migrate dev` + `prisma db seed` succeed against local Postgres; `npm run build` passes with zero errors.

### M2 — Backend Payment Gateway Adapter, Use Cases & REST API
- **Branch:** `feat/backend-checkout-api`
- **Spec:** `docs/specs/m2-backend-checkout-api.md`
- **Mini-tasks (Commits):**
  - [x] `M2.1` — `feat(backend): add env config validation and external Payment Gateway HTTP adapter` (merchant acceptance token, SHA-256 integrity hash, transaction execution, bounded polling, webhook checksum verifier)
  - [x] `M2.2` — `feat(backend): implement catalog, customer, and delivery query use cases with ROP`
  - [x] `M2.3` — `feat(backend): implement create transaction and process payment ROP use cases` (authoritative COP fee math, `PENDING` creation, atomic stock + delivery settlement)
  - [x] `M2.4` — `feat(backend): implement transaction status sync and verified payment webhook use cases` (idempotent settlement guards)
  - [x] `M2.5` — `feat(backend): wire thin REST controllers, DTO validation, OWASP headers, and Swagger docs` (`Helmet`, CORS, `Throttler`, `ValidationPipe`, `/api/docs`)
  - [x] `M2.6` — `feat(backend): add AWS Lambda HTTP adapter entrypoint and Postman collection` (`src/lambda.ts` + `docs/postman_collection.json` + core M2 tests)
- **Verification Gate:** Local API serves `/api/docs`, passes end-to-end Sandbox Payment Gateway requests (`APPROVED` and `DECLINED`), and atomically updates stock + delivery.

### M3 — Backend Jest Unit Test Suite (>80% Coverage)
- **Branch:** `test/backend-unit-tests`
- **Spec:** `docs/specs/m3-backend-unit-tests.md`
- **Mini-tasks (Commits):**
  - [x] `M3.1` — `test(backend): add unit tests for ROP helpers, domain entities, and value objects`
  - [x] `M3.2` — `test(backend): add unit tests for query, status sync, payment, and webhook use cases` (happy path, out-of-stock, invalid state transitions, gateway errors, idempotency)
  - [x] `M3.3` — `test(backend): add unit tests for config, Prisma repositories, gateway adapter, and HTTP controllers`
- **Verification Gate:** `npm run test:cov` passes with **>80%** statements, branches, functions, and lines (`96.24%` stmts, `82.89%` branches, `98.86%` funcs, `97.25%` lines).

### M3.5 — GitHub Actions CI & Standard Linting Baseline
- **Branch:** `chore/ci-lint-pipeline`
- **Spec:** `docs/specs/m3.5-ci-lint-pipeline.md`
- **Mini-tasks (Commits):**
  - [x] `M3.5.1` — `chore(lint): define shared Prettier and strict ESLint standards with Hexagonal boundary rules` (strict TypeScript/Prettier rules, `format:check`, Hexagonal boundary check)
  - [x] `M3.5.2` — `ci(github): add GitHub Actions workflow for lint, tests, coverage (>80%), and security hygiene` (runs on PRs and pushes to `main`; covers `backend/` immediately and enables `frontend/` + `infra/` automatically as they are added)
- **Verification Gate:** GitHub Actions CI workflow passes green on the PR (lint, format check, build, Jest >80% coverage, and secret/confidentiality checks).

### M4 — Frontend Foundation, Redux Toolkit, Atomic Design & Storybook
- **Branch:** `feat/frontend-foundation-storybook`
- **Spec:** `docs/specs/m4-frontend-foundation-storybook.md`
- **Mini-tasks (Commits):**
  - [x] `M4.1` — `chore(frontend): scaffold React TypeScript Vite app with Tailwind tokens, BEM base, SVG assets, and Jest`
  - [x] `M4.2` — `feat(frontend): configure Redux Toolkit store, slices, and safe localStorage persistence` (non-sensitive checkout state only — zero PAN/CVC persistence)
  - [x] `M4.3` — `feat(frontend): add credit card validators, brand detector, and COP currency formatters` (Luhn, expiry, CVC, Visa/MasterCard detection)
  - [x] `M4.4` — `feat(frontend): configure Storybook with iPhone SE 375x667 viewport preset`
  - [x] `M4.5` — `feat(frontend): build Atomic Design atoms with BEM CSS and Storybook stories` (`Button`, `Input`, `Badge`, `Spinner`, `CardBrandLogo`, `PriceTag`)
  - [x] `M4.6` — `feat(frontend): build Atomic Design molecules with BEM CSS and Storybook stories` (`FormField`, `QuantitySelector`, `ProductCard`, `CostBreakdownRow`, `StepIndicator`)
- **Verification Gate:** `npm run build` and `npm run build-storybook` succeed with zero TypeScript/lint errors.

### M5 — Frontend 5-Step Checkout Flow & Gateway Tokenization
- **Branch:** `feat/frontend-checkout-flow`
- **Spec:** `docs/specs/m5-frontend-checkout-flow.md`
- **Mini-tasks (Commits):**
  - [x] `M5.0` — `docs(sdd): finalize M5 checkout flow spec, ADRs, and separate E2E milestone`
  - [x] `M5.1` — `feat(frontend): add Backend API client and direct Payment Gateway card tokenizer`
  - [x] `M5.2` — `feat(frontend): build ProductGrid and CreditCardDeliveryModal organisms with stories`
  - [x] `M5.3` — `feat(frontend): build Material-style PaymentSummaryBackdrop and TransactionStatusPanel organisms with stories`
  - [x] `M5.4` — `feat(frontend): assemble StorefrontTemplate and StorefrontPage with 5-step flow and refresh recovery`
- **Verification Gate:** `lint`, `format:check`, `build`, `build-storybook`, and Jest `test:cov` (`>= 80%` across all 4 metrics) pass locally and in GitHub Actions CI; zero PAN/CVC in Redux/`localStorage`; zero horizontal overflow at `375×667`.

### M5.5 — Resilient Checkout Tokenization & Incremental Form Recovery
- **Branch:** `feat/frontend-resilient-tokenization`
- **Spec:** `docs/specs/m5.5-resilient-tokenization.md`
- **Mini-tasks (Commits):**
  - [x] `M5.5.0` — `docs(sdd): add M5.5 resilient checkout tokenization spec, plan update, and ADR-028`
  - [x] `M5.5.1` — `feat(frontend): add TTL-guarded sessionStorage card token helper and incremental Step 2 delivery persistence`
  - [x] `M5.5.2` — `feat(frontend): tokenize card on Step 2 submit for refresh-resilient Step 3 payment and error retry`
  - [x] `M5.5.3` — `test(frontend): update and expand unit & integration tests for refresh-resilient Step 2/3 recovery`
- **Verification Gate:** Refreshing on Step 2 preserves delivery fields; refreshing on Step 3 preserves full state including active opaque `cardToken` in `sessionStorage` so "Pay now" remains immediately clickable without re-entering PAN/CVC; transient pre-payment errors retain the token for one-click retry while expired/consumed tokens safely prompt card re-entry; zero PAN/CVC persisted anywhere; Jest coverage remains `> 90%` and CI `4/4` green.

### M6 — Frontend Jest Unit Test Suite (>80% Coverage)
- **Branch:** `test/frontend-unit-tests`
- **Spec:** `docs/specs/m6-frontend-unit-tests.md`
- **Mini-tasks (Commits):**
  - [x] `M6.1` — `test(frontend): expand unit tests for storage resilience, validators, and Redux slices`
  - [x] `M6.2` — `test(frontend): expand edge-case unit tests for API client and direct card tokenizer`
  - [x] `M6.3` — `test(frontend): expand component and integration tests for Atomic UI and 5-step checkout edge cases`
- **Verification Gate:** `npm test -- --coverage` passes with **>80%** statements, branches, functions, and lines; `build-storybook` remains green.

### M7 — AWS CDK Infrastructure & Live Deployment
- **Branch:** `feat/aws-cdk-infra`
- **Spec:** `docs/specs/m7-aws-cdk-infra.md`
- **Mini-tasks (Commits):**
  - [x] `M7.1` — `chore(infra): initialize AWS CDK TypeScript project, ESLint/Prettier, and environment config`
  - [x] `M7.2` — `feat(infra): add DatabaseStack with Free Tier RDS PostgreSQL and enforced TLS`
  - [x] `M7.3` — `feat(infra): add BackendStack with NestJS Lambda (x86_64) and HTTPS HTTP API Gateway`
  - [x] `M7.4` — `feat(infra): add FrontendStack with private S3 bucket, CloudFront OAC, and OWASP security headers`
  - [x] `M7.5` — `test(infra): add CDK assertion tests, Lambda/AWS deployment scripts, and verify cdk synth`
- **Verification Gate:** `cdk synth` clean; stacks deployed to AWS; Prisma migrations & seed applied to RDS; live CloudFront HTTPS app reachable and connected to API Gateway/Lambda.

### M7.5 — End-to-End Sandbox & Live Integration Verification
- **Branch:** `test/e2e-sandbox-verification`
- **Spec:** `docs/specs/m7.5-e2e-sandbox-verification.md`
- **Mini-tasks (Commits):**
  - [x] `M7.5.1` — `docs(sdd): add M7.5 end-to-end verification spec and test scenarios`
  - [x] `M7.5.2` — `test(e2e): add automated Sandbox E2E verification runner and record live verification results`
- **Verification Gate:** Real Sandbox `APPROVED` and `DECLINED` test cards verified end-to-end against both local stack and live AWS CloudFront/API Gateway deployment; atomic stock decrement, `Delivery` creation, browser refresh recovery, `375×667` iPhone SE layout, and OWASP response headers all confirmed.

### M8 — Final Security Audit & Spanish Documentation
- **Branch:** `docs/readme-spanish`
- **Spec:** `docs/specs/m8-security-audit-readme.md`
- **Mini-tasks (Commits):**
  - [x] `M8.0` — `docs(sdd): add M8 security audit and Spanish README specification`
  - [x] `M8.1` — `chore(security): run confidentiality, secret hygiene, and OWASP header audit`
  - [x] `M8.2` — `docs(readme): write complete Spanish README with ER diagram, API docs, coverage, and live AWS URL`
- **Verification Gate:** All Acceptance Criteria in Section 7 pass 100%; zero brand-name or secret leaks; all branches merged cleanly and pushed to public GitHub repository.

### M9 — VAT (IVA 19%) Support
- **Branch:** `feat/vat-iva-support`
- **Spec:** `docs/specs/m9-vat-iva-support.md`
- **Mini-tasks (Commits):**
  - [x] `M9.0` — `docs(sdd): finalize M9 VAT (IVA 19%) spec, requirements update, plan, and ADR-029`
  - [x] `M9.1` — `feat(backend): add vat_amount_in_cents Prisma migration and MoneyCents/Transaction VAT domain support`
  - [x] `M9.2` — `feat(backend): compute 19% VAT in checkout use cases and expose vatRatePercent/vatAmountInCents in REST API`
  - [ ] `M9.3` — `test(backend): update and expand unit tests for 19% VAT calculation, rounding, and legacy transaction compatibility`
  - [ ] `M9.4` — `feat(frontend): display 19% VAT breakdown across checkout steps, transaction status, and Storybook stories`
  - [ ] `M9.5` — `test(frontend): add unit and integration tests for VAT calculation and UI rendering`
  - [ ] `M9.6` — `chore(infra): propagate VAT_RATE_PERCENT in BackendStack, update E2E script, Postman collection, and Spanish README`
- **Verification Gate:** Prisma migration (`vat_amount_in_cents BIGINT NOT NULL DEFAULT 0`) runs cleanly with full legacy row compatibility; 19% product-only VAT computed authoritatively on Backend and matched to the exact cent on Frontend before tokenization and on final receipt; `lint`, `format:check`, `build`, `build-storybook`, `cdk synth`, and Jest `test:cov` (`> 80%`) pass across all packages; gateway `tax_in_cents` reporting explicitly tracked as deferred in `ADR-029`.

