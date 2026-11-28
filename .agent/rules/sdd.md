---
trigger: always_on
---

# Methodology: Lightweight SDD (Spec-Driven Development)

This project follows a lightweight **Spec-Driven Development (SDD)** workflow to build the application in an orderly, traceable, and pragmatic way.

## Sources of Truth

1. **General Requirements (always in context):** `.agent/rules/requirements.md`
2. **Implementation Plan:** `docs/plan.md`
3. **Milestone / Feature Specifications:** `docs/specs/<milestone-or-feature>.md`
4. **Technical Decisions Log (ADRs):** `docs/decisions.md`

## Workflow

1. **Context & Requirements:** Every change must align with `.agent/rules/requirements.md`. If a requirement changes or is clarified, update this file first.
2. **Specify & Detect Gaps Before Coding:** Before writing code for any milestone (`M0`–`M8`) or major feature, create `docs/specs/<milestone>.md`, detect any missing or ambiguous definitions, confirm decisions with the user, and record architectural rationale in `docs/decisions.md`. Each spec covers:
   - Goal and scope (in-scope vs. out-of-scope).
   - Detected missing definitions & resolved decisions.
   - Technical contracts (models, endpoints, UI states, configs).
   - Verifiable acceptance criteria.
   - Ordered mini-tasks mapped 1:1 to atomic commits.
3. **Implement Incrementally:** Execute the approved milestone spec commit-by-commit on its dedicated branch (`feat/*`, `chore/*`, `test/*`, `docs/*`), keeping commits small, compiling, and meaningful.
4. **Verify & Review:** Confirm every acceptance criterion (Jest tests, >80% coverage, lint, build, security checks) before opening the PR for review and merging to `main`.

## Agent Rules

- Always consult `.agent/rules/requirements.md`, `docs/plan.md`, and `docs/decisions.md` before proposing architecture or writing code.
- Always draft the milestone spec (`docs/specs/`) and flag missing definitions for user confirmation BEFORE implementing a milestone.
- Never invent out-of-scope requirements without validating with the user first.
- Enforce the repository language policy: **English** for all code, specs, plans, ADRs, tests, and commits; **Spanish** only for `README.md`.
- Strictly enforce the confidentiality rule: **never** write the payment provider's company name or raw credentials/API keys anywhere in tracked repository files.
- Keep documentation concise, accurate, and synchronized with the actual implementation.
