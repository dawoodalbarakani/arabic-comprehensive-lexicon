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
