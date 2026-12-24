import test from "node:test";
import assert from "node:assert/strict";
import { withTenantTransaction } from "../src/identity/tenant-transaction.mjs";

function fakeClient() {
  const calls = [];
  return {
    calls,
    query: async (sql, values) => { calls.push({ sql, values }); return { rows: [] }; },
  };
}

test("sets transaction-local tenant and principal context before callback", async () => {
  const client = fakeClient();
  const value = await withTenantTransaction(client, {
    tenantId: "tenant-uuid", principalId: "principal-1",
  }, async (tx) => {
    assert.equal(tx, client);
    assert.equal(client.calls.length, 2);
    assert.equal(client.calls[0].sql, "BEGIN");
    assert.match(client.calls[1].sql, /set_config\('acl\.tenant_id'/u);
    assert.deepEqual(client.calls[1].values, ["tenant-uuid", "principal-1"]);
    return 42;
  });
  assert.equal(value, 42);
  assert.equal(client.calls.at(-1).sql, "COMMIT");
});

test("rolls back when callback fails", async () => {
  const client = fakeClient();
  await assert.rejects(withTenantTransaction(client, { tenantId: "tenant-uuid" }, async () => {
    throw new Error("failure");
  }), /failure/);
  assert.equal(client.calls.at(-1).sql, "ROLLBACK");
});

test("requires tenant context and operation", async () => {
  const client = fakeClient();
  await assert.rejects(withTenantTransaction(client, {}, async () => {}), /tenantId/);
  await assert.rejects(withTenantTransaction(client, { tenantId: "x" }, null), /operation/);
});

test("releases pooled client after completion", async () => {
  const client = fakeClient();
  let released = false;
  const pool = { connect: async () => ({ ...client, release: () => { released = true; } }) };
  await withTenantTransaction(pool, { tenantId: "tenant-uuid" }, async () => "ok");
  assert.equal(released, true);
});
