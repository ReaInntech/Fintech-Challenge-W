# Milestone Spec: M0 — Monorepo Foundation & Local Database

> **Status:** Completed — Ready for PR Review  
> **Branch:** `chore/monorepo-setup`  
> **Parent Plan:** `docs/plan.md`  
> **Technical Decisions:** `docs/decisions.md` (ADR-001 to ADR-004)  
> **Requirements Reference:** `.agent/rules/requirements.md`

---

## 1. Goal & Scope

Establish the clean monorepo baseline, secret hygiene rules, Node.js 22 runtime pinning, editor formatting consistency, technical decisions log, and local PostgreSQL 16 database container required before scaffolding Backend (`M1`), Frontend (`M4`), and AWS CDK Infrastructure (`M7`).

### In Scope
- Root `.gitignore` blocking all `.env*` secrets, private keys, build/coverage outputs, `node_modules`, and CDK staging artifacts while allowing `.env.example` templates.
- Technical Decisions Log (`docs/decisions.md`) and updated SDD spec-first rule (`.agent/rules/sdd.md`).
- Runtime and formatting baseline: `.nvmrc` (`22`) and `.editorconfig` (UTF-8, LF, 2 spaces, final newline).
- Local PostgreSQL 16 (`postgres:16-alpine`) container via `docker-compose.yml` bound to `127.0.0.1` with healthcheck and persistent volume, paired with root `.env.example`.

### Out of Scope
- Backend NestJS/Prisma code (`M1`).
- Frontend React/Vite/Storybook code (`M4`).
- AWS CDK infrastructure stacks (`M7`).
- Full CI/CD workflows.

---

## 2. Resolved Definitions

| # | Definition | Resolution | Decision Record |
| :--- | :--- | :--- | :--- |
| **1** | **Node.js Runtime Version** | Standardized on **Node.js 22 LTS** (`.nvmrc` = `22` and AWS Lambda `NODEJS_22_X`). | ADR-002 |
| **2** | **Package Manager & Monorepo Strategy** | `npm` with isolated `package.json` per directory (`backend/`, `frontend/`, `infra/`), no root hoisting. | ADR-001 |
| **3** | **Formatting Baseline** | Root `.editorconfig` enforcing UTF-8, LF, 2-space indentation, trimmed trailing whitespace, and final newline. | ADR-003 |
| **4** | **Local PostgreSQL Setup** | Single `postgres:16-alpine` container bound to `127.0.0.1:${POSTGRES_PORT:-5433}` (`checkout_db`); unit tests mock repositories. | ADR-004 |

---

## 3. Technical Contracts

### 3.1 Secret Hygiene (`.gitignore`)
- Ignores `.env`, `.env.*`, `**/.env`, `**/.env.*`, `*.pem`, `*.key`, `*.crt`, `*.p12`.
- Explicitly allows `.env.example` and `**/.env.example`.
- Ignores `node_modules/`, `dist/`, `build/`, `coverage/`, `storybook-static/`, `cdk.out/`, `.cdk.staging/`, `*.log`, `.DS_Store`.

### 3.2 Runtime & Formatting Baseline (`.nvmrc`, `.editorconfig`)
- `.nvmrc`: `22`
- `.editorconfig`: `root = true`, UTF-8, LF, `indent_style = space`, `indent_size = 2`, `trim_trailing_whitespace = true`, `insert_final_newline = true` (preserving Markdown double trailing spaces for intentional line breaks).

### 3.3 Local Database (`docker-compose.yml` + `.env.example`)
- Image: `postgres:16-alpine`
- Host binding: `127.0.0.1:${POSTGRES_PORT:-5433}:5432`
- Configurable local-only defaults: `checkout_user` / `checkout_dev_password` / `checkout_db`
- Healthcheck: `pg_isready` + named volume `postgres_data`

---

## 4. Verifiable Acceptance Criteria

1. `git check-ignore -v .env backend/.env frontend/.env.production` confirms all `.env*` files are ignored while `.env.example` and `backend/.env.example` are allowed.
2. `.nvmrc` specifies `22` and `docs/plan.md` matches Node.js 22.
3. `.editorconfig` exists at repo root with UTF-8 / LF / 2-space / final-newline rules.
4. `docs/decisions.md` documents the technical decisions and justifications (`ADR-001`–`ADR-010`).
5. `docker compose config` validates cleanly and `docker compose up -d` brings `checkout-postgres` to `healthy` status.
6. Zero external payment provider brand names or real credentials exist in any tracked file.
7. Branch `chore/monorepo-setup` has clean atomic commits and an open PR targeting `main`.

---

## 5. Mini-Tasks (Commits)

- [x] `M0.1` — `chore(repo): configure root .gitignore for monorepo and secrets hygiene` (`01687dd`)
- [x] `M0.2` — `docs(sdd): add technical decisions log and M0 milestone spec` (`ac8fd6a`)
- [x] `M0.3` — `chore(repo): add Node 22 .nvmrc and root .editorconfig` (`b21cc16`)
- [x] `M0.4` — `chore(infra): add local PostgreSQL docker-compose setup`
