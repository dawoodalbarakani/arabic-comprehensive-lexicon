#!/usr/bin/env sh
set -eu

: "${ACL_DATABASE_URL:?Set ACL_DATABASE_URL to a disposable PostgreSQL database}"

psql "$ACL_DATABASE_URL" -v ON_ERROR_STOP=1 -f db/postgresql/001_initial_schema.sql
psql "$ACL_DATABASE_URL" -v ON_ERROR_STOP=1 -f tests/postgresql/001_smoke_test.sql
