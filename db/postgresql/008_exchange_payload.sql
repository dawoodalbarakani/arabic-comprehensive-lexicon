-- ACL-POSTGRESQL-EXCHANGE v1.0
-- Durable, tenant-scoped ACL-ENTRY payload snapshots for lossless v1.0 interchange.
-- Apply after migrations 001..007 on a disposable PostgreSQL 16 database first.
BEGIN;

CREATE TABLE acl.entry_exchange_payload (
  entry_id uuid PRIMARY KEY REFERENCES acl.lexical_entry(id) ON DELETE RESTRICT,
  schema_version text NOT NULL CHECK (schema_version = '1.0'),
  payload jsonb NOT NULL CHECK (jsonb_typeof(payload) = 'object'),
  payload_sha256 text NOT NULL CHECK (payload_sha256 ~ '^[0-9a-f]{64}$'),
  imported_editorial_status text NOT NULL,
  imported_sense_statuses jsonb NOT NULL DEFAULT '{}'::jsonb
    CHECK (jsonb_typeof(imported_sense_statuses) = 'object'),
  imported_by text NOT NULL,
  imported_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE acl.entry_exchange_payload ENABLE ROW LEVEL SECURITY;
ALTER TABLE acl.entry_exchange_payload FORCE ROW LEVEL SECURITY;
CREATE POLICY exchange_payload_tenant_isolation ON acl.entry_exchange_payload
  USING (EXISTS (
    SELECT 1 FROM acl.lexical_entry e
     WHERE e.id = entry_exchange_payload.entry_id
       AND e.tenant_id = acl.current_tenant_id()
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM acl.lexical_entry e
     WHERE e.id = entry_exchange_payload.entry_id
       AND e.tenant_id = acl.current_tenant_id()
  ));

CREATE INDEX entry_exchange_payload_imported_at_idx
  ON acl.entry_exchange_payload(imported_at DESC);

INSERT INTO acl.schema_migration(version, description)
VALUES ('008_postgresql_exchange', 'Tenant-scoped lossless ACL-ENTRY v1.0 exchange payloads')
ON CONFLICT (version) DO NOTHING;

COMMIT;
