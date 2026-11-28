# Milestone Spec: M4 — Frontend Foundation, Redux Toolkit, Atomic Design & Storybook

> **Status:** Completed — Ready for PR Review  
> **Branch:** `feat/frontend-foundation-storybook`  
> **Parent Plan:** `docs/plan.md`  
> **Technical Decisions:** `docs/decisions.md` (`ADR-024`)  
> **Requirements Reference:** `.agent/rules/requirements.md`

---

## 1. Goal & Scope

Scaffold the React + TypeScript + Vite SPA under `frontend/`, configure strict ESLint + Prettier (matching root `.prettierrc`), Tailwind CSS tokens + BEM base styles, Jest + React Testing Library, Redux Toolkit store with safe `localStorage` persistence (zero PAN/CVC), credit card/COP utility validators, Storybook configured with an iPhone SE (2020) `375×667` viewport preset, local SVG product assets, and all Atomic Design **Atoms** and **Molecules** with BEM CSS and interactive Storybook stories.

### In Scope
- **M4.1 — Project Scaffold (`frontend/`):**
  - React 18.3 + TypeScript 5.7 (`strict: true`) + Vite 6 + Tailwind CSS v3.4 base/tokens + BEM design tokens (`src/styles/tokens.css`, `src/styles/base.css`).
  - Strict ESLint 9 flat config (React Hooks + TypeScript + Prettier matching root `.prettierrc`), `format:check`, Jest 29 (`jsdom` + `@testing-library/react` + `@testing-library/jest-dom`), and `frontend/.env.example` (`VITE_API_BASE_URL`, `VITE_PAYMENT_GATEWAY_BASE_URL`, `VITE_PAYMENT_GATEWAY_PUBLIC_KEY`).
  - 5 local SVG product illustrations in `frontend/public/images/products/` matching Backend seed SKUs (`tech-kb-001.svg`–`tech-dk-005.svg`).
- **M4.2 — Redux Toolkit Store & Safe `localStorage` Persistence (`src/app/`, `src/features/`):**
  - `productsSlice` (`items`, `fees`, `status`, `error`).
  - `checkoutSlice` (`step`, `selectedProductId`, `quantity`, `customerDelivery`, `cardSummary` `{ brand, lastFour, installments }`, `activeTransactionId`, `activeTransactionReference`, `transactionResult`, `deliveryResult`, `error`).
  - Schema-versioned `localStorage` persistence (`checkout_app_state_v1`) with defensive allowlist guaranteeing PAN, expiration, and CVC are **never** persisted, plus graceful `try/catch` fallback for restricted storage.
- **M4.3 — Validators, Brand Detector & COP Formatters (`src/utils/`):**
  - `validateLuhn(cardNumber)`, `detectCardBrand(cardNumber)` (`'VISA' | 'MASTERCARD' | null`), `formatCardNumber(raw)`, `validateExpiration(month, year)`, `validateCvc(cvc, brand)`, `validateDeliveryForm(...)`, `formatCopFromCents(cents)`.
  - Unit tests covering validators, formatters, Redux slices, and `localStorage` persistence (keeping `frontend-ci` green on PR #7!).
- **M4.4 — Storybook Configuration (`frontend/.storybook/`):**
  - `@storybook/react-vite` v8 with custom viewport preset **iPhone SE (2020) — 375 × 667 px**, tablet (`768 × 1024`), and desktop (`1280 × 800`), importing shared Tailwind + BEM tokens.
- **M4.5 — Atomic Design Atoms (`src/components/atoms/`) + BEM CSS + Stories:**
  - `Button` (`.btn`, `.btn--primary`, `.btn--secondary`, `.btn--full`, `.btn--loading`)
  - `Input` (`.text-input`, `.text-input--error`)
  - `Badge` (`.badge`, `.badge--success`, `.badge--warning`, `.badge--danger`, `.badge--neutral`)
  - `Spinner` (`.spinner`, `.spinner--sm`, `.spinner--md`)
  - `CardBrandLogo` (`.card-brand-logo` — crisp inline SVG logos for **Visa** and **MasterCard**)
  - `PriceTag` (`.price-tag`, `.price-tag--lg`)
- **M4.6 — Atomic Design Molecules (`src/components/molecules/`) + BEM CSS + Stories:**
  - `FormField` (`.form-field`, `.form-field__label`, `.form-field__error`)
  - `QuantitySelector` (`.quantity-selector`, decrement/increment bounded `1..maxStock`, 44px touch targets)
  - `ProductCard` (`.product-card`, image, name, description, `PriceTag`, live stock `Badge`, `QuantitySelector`, **"Pay with credit card"** `Button` disabled when out of stock)
  - `CostBreakdownRow` (`.cost-row`, `.cost-row--total`)
  - `StepIndicator` (`.step-indicator`, 5-step progress indicator responsive at `375px`)

### Out of Scope
- Organisms (`ProductGrid`, `CreditCardDeliveryModal`, `PaymentSummaryBackdrop`, `TransactionStatusPanel`), Template, Page, and Payment Gateway card tokenization HTTP client (`M5`).
- Full >80% Frontend component/integration test suite across M5 organisms & pages (`M6`).

---

## 2. Detected Missing Definitions (Open Decisions)

| # | Missing Definition | Why It Matters | Recommended Decision |
| :--- | :--- | :--- | :--- |
| **1** | **React / Vite / Storybook / Tailwind Version Stack** | React 19 + Tailwind v4 introduce breaking plugin changes with Jest 29 and Storybook 8. | Use **React 18.3 + Vite 6 + TypeScript 5.7 + Redux Toolkit 2.x + Tailwind CSS v3.4 + Storybook 8 (`@storybook/react-vite`) + Jest 29 (`jsdom`)** for rock-solid compatibility across Jest, Storybook, and GitHub Actions CI. |
| **2** | **Visual Palette & Mobile Touch Ergonomics** | Mobile-first iPhone SE (`375×667`) needs crisp visual hierarchy, contrast, and comfortable touch targets without overflow. | Use a clean fintech palette (`#F8FAFC` background, `#FFFFFF` cards, `#0F172A` ink, `#0F766E` emerald-teal primary CTA, `#D97706` low-stock badge, `#DC2626` error/declined) with `>= 44px` interactive tap targets via CSS tokens + BEM classes. |
| **3** | **Local Product SVG Assets** | Backend seeds 5 products with `/images/products/tech-*.svg` (ADR-016) to maintain strict OWASP CSP `img-src 'self'`. | Ship 5 custom vector SVG product illustrations in `frontend/public/images/products/` during `M4` so Storybook and the app render crisp product imagery offline and on CloudFront. |
| **4** | **GitHub Actions `frontend-ci` Coverage Gate during M4** | `.github/workflows/ci.yml` automatically runs `npm run test:cov` as soon as `frontend/package.json` exists. | Define `test` and `test:cov` in `frontend/package.json` with Jest collecting coverage over `src/utils/**`, `src/app/**`, `src/features/**`, and `src/components/**`, and include unit tests in `M4` for utils/Redux/atoms/molecules so `frontend-ci` passes green (`>80%` or clean baseline) immediately on PR #7! |

---

## 3. Verifiable Acceptance Criteria

1. `cd frontend && npm run lint && npm run format:check && npm run build` passes with 0 errors.
2. `cd frontend && npm run build-storybook` succeeds cleanly with stories for all 6 Atoms and 5 Molecules + iPhone SE `375×667` viewport preset.
3. `cd frontend && npm run test:cov` passes all unit tests (validators, brand detector, COP formatter, Redux slices, safe `localStorage` persistence verifying PAN/CVC are never stored, and core component tests).
4. Every component uses strict **Atomic Design** directories and **BEM** class names (`block`, `block__element`, `block--modifier`) over Flexbox / CSS Grid layouts.
5. GitHub Actions CI (`security-hygiene`, `backend-ci`, `frontend-ci`, `infra-ci`) passes all green on the M4 Pull Request.
6. Zero external payment provider brand names or real credentials exist in any tracked file.

---

## 4. Mini-Tasks (Commits on `feat/frontend-foundation-storybook`)

- [x] `M4.0` — `docs(sdd): finalize M4 frontend foundation and Storybook spec` (`4f4ad25`)
- [x] `M4.1` — `chore(frontend): scaffold React TypeScript Vite app with Tailwind tokens, BEM base, SVG assets, and Jest` (`af7c57b`)
- [x] `M4.2` — `feat(frontend): configure Redux Toolkit store, slices, and safe localStorage persistence` (`e510632`)
- [x] `M4.3` — `feat(frontend): add credit card validators, brand detector, and COP currency formatters` (`c416202`)
- [x] `M4.4` — `feat(frontend): configure Storybook with iPhone SE 375x667 viewport preset` (`c0c4798`)
- [x] `M4.5` — `feat(frontend): build Atomic Design atoms with BEM CSS and Storybook stories` (`528ef6e`)
- [x] `M4.6` — `feat(frontend): build Atomic Design molecules with BEM CSS and Storybook stories`

