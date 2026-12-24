# ACL Platform Architecture

## Applications

- apps/public-web: public dictionary experience (Next.js App Router).
- apps/console: authenticated editorial workspace (Next.js App Router).
- apps/super-admin: platform governance and super-administration (Next.js App Router).
- apps/api: FastAPI service, SQLAlchemy 2 data layer, Alembic migrations.
- apps/editorial-web: legacy Vite workspace retained during the migration.
- packages/ui: shared shadcn/ui-style primitives and semantic design tokens.
- packages/search: existing Arabic search engine and PostgreSQL adapter.
- packages/api: existing Node.js API/OIDC integration retained during migration.

## Frontend conventions

New frontend applications use Next.js, Tailwind CSS, and the shared @acl/ui package. UI primitives are shadcn/ui patterns built on Radix UI; do not introduce Carbon, MUI, Ant Design, or another component framework into the new applications. Arabic is the default language and direction (lang=ar, dir=rtl). Use logical CSS properties and preserve mixed-direction identifiers with dir=ltr.

The shared design tokens define a warm paper background, deep teal primary color, restrained amber accent, semantic foreground/surface/border states, and a consistent radius scale. Use the shared primitives and tokens rather than raw per-page color values.

## Backend conventions

FastAPI is the target HTTP backend. SQLAlchemy 2 models are portable across SQLite and PostgreSQL. SQLite is for isolated local development and tests only; PostgreSQL is the deployment target. Schema changes must be represented by Alembic revisions. Never apply migrations to shared or production databases without an approved change plan.

The first public API slice is read-only and returns only entries with status=published and visibility=public. Tenant-owned records are not exposed through public routes. Editorial writes, identity, tenant membership checks, PostgreSQL RLS context, and super-admin operations must be implemented behind verified server-side identity and authorization before exposing write endpoints.

## Local development

See the root README for commands. The Compose PostgreSQL service uses development-only credentials and a local named volume; do not reuse these credentials outside local development.
