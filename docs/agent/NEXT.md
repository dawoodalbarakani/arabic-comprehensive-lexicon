# ACL Next Tasks

1. Add PostgreSQL transaction-local tenant/principal context and row-level security policies for tenant-owned records. Validate policies and connection-pool reset behavior using disposable PostgreSQL integration tests only.
2. Configure the real OIDC issuer, audience, and HTTPS JWKS endpoint through the approved deployment secret/configuration workflow. Do not commit provider secrets. Keep protected routes disabled until this is verified.
3. Add protected editorial API endpoints using the trusted request context and tenant-scoped RBAC: optimistic entry updates, workflow transitions, review decisions, source rights, attestations, and immutable audit events.
4. Connect the console to those endpoints: entry list/search, ACL-ENTRY editor, review queue, source/attestation management, and audit history.
5. Add super-admin endpoints and UI for tenant/user/role governance, security settings, and audit browsing, guarded by server-verified Super Admin permissions.
6. Expand public search to use the existing ACL Arabic normalization/search engine, with accessible filters, pagination, loading/empty/error states, and RTL/LTR support.
7. Add fresh disposable PostgreSQL migration-drift checks and integration tests for JSON, indexes, transaction scoping, and RLS. Keep all DB tests isolated.
8. Add Playwright E2E, accessibility, responsive, keyboard, and RTL/LTR checks for the three Next.js apps.
9. Update deployment configuration for the new app topology only after local and CI checks pass; obtain explicit approval before any deployment or production changes.
