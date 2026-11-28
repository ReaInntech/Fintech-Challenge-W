---
trigger: always_on
---

# Methodology: Lightweight SDD (Spec-Driven Development)

This project follows a lightweight **Spec-Driven Development (SDD)** workflow to build the application in an orderly, traceable, and pragmatic way.

## Sources of Truth

1. **General Requirements (always in context):** `.agent/rules/requirements.md`
2. **Implementation Plan:** `docs/plan.md`
3. **Feature Specifications (when applicable):** `docs/specs/<feature>.md`

## Workflow

1. **Context & Requirements:** Every change must align with `.agent/rules/requirements.md`. If a requirement changes or is clarified, update this file first.
2. **Specify Before Coding:** Before writing code for a new feature or major change, define or update `docs/plan.md` (or a concise spec in `docs/specs/`) covering:
   - Goal and scope (in-scope vs. out-of-scope).
   - Technical decisions, architecture, and key contracts (models, endpoints, UI states).
   - Verifiable acceptance criteria.
   - Ordered, concrete implementation tasks.
3. **Implement Incrementally:** Execute the plan step by step using small, coherent commits/branches aligned with the approved specification.
4. **Verify:** Confirm every deliverable meets its acceptance criteria (Jest tests, >80% coverage, lint, build, security checks, or manual verification) before marking tasks done.

## Agent Rules

- Always consult `.agent/rules/requirements.md` and `docs/plan.md` before proposing architecture or writing code.
- Never invent out-of-scope requirements without validating with the user first.
- Enforce the repository language policy: **English** for all code, specs, plans, tests, and commits; **Spanish** only for `README.md`.
- Strictly enforce the confidentiality rule: **never** write the payment provider's company name or raw credentials/API keys anywhere in tracked repository files.
- Keep documentation concise, accurate, and synchronized with the actual implementation.
