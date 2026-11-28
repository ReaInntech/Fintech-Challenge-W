# Milestone Spec: M2 — Backend Payment Gateway Adapter, Use Cases & REST API

> **Status:** Completed — Ready for PR Review  
> **Branch:** `feat/backend-checkout-api`  
> **Parent Plan:** `docs/plan.md`  
> **Technical Decisions:** `docs/decisions.md` (`ADR-017`–`ADR-021`)  
> **Requirements Reference:** `.agent/rules/requirements.md`

---

## 1. Goal & Scope

Complete the Backend REST API on top of M1's Domain & Prisma persistence layer: validated environment configuration, external Sandbox Payment Gateway HTTP adapter, Railway Oriented Programming (ROP) Application Use Cases, thin REST Controllers with DTO validation, OWASP security hardening, OpenAPI/Swagger documentation (`/api/docs`), AWS Lambda HTTP adapter (`src/lambda.ts`), and an exported Postman Collection (`docs/postman_collection.json`).

### In Scope
- **Environment & Fee Configuration (`src/infrastructure/config/`):** Validated typed config (`PORT`, `DATABASE_URL`, `BASE_FEE_IN_CENTS`, `DELIVERY_FEE_IN_CENTS`, `CORS_ALLOWED_ORIGINS`, `PAYMENT_GATEWAY_*`, polling knobs) failing fast on missing required env vars.
- **Payment Gateway Port & HTTP Adapter (`src/application/ports/outbound/payment-gateway.port.ts` + `src/infrastructure/payment-gateway/`):**
  - Fetch merchant acceptance tokens & permalinks (`GET /merchants/:publicKey`).
  - Generate SHA-256 integrity signature (`reference + totalAmountInCents + currency + integritySecret`).
  - Submit card token payment (`POST /transactions`) with Private Key.
  - Query transaction status (`GET /transactions/:gatewayTransactionId`) + bounded polling helper.
  - Verify webhook event SHA-256 checksum with `crypto.timingSafeEqual` using `PAYMENT_GATEWAY_EVENTS_SECRET`.
- **ROP Application Use Cases (`src/application/use-cases/`):**
  - `GetProductsUseCase`, `GetProductByIdUseCase`
  - `GetCustomersUseCase`, `GetCustomerByIdUseCase`
  - `GetDeliveriesUseCase`, `GetDeliveryByIdUseCase`
  - `GetCheckoutConfigUseCase` (fees + currency + gateway acceptance tokens/URLs)
  - `CreateTransactionUseCase` (Step 4.1: validate product & stock, upsert customer, compute authoritative COP totals, create `PENDING` transaction)
  - `ProcessPaymentUseCase` (Step 4.2–4.3: guard `PENDING` / prevent duplicate gateway charge, submit to gateway, bounded poll, settle via `SettlementPort` on `APPROVED` or update status on terminal failure)
  - `GetTransactionUseCase` (on-demand sync from gateway if `PENDING` with `gatewayTransactionId` + include delivery when approved)
  - `HandlePaymentWebhookUseCase` (checksum verify + idempotent settlement)
- **Thin HTTP Layer (`src/infrastructure/http/`):**
  - Zero business logic in controllers (`HealthController`, `ProductsController`, `CustomersController`, `TransactionsController`, `DeliveriesController`, `WebhooksController`).
  - `class-validator` + `class-transformer` DTOs with global `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true })`.
  - Deterministic `DomainError` → HTTP status/JSON response mapper (`400`, `401`, `404`, `409`, `502`, `500`).
  - OWASP hardening: `helmet`, strict CORS allowlist, `@nestjs/throttler` rate limiting, global `/api` prefix, Swagger UI at `/api/docs`.
- **AWS Lambda Entrypoint (`src/lambda.ts`)** using `@codegenie/serverless-express` + **Postman Collection (`docs/postman_collection.json`)**.
- **Core M2 Unit Tests:** Focused Jest unit tests for SHA-256 integrity & webhook verification, `CreateTransactionUseCase`, `ProcessPaymentUseCase`, `HandlePaymentWebhookUseCase`, and HTTP error mapping (full >80% suite completed in `M3`).

### Out of Scope
- Full >80% backend coverage audit across every controller/repository (`M3`).
- Frontend React SPA & direct card tokenization UI (`M4`–`M5`).
- AWS CDK deployment stacks (`M7`).

---

## 2. Detected Missing Definitions (Open Decisions)

| # | Missing Definition | Why It Matters | Recommended Decision |
| :--- | :--- | :--- | :--- |
| **1** | **Double-Charge Protection on `POST /api/transactions/:id/pay`** | If a client double-clicks Pay or retries after network timeout while `gatewayTransactionId` was already created, calling gateway `POST /transactions` again would double-charge the card. | Before calling `POST /transactions`, persist `gatewayTransactionId` immediately when returned; if a retry arrives on a `PENDING` transaction that already has `gatewayTransactionId`, skip re-charging and sync status from `GET /transactions/:gatewayTransactionId` instead. |
| **2** | **Bounded Polling Budget** | Sandbox transactions start `PENDING` and settle in ~1–4s; API Gateway HTTP timeout is 29s. | Default to `PAYMENT_GATEWAY_POLL_ATTEMPTS=5` and `PAYMENT_GATEWAY_POLL_INTERVAL_MS=1500` (~7.5s max). If still `PENDING`, return `200 OK` with `status: 'PENDING'` so Frontend polling (`GET /api/transactions/:id`) and webhook complete settlement. |
| **3** | **Personal Data Authorization Token (`accept_personal_auth`)** | The Colombia Sandbox merchant endpoint returns both `presigned_acceptance` (terms) and `presigned_personal_data_auth` (personal data policy). | Return both tokens and permalink URLs in `GET /api/transactions/config` and accept optional `acceptPersonalAuthToken` in `POST /api/transactions/:id/pay` (forwarding to gateway when provided). |
| **4** | **Helmet CSP vs. Swagger UI (`/api/docs`)** | Strict Helmet `script-src 'self'` breaks Swagger UI's inline bootstrap scripts. | Apply strict Helmet OWASP headers globally on `/api/*` and allow Swagger-scoped CSP (`'unsafe-inline'` scripts/styles + `data:` images) strictly on `/api/docs*`. |
| **5** | **AWS Lambda Express Adapter & Rate Limiting** | Need an actively maintained Lambda HTTP adapter compatible with NestJS 11 + Node 22 and sensible `@nestjs/throttler` defaults. | Use `@codegenie/serverless-express` with cached Nest app instance across warm invocations; throttle default `60 req/min` globally and `10 req/min` on `POST /api/transactions` and `POST /api/transactions/:id/pay`. |
| **6** | **Core Unit Tests inside M2 PR** | Following PR #3 review feedback, shipping high-risk crypto/payment use cases without immediate tests weakens regression safety. | Include unit tests in `M2` for gateway SHA-256 signing & webhook checksum verification, `CreateTransaction`, `ProcessPayment`, `HandlePaymentWebhook`, and HTTP error mapping; finish >80% global coverage in `M3`. |

---

## 3. Technical Contracts

### 3.1 REST API Endpoints (Prefix: `/api`)
- `GET /api/health` → `200 { status: 'ok', database: 'up', timestamp }` or `503`
- `GET /api/products` → `200 { items: ProductDto[], fees: { baseFeeInCents, deliveryFeeInCents, currency: 'COP' } }`
- `GET /api/products/:id` → `200 ProductDto` | `400` | `404`
- `GET /api/customers?email=` → `200 { items: CustomerDto[] }`
- `GET /api/customers/:id` → `200 { customer: CustomerDto, transactions: TransactionDto[], deliveries: DeliveryDto[] }` | `404`
- `GET /api/transactions/config` → `200 { currency: 'COP', baseFeeInCents, deliveryFeeInCents, acceptanceToken, acceptancePermalink, personalDataAuthToken, personalDataAuthPermalink }`
- `POST /api/transactions` → `201 TransactionDto` | `400` | `404` | `409`
- `POST /api/transactions/:id/pay` → `200 { transaction: TransactionDto, delivery: DeliveryDto | null }` | `400` | `404` | `409` | `502`
- `GET /api/transactions/:id` → `200 { transaction: TransactionDto, delivery: DeliveryDto | null }` | `400` | `404`
- `GET /api/deliveries?customerId=&transactionId=` → `200 { items: DeliveryDto[] }`
- `GET /api/deliveries/:id` → `200 DeliveryDto` | `404`
- `POST /api/webhooks/payment` → `200 { received: true, processed: boolean }` | `400` | `401`

### 3.2 DomainError → HTTP Status Mapping
| Domain Error | HTTP Status |
| :--- | :---: |
| `ValidationError` | `400 Bad Request` |
| `UnauthorizedWebhookError` | `401 Unauthorized` |
| `NotFoundError` | `404 Not Found` |
| `InsufficientStockError` / `InvalidStateTransitionError` / `ConflictError` | `409 Conflict` |
| `PaymentGatewayError` | `502 Bad Gateway` |
| `PersistenceError` | `500 Internal Server Error` |

### 3.3 Security & Confidentiality Invariants
- Never accept `price`, `baseFee`, `deliveryFee`, or `totalAmount` from the client — always compute server-side from DB `Product.priceInCents` + config fees.
- Never log raw `Authorization` headers, `cardToken`, `PAYMENT_GATEWAY_PRIVATE_KEY`, `PAYMENT_GATEWAY_EVENTS_SECRET`, or `PAYMENT_GATEWAY_INTEGRITY_SECRET`.
- Zero payment provider brand names anywhere in code, Swagger titles/descriptions, Postman collection, or comments.

---

## 4. Verifiable Acceptance Criteria

1. `npm run build`, `npm run lint`, and `npm test` pass with 0 errors in `backend/`.
2. `src/application/` remains 100% free of `@prisma/client` and HTTP/Express imports.
3. Local NestJS server boots cleanly against Docker PostgreSQL (`127.0.0.1:5433`) and serves `GET /api/health`, `GET /api/products`, and Swagger UI at `GET /api/docs` + OpenAPI JSON at `GET /api/docs-json`.
4. OWASP security headers (`x-content-type-options`, `x-frame-options`, `referrer-policy`, `content-security-policy`) verified via live HTTP request to local server.
5. `src/lambda.ts` compiles cleanly for AWS Lambda deployment.
6. `docs/postman_collection.json` is valid JSON covering all endpoints with neutral variables (`{{baseUrl}}`, `{{productId}}`, `{{transactionId}}`) and zero hardcoded secrets or brand names.
7. Zero payment provider brand names or real credentials exist in any tracked file.

---

## 5. Mini-Tasks (Commits on `feat/backend-checkout-api`)

- [x] `M2.0` — `docs(sdd): finalize M2 spec and record checkout API ADRs` (`586d5fd`)
- [x] `M2.1` — `feat(backend): add env config validation and external Payment Gateway HTTP adapter` (`5283975`)
- [x] `M2.2` — `feat(backend): implement catalog, customer, and delivery query use cases with ROP` (`053313c`)
- [x] `M2.3` — `feat(backend): implement create transaction and process payment ROP use cases` (`e9b743c`)
- [x] `M2.4` — `feat(backend): implement transaction status sync and verified payment webhook use cases` (`58fc5e6`)
- [x] `M2.5` — `feat(backend): wire thin REST controllers, DTO validation, OWASP headers, and Swagger docs` (`163821f`)
- [x] `M2.6` — `feat(backend): add AWS Lambda HTTP adapter entrypoint, Postman collection, and core M2 tests`

