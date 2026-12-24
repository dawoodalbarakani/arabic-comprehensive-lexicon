-- ACL-IDENTITY-TENANCY v1.0
-- Additive identity, tenant, membership and role metadata.
-- Apply after 001_initial_schema.sql, 002_search_indexes.sql and 003_search_security.sql.
-- This migration does not create database login roles or authenticate principals.
BEGIN;

CREATE TABLE acl.tenant (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_key text NOT NULL UNIQUE CHECK (length(btrim(tenant_key)) > 0),
  display_name text NOT NULL CHECK (length(btrim(display_name)) > 0),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'closed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE acl.principal (
  id text PRIMARY KEY CHECK (length(btrim(id)) > 0),
  principal_type text NOT NULL DEFAULT 'human'
    CHECK (principal_type IN ('human', 'service', 'system')),
  status text NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'suspended', 'revoked')),
  display_label text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE acl.tenant_membership (
  tenant_id uuid NOT NULL REFERENCES acl.tenant(id) ON DELETE RESTRICT,
  principal_id text NOT NULL REFERENCES acl.principal(id) ON DELETE RESTRICT,
  status text NOT NULL DEFAULT 'active'
    CHECK (status IN ('invited', 'active', 'suspended', 'revoked')),
  joined_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, principal_id)
);

CREATE INDEX tenant_membership_principal_status_idx
  ON acl.tenant_membership(principal_id, status, tenant_id);

CREATE TABLE acl.role_definition (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES acl.tenant(id) ON DELETE RESTRICT,
  role_key text NOT NULL CHECK (length(btrim(role_key)) > 0),
  label_ar text NOT NULL,
  label_en text,
  is_system_role boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, role_key),
  UNIQUE (tenant_id, id)
);

CREATE TABLE acl.permission_definition (
  permission_code text PRIMARY KEY CHECK (length(btrim(permission_code)) > 0),
  description text NOT NULL
);

CREATE TABLE acl.role_permission (
  tenant_id uuid NOT NULL,
  role_id uuid NOT NULL,
  permission_code text NOT NULL REFERENCES acl.permission_definition(permission_code) ON DELETE RESTRICT,
  PRIMARY KEY (tenant_id, role_id, permission_code),
  FOREIGN KEY (tenant_id, role_id)
    REFERENCES acl.role_definition(tenant_id, id) ON DELETE CASCADE
);

CREATE TABLE acl.membership_role (
  tenant_id uuid NOT NULL,
  principal_id text NOT NULL,
  role_id uuid NOT NULL,
  assigned_by text REFERENCES acl.principal(id) ON DELETE RESTRICT,
  assigned_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, principal_id, role_id),
  FOREIGN KEY (tenant_id, principal_id)
    REFERENCES acl.tenant_membership(tenant_id, principal_id) ON DELETE CASCADE,
  FOREIGN KEY (tenant_id, role_id)
    REFERENCES acl.role_definition(tenant_id, id) ON DELETE CASCADE
);

CREATE INDEX membership_role_principal_idx
  ON acl.membership_role(tenant_id, principal_id);

-- A stable bootstrap tenant preserves the existing single-tenant draft corpus.
INSERT INTO acl.tenant (tenant_key, display_name)
VALUES ('acl-default', 'ACL Default Tenant')
ON CONFLICT (tenant_key) DO NOTHING;

ALTER TABLE acl.lexical_entry
  ADD COLUMN tenant_id uuid;

UPDATE acl.lexical_entry
SET tenant_id = (SELECT id FROM acl.tenant WHERE tenant_key = 'acl-default')
WHERE tenant_id IS NULL;

ALTER TABLE acl.lexical_entry
  ALTER COLUMN tenant_id SET NOT NULL,
  ALTER COLUMN tenant_id SET DEFAULT
    (SELECT id FROM acl.tenant WHERE tenant_key = 'acl-default');

ALTER TABLE acl.lexical_entry
  ADD CONSTRAINT lexical_entry_tenant_fk
  FOREIGN KEY (tenant_id) REFERENCES acl.tenant(id) ON DELETE RESTRICT;

CREATE INDEX lexical_entry_tenant_status_idx
  ON acl.lexical_entry(tenant_id, editorial_status, id);

-- Seed a minimal permission vocabulary; role assignments are tenant-specific.
INSERT INTO acl.permission_definition(permission_code, description) VALUES
  ('entry.search', 'Search entries visible to the principal'),
  ('entry.read', 'Read complete entry content'),
  ('entry.create', 'Create lexical entries'),
  ('entry.edit', 'Edit entries within the tenant'),
  ('entry.review', 'Review and arbitrate editorial submissions'),
  ('entry.publish', 'Publish approved lexical entries'),
  ('source.manage', 'Manage bibliographic source metadata'),
  ('user.manage', 'Manage tenant memberships and role assignments'),
  ('audit.read', 'Read tenant editorial and security audit events')
ON CONFLICT (permission_code) DO NOTHING;

INSERT INTO acl.schema_migration(version, description)
VALUES ('004_identity_tenancy', 'Tenant, principal, membership, role and permission model')
ON CONFLICT (version) DO NOTHING;

COMMIT;
