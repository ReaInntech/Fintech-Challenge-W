# Milestone Spec: M8 — Final Security Audit & Spanish Documentation

> **Status:** Completed — Ready for PR Review  
> **Branch:** `docs/readme-spanish`  
> **Parent Plan:** `docs/plan.md`  
> **Technical Decisions:** `docs/decisions.md`  
> **Requirements Reference:** `.agent/rules/requirements.md`

---

## 1. Goal & Scope

Execute the final repository-wide security, confidentiality, secret-hygiene, OWASP, and Jest coverage audit, and author the complete **Spanish `README.md`** consolidating architecture, ER data model, resilient 5-step checkout flow, public API documentation (Swagger & Postman), verified Jest test coverage (>80% Backend & Frontend), live AWS deployment details, and local/AWS setup instructions.

### In Scope
- **`M8.1` — Final Confidentiality, Secret Hygiene, OWASP & Coverage Audit (`docs/security-audit-report.md`):**
  - Scan all tracked repository files (`git ls-files` / `git grep`) and the entire Git commit history (`git log`) to verify **zero** occurrences of the external payment provider's brand/company name and **zero** hardcoded API keys, private keys, integrity/events secrets, or database passwords.
  - Verify `.env` files are strictly gitignored and only sanitized `.env.example` templates are tracked.
  - Verify live AWS API Gateway (`https://oawu0wl0a1.execute-api.us-east-2.amazonaws.com/api/health` & `/api/docs-json`) returns `200 OK` with all required OWASP headers (`Strict-Transport-Security`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Content-Security-Policy`).
  - Run fresh `npm run test:cov` in `backend/` and `frontend/`, plus `npm test` in `infra/`, recording exact final Jest coverage numbers (`> 80%` across Statements, Branches, Functions, and Lines in both Backend and Frontend).
- **`M8.2` — Complete Spanish `README.md`:**
  - Written **strictly in Spanish** (zero mention of the external payment provider's company/brand name).
  - Required sections per `.agent/rules/requirements.md`:
    1. Resumen del proyecto y arquitectura (Frontend SPA: React + Vite + Redux Toolkit + Atomic Design + BEM + Storybook; Backend REST API: NestJS + Arquitectura Hexagonal + ROP + Prisma/PostgreSQL; Infraestructura AWS CDK).
    2. Flujo de compra resiliente de 5 pasos + diagrama de secuencia Mermaid (`ADR-028`).
    3. Diseño del modelo de datos con diagrama Entidad-Relación (Mermaid `erDiagram`) basado en `backend/prisma/schema.prisma` (`Product`, `Customer`, `Transaction`, `Delivery`).
    4. Documentación de API: URL pública de Swagger (`https://oawu0wl0a1.execute-api.us-east-2.amazonaws.com/api/docs`) y enlace a la colección de Postman (`docs/postman_collection.json`), más tabla resumida de endpoints.
    5. Seguridad y controles OWASP (tokenización directa desde el navegador, cero persistencia de PAN/CVC, firma SHA-256 de integridad, verificación de webhooks con `timingSafeEqual`, Helmet/HSTS/CSP, rate limiting, `ValidationPipe`).
    6. Resultados verificados de pruebas unitarias y cobertura Jest (`> 80%` en Backend y Frontend) + pruebas de infraestructura CDK + verificación E2E Sandbox.
    7. Despliegue en AWS (`us-east-2`): URL pública del Backend API Gateway/Lambda, Swagger UI, estado del Frontend S3 + CloudFront OAC (`CheckoutFrontendStack-prod`), e instrucciones completas de ejecución local (`./scripts/dev-local.sh`) y despliegue AWS (`./scripts/deploy-aws.sh`).
- Update milestone checklist in `docs/plan.md` marking `M8` complete.

### Out of Scope
- Live deployment of `CheckoutFrontendStack-prod` (blocked externally by AWS Support CloudFront account verification; will be executed as a follow-up update to `README.md` once AWS Support unlocks CloudFront).
- Application feature changes to `backend/`, `frontend/`, or `infra/`.

---

## 2. Detected Missing Definitions (For User Confirmation)

| # | Missing Definition | Why It Matters | Proposed Decision |
| :--- | :--- | :--- | :--- |
| **1** | **Frontend Live URL in `README.md` while CloudFront awaits AWS Support verification** | `CheckoutDatabaseStack-prod` and `CheckoutBackendStack-prod` (API + public Swagger) are live in AWS `us-east-2`, whereas `CheckoutFrontendStack-prod` (S3 + CloudFront) is pending AWS Support verification. | **Recommended:** Publish `README.md` now with the live AWS API Gateway + Swagger URLs and a clear status note for `CheckoutFrontendStack-prod` (synthesized & tested in CDK, ready to publish with `./scripts/deploy-aws.sh` upon AWS approval), then update the single Frontend URL line once approved. |

---

## 3. Verifiable Acceptance Criteria

1. Repo-wide & commit-history audit confirms **0** matches for the external payment provider's company/brand name and **0** secret leaks.
2. Live AWS API health + OWASP headers + Swagger `/api/docs-json` return `200 OK`.
3. Fresh Backend and Frontend Jest runs both exceed **80%** on Statements, Branches, Functions, and Lines, and those exact numbers appear in `README.md`.
4. `README.md` is written completely in Spanish and includes ER diagram, architecture summary, public Swagger URL, Postman collection link (`docs/postman_collection.json`), Jest coverage tables, AWS URLs, and setup instructions.
5. All 4 GitHub Actions CI jobs pass green on the `docs/readme-spanish` PR.

---

## 4. Ordered Mini-Tasks (Commits on `docs/readme-spanish`)

- [x] `M8.0` — `docs(sdd): add M8 security audit and Spanish README specification`
- [x] `M8.1` — `chore(security): run confidentiality, secret hygiene, and OWASP header audit`
- [x] `M8.2` — `docs(readme): write complete Spanish README with ER diagram, API docs, coverage, and live AWS URL`

