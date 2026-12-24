import test from "node:test";
import assert from "node:assert/strict";
import { resolveTrustedRequestContext } from "../src/identity/context.mjs";
import { hasPermission, requirePermission, resolveEffectivePermissions } from "../src/authorization.mjs";

const claims = { iss: "https://id.example", sub: "subject-1", aud: "acl", exp: 5000 };
async function context() {
  return resolveTrustedRequestContext({
    token: "verified",
    tenantId: "tenant-1",
    issuer: claims.iss,
    audience: "acl",
    now: () => 1000,
    verifyToken: async () => claims,
    client: { query: async (_sql, values) => ({
      rows: [{ tenant_id: values[0], tenant_key: "tenant-a", principal_id: values[1] }],
    }) },
  });
}

test("resolves distinct active role permissions for verified context", async () => {
  const trusted = await context();
  const calls = [];
  const client = { query: async (sql, values) => {
    calls.push({ sql, values });
    return { rows: [{ permission_code: "entry.read" }, { permission_code: "entry.search" }, { permission_code: "entry.search" }] };
  } };
  assert.deepEqual(await resolveEffectivePermissions(client, trusted), ["entry.read", "entry.search"]);
  assert.deepEqual(calls[0].values, ["tenant-1", "oidc:https://id.example:subject-1"]);
  assert.match(calls[0].sql, /m\.status = 'active'/u);
});

test("denies forged request context", async () => {
  await assert.rejects(resolveEffectivePermissions({ query: async () => ({ rows: [] }) }, {
    principalId: "forged", tenantId: "tenant-1",
  }), /verified ACL request context/);
});

test("hasPermission and requirePermission enforce deny-by-default", async () => {
  const trusted = await context();
  const client = { query: async () => ({ rows: [{ permission_code: "entry.search" }] }) };
  assert.equal(await hasPermission(client, trusted, "entry.search"), true);
  assert.equal(await hasPermission(client, trusted, "entry.publish"), false);
  await assert.rejects(requirePermission(client, trusted, "entry.publish"),
    (error) => error.code === "ACL_PERMISSION_DENIED" && error.statusCode === 403);
});

test("rejects malformed permission codes", async () => {
  const trusted = await context();
  await assert.rejects(hasPermission({ query: async () => ({ rows: [] }) }, trusted, "DROP TABLE"));
});
