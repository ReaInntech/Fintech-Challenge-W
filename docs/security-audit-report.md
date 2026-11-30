# Final Security, Confidentiality & Coverage Audit Report (`M8.1`)

> **Date:** 2026-11-29  
> **Branch:** `docs/readme-spanish`  
> **Requirements Baseline:** `.agent/rules/requirements.md`

---

## 1. Confidentiality & Secret Hygiene Audit

| Check | Command / Scope | Result |
| :--- | :--- | :---: |
| External payment provider brand name in tracked files | `git grep -in` across entire tracked repository | **PASS (0 matches)** |
| External payment provider brand name in Git commit history | `git log --all --grep=... -i` across all commits | **PASS (0 matches)** |
| Tracked `.env` secret files | `git ls-files` check excluding `.env.example` templates | **PASS (0 real `.env` files tracked)** |
| Hardcoded API keys, private keys, integrity/events secrets | Regex scan for sandbox/production gateway key prefixes, AWS access keys, and PEM private keys | **PASS (0 leaks)** |
| Sensitive card data (PAN / CVC) storage check | Verified in Frontend `StorefrontPage.spec.tsx` and Backend DTOs/entities | **PASS (zero PAN/CVC in Redux, `localStorage`, `sessionStorage`, Backend logs, or PostgreSQL)** |

---

## 2. Live AWS API Gateway & OWASP Security Headers Audit (`us-east-2`)

Target verified live: `https://oawu0wl0a1.execute-api.us-east-2.amazonaws.com/api`

| Check | Expected | Observed Live | Result |
| :--- | :--- | :--- | :---: |
| `GET /api/health` | `HTTP/2 200`, `database: "up"` over mandatory RDS TLS (`rds.force_ssl=1`) | `HTTP/2 200`, `{"status":"ok","database":"up"}` | **PASS** |
| `GET /api/docs-json` | `HTTP/2 200`, OpenAPI 3.0 spec publicly reachable | `HTTP/2 200` (12 endpoints documented) | **PASS** |
| `Strict-Transport-Security` | `max-age=31536000; includeSubDomains; preload` | `max-age=31536000; includeSubDomains; preload` | **PASS** |
| `Content-Security-Policy` | Restrictive default-src / frame-ancestors policy | `default-src 'none'; ... frame-ancestors 'none'; ...` | **PASS** |
| `X-Frame-Options` | `DENY` | `DENY` | **PASS** |
| `X-Content-Type-Options` | `nosniff` | `nosniff` | **PASS** |
| `Referrer-Policy` | `no-referrer` | `no-referrer` | **PASS** |
| `Cross-Origin-Opener-Policy` / `Cross-Origin-Resource-Policy` | `same-origin` | `same-origin` | **PASS** |
| Input validation & rate limiting | NestJS `ValidationPipe` (`whitelist`, `forbidNonWhitelisted`) + `@nestjs/throttler` | Active in `create-http-app.ts` & verified in controller specs | **PASS** |
| Webhook & transaction integrity | SHA-256 integrity signature + `crypto.timingSafeEqual` webhook checksum | Verified in `payment-gateway-http.adapter.spec.ts` & `handle-payment-webhook.use-case.spec.ts` | **PASS** |

---

## 3. Automated Jest Unit & CDK Verification Coverage (`> 80%` Mandatory Threshold)

| Workspace | Suites | Tests | Statements | Branches | Functions | Lines | Status |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Backend (`backend/`)** | 17 passed | 77 passed | **96.24%** | **82.89%** | **98.86%** | **96.12%** | **PASS (>80%)** |
| **Frontend (`frontend/`)** | 12 passed | 60 passed | **98.38%** | **95.38%** | **100.00%** | **98.35%** | **PASS (>80%)** |
| **Infrastructure (`infra/`)** | 1 passed | 4 passed | N/A (CDK Assertions) | N/A | N/A | N/A | **PASS** |
| **Total** | **30 passed** | **141 passed** | — | — | — | — | **ALL PASS** |

---

## 4. End-to-End Live Sandbox & Deployment Summary

- **AWS RDS PostgreSQL 16 (`CheckoutDatabaseStack-prod`):** Live in `us-east-2`, encrypted storage, mandatory TLS (`rds.force_ssl=1`), credentials managed in AWS Secrets Manager, schema migrated and seeded with 5 COP products.
- **AWS Lambda + HTTP API Gateway (`CheckoutBackendStack-prod`):** Live in `us-east-2` (`https://oawu0wl0a1.execute-api.us-east-2.amazonaws.com/api`). Verified `6/6` automated live Sandbox E2E checks (`APPROVED` + atomic stock decrement + `Delivery` creation, `DECLINED` + unchanged stock, `409 Conflict` duplicate guard, Swagger, OWASP headers). See `docs/e2e-verification-report.md`.
- **AWS S3 + CloudFront OAC (`CheckoutFrontendStack-prod`):** Live at `https://d2a1x887n4luf9.cloudfront.net` (`HTTP/2 200`, S3 SSE-S3 `AES256`, SPA fallback `200`, full CloudFront OWASP Response Headers Policy including `Strict-Transport-Security`, `Content-Security-Policy`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, and Backend `CORS_ALLOWED_ORIGINS` locked to the exact CloudFront origin).

