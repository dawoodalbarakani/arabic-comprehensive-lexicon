-- ACL-SEARCH-SECURITY v1.0 — explicit entry visibility and search grants.
-- Apply after 001_initial_schema.sql and 002_search_indexes.sql.
-- Existing entries become restricted; publication alone does not imply search access.
BEGIN;

ALTER TABLE acl.lexical_entry
  ADD COLUMN IF NOT EXISTS visibility text NOT NULL DEFAULT 'restricted'
  CHECK (visibility IN ('public', 'restricted', 'private'));

CREATE TABLE IF NOT EXISTS acl.entry_access_grant (
  entry_id uuid NOT NULL REFERENCES acl.lexical_entry(id) ON DELETE CASCADE,
  principal_id text NOT NULL CHECK (length(btrim(principal_id)) > 0),
  permission_code text NOT NULL CHECK (permission_code IN ('search', 'read')),
  granted_by text,
  granted_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (entry_id, principal_id, permission_code)
);

CREATE INDEX IF NOT EXISTS entry_access_grant_principal_permission_idx
  ON acl.entry_access_grant(principal_id, permission_code, entry_id);

INSERT INTO acl.schema_migration(version, description)
VALUES ('003_search_security', 'Explicit visibility and per-principal search grants')
ON CONFLICT (version) DO NOTHING;

COMMIT;
