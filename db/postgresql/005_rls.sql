-- ACL-RLS v1.0 — tenant isolation for PostgreSQL.
-- Apply after migrations 001..004 on a disposable database first.
-- Runtime must set transaction-local acl.tenant_id and acl.principal_id.
BEGIN;

ALTER TABLE acl.source
  ADD COLUMN tenant_id uuid NOT NULL
  DEFAULT '00000000-0000-4000-8000-000000000001'
  REFERENCES acl.tenant(id) ON DELETE RESTRICT;
CREATE INDEX source_tenant_idx ON acl.source(tenant_id, id);

CREATE OR REPLACE FUNCTION acl.current_tenant_id()
RETURNS uuid
LANGUAGE sql STABLE PARALLEL SAFE
AS $$ SELECT nullif(current_setting('acl.tenant_id', true), '')::uuid $$;

CREATE OR REPLACE FUNCTION acl.current_principal_id()
RETURNS text
LANGUAGE sql STABLE PARALLEL SAFE
AS $$ SELECT nullif(current_setting('acl.principal_id', true), '') $$;

-- Tenant root table: only rows in the transaction's tenant are visible.
ALTER TABLE acl.tenant ENABLE ROW LEVEL SECURITY;
ALTER TABLE acl.tenant FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON acl.tenant
  USING (id = acl.current_tenant_id())
  WITH CHECK (id = acl.current_tenant_id());

ALTER TABLE acl.lexical_entry ENABLE ROW LEVEL SECURITY;
ALTER TABLE acl.lexical_entry FORCE ROW LEVEL SECURITY;
CREATE POLICY lexical_entry_tenant_isolation ON acl.lexical_entry
  USING (tenant_id = acl.current_tenant_id())
  WITH CHECK (tenant_id = acl.current_tenant_id());

ALTER TABLE acl.source ENABLE ROW LEVEL SECURITY;
ALTER TABLE acl.source FORCE ROW LEVEL SECURITY;
CREATE POLICY source_tenant_isolation ON acl.source
  USING (tenant_id = acl.current_tenant_id())
  WITH CHECK (tenant_id = acl.current_tenant_id());

-- Direct entry-owned relations.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'lemma','lexical_form','entry_root','morphology_analysis',
    'etymology_hypothesis','entry_tag','editorial_event','entry_source'
  ] LOOP
    EXECUTE format('ALTER TABLE acl.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE acl.%I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format(
      'CREATE POLICY tenant_entry_isolation ON acl.%I USING (EXISTS (SELECT 1 FROM acl.lexical_entry e WHERE e.id = entry_id AND e.tenant_id = acl.current_tenant_id())) WITH CHECK (EXISTS (SELECT 1 FROM acl.lexical_entry e WHERE e.id = entry_id AND e.tenant_id = acl.current_tenant_id()))',
      t
    );
  END LOOP;
END $$;

-- Tables owned through sense.
ALTER TABLE acl.sense ENABLE ROW LEVEL SECURITY;
ALTER TABLE acl.sense FORCE ROW LEVEL SECURITY;
CREATE POLICY sense_tenant_isolation ON acl.sense
  USING (EXISTS (SELECT 1 FROM acl.lexical_entry e WHERE e.id = sense.entry_id AND e.tenant_id = acl.current_tenant_id()))
  WITH CHECK (EXISTS (SELECT 1 FROM acl.lexical_entry e WHERE e.id = sense.entry_id AND e.tenant_id = acl.current_tenant_id()));

ALTER TABLE acl.definition ENABLE ROW LEVEL SECURITY;
ALTER TABLE acl.definition FORCE ROW LEVEL SECURITY;
CREATE POLICY definition_tenant_isolation ON acl.definition
  USING (EXISTS (SELECT 1 FROM acl.sense s JOIN acl.lexical_entry e ON e.id=s.entry_id WHERE s.id=definition.sense_id AND e.tenant_id=acl.current_tenant_id()))
  WITH CHECK (EXISTS (SELECT 1 FROM acl.sense s JOIN acl.lexical_entry e ON e.id=s.entry_id WHERE s.id=definition.sense_id AND e.tenant_id=acl.current_tenant_id()));

ALTER TABLE acl.sense_tag ENABLE ROW LEVEL SECURITY;
ALTER TABLE acl.sense_tag FORCE ROW LEVEL SECURITY;
CREATE POLICY sense_tag_tenant_isolation ON acl.sense_tag
  USING (EXISTS (SELECT 1 FROM acl.sense s JOIN acl.lexical_entry e ON e.id=s.entry_id WHERE s.id=sense_tag.sense_id AND e.tenant_id=acl.current_tenant_id()))
  WITH CHECK (EXISTS (SELECT 1 FROM acl.sense s JOIN acl.lexical_entry e ON e.id=s.entry_id WHERE s.id=sense_tag.sense_id AND e.tenant_id=acl.current_tenant_id()));

ALTER TABLE acl.attestation ENABLE ROW LEVEL SECURITY;
ALTER TABLE acl.attestation FORCE ROW LEVEL SECURITY;
CREATE POLICY attestation_tenant_isolation ON acl.attestation
  USING (EXISTS (SELECT 1 FROM acl.source s WHERE s.id=attestation.source_id AND s.tenant_id=acl.current_tenant_id()))
  WITH CHECK (EXISTS (SELECT 1 FROM acl.source s WHERE s.id=attestation.source_id AND s.tenant_id=acl.current_tenant_id()));

ALTER TABLE acl.attestation_sense ENABLE ROW LEVEL SECURITY;
ALTER TABLE acl.attestation_sense FORCE ROW LEVEL SECURITY;
CREATE POLICY attestation_sense_tenant_isolation ON acl.attestation_sense
  USING (
    EXISTS (SELECT 1 FROM acl.attestation a JOIN acl.source src ON src.id=a.source_id WHERE a.id=attestation_sense.attestation_id AND src.tenant_id=acl.current_tenant_id())
    AND EXISTS (SELECT 1 FROM acl.sense s JOIN acl.lexical_entry e ON e.id=s.entry_id WHERE s.id=attestation_sense.sense_id AND e.tenant_id=acl.current_tenant_id())
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM acl.attestation a JOIN acl.source src ON src.id=a.source_id WHERE a.id=attestation_sense.attestation_id AND src.tenant_id=acl.current_tenant_id())
    AND EXISTS (SELECT 1 FROM acl.sense s JOIN acl.lexical_entry e ON e.id=s.entry_id WHERE s.id=attestation_sense.sense_id AND e.tenant_id=acl.current_tenant_id())
  );

-- Cross-reference and provenance tables must keep both endpoints in scope.
ALTER TABLE acl.lexical_relation ENABLE ROW LEVEL SECURITY;
ALTER TABLE acl.lexical_relation FORCE ROW LEVEL SECURITY;
CREATE POLICY lexical_relation_tenant_isolation ON acl.lexical_relation
  USING (
    (source_entry_id IS NOT NULL AND EXISTS (SELECT 1 FROM acl.lexical_entry e WHERE e.id=source_entry_id AND e.tenant_id=acl.current_tenant_id())
      OR source_sense_id IS NOT NULL AND EXISTS (SELECT 1 FROM acl.sense s JOIN acl.lexical_entry e ON e.id=s.entry_id WHERE s.id=source_sense_id AND e.tenant_id=acl.current_tenant_id()))
    AND
    (target_entry_id IS NOT NULL AND EXISTS (SELECT 1 FROM acl.lexical_entry e WHERE e.id=target_entry_id AND e.tenant_id=acl.current_tenant_id())
      OR target_sense_id IS NOT NULL AND EXISTS (SELECT 1 FROM acl.sense s JOIN acl.lexical_entry e ON e.id=s.entry_id WHERE s.id=target_sense_id AND e.tenant_id=acl.current_tenant_id()))
  )
  WITH CHECK (
    (source_entry_id IS NOT NULL AND EXISTS (SELECT 1 FROM acl.lexical_entry e WHERE e.id=source_entry_id AND e.tenant_id=acl.current_tenant_id())
      OR source_sense_id IS NOT NULL AND EXISTS (SELECT 1 FROM acl.sense s JOIN acl.lexical_entry e ON e.id=s.entry_id WHERE s.id=source_sense_id AND e.tenant_id=acl.current_tenant_id()))
    AND
    (target_entry_id IS NOT NULL AND EXISTS (SELECT 1 FROM acl.lexical_entry e WHERE e.id=target_entry_id AND e.tenant_id=acl.current_tenant_id())
      OR target_sense_id IS NOT NULL AND EXISTS (SELECT 1 FROM acl.sense s JOIN acl.lexical_entry e ON e.id=s.entry_id WHERE s.id=target_sense_id AND e.tenant_id=acl.current_tenant_id()))
  );

ALTER TABLE acl.etymology_source ENABLE ROW LEVEL SECURITY;
ALTER TABLE acl.etymology_source FORCE ROW LEVEL SECURITY;
CREATE POLICY etymology_source_tenant_isolation ON acl.etymology_source
  USING (EXISTS (SELECT 1 FROM acl.etymology_hypothesis h JOIN acl.lexical_entry e ON e.id=h.entry_id WHERE h.id=etymology_source.hypothesis_id AND e.tenant_id=acl.current_tenant_id())
     AND EXISTS (SELECT 1 FROM acl.source s WHERE s.id=etymology_source.source_id AND s.tenant_id=acl.current_tenant_id()))
  WITH CHECK (EXISTS (SELECT 1 FROM acl.etymology_hypothesis h JOIN acl.lexical_entry e ON e.id=h.entry_id WHERE h.id=etymology_source.hypothesis_id AND e.tenant_id=acl.current_tenant_id())
     AND EXISTS (SELECT 1 FROM acl.source s WHERE s.id=etymology_source.source_id AND s.tenant_id=acl.current_tenant_id()));

ALTER TABLE acl.entry_root_source ENABLE ROW LEVEL SECURITY;
ALTER TABLE acl.entry_root_source FORCE ROW LEVEL SECURITY;
CREATE POLICY entry_root_source_tenant_isolation ON acl.entry_root_source
  USING (EXISTS (SELECT 1 FROM acl.lexical_entry e WHERE e.id=entry_root_source.entry_id AND e.tenant_id=acl.current_tenant_id())
     AND EXISTS (SELECT 1 FROM acl.source s WHERE s.id=entry_root_source.source_id AND s.tenant_id=acl.current_tenant_id()))
  WITH CHECK (EXISTS (SELECT 1 FROM acl.lexical_entry e WHERE e.id=entry_root_source.entry_id AND e.tenant_id=acl.current_tenant_id())
     AND EXISTS (SELECT 1 FROM acl.source s WHERE s.id=entry_root_source.source_id AND s.tenant_id=acl.current_tenant_id()));

ALTER TABLE acl.entry_access_grant ENABLE ROW LEVEL SECURITY;
ALTER TABLE acl.entry_access_grant FORCE ROW LEVEL SECURITY;
CREATE POLICY entry_access_grant_tenant_isolation ON acl.entry_access_grant
  USING (EXISTS (SELECT 1 FROM acl.lexical_entry e WHERE e.id=entry_access_grant.entry_id AND e.tenant_id=acl.current_tenant_id()))
  WITH CHECK (EXISTS (SELECT 1 FROM acl.lexical_entry e WHERE e.id=entry_access_grant.entry_id AND e.tenant_id=acl.current_tenant_id()));


-- Pronunciation can belong to either a lexical entry or one of its forms.
ALTER TABLE acl.pronunciation ENABLE ROW LEVEL SECURITY;
ALTER TABLE acl.pronunciation FORCE ROW LEVEL SECURITY;
CREATE POLICY pronunciation_tenant_isolation ON acl.pronunciation
  USING (
    (entry_id IS NOT NULL AND EXISTS (SELECT 1 FROM acl.lexical_entry e WHERE e.id=pronunciation.entry_id AND e.tenant_id=acl.current_tenant_id()))
    OR
    (form_id IS NOT NULL AND EXISTS (SELECT 1 FROM acl.lexical_form f JOIN acl.lexical_entry e ON e.id=f.entry_id WHERE f.id=pronunciation.form_id AND e.tenant_id=acl.current_tenant_id()))
  )
  WITH CHECK (
    (entry_id IS NOT NULL AND EXISTS (SELECT 1 FROM acl.lexical_entry e WHERE e.id=pronunciation.entry_id AND e.tenant_id=acl.current_tenant_id()))
    OR
    (form_id IS NOT NULL AND EXISTS (SELECT 1 FROM acl.lexical_form f JOIN acl.lexical_entry e ON e.id=f.entry_id WHERE f.id=pronunciation.form_id AND e.tenant_id=acl.current_tenant_id()))
  );

-- Entry-source association is tenant-owned at both endpoints.
ALTER TABLE acl.entry_source ENABLE ROW LEVEL SECURITY;
ALTER TABLE acl.entry_source FORCE ROW LEVEL SECURITY;
CREATE POLICY entry_source_entry_tenant_isolation ON acl.entry_source\n  USING (EXISTS (SELECT 1 FROM acl.lexical_entry e WHERE e.id=entry_source.entry_id AND e.tenant_id=acl.current_tenant_id()))\n  WITH CHECK (EXISTS (SELECT 1 FROM acl.lexical_entry e WHERE e.id=entry_source.entry_id AND e.tenant_id=acl.current_tenant_id()));\nCREATE POLICY entry_source_source_tenant_isolation ON acl.entry_source
  AS RESTRICTIVE
  USING (
    EXISTS (SELECT 1 FROM acl.lexical_entry e WHERE e.id=entry_source.entry_id AND e.tenant_id=acl.current_tenant_id())
    AND EXISTS (SELECT 1 FROM acl.source s WHERE s.id=entry_source.source_id AND s.tenant_id=acl.current_tenant_id())
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM acl.lexical_entry e WHERE e.id=entry_source.entry_id AND e.tenant_id=acl.current_tenant_id())
    AND EXISTS (SELECT 1 FROM acl.source s WHERE s.id=entry_source.source_id AND s.tenant_id=acl.current_tenant_id())
  );

-- Tenant-scoped RBAC tables.
ALTER TABLE acl.tenant_membership ENABLE ROW LEVEL SECURITY;
ALTER TABLE acl.tenant_membership FORCE ROW LEVEL SECURITY;
CREATE POLICY membership_tenant_isolation ON acl.tenant_membership
  USING (tenant_id=acl.current_tenant_id()) WITH CHECK (tenant_id=acl.current_tenant_id());

ALTER TABLE acl.role_definition ENABLE ROW LEVEL SECURITY;
ALTER TABLE acl.role_definition FORCE ROW LEVEL SECURITY;
CREATE POLICY role_tenant_isolation ON acl.role_definition
  USING (tenant_id=acl.current_tenant_id()) WITH CHECK (tenant_id=acl.current_tenant_id());

ALTER TABLE acl.role_permission ENABLE ROW LEVEL SECURITY;
ALTER TABLE acl.role_permission FORCE ROW LEVEL SECURITY;
CREATE POLICY role_permission_tenant_isolation ON acl.role_permission
  USING (tenant_id=acl.current_tenant_id()) WITH CHECK (tenant_id=acl.current_tenant_id());

ALTER TABLE acl.membership_role ENABLE ROW LEVEL SECURITY;
ALTER TABLE acl.membership_role FORCE ROW LEVEL SECURITY;
CREATE POLICY membership_role_tenant_isolation ON acl.membership_role
  USING (tenant_id=acl.current_tenant_id()) WITH CHECK (tenant_id=acl.current_tenant_id());

ALTER TABLE acl.principal ENABLE ROW LEVEL SECURITY;
ALTER TABLE acl.principal FORCE ROW LEVEL SECURITY;
CREATE POLICY principal_visible_in_tenant ON acl.principal
  USING (EXISTS (SELECT 1 FROM acl.tenant_membership m WHERE m.principal_id=principal.id AND m.tenant_id=acl.current_tenant_id()))
  WITH CHECK (false);

ALTER TABLE acl.schema_migration ENABLE ROW LEVEL SECURITY;
ALTER TABLE acl.schema_migration FORCE ROW LEVEL SECURITY;
CREATE POLICY schema_migration_read ON acl.schema_migration
  FOR SELECT USING (true);

-- Reference vocabularies remain read-only to tenant application roles.
ALTER TABLE acl.permission_definition ENABLE ROW LEVEL SECURITY;
ALTER TABLE acl.permission_definition FORCE ROW LEVEL SECURITY;
CREATE POLICY permission_definition_read ON acl.permission_definition
  FOR SELECT USING (true);
ALTER TABLE acl.tag ENABLE ROW LEVEL SECURITY;
ALTER TABLE acl.tag FORCE ROW LEVEL SECURITY;
CREATE POLICY tag_read ON acl.tag FOR SELECT USING (true);
ALTER TABLE acl.root ENABLE ROW LEVEL SECURITY;
ALTER TABLE acl.root FORCE ROW LEVEL SECURITY;
CREATE POLICY root_read ON acl.root FOR SELECT USING (true);

INSERT INTO acl.schema_migration(version, description)
VALUES ('005_postgresql_rls', 'Tenant row-level security policies for ACL data and identity')
ON CONFLICT (version) DO NOTHING;
COMMIT;
