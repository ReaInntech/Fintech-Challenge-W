# Milestone Spec: M7 — AWS CDK Infrastructure & Live Deployment

> **Status:** Completed — Ready for PR Review (Live AWS deploy pending local AWS CLI setup)  
> **Branch:** `feat/aws-cdk-infra`  
> **Parent Plan:** `docs/plan.md`  
> **Technical Decisions:** `docs/decisions.md` (`ADR-027`)  
> **Requirements Reference:** `.agent/rules/requirements.md`

---

## 1. Goal & Scope

Implement Infrastructure as Code (IaC) under `infra/` using **AWS CDK v2 (TypeScript)** to provision a low-cost, OWASP-hardened AWS production environment for the full-stack checkout application, verify it via ESLint, TypeScript build, CDK unit tests (`aws-cdk-lib/assertions`), and `cdk synth` (passing GitHub Actions `infra-ci`), and provide turnkey deployment scripts for live AWS rollout.

### Architecture Overview (3 Cohesive Stacks)
1. **`DatabaseStack`** (`infra/lib/database-stack.ts`):
   - **Amazon RDS PostgreSQL 16** (`db.t4g.micro` Free Tier eligible, 20 GB `gp3` encrypted storage, single-AZ, automated backup retention).
   - Custom RDS `ParameterGroup` enforcing **`rds.force_ssl = 1`** (mandatory TLS connections).
   - Auto-generated strong database credentials managed by **AWS Secrets Manager**.
   - Publicly accessible in default/minimal public VPC subnets with Security Group allowing inbound TCP `5432` (paired with enforced TLS + Secrets Manager password) so Lambda runs **outside VPC** with **$0 NAT Gateway** cost and direct HTTPS outbound to the external Payment Gateway (`ADR-008`).
   - Outputs: `DbEndpoint`, `DbPort`, `DbName`, `DbSecretArn`.
2. **`BackendStack`** (`infra/lib/backend-stack.ts`):
   - **AWS Lambda** (`Node.js 22.x`, `arm64` or `x86_64` matching Prisma Linux binary `rhel-openssl-3.0.x`, 512 MB RAM, 29s timeout) running the NestJS HTTP adapter (`dist/lambda.handler` via `@codegenie/serverless-express`).
   - **Amazon API Gateway HTTP API (v2)** over HTTPS with `$default` proxy integration to Lambda.
   - Injects non-sensitive config + CloudFormation dynamic Secrets Manager reference for DB credentials (`sslmode=require`) and deploy-time Payment Gateway environment variables (never hardcoded or committed).
   - Outputs: `ApiBaseUrl` (`https://<api-id>.execute-api.<region>.amazonaws.com/api`), `SwaggerDocsUrl` (`.../api/docs`).
3. **`FrontendStack`** (`infra/lib/frontend-stack.ts`):
   - Private **Amazon S3** bucket (`BlockPublicAccess.BLOCK_ALL`, `S3_MANAGED` encryption, `enforceSSL: true`).
   - **Amazon CloudFront** Distribution with **Origin Access Control (OAC)**, `REDIRECT_TO_HTTPS`, SPA fallback error responses (`403` & `404` → `/index.html` with HTTP `200`), and **OWASP `ResponseHeadersPolicy`**:
     - `Strict-Transport-Security` (`max-age=31536000; includeSubDomains`)
     - `X-Content-Type-Options: nosniff`
     - `X-Frame-Options: DENY`
     - `Referrer-Policy: no-referrer`
     - Explicit `Content-Security-Policy` including `connect-src 'self' <ApiOrigin> <PaymentGatewayOrigin>` so direct Frontend card tokenization and Backend API calls both work under strict CSP.
   - Outputs: `FrontendBucketName`, `CloudFrontDistributionId`, `FrontendUrl` (`https://<dist>.cloudfront.net`).

### In Scope
- **`M7.1` — CDK Project Scaffold (`infra/`):** `package.json` (`aws-cdk-lib`, `constructs`, `aws-cdk`, strict TypeScript, ESLint/Prettier matching monorepo standards, Jest CDK assertions), `cdk.json`, `infra/.env.example`, `infra/bin/app.ts`, `infra/lib/config.ts`.
- **`M7.2` — `DatabaseStack`:** Free Tier RDS PostgreSQL 16 + `rds.force_ssl = 1` + Secrets Manager credentials.
- **`M7.3` — `BackendStack`:** Node 22 Lambda (outside VPC) + HTTP API Gateway v2 + `scripts/prepare-lambda-bundle.sh` (builds `backend/`, installs prod deps, generates Prisma Linux engine `rhel-openssl-3.0.x`).
- **`M7.4` — `FrontendStack`:** Private S3 + CloudFront OAC + SPA fallback + OWASP `ResponseHeadersPolicy` with Gateway-aware CSP.
- **`M7.5` — CDK Assertion Tests, Deployment Scripts & `cdk synth` Verification:**
  - Jest unit tests (`infra/test/stacks.spec.ts`) verifying RDS `rds.force_ssl = 1`, Lambda `nodejs22.x` outside VPC, S3 `BlockPublicAccess`, CloudFront HTTPS + OWASP CSP headers, and zero hardcoded secrets in synthesized templates.
  - `scripts/deploy-aws.sh`: end-to-end deployment orchestrator (builds Lambda bundle → deploys stacks → runs Prisma `migrate deploy` & `seed` against RDS → builds Frontend with live `VITE_API_BASE_URL` → uploads to S3 + invalidates CloudFront → updates Backend `CORS_ALLOWED_ORIGINS` to exact CloudFront URL).
  - Verify `npm run lint`, `npm run format:check`, `npm run build`, `npm test`, and `npx cdk synth` pass cleanly locally and in GitHub Actions `infra-ci`.

### Out of Scope
- Custom Route53 domain / ACM certificate (using default AWS HTTPS domains `*.cloudfront.net` and `*.execute-api.*.amazonaws.com`).
- Live AWS account deployment if AWS CLI/credentials are not yet configured locally (the IaC + deploy scripts will be 100% ready to run as soon as AWS CLI + credentials are available).
- End-to-End Sandbox & live CloudFront verification (`M7.5` dedicated milestone after live deploy).

---

## 2. Detected Missing Definitions (Resolved)

| # | Missing Definition | Why It Matters | Confirmed Decision |
| :--- | :--- | :--- | :--- |
| **1** | **Target AWS Region & Deployment Timing** | `aws` CLI is not currently installed/configured locally. CDK needs a default region for `cdk synth` and credentials for `cdk deploy`. | **Confirmed (`ADR-027`):** Default region `us-east-1` (overridable via `CDK_DEFAULT_REGION` / `AWS_REGION`). Complete and verify `infra/`, Jest CDK assertions, `cdk synth`, and `scripts/deploy-aws.sh` in M7; execute live AWS deploy once AWS CLI credentials are configured. |
| **2** | **Lambda CPU Architecture (`x86_64` vs `arm64`)** | Prisma `binaryTargets` specifies `rhel-openssl-3.0.x` (`x86_64`). | **Confirmed (`ADR-027`):** Pin Lambda architecture to `Architecture.X86_64` to match `rhel-openssl-3.0.x` cleanly. |
| **3** | **CORS Origin Ordering Between `BackendStack` and `FrontendStack`** | `FrontendStack` needs API origin for CSP `connect-src`; `BackendStack` needs CloudFront origin for `CORS_ALLOWED_ORIGINS`. | **Confirmed (`ADR-027`):** `FrontendStack` depends on `BackendStack`; `scripts/deploy-aws.sh` updates `CORS_ALLOWED_ORIGINS` to the exact `https://<dist>.cloudfront.net` domain on the second pass. |
| **4** | **PR #9 (`M6`) Merge Order** | PR #9 (`test/frontend-unit-tests`) touches only `frontend/` and `docs/specs/m6-*.md`, zero overlap with `infra/`. | **Confirmed:** Branch `feat/aws-cdk-infra` cleanly from synced `main` (zero file conflicts with PR #9). |

---

## 3. Verifiable Acceptance Criteria

1. `cd infra && npm run lint && npm run format:check && npm run build && npm test && npx cdk synth` all pass with 0 errors.
2. CDK assertion tests (`aws-cdk-lib/assertions`) verify:
   - RDS PostgreSQL 16 Free Tier instance (`db.t4g.micro`), storage encrypted, `rds.force_ssl = 1`.
   - Lambda Node.js 22.x (`x86_64`) outside VPC (`VpcConfig` absent) + HTTP API Gateway v2.
   - S3 `BlockPublicAccess` enabled, CloudFront `redirect-to-https`, SPA `403`/`404` → `/index.html`, and OWASP `ResponseHeadersPolicy` with HSTS + CSP `connect-src`.
3. Zero external payment provider brand names or raw secrets in `infra/` or synthesized CloudFormation templates.
4. GitHub Actions CI (`4/4` jobs including the newly activated `CI/Infrastructure (AWS CDK)`) passes green on the M7 PR.

---

## 4. Mini-Tasks (Commits on `feat/aws-cdk-infra`)

- [x] `M7.0` — `docs(sdd): finalize M7 AWS CDK infrastructure spec and ADRs`
- [x] `M7.1` — `chore(infra): initialize AWS CDK TypeScript project, ESLint/Prettier, and environment config`
- [x] `M7.2` — `feat(infra): add DatabaseStack with Free Tier RDS PostgreSQL and enforced TLS`
- [x] `M7.3` — `feat(infra): add BackendStack with NestJS Lambda (x86_64) and HTTPS HTTP API Gateway`
- [x] `M7.4` — `feat(infra): add FrontendStack with private S3 bucket, CloudFront OAC, and OWASP security headers`
- [x] `M7.5` — `test(infra): add CDK assertion tests, Lambda/AWS deployment scripts, and verify cdk synth`

