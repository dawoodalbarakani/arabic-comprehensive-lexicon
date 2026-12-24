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
