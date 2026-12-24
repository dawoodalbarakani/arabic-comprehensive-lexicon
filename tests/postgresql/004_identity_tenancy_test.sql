-- ACL-IDENTITY-TENANCY v1.0 disposable PostgreSQL test.
-- Run only after migrations 001 through 004 on an empty test database.
BEGIN;

DO $$
DECLARE
  default_tenant uuid;
  second_tenant uuid;
  principal_id text := 'acl-test-principal';
  role_a uuid;
  role_b uuid;
BEGIN
  SELECT id INTO default_tenant FROM acl.tenant WHERE tenant_key = 'acl-default';
  IF default_tenant IS NULL THEN
    RAISE EXCEPTION 'bootstrap tenant missing';
  END IF;

  IF EXISTS (
    SELECT 1 FROM acl.lexical_entry WHERE tenant_id IS DISTINCT FROM default_tenant
  ) THEN
    RAISE EXCEPTION 'legacy lexical entries were not assigned to bootstrap tenant';
  END IF;

  INSERT INTO acl.tenant(tenant_key, display_name)
  VALUES ('acl-test-tenant-b', 'ACL Test Tenant B')
  RETURNING id INTO second_tenant;

  INSERT INTO acl.principal(id, principal_type)
  VALUES (principal_id, 'human');

  INSERT INTO acl.tenant_membership(tenant_id, principal_id, status, joined_at)
  VALUES (default_tenant, principal_id, 'active', now());

  INSERT INTO acl.role_definition(tenant_id, role_key, label_ar, label_en)
  VALUES (default_tenant, 'editor', 'محرر', 'Editor')
  RETURNING id INTO role_a;

  INSERT INTO acl.role_definition(tenant_id, role_key, label_ar, label_en)
  VALUES (second_tenant, 'editor', 'محرر', 'Editor')
  RETURNING id INTO role_b;

  INSERT INTO acl.role_permission(tenant_id, role_id, permission_code)
  VALUES (default_tenant, role_a, 'entry.edit');

  INSERT INTO acl.membership_role(tenant_id, principal_id, role_id)
  VALUES (default_tenant, principal_id, role_a);

  BEGIN
    INSERT INTO acl.membership_role(tenant_id, principal_id, role_id)
    VALUES (default_tenant, principal_id, role_b);
    RAISE EXCEPTION 'cross-tenant role assignment unexpectedly succeeded';
  EXCEPTION WHEN foreign_key_violation THEN
    NULL;
  END;

  IF NOT EXISTS (
    SELECT 1
    FROM acl.membership_role mr
    JOIN acl.role_permission rp
      ON rp.tenant_id = mr.tenant_id AND rp.role_id = mr.role_id
    WHERE mr.tenant_id = default_tenant
      AND mr.principal_id = principal_id
      AND rp.permission_code = 'entry.edit'
  ) THEN
    RAISE EXCEPTION 'role permission resolution failed';
  END IF;

  IF EXISTS (
    SELECT 1 FROM acl.lexical_entry
    WHERE tenant_id IS NULL
  ) THEN
    RAISE EXCEPTION 'tenant_id unexpectedly nullable';
  END IF;
END
$$;

ROLLBACK;
