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
