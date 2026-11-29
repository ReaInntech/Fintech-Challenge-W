# End-to-End Verification Report (`M7.5`)

> **Date:** 2026-11-29  
> **Target Environment:** Live AWS `us-east-2` (`CheckoutDatabaseStack-prod` RDS PostgreSQL 16 + `CheckoutBackendStack-prod` Lambda Node 22 / HTTP API Gateway v2 HTTPS) + Live External Payment Gateway (Sandbox API v1)  
> **Runner Script:** `scripts/verify-e2e-sandbox.mjs`

---

## 1. Automated Live Sandbox & AWS API Verification (`6/6 PASSED`)

Executed via:
```bash
node scripts/verify-e2e-sandbox.mjs --api-base https://oawu0wl0a1.execute-api.us-east-2.amazonaws.com/api --confirm-live
```

| # | Verification Scenario | Result | Live Evidence |
| :--- | :--- | :---: | :--- |
| **1** | `GET /api/health` + OWASP Security Headers | **PASS** | `HTTP/2 200`, `{"status":"ok","database":"up"}` over mandatory RDS TLS (`rds.force_ssl=1`). Verified `Strict-Transport-Security: max-age=31536000; includeSubDomains; preload`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, and `Content-Security-Policy`. |
| **2** | Public OpenAPI / Swagger Docs (`/api/docs` & `/api/docs-json`) | **PASS** | `HTTP/2 200` serving all **12** documented REST endpoints publicly at `https://oawu0wl0a1.execute-api.us-east-2.amazonaws.com/api/docs`. |
| **3** | Catalog & Live Merchant Acceptance Tokens (`GET /api/products`, `GET /api/transactions/config`) | **PASS** | Returned **5** seeded COP products, authoritative COP fees (`baseFee: 300000`, `deliveryFee: 1200000`), and live presigned `acceptanceToken` + `personalDataAuthToken` directly from the Sandbox Payment Gateway. |
| **4** | Real Sandbox **`APPROVED`** Flow + Atomic Stock Decrement + Delivery Creation | **PASS** | Direct `POST /tokens/cards` (`201 CREATED`, `VISA •••• 4242`) → `POST /api/transactions` (`201 PENDING`) → `POST /api/transactions/:id/pay` (`200 APPROVED`, ref `TXN-20261129-ECF49423`, gateway ID `15113-1795985781-59199`, delivery `DLV-20261129-C8EBA4DB` `ASSIGNED`). Product `TECH-KB-001` stock decremented atomically from **`5` → `4`**. |
| **5** | Real Sandbox **`DECLINED`** Flow + Stock Unchanged + Null Delivery | **PASS** | Direct `POST /tokens/cards` (Sandbox declined test card `4111...`) → `POST /api/transactions` (`201 PENDING`) → `POST /api/transactions/:id/pay` (`200 DECLINED`, ref `TXN-20261129-4147F11C`, gateway ID `15113-1795985789-71596`, `delivery: null`). Product `TECH-KB-001` stock remained **unchanged (`4`)**. |
| **6** | State-Transition & Duplicate Payment Idempotency Guard | **PASS** | Re-submitting `POST /api/transactions/:id/pay` on an already-settled `APPROVED` transaction returned **`409 Conflict`** with zero double stock decrement (`stock` remained `4`). |

---

## 2. Real-World Defect Discovered & Fixed During E2E

- **Single-Use Merchant `acceptanceToken` on Consecutive Checkouts:** Live Sandbox execution revealed that reusing a cached `acceptanceToken` across two consecutive transactions fails on the second payment. Updated `frontend/src/components/pages/StorefrontPage.tsx` to clear cached `checkoutConfig` inside `finally` after every payment execution so subsequent checkouts automatically fetch a fresh `acceptanceToken` from `GET /api/transactions/config`.

---

## 3. Frontend Resilience, Mobile `375×667` & Security Matrix

| Verification Area | Status | Notes |
| :--- | :---: | :--- |
| Step 2 Early Direct Card Tokenization (`ADR-028`) | **PASS** | Verified via unit/integration suite (`StorefrontPage.spec.tsx`, `12` suites, `59` tests, `98.90%` Stmts / `96.40%` Branches). Zero PAN/CVC ever stored in Redux, `localStorage`, or `sessionStorage`. |
| Refresh Resilience (F5) on Steps 2, 3, and 4 | **PASS** | Step 2 delivery drafts persist on blur (`localStorage`); Step 3 restores full Material Backdrop with **"Pay now"** enabled via tab-scoped `sessionStorage` opaque `cardToken` (15m TTL); Step 4 polls `GET /api/transactions/:id` with 6-attempt ceiling. |
| Mobile-First iPhone SE (2020) `375×667` & Storybook | **PASS** | Storybook 8 builds cleanly with `375×667` viewport preset covering all Atoms, Molecules, and Organisms without horizontal overflow. |
| CloudFront HTTPS Live Frontend Distribution (`CheckoutFrontendStack-prod`) | **Pending AWS Account Verification** | `FrontendStack` synthesized and verified via Jest CDK assertions (`4/4` passing); live creation blocked by AWS new-account verification gate (`Request ID: 487635b0-b0b6-4bae-ab3c-be71d1d6d5df`). Once approved by AWS Support, `./scripts/deploy-aws.sh` publishes the live `https://<dist>.cloudfront.net` URL and locks Backend CORS automatically. |
