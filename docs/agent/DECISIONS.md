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


## 2026-12-24 — Server-side OIDC/JWKS verifier

- The FastAPI service verifies access-token JWTs using PyJWT and a trusted remote JWKS URI; unverified JWT decode is never an authentication path.
- OIDC issuer, audience, and JWKS URI are server-side settings and must be configured together. JWKS uses HTTPS except explicit loopback-only test mode.
- Default algorithm allowlist is RS256; key-set caching, cooldown, timeout, and clock tolerance are bounded settings.
- Verified claims are immutable at the dependency boundary. `sub` is not itself an ACL principal, tenant membership, or permission.
- Public read endpoints remain anonymous; no editorial write route is enabled by this verifier alone.


## 2026-12-24 — FastAPI tenant identity and RBAC foundation

- External identity is mapped to the stable principal key `oidc:{iss}:{sub}`; the principal is not automatically created during authentication.
- A requested tenant identifier is only a selector. The database must confirm active tenant, principal, and membership before a trusted request context is issued.
- Role definitions, membership-role assignments, and permissions are tenant-scoped and constrained by composite foreign keys; permission resolution checks tenant IDs across every join.
- No editorial route is protected or enabled by this foundation alone. PostgreSQL RLS and production IdP configuration remain separate follow-up work.
