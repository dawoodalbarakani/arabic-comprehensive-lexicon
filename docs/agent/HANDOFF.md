# ACL Agent Handoff

Resume on the Development device Development, repository /root/work/arabic-comprehensive-lexicon, branch feat/fastapi-oidc-jwks (based on feat/platform-monorepo at 70d1392).

1. Read this file, STATUS.md, and NEXT.md.
2. Inspect git status; preserve all existing untracked generated artifacts.
3. Review the OIDC verifier and tenant identity/RBAC foundation; preserve the fail-closed behavior and tenant-scoped joins.
4. Run API tests, Ruff, Alembic upgrade/check on disposable SQLite, existing Node tests, and all three frontend typechecks/lint.
5. Keep OIDC disabled in deployment and do not expose protected routes until the real IdP issuer, audience, and HTTPS JWKS endpoint are configured through the approved secret/configuration process.
6. Implement PostgreSQL transaction-local tenant/principal context and RLS next, using disposable PostgreSQL tests only.
7. Do not commit, push, merge, deploy, run migrations on shared databases, or change production infrastructure without explicit authorization for that iteration.
8. Continue from NEXT.md, keeping the old Vite app and Node packages until migration parity is proven.
