# Milestone Spec: M1 — Backend Domain Core, ROP & Prisma Persistence

> **Status:** Completed — Ready for PR Review  
> **Branch:** `feat/backend-domain-prisma`  
> **Parent Plan:** `docs/plan.md`  
> **Technical Decisions:** `docs/decisions.md` (`ADR-011`–`ADR-016`)  
> **Requirements Reference:** `.agent/rules/requirements.md`

---

## 1. Goal & Scope

Scaffold the NestJS TypeScript Backend under `backend/`, implement the pure Hexagonal **Domain** layer and **Railway Oriented Programming (`Result<T, E>`)** foundation, define and migrate the PostgreSQL Prisma schema (`BIGINT` COP cents), seed 5 dummy COP store products, and implement outbound repository Ports (`interface` + `Symbol` tokens) with Prisma persistence Adapters returning `Result<T, DomainError>` (including atomic idempotent stock settlement).

### In Scope
- NestJS TypeScript project scaffold (`backend/`) targeting Node.js 22 LTS, strict TypeScript (`strict: true`), ESLint + Prettier, and Jest configuration.
- `src/shared/rop/`: `Result<T, E>` (`Ok` / `Err`), combinators (`ok`, `err`, `isOk`, `isErr`, `map`, `mapErr`, `andThen`, `andThenAsync`, `match`), and typed `DomainError` hierarchy (including `PersistenceError`).
- `src/domain/`: Immutable rich domain entities (`Product`, `Customer`, `Transaction`, `Delivery`) and value objects (`MoneyCents`, `TransactionStatus`, `DeliveryStatus`, `DeliveryAddress`, `ReferenceCode`) with ROP `create()` factories and zero `@nestjs/*` or `@prisma/client` imports.
- `prisma/`: `schema.prisma` (Prisma v6, `BigInt` for `*InCents`, `binaryTargets = ["native", "rhel-openssl-3.0.x"]`), initial PostgreSQL migration against local Docker Postgres (`127.0.0.1:5433`), and idempotent `seed.ts` (5 COP products).
- `src/application/ports/outbound/`: Pure TypeScript interfaces + `Symbol` DI tokens (`PRODUCT_REPOSITORY_PORT`, `CUSTOMER_REPOSITORY_PORT`, `TRANSACTION_REPOSITORY_PORT`, `DELIVERY_REPOSITORY_PORT`, `SETTLEMENT_PORT`) returning `Promise<Result<T, DomainError>>`.
- `src/infrastructure/persistence/prisma/`: `PrismaService`, `PersistenceModule`, Prisma repository adapters (mapping `P2002` → `ConflictError`, `P2025` → `NotFoundError`, unexpected → `PersistenceError`), and domain ↔ Prisma mappers (`BigInt` ↔ `MoneyCents`).
- `backend/.env.example` (placeholders only — zero real credentials).

### Out of Scope
- External Payment Gateway HTTP adapter (`M2`).
- Application Use Cases, REST Controllers, DTOs, Swagger, OWASP middleware, Lambda handler (`M2`).
- Full >80% Jest unit test suite (`M3`, though Jest config is verified ready in `M1`).

---

## 2. Resolved Definitions

| # | Definition | Resolution | Decision Record |
| :--- | :--- | :--- | :--- |
| **1** | **Prisma Version & Binary Targets** | Prisma v6 (`^6.19.x`) with `binaryTargets = ["native", "rhel-openssl-3.0.x"]`. | ADR-011 |
| **2** | **COP Cents Storage Type** | PostgreSQL `BIGINT` (`BigInt` in Prisma) mapped to safe JS integer `MoneyCents` in Domain. | ADR-012 |
| **3** | **Hexagonal Port Injection Style** | Pure TypeScript `interface` ports + `Symbol` DI tokens (`application/` 100% NestJS-free). | ADR-013 |
| **4** | **Repository ROP Error Boundary** | Ports return `Promise<Result<T, DomainError>>`; Prisma adapters translate DB errors into typed `Err`. | ADR-014 |
| **5** | **Domain Modeling Style** | Immutable rich classes with ROP factory methods (`Entity.create(...) -> Result`) and domain invariants. | ADR-015 |
| **6** | **Product Images, Seed, Codes & Atomic Settlement** | Local `/images/products/<sku>.svg`, 5 idempotent COP products (`stock: 8, 12, 5, 15, 2`), `TXN/DLV-YYYYMMDD-<8HEX>`, atomic `$transaction` guarding `PENDING` + `stock >= quantity`. | ADR-016 |

---

## 3. Technical Contracts

### 3.1 ROP Foundation (`backend/src/shared/rop/`)
- `Result<T, E>` discriminated union: `Ok<T>` | `Err<E>`.
- Combinators: `ok`, `err`, `isOk`, `isErr`, `map`, `mapErr`, `andThen`, `andThenAsync`, `match`.
- Typed `DomainError` subclasses:
  - `ValidationError` (`VALIDATION_ERROR`)
  - `NotFoundError` (`NOT_FOUND`)
  - `InsufficientStockError` (`INSUFFICIENT_STOCK`)
  - `InvalidStateTransitionError` (`INVALID_STATE_TRANSITION`)
  - `ConflictError` (`CONFLICT`)
  - `PaymentGatewayError` (`PAYMENT_GATEWAY_ERROR`)
  - `PersistenceError` (`PERSISTENCE_ERROR`)

### 3.2 Domain Layer (`backend/src/domain/`)
- Zero imports from `@nestjs/*`, `@prisma/client`, or HTTP libraries.
- Value Objects:
  - `MoneyCents`: validates `Number.isSafeInteger(cents) && cents >= 0`; supports `add()`, `multiply()`, `toBigInt()`, `MoneyCents.fromBigInt(bigint)`.
  - `TransactionStatus`: `'PENDING' | 'APPROVED' | 'DECLINED' | 'ERROR' | 'VOIDED'` + `canTransitionStatus(from, to)`.
  - `DeliveryStatus`: `'ASSIGNED' | 'IN_TRANSIT' | 'DELIVERED'`.
  - `DeliveryAddress`: validates non-empty `address`, `city`, `region`, `postalCode`.
  - `ReferenceCode`: generates/validates `TXN-YYYYMMDD-<8HEX>` and `DLV-YYYYMMDD-<8HEX>`.
- Entities:
  - `Product`: `hasStockFor(quantity)`, `calculateSubtotal(quantity)`.
  - `Customer`: validates `fullName`, `email`, `phone`.
  - `Transaction`: validates totals/quantity/currency (`COP`), `canTransitionTo(nextStatus)`, `isFinal()`.
  - `Delivery`: validates quantity/address/trackingCode/status.

### 3.3 Prisma Schema (`backend/prisma/schema.prisma`)
- Provider: `postgresql`, `DATABASE_URL`.
- Monetary fields use `BigInt` (`priceInCents`, `productAmountInCents`, `baseFeeInCents`, `deliveryFeeInCents`, `totalAmountInCents`).
- Zero columns for raw PAN, CVC, or expiration date.

### 3.4 Seeded COP Catalog (`backend/prisma/seed.ts`)
| SKU | Name | Price (COP) | `priceInCents` | Initial Stock | Image Path |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `TECH-KB-001` | Mechanical Wireless Keyboard | $289,000 | `28900000n` | `8` | `/images/products/tech-kb-001.svg` |
| `TECH-HP-002` | Active Noise-Canceling Headphones | $349,000 | `34900000n` | `12` | `/images/products/tech-hp-002.svg` |
| `TECH-SW-003` | Smart Fitness Watch Pro | $219,000 | `21900000n` | `5` | `/images/products/tech-sw-003.svg` |
| `TECH-MS-004` | Ergonomic Vertical Mouse | $89,000 | `8900000n` | `15` | `/images/products/tech-ms-004.svg` |
| `TECH-DK-005` | USB-C 8-in-1 Docking Hub | $159,000 | `15900000n` | `2` | `/images/products/tech-dk-005.svg` |

---

## 4. Verifiable Acceptance Criteria

1. `npm run build` passes in `backend/` with `tsc` strict mode and zero errors.
2. `npm run lint` passes in `backend/` with zero ESLint errors.
3. `backend/src/domain/` and `backend/src/shared/rop/` have zero imports from `@nestjs/*` or `@prisma/client`.
4. `npx prisma validate` and `npx prisma migrate dev --name init` succeed cleanly against local Docker PostgreSQL (`127.0.0.1:5433`).
5. `npx prisma db seed` inserts 5 COP products idempotently (running it twice keeps exactly 5 products).
6. `backend/.env.example` exists with placeholders only; `backend/.env` is gitignored.
7. `npm test -- --passWithNoTests` executes Jest cleanly in `backend/`.
8. Zero external payment provider brand names or real credentials exist in any tracked file.

---

## 5. Mini-Tasks (Commits on `feat/backend-domain-prisma`)

- [x] `M1.0` — `docs(sdd): finalize M1 spec and record backend architectural ADRs` (`4f52afd`)
- [x] `M1.1` — `chore(backend): scaffold NestJS TypeScript project with strict lint and Jest config` (`ac2c23e`)
- [x] `M1.2` — `feat(backend): implement ROP Result/Either utilities and domain error hierarchy` (`4378013`)
- [x] `M1.3` — `feat(backend): define core domain entities and value objects` (`e8aee39`)
- [x] `M1.4` — `feat(backend): configure Prisma PostgreSQL schema, initial migration, and COP product seed` (`2ed3365`)
- [x] `M1.5` — `feat(backend): implement outbound repository ports and Prisma persistence adapters`
