-- ACL-EDITORIAL-WORKFLOW v1.0 — immutable editorial audit events.
BEGIN;

CREATE OR REPLACE FUNCTION acl.prevent_editorial_event_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'acl.editorial_event is append-only';
END;
$$;

CREATE TRIGGER editorial_event_append_only
BEFORE UPDATE OR DELETE ON acl.editorial_event
FOR EACH ROW EXECUTE FUNCTION acl.prevent_editorial_event_mutation();

REVOKE UPDATE, DELETE ON acl.editorial_event FROM PUBLIC;

INSERT INTO acl.schema_migration(version, description)
VALUES ('006_editorial_workflow', 'Append-only editorial audit event enforcement')
ON CONFLICT (version) DO NOTHING;

COMMIT;
