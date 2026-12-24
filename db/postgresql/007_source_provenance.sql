-- ACL-SOURCE-PROVENANCE v1.0
BEGIN;

ALTER TABLE acl.source
  ADD COLUMN verification_status text NOT NULL DEFAULT 'unverified'
    CHECK (verification_status IN ('unverified','metadata_verified','rights_reviewed')),
  ADD COLUMN verified_by text,
  ADD COLUMN verified_at timestamptz;

ALTER TABLE acl.attestation
  ADD COLUMN review_status text NOT NULL DEFAULT 'candidate'
    CHECK (review_status IN ('candidate','verified','disputed','rejected')),
  ADD COLUMN reviewed_by text,
  ADD COLUMN reviewed_at timestamptz,
  ADD COLUMN text_sha256 text
    CHECK (text_sha256 IS NULL OR text_sha256 ~ '^[0-9a-f]{64}$');

CREATE TABLE acl.source_rights_event (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_id uuid NOT NULL REFERENCES acl.source(id) ON DELETE RESTRICT,
  actor_id text NOT NULL,
  from_rights_status text NOT NULL
    CHECK (from_rights_status IN ('public_domain','open_license','permission_granted','restricted','unknown')),
  to_rights_status text NOT NULL
    CHECK (to_rights_status IN ('public_domain','open_license','permission_granted','restricted','unknown')),
  license_name text,
  rights_note text,
  event_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX source_rights_event_source_time_idx
  ON acl.source_rights_event(source_id, event_at DESC);

CREATE OR REPLACE FUNCTION acl.prevent_source_rights_event_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'acl.source_rights_event is append-only';
END;
$$;
CREATE TRIGGER source_rights_event_append_only
BEFORE UPDATE OR DELETE ON acl.source_rights_event
FOR EACH ROW EXECUTE FUNCTION acl.prevent_source_rights_event_mutation();

ALTER TABLE acl.source_rights_event ENABLE ROW LEVEL SECURITY;
ALTER TABLE acl.source_rights_event FORCE ROW LEVEL SECURITY;
CREATE POLICY source_rights_event_tenant_isolation ON acl.source_rights_event
  USING (EXISTS (SELECT 1 FROM acl.source s WHERE s.id=source_rights_event.source_id AND s.tenant_id=acl.current_tenant_id()))
  WITH CHECK (EXISTS (SELECT 1 FROM acl.source s WHERE s.id=source_rights_event.source_id AND s.tenant_id=acl.current_tenant_id()));

REVOKE UPDATE, DELETE ON acl.source_rights_event FROM PUBLIC;

INSERT INTO acl.schema_migration(version, description)
VALUES ('007_source_provenance', 'Source verification, attestation review and immutable rights history')
ON CONFLICT (version) DO NOTHING;

COMMIT;
