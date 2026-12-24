# ACL Next Tasks

1. Implement FastAPI OIDC/JWKS verification by porting the established ACL identity contract and tests from packages/api and docs/22-OIDC-JWKS-v1.1.md.
2. Add tenant membership, role/permission models, request-scoped principal context, and PostgreSQL RLS transaction setup. Never trust principal or tenant authority supplied by the browser.
3. Add protected editorial API endpoints: optimistic entry updates, workflow transitions, review decisions, source rights, attestations, and immutable audit events.
4. Connect the console to these endpoints: entry list/search, ACL-ENTRY editor, review queue, source/attestation management, and audit history.
5. Add super-admin endpoints and UI for tenant/user/role governance, security settings, and audit browsing, all protected by server-verified Super Admin permissions.
6. Expand public search to use the existing ACL Arabic normalization/search engine, with accessible filters, pagination, loading/empty/error states, and RTL/LTR support.
7. Add fresh disposable PostgreSQL migration-drift checks and PostgreSQL integration tests for JSON, indexes, transaction scoping, and RLS. Keep all DB tests isolated.
8. Add Playwright E2E, accessibility, responsive, keyboard, and RTL/LTR checks for the three Next.js apps.
9. Update deployment configuration for the new app topology only after local and CI checks pass; obtain explicit approval before any deployment or production changes.
