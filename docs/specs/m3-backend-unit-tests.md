# Milestone Spec: M3 — Backend Jest Unit Test Suite (>80% Coverage)

> **Status:** Completed — Ready for PR Review  
> **Branch:** `test/backend-unit-tests`  
> **Parent Plan:** `docs/plan.md`  
> **Technical Decisions:** `docs/decisions.md` (`ADR-022`)  
> **Requirements Reference:** `.agent/rules/requirements.md`

---

## 1. Goal & Scope

Expand the Backend Jest unit test suite from its post-M2 baseline (`50.65%` statements, `45.26%` branches, `43.18%` functions, `51.90%` lines) to exceed **>80% coverage across all four metrics** (target: `>= 85%`) while validating real domain invariants, ROP failure paths, idempotency, OWASP security logic, and thin HTTP controllers.

### Current Baseline Coverage (Measured on `main` @ `M2`)
| Metric | Baseline | Required Threshold | Target |
| :--- | :---: | :---: | :---: |
| Statements | `50.65%` | `>= 80%` | `>= 88%` |
| Branches | `45.26%` | `>= 80%` | `>= 85%` |
| Functions | `43.18%` | `>= 80%` | `>= 88%` |
| Lines | `51.90%` | `>= 80%` | `>= 88%` |

### In Scope
- **M3.1 — ROP & Domain Layer Tests:**
  - `src/shared/rop/result.spec.ts` (all combinators & error short-circuiting).
  - `src/domain/value-objects/value-objects.spec.ts` (`DeliveryAddress`, `ReferenceCode`, `TransactionStatus`, `DeliveryStatus`).
  - `src/domain/entities/entities.spec.ts` (`Product`, `Customer`, `Delivery` invariants & helper methods).
- **M3.2 — Application Use Cases Tests:**
  - `src/application/use-cases/query-use-cases.spec.ts` (`GetProducts`, `GetProductById`, `GetCustomers`, `GetCustomerById`, `GetDeliveries`, `GetDeliveryById`, `GetCheckoutConfig`).
  - `src/application/use-cases/get-transaction.use-case.spec.ts` (on-demand gateway sync, `APPROVED` delivery lookup, transient gateway error resilience, `NotFoundError`).
  - Expand branch coverage in `process-payment.use-case.spec.ts` and `handle-payment-webhook.use-case.spec.ts`.
- **M3.3 — Infrastructure Adapters, Config & HTTP Layer Tests:**
  - `src/infrastructure/config/app-config.spec.ts` (defaults, overrides, missing vars, invalid integers, CORS parsing).
  - `src/infrastructure/persistence/prisma/prisma-repositories.spec.ts` (`PrismaProductRepository`, `PrismaCustomerRepository`, `PrismaTransactionRepository`, `PrismaDeliveryRepository`, `PrismaService`, and `prisma.mappers.ts` edge cases).
  - Expand branch coverage in `payment-gateway-http.adapter.spec.ts` (timeouts, non-JSON, missing acceptance token, unsupported status).
  - `src/infrastructure/http/controllers/controllers.spec.ts` (all 6 thin REST controllers, `response.mappers.ts`, `configure-http-app.ts` CORS/Helmet branching, `use-cases.providers.ts`, and `class-validator` DTO rules).

### Out of Scope
- Live PostgreSQL E2E tests (unit tests mock outbound ports so `npm run test:cov` runs fast and deterministically without Docker).
- Frontend tests (`M6`).

---

## 2. Detected Missing Definitions (Open Decisions)

| # | Missing Definition | Why It Matters | Recommended Decision |
| :--- | :--- | :--- | :--- |
| **1** | **Jest Coverage Exclusion Policy** | Excluding controllers or DTOs could look like inflating coverage artificially; keeping them measured ensures genuine >80% rigor. | Keep `jest.config.ts` strict exclusions unchanged (`main.ts`, `lambda.ts`, `*.module.ts`, `index.ts` only) so controllers, DTOs, config, repositories, use cases, domain, and ROP are all genuinely tested above `80%`. |
| **2** | **Unit Test Isolation (No Docker Dependency)** | Reviewers and CI environments may run `npm run test:cov` without booting Docker PostgreSQL. | Keep 100% of M3 tests pure unit tests using typed port/Prisma mocks so `npm run test:cov` runs in <5s anywhere. |

---

## 3. Verifiable Acceptance Criteria

1. `cd backend && npm run test:cov` exits `0` with **>80%** statements, branches, functions, and lines (global threshold enforced by `jest.config.ts`).
2. `cd backend && npm run build && npm run lint` pass with 0 errors.
3. All tests run cleanly without requiring Docker PostgreSQL or external network access.
4. Zero external payment provider brand names or real credentials exist in any test fixture.

---

## 4. Mini-Tasks (Commits on `test/backend-unit-tests`)

- [x] `M3.0` — `docs(sdd): finalize M3 spec and add GitHub Actions CI milestone to plan` (`1ed4194`)
- [x] `M3.1` — `test(backend): add unit tests for ROP helpers, domain entities, and value objects` (`59a7633`)
- [x] `M3.2` — `test(backend): add unit tests for query, status sync, payment, and webhook use cases` (`91961aa`)
- [x] `M3.3` — `test(backend): add unit tests for config, Prisma repositories, gateway adapter, and HTTP controllers`

