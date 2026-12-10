---
trigger: always_on
---

# General Application Requirements

> **Status:** Active — Source of Truth for architecture, specs, implementation, and verification.

## 1. Project Summary

Full-stack e-commerce checkout onboarding application (Frontend SPA + Backend REST API) that allows customers to browse store products with live stock availability, select product quantity, enter credit card and delivery details, review a payment summary, execute a credit card payment through an external Payment Gateway (Sandbox mode), view the final transaction outcome, and automatically update inventory and delivery records.

## 2. Language & Repository Conventions

- **Monorepo Layout:** `backend/`, `frontend/`, `infra/`, `docs/`, plus root `docker-compose.yml` for local PostgreSQL.
- **Codebase & Technical Docs (English):** All source code, identifiers, comments, unit tests, commit messages, OpenAPI/Swagger specs, Postman collection, Storybook stories, `.agent/` rules, and `docs/` plans/specs MUST be written in **English**.
- **README (Spanish only):** Only `README.md` MUST be written in **Spanish** and include:
  - Project overview and architecture summary.
  - Database data model design (ER diagram / schema).
  - Public Swagger URL (`/api/docs`) and Postman Collection link (`docs/postman_collection.json`).
  - Unit test coverage results (>80% for both Frontend and Backend, run with Jest).
  - Live deployed application URL (AWS) and setup instructions.
- **Strict Naming & Confidentiality Rule:**
  - The repository MUST be public on GitHub.
  - **NEVER** include the external payment provider's company/brand name anywhere in the repository (file names, code, variables, comments, git commits, docs, `README.md`, UI copy, or env var names). Always use neutral domain terms such as `paymentGateway` / `PaymentProvider` / `PAYMENT_GATEWAY_*`.
  - **NEVER** commit API keys, secrets, or sandbox account credentials to Git. Use `.env` (gitignored) and `.env.example` placeholders only.
- **Git Workflow:** Sync `origin/main` first, then build incrementally using feature branches (`feat/*`), Pull Requests, and clean organic commits showing real step-by-step progress.

## 3. Core Business Process (5-Step Flow)

1. **Step 1 — Product Page (Catalog):**
   - Display a catalog of 4–6 seeded store products with name, description, price (COP), image, live stock units, and quantity selector (`1` up to available stock).
   - Provide a **"Pay with credit card"** CTA button (disabled when out of stock).
2. **Step 2 — Credit Card & Delivery Info Modal:**
   - Clicking **"Pay with credit card"** opens a modal requesting:
     - **Credit Card info:** Card number, expiration date, CVC, cardholder name, and installments (fake test cards following valid card structure).
     - **Real-time validation:** Luhn check, expiration validation, CVC length, required fields, plus automatic **Visa** and **MasterCard** brand detection with logos.
     - **Customer & Delivery info:** Full name, email, phone number, shipping address, city, region/postal code, plus acceptance of payment terms.
3. **Step 3 — Payment Summary (Backdrop Component):**
   - Display a Material-style **Backdrop** showing the full cost breakdown in COP:
     - Product amount (unit price × quantity)
     - VAT / IVA (19% applied exclusively to the product amount; not applied to base fee or delivery fee)
     - Base fee (always applied)
     - Delivery fee
     - Total amount
   - Include a final **Pay** button.
4. **Step 4 — Payment Processing & Final Status:**
   - When the user clicks **Pay**:
     1. Frontend tokenizes the card directly against the Payment Gateway using the public key (raw PAN/CVC never touch our Backend), while displaying VAT-inclusive product pricing before tokenization.
     2. Backend creates a transaction in `PENDING` status (validating stock and computing authoritative product amount, 19% VAT on products, fees, and total in COP cents, persisting `vat_amount_in_cents` in `transactions`) and returns a unique transaction reference/number.
     3. Backend computes the SHA-256 integrity signature over the VAT-inclusive total, executes the payment against the Payment Gateway Sandbox API, and resolves final status via bounded polling (plus on-demand `GET` sync and verified webhook support).
     4. Once the payment succeeds or fails:
        - Update the transaction status and gateway reference/result in the Backend.
        - If approved: create/assign the **Delivery** record for the customer and decrement the **Product stock** atomically in a single DB transaction.
   - Display the final transaction status screen (approved or declined/error with transaction reference, persisted VAT paid, and summary).
5. **Step 5 — Return to Product Page:**
   - Redirect back to the product page displaying the updated live stock count.

## 4. Functional Requirements

### 4.1 Frontend (SPA)
- **Stack:** React + TypeScript + Vite + **Redux Toolkit** (Flux architecture).
- **UI Architecture & Documentation:**
  - **Atomic Design:** Strict component hierarchy (`atoms/`, `molecules/`, `organisms/`, `templates/`, `pages/`).
  - **CSS Methodology:** **BEM** naming convention (`block__element--modifier`) paired with Tailwind CSS tokens/base and **Flexbox** / **CSS Grid** layouts.
  - **Storybook:** Configured with interactive stories documenting atoms, molecules, and organisms (including mobile viewport previews).
- **Resilience on Refresh:** Recover user checkout progress across browser refreshes by persisting non-sensitive state (selected product/quantity, current step, customer/delivery form data, active/pending transaction reference) in Redux + `localStorage`.
- **Mobile-First Responsive Design:**
  - Designed mobile-first and responsive across browsers and screen sizes.
  - Minimum viewport reference: **iPhone SE (2020) — 375 × 667 CSS px (750 × 1334 physical pixels)**.
  - All UI controls, modals, and backdrop interactions must fit within viewport bounds without horizontal overflow.
  - Payment summary implemented using a **Backdrop** component pattern.

### 4.2 Backend (REST API)
- **Stack:** TypeScript + **NestJS** + **PostgreSQL** + **Prisma ORM**.
- **Architecture (Mandatory):**
  - **Hexagonal Architecture (Ports & Adapters):** Controllers/HTTP adapters MUST NOT contain business logic; strictly isolate `domain/`, `application/` (Use Cases + Ports), and `infrastructure/` (Adapters).
  - **Railway Oriented Programming (ROP):** Implement Use Cases using explicit `Result<T, E>` success-and-failure pipelines.
- **Database & Seeding:**
  - PostgreSQL via Prisma ORM.
  - Core entities: **Products (with Stock)**, **Customers**, **Transactions**, **Deliveries**.
  - Seed database with 4–6 dummy products on startup/seed script (no endpoint needed to create new products).
- **API Design & Validations:**
  - Endpoints covering **products/stock**, **transactions**, **customers**, **deliveries**, and **payment webhooks** using proper HTTP semantics (methods, status codes, headers, idempotency).
  - Real-life validations: stock availability check & atomic conditional decrement (prevent overselling), server-side price/VAT (19% on product subtotal)/fee/total calculation in COP integer cents, state transition guards (`PENDING` → `APPROVED` / `DECLINED` / `ERROR` / `VOIDED`), invalid payload rejection, gateway error/timeout handling.
  - Public **OpenAPI / Swagger** documentation at `/api/docs` and exported **Postman Collection** in `docs/postman_collection.json`.

### 4.3 Payment Gateway Integration (Sandbox Only)
- Strictly **Sandbox / UAT** environment — no real money transactions.
- Authenticate exclusively via API keys stored in environment variables:
  - `PAYMENT_GATEWAY_BASE_URL`
  - `PAYMENT_GATEWAY_PUBLIC_KEY`
  - `PAYMENT_GATEWAY_PRIVATE_KEY`
  - `PAYMENT_GATEWAY_EVENTS_SECRET`
  - `PAYMENT_GATEWAY_INTEGRITY_SECRET`
- Private key, events secret, and integrity secret MUST remain strictly on the Backend. Frontend receives only `VITE_PAYMENT_GATEWAY_BASE_URL` and `VITE_PAYMENT_GATEWAY_PUBLIC_KEY`.

## 5. Non-Functional Requirements & Security (OWASP)

- **Sensitive Data Protection:**
  - NEVER store raw credit card numbers (PAN) or CVC in the database, backend logs, or browser `localStorage`.
  - Tokenize cards directly on the Frontend with the Payment Gateway public key; send only token + non-sensitive metadata (`cardBrand`, `cardLastFour`, `installments`) to Backend.
- **OWASP Alignments:**
  - Enforce **HTTPS** in production (CloudFront + API Gateway).
  - Configure HTTP **Security Headers** (Helmet: CSP, HSTS, X-Content-Type-Options, X-Frame-Options, Referrer-Policy) and CloudFront Response Headers Policy.
  - Input validation & sanitization (`ValidationPipe` with `whitelist: true`, `forbidNonWhitelisted: true`, Prisma parameterized queries).
  - Strict CORS policy and rate limiting (`@nestjs/throttler`) on payment/checkout endpoints.
  - Server-side authoritative pricing, SHA-256 integrity signature generation, and SHA-256 webhook event checksum verification.
- **Testing & Coverage (Mandatory):**
  - Unit tests written with **Jest** for both Frontend and Backend.
  - **> 80% code coverage** (statements, branches, functions, lines) on Frontend AND Backend.
- **Clean Code:** Clear naming, small cohesive modules, single responsibility, strict linting/type safety.
- **Cloud Deployment & IaC (AWS):**
  - Provisioned via **AWS CDK (TypeScript)** under `infra/`:
    - **Frontend:** S3 private bucket + CloudFront distribution (HTTPS + SPA fallback + security headers).
    - **Backend:** AWS Lambda (NestJS HTTP adapter, outside VPC for direct HTTPS outbound to Payment Gateway with $0 NAT Gateway cost) + HTTP API Gateway (HTTPS).
    - **Database:** AWS RDS PostgreSQL (Free Tier, `sslmode=require`, strong managed credentials).

## 6. Success Criteria (Deliverables)

1. Completed, tested Frontend SPA (with Atomic Design, BEM, Storybook, Redux Toolkit, refresh resilience) and Backend API (NestJS, Hexagonal, ROP, Prisma/PostgreSQL) implementing the full 5-step flow end-to-end against the Sandbox Payment Gateway.
2. Jest unit tests passing with **> 80% coverage** in both Frontend and Backend.
3. OWASP security headers, HTTPS, safe handling of card data, and zero brand-name or secret leaks in the repository.
4. Public GitHub repository with incremental `feat/*` branch/commit history and complete Spanish `README.md` (including ER data model, Swagger URL, Postman collection link, Jest coverage reports, and live AWS URL).
5. Working AWS deployment (CDK) where Frontend (CloudFront) communicates seamlessly with Backend (API Gateway/Lambda + RDS) across mobile (≥ iPhone SE 2020) and desktop browsers.
