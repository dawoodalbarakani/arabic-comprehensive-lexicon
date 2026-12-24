import test from "node:test";
import assert from "node:assert/strict";
import { resolveTrustedRequestContext } from "../src/identity/context.mjs";
import { transitionEditorialStatus } from "../src/editorial-workflow.mjs";

const claims = { iss: "https://id.example", sub: "editor-1", aud: "acl", exp: 5000 };
async function context() {
  return resolveTrustedRequestContext({
    token: "verified", tenantId: "tenant-1", issuer: claims.iss, audience: "acl",
    now: () => 1000, verifyToken: async () => claims,
    client: { query: async (_sql, values) => ({ rows: [{
      tenant_id: values[0], tenant_key: "tenant-a", principal_id: values[1],
    }] }) },
  });
}
function clientWithPermission(permission = "entry.edit", version = 1, status = "draft") {
  const calls = [];
  const client = { calls, query: async (sql, values) => {
    calls.push({ sql, values });
    if (sql.includes("SELECT DISTINCT rp.permission_code")) {
      return { rows: permission ? [{ permission_code: permission }] : [] };
    }
    if (sql.includes("SELECT id, public_id, editorial_status")) {
      return { rows: [{ id: "entry-id", public_id: "ACL-1", editorial_status: status, version_no: version }] };
    }
    if (sql.includes("UPDATE acl.lexical_entry")) {
      return { rows: [{ id: "entry-id", public_id: "ACL-1", editorial_status: values[0], version_no: version + 1, updated_at: "now" }] };
    }
    if (sql.includes("INSERT INTO acl.editorial_event")) {
      return { rows: [{ id: "event-id", event_at: "now" }] };
    }
    return { rows: [] };
  } };
  return client;
}

test("draft to review updates status and writes audit event", async () => {
  const trusted = await context();
  const client = clientWithPermission();
  const result = await transitionEditorialStatus(client, trusted, "ACL-1", "under_review", {
    expectedVersion: 1, note: "Ready for linguistic review",
  });
  assert.equal(result.fromStatus, "draft");
  assert.equal(result.toStatus, "under_review");
  assert.equal(result.entry.version_no, 2);
  assert.ok(client.calls.some((call) => call.sql.includes("INSERT INTO acl.editorial_event")));
});

test("publish requires entry.publish, not entry.edit", async () => {
  const trusted = await context();
  const client = clientWithPermission("entry.edit", 3, "approved");
  await assert.rejects(
    transitionEditorialStatus(client, trusted, "ACL-1", "published"),
    (error) => error.code === "ACL_PERMISSION_DENIED",
  );
});

test("rejects invalid state transitions", async () => {
  const trusted = await context();
  const client = clientWithPermission("entry.publish", 1, "draft");
  await assert.rejects(
    transitionEditorialStatus(client, trusted, "ACL-1", "published"),
    (error) => error.code === "ACL_INVALID_TRANSITION",
  );
});

test("rejects optimistic version conflicts", async () => {
  const trusted = await context();
  const client = clientWithPermission("entry.edit", 3, "draft");
  await assert.rejects(
    transitionEditorialStatus(client, trusted, "ACL-1", "under_review", { expectedVersion: 2 }),
    (error) => error.code === "ACL_VERSION_CONFLICT",
  );
});

test("does not write an event when the entry is absent", async () => {
  const trusted = await context();
  const client = clientWithPermission();
  client.query = async (sql) => {
    if (sql.includes("SELECT id, public_id, editorial_status")) return { rows: [] };
    throw new Error("unexpected write");
  };
  await assert.rejects(
    transitionEditorialStatus(client, trusted, "missing", "candidate"),
    (error) => error.code === "ACL_ENTRY_NOT_FOUND",
  );
});
