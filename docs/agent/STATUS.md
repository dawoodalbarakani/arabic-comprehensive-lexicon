# ACL Agent Status

Updated: 2026-12-24

## Current iteration

- Branch: feat/platform-monorepo (local development branch; not pushed).
- Base: origin/main at 891417ef8e7395e67dd3708dab3d1102d765e5b1.
- Objective: establish the Next.js / shadcn/ui frontend monorepo and FastAPI / SQLAlchemy / Alembic backend without deleting the legacy application.

## Completed

- pnpm workspace and shared TypeScript configuration.
- Three Next.js App Router applications: public-web (3000), console (3001), super-admin (3002).
- Tailwind CSS 3 and shared shadcn/ui primitives in packages/ui, using Radix UI: button, badge, card, input, label, checkbox, dialog, tabs, table, separator, textarea.
- Shared semantic design tokens and Arabic-first RTL layouts; app routes set lang=ar and dir=rtl.
- Public website with working search and entry-detail pages connected to FastAPI via NEXT_PUBLIC_API_BASE_URL. Initial suggestions are explicitly sample content.
- Editorial console dashboard and route scaffolds for entries, review, sources, teams, analytics.
- Super-admin dashboard and route scaffolds for tenants, users, security, audit, settings.
- Incomplete write/admin actions are disabled and clearly identified; no false success or fake mutations.
- FastAPI app with portable SQLAlchemy 2 models for tenants, lexical entries, senses, sources, and editorial events.
- Alembic initial migration; local SQLite database migrated successfully and alembic check reports no model/migration drift.
- Public read-only API: /healthz, /v1/search, /v1/entries/{public_id}. Public routes filter published + public + tenant_id IS NULL; public_id is globally unique.
- API tests cover health, Arabic normalization, public search/detail, and exclusion of private, draft, and tenant-owned records.
- Docker Compose PostgreSQL 16 development service on host port 55433; API profile runs Alembic before Uvicorn.
- Root README, platform architecture, API README, CI workflow, and durable agent handoff files.

## Verification evidence

- pnpm install --frozen-lockfile: passed.
- Root pnpm typecheck: passed for shared UI and all three Next.js apps.
- Root pnpm lint: passed for all three Next.js apps.
- Next.js production builds: public-web, console, and super-admin all passed (final sequential build exit code 0).
- Runtime smoke: public website / returned HTTP 200; console /review returned HTTP 200; super-admin /security returned HTTP 200.
- FastAPI pytest: 9 passed.
- Ruff check and format check: passed.
- Alembic upgrade head and alembic check: passed against isolated local SQLite.
- PostgreSQL: Alembic upgrade succeeded on a disposable local PostgreSQL database; FastAPI health, search, and entry detail were smoke-tested successfully against the local PostgreSQL service. PostgreSQL model-drift check after the final index refinement remains to be repeated on a fresh disposable database.
- Existing Node search tests: 85 passed, 3 skipped (PostgreSQL integration tests require ACL_TEST_DATABASE_URL).
- Existing Node API tests: 17 passed.
- Docker Compose configuration validation: passed.
- No shared/production database was modified. No commit, push, PR, or deployment performed.

## Known gaps

- OIDC session integration and server-side RBAC are not connected to the new apps.
- Tenant membership and PostgreSQL RLS transaction context are not implemented in FastAPI.
- Console/admin section routes are navigation and design scaffolds, not working CRUD.
- Console and super-admin dashboards currently display clearly marked illustrative metrics.
- API does not yet provide editorial write, review, source management, import/export, or super-admin endpoints.
- Public search filters are currently a minimal initial query contract; full Arabic search profiles and filters must be connected to the existing ACL search engine.
- PostgreSQL migration and runtime smoke succeeded locally; fresh-database Alembic drift verification after the last schema refinement remains.
- Existing Vite/Carbon UI and Node packages remain as legacy apps; no migration/deletion has been performed.
- TestClient currently emits a Starlette/httpx deprecation warning; tests pass.


## 2026-12-24 — FastAPI OIDC/JWKS verification foundation

- Active branch: `feat/fastapi-oidc-jwks`, created from the clean `feat/platform-monorepo` head `70d1392`.
- Added `app/oidc.py`: HTTPS-only remote JWKS URL validation (loopback HTTP opt-in for tests), explicit asymmetric algorithm allowlist, PyJWT signature/issuer/audience/exp/nbf/sub validation, `azp` checks, immutable verified claims, and FastAPI Bearer dependency.
- Added environment-backed OIDC issuer/audience/JWKS and bounded cache/timeout/cooldown/clock settings. OIDC remains disabled until all three trusted settings are configured. FastAPI dependency tests cover missing, invalid, valid, and unconfigured credentials.
- Added `PyJWT[crypto]` runtime dependency and API setup/configuration documentation.
- Existing public API routes remain read-only and do not require authentication. No editorial writes, principal provisioning, membership, RBAC, RLS, database migration, or production configuration were enabled.
- Verification on Development device: API pytest `19 passed`; Ruff check passed; Ruff format check passed; Alembic check reported no new upgrade operations; root `pnpm typecheck` and `pnpm lint` passed for shared UI and all three Next.js apps; root `pnpm test` passed (packages/api: 17 passed; packages/search: 85 passed, 3 PostgreSQL integration tests skipped because `ACL_TEST_DATABASE_URL` was not configured). One existing Starlette/httpx deprecation warning remains.
- Not committed, pushed, merged, or deployed.


## 2026-12-24 — Tenant identity and RBAC foundation

- Added principal, tenant membership, tenant-local role definition, membership-role, and role-permission models plus Alembic revision `0002_identity_rbac`.
- Added `app.identity`: request context derives only from verified OIDC `iss` and `sub`; `X-Tenant-ID` is a selector, never proof of access. Active tenant, principal, and membership are checked in the database.
- Added trusted-context validation and tenant-scoped effective-permission resolution with a `require_permission` dependency factory. No principal is auto-provisioned and no client-supplied role/permission claims are trusted.
- Added isolated identity/RBAC tests for issuer-subject mapping, active/inactive membership, tenant isolation, forged claims, missing identity, and permission checks.
- Verification on Development device: API pytest `28 passed`; Ruff check and format passed; fresh disposable SQLite Alembic upgrade and `alembic check` passed with no model drift; root `pnpm typecheck`, `pnpm lint`, and `pnpm test` passed. Node search tests: 85 passed, 3 skipped because `ACL_TEST_DATABASE_URL` was not configured. Existing Starlette/httpx deprecation warning remains.
- Not committed, pushed, merged, or deployed. OIDC remains disabled until the real issuer, audience, and HTTPS JWKS endpoint are supplied through the approved configuration workflow. No editorial routes or PostgreSQL RLS were enabled.
