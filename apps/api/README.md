# ACL FastAPI

FastAPI is the target API for the new ACL applications. SQLAlchemy 2 models and Alembic revisions are portable across SQLite and PostgreSQL.

## Local setup

```bash
python -m venv .venv
source .venv/bin/activate
pip install -e '.[dev]'
cp .env.example .env
alembic upgrade head
uvicorn app.main:app --reload --port 8000
```

SQLite is the default for isolated local development and tests. Set DATABASE_URL to a PostgreSQL psycopg URL to use PostgreSQL. For the repository Compose database, use:

```text
postgresql+psycopg://acl:acl_dev_only@127.0.0.1:55433/acl
```

## Current endpoints

- GET /healthz
- GET /v1/search?q=...
- GET /v1/entries/{public_id}

Public routes return only global entries where status is published and visibility is public. Tenant-owned records are excluded even if their visibility flag is public. No write or administrative route is exposed in this initial slice.

## Migration discipline

Create a new Alembic revision for every schema change. Test upgrade and model drift against an isolated SQLite database and an isolated PostgreSQL database. Never point Alembic at shared or production data without a reviewed migration plan and explicit approval.

## OIDC/JWKS verification foundation

The API includes a server-side `OIDCVerifier` in `app.oidc`. It verifies JWT signatures against a configured remote JWKS, restricts algorithms to an explicit allowlist, checks issuer/audience/expiry/not-before/subject, enforces `azp` when present, and uses PyJWT's bounded JWKS cache and key-refresh behavior. The FastAPI dependency `get_current_claims` extracts only an Authorization Bearer token and fails closed when OIDC is unconfigured or invalid.

Configure `OIDC_ISSUER`, `OIDC_AUDIENCE`, and `OIDC_JWKS_URI` together using exact values from the trusted identity provider. The JWKS URL must use HTTPS. HTTP is accepted only for loopback tests when `OIDC_ALLOW_INSECURE_LOCALHOST=true`; never enable that setting in production. `OIDC_ALGORITHMS` defaults to `RS256`. Tune JWKS timeout/cache/cooldown and clock tolerance only to match the provider's documented rotation and clock policy.

Protected routes can add `claims: Mapping[str, Any] = Depends(get_current_claims)`. The verified `sub` is an external identity claim, not an ACL principal or tenant membership. This verifier does not create users, grant roles, trust tenant identifiers from clients, or enable editorial writes. Those require the separate principal/membership/RBAC and PostgreSQL RLS implementation. Existing public routes remain read-only and do not require login.


## Tenant identity and RBAC foundation

The additive identity schema stores issuer-scoped principals, tenant memberships, tenant-local role definitions, membership-role assignments, and role permissions. Principal IDs are derived as `oidc:{iss}:{sub}` from the verified claims returned by `get_current_claims`; principals are not auto-provisioned by a request. `get_tenant_context` accepts `X-Tenant-ID` only as a tenant selector and then requires an active tenant, principal, and membership in the database. Client-provided principal, role, or permission claims are not used as authority.

Use `require_permission('entry.edit')` (or another registered permission code) as a dependency on future protected routes. The resolver joins membership, role assignment, role definition, and permission records with tenant IDs constrained throughout. This foundation is not yet wired to editorial routes, PostgreSQL row-level security, or production IdP settings. Configure the real issuer, audience, and HTTPS JWKS endpoint through the approved secret/configuration process before exposing protected routes.
