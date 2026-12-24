-- ACL-EDITORIAL-GOVERNANCE v2.0
-- Human maker-checker review cycles and immutable publication snapshots.
BEGIN;

CREATE TABLE acl.editorial_review_cycle (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entry_id uuid NOT NULL REFERENCES acl.lexical_entry(id) ON DELETE RESTRICT,
  submitted_by text NOT NULL,
  submitted_version integer NOT NULL CHECK (submitted_version > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  closed_at timestamptz,
  UNIQUE(id, entry_id)
);

CREATE UNIQUE INDEX editorial_review_one_open_cycle_idx
  ON acl.editorial_review_cycle(entry_id) WHERE closed_at IS NULL;
CREATE INDEX editorial_review_cycle_entry_time_idx
  ON acl.editorial_review_cycle(entry_id, created_at DESC);

CREATE TABLE acl.editorial_review_decision (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cycle_id uuid NOT NULL,
  entry_id uuid NOT NULL REFERENCES acl.lexical_entry(id) ON DELETE RESTRICT,
  FOREIGN KEY (cycle_id, entry_id) REFERENCES acl.editorial_review_cycle(id, entry_id) ON DELETE RESTRICT,
  stage text NOT NULL CHECK (stage IN ('review','arbitration')),
  reviewer_id text NOT NULL,
  decision text NOT NULL CHECK (decision IN ('approve','request_changes','arbitrate','reject')),
  note text,
  event_at timestamptz NOT NULL DEFAULT now(),
  CHECK (length(reviewer_id) > 0),
  UNIQUE(cycle_id, stage)
);
CREATE INDEX editorial_review_decision_entry_time_idx
  ON acl.editorial_review_decision(entry_id, event_at DESC);

CREATE TABLE acl.editorial_publication_snapshot (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entry_id uuid NOT NULL REFERENCES acl.lexical_entry(id) ON DELETE RESTRICT,
  version_no integer NOT NULL CHECK (version_no > 0),
  schema_version text NOT NULL CHECK (schema_version = '1.0'),
  payload jsonb NOT NULL CHECK (jsonb_typeof(payload) = 'object'),
  payload_sha256 text NOT NULL CHECK (payload_sha256 ~ '^[0-9a-f]{64}$'),
  published_by text NOT NULL,
  published_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(entry_id, version_no)
);
CREATE INDEX editorial_publication_snapshot_entry_time_idx
  ON acl.editorial_publication_snapshot(entry_id, published_at DESC);

ALTER TABLE acl.editorial_review_cycle ENABLE ROW LEVEL SECURITY;
ALTER TABLE acl.editorial_review_cycle FORCE ROW LEVEL SECURITY;
CREATE POLICY editorial_review_cycle_tenant_isolation ON acl.editorial_review_cycle
  USING (EXISTS (
    SELECT 1 FROM acl.lexical_entry e
     WHERE e.id = editorial_review_cycle.entry_id
       AND e.tenant_id = acl.current_tenant_id()
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM acl.lexical_entry e
     WHERE e.id = editorial_review_cycle.entry_id
       AND e.tenant_id = acl.current_tenant_id()
  ));

ALTER TABLE acl.editorial_review_decision ENABLE ROW LEVEL SECURITY;
ALTER TABLE acl.editorial_review_decision FORCE ROW LEVEL SECURITY;
CREATE POLICY editorial_review_decision_tenant_isolation ON acl.editorial_review_decision
  USING (EXISTS (
    SELECT 1 FROM acl.lexical_entry e
     WHERE e.id = editorial_review_decision.entry_id
       AND e.tenant_id = acl.current_tenant_id()
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM acl.lexical_entry e
     WHERE e.id = editorial_review_decision.entry_id
       AND e.tenant_id = acl.current_tenant_id()
  ));

ALTER TABLE acl.editorial_publication_snapshot ENABLE ROW LEVEL SECURITY;
ALTER TABLE acl.editorial_publication_snapshot FORCE ROW LEVEL SECURITY;
CREATE POLICY editorial_publication_snapshot_tenant_isolation ON acl.editorial_publication_snapshot
  USING (EXISTS (
    SELECT 1 FROM acl.lexical_entry e
     WHERE e.id = editorial_publication_snapshot.entry_id
       AND e.tenant_id = acl.current_tenant_id()
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM acl.lexical_entry e
     WHERE e.id = editorial_publication_snapshot.entry_id
       AND e.tenant_id = acl.current_tenant_id()
  ));

CREATE OR REPLACE FUNCTION acl.prevent_publication_snapshot_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'acl.editorial_publication_snapshot is immutable';
END;
$$;
CREATE TRIGGER editorial_publication_snapshot_immutable
BEFORE UPDATE OR DELETE ON acl.editorial_publication_snapshot
FOR EACH ROW EXECUTE FUNCTION acl.prevent_publication_snapshot_mutation();
REVOKE UPDATE, DELETE ON acl.editorial_publication_snapshot FROM PUBLIC;
CREATE OR REPLACE FUNCTION acl.prevent_editorial_review_decision_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $acl$
BEGIN
  RAISE EXCEPTION 'acl.editorial_review_decision is append-only';
END;
$acl$;
CREATE TRIGGER editorial_review_decision_immutable
BEFORE UPDATE OR DELETE ON acl.editorial_review_decision
FOR EACH ROW EXECUTE FUNCTION acl.prevent_editorial_review_decision_mutation();

REVOKE UPDATE, DELETE ON acl.editorial_review_decision FROM PUBLIC;

INSERT INTO acl.schema_migration(version, description)
VALUES ('009_editorial_governance', 'Maker-checker review cycles and immutable publication snapshots')
ON CONFLICT (version) DO NOTHING;

COMMIT;
