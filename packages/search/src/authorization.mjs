import { isTrustedRequestContext } from "../identity/context.mjs";

function assertContext(context) {
  if (!isTrustedRequestContext(context)) {
    throw new TypeError("a verified ACL request context is required");
  }
}

function assertPermissionCode(code) {
  if (typeof code !== "string" || !/^[a-z][a-z0-9]*(?:[._-][a-z0-9]+)*$/u.test(code)) {
    throw new TypeError("permission code is invalid");
  }
}

/** Resolve active tenant-scoped role permissions for a verified principal. */
export async function resolveEffectivePermissions(client, context) {
  assertContext(context);
  if (!client || typeof client.query !== "function") {
    throw new TypeError("client must expose query(text, values)");
  }
  const result = await client.query(
    `SELECT DISTINCT rp.permission_code
       FROM acl.tenant t
       JOIN acl.tenant_membership m
         ON m.tenant_id = t.id AND m.principal_id = $2
       JOIN acl.principal p ON p.id = m.principal_id
       JOIN acl.membership_role mr
         ON mr.tenant_id = m.tenant_id AND mr.principal_id = m.principal_id
       JOIN acl.role_definition r
         ON r.id = mr.role_id AND r.tenant_id = mr.tenant_id
       JOIN acl.role_permission rp
         ON rp.tenant_id = r.tenant_id AND rp.role_id = r.id
      WHERE t.id = $1
        AND t.status = 'active'
        AND m.status = 'active'
        AND p.status = 'active'
      ORDER BY rp.permission_code`,
    [context.tenantId, context.principalId],
  );
  return Object.freeze([...new Set(result.rows.map((row) => row.permission_code))]);
}

export async function hasPermission(client, context, permissionCode) {
  assertPermissionCode(permissionCode);
  const permissions = await resolveEffectivePermissions(client, context);
  return permissions.includes(permissionCode);
}

export async function requirePermission(client, context, permissionCode) {
  if (!(await hasPermission(client, context, permissionCode))) {
    const error = new Error("permission denied");
    error.code = "ACL_PERMISSION_DENIED";
    error.statusCode = 403;
    throw error;
  }
  return true;
}
