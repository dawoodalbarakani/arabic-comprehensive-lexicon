# ACL Architecture Decisions

## 2026-12-24 — Incremental monorepo migration

- Keep the existing Vite editorial app and Node API/search packages intact during the migration.
- Add three distinct Next.js App Router applications: public website, editorial console, super administration.
- Use pnpm workspaces and a shared @acl/ui package.
- New frontend components follow shadcn/ui composition with Radix UI primitives and Tailwind tokens; no competing component framework.
- Arabic RTL is the default. Mixed-direction technical identifiers must be isolated with LTR direction.
- FastAPI is the target backend, using SQLAlchemy 2 and Alembic.
- SQLite is permitted for isolated local development and tests; PostgreSQL is the deployment target.
- Public endpoints are read-only and filter strictly to published/public entries.
- Editorial writes and administrative operations remain unavailable until OIDC, RBAC, tenant checks, and RLS transaction context are implemented and tested.

## 2026-12-24 — Public data boundary

- Public API search and entry detail must require status=published, visibility=public, and tenant_id IS NULL.
- Public identifiers are globally unique to avoid ambiguous public entry resolution.
- No write or administrative API endpoint is exposed before server-verified OIDC identity, tenant membership, and RBAC are implemented.
