import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { resolveTrustedRequestContext } from "../src/identity/context.mjs";
import { recordEditorialReview } from "../src/editorial-governance.mjs";

const claims = { iss: "https://id.example", sub: "reviewer-2", aud: "acl", exp: 5000 };
async function trustedContext(principalId = "reviewer-2") {
  return resolveTrustedRequestContext({
    token: "verified", tenantId: "tenant-1", issuer: claims.iss, audience: "acl",
    now: () => 1000, verifyToken: async () => ({ ...claims, sub: principalId }),
    client: { query: async (_sql, values) => ({ rows: [{
      tenant_id: values[0], tenant_key: "tenant-a", principal_id: values[1],
    }] }) },
  });
}
function mockClient({status="under_review", version=4, submitter="oidc:https://id.example:editor-1", firstReviewer="oidc:https://id.example:reviewer-2", permission="entry.review"}={}) {
  const calls=[];
  const payload={id:"ACL-1",editorial:{status},metadata:{revision:version,updatedAt:"2026-12-24T00:00:00.000Z"}};
  const client={calls,query:async(sql,values)=>{
    calls.push({sql,values});
    if(sql.includes("SELECT DISTINCT rp.permission_code")) return {rows:permission?[{permission_code:permission}]:[]};
    if(sql.includes("FROM acl.lexical_entry e") && sql.includes("entry_exchange_payload")) return {rows:[{id:"entry-1",public_id:"ACL-1",editorial_status:status,version_no:version,payload}]};
    if(sql.includes("FROM acl.editorial_review_cycle")) return {rows:[{id:"cycle-1",submitted_by:submitter}]};
    if(sql.includes("stage='review'")) return {rows:firstReviewer?[{reviewer_id:firstReviewer}]:[]};
    if(sql.includes("INSERT INTO acl.editorial_review_decision")) return {rows:[{id:"decision-1",event_at:"2026-12-24T00:00:00.000Z"}]};
    if(sql.includes("UPDATE acl.lexical_entry")) return {rows:[{public_id:"ACL-1",editorial_status:values[0],version_no:version+1,updated_at:"2026-12-24T01:00:00.000Z"}]};
    if(sql.includes("UPDATE acl.entry_exchange_payload")) return {rows:[]};
    if(sql.includes("UPDATE acl.editorial_review_cycle")) return {rows:[]};
    if(sql.includes("INSERT INTO acl.editorial_event")) return {rows:[{id:"event-1",event_at:"2026-12-24T01:00:00.000Z"}]};
    return {rows:[]};
  }};
  return client;
}

test("independent reviewer approves and atomically advances the entry",async()=>{
  const context=await trustedContext("reviewer-2");
  const client=mockClient();
  const result=await recordEditorialReview(client,context,"ACL-1",{expectedVersion:4,decision:"approve",note:"Reviewed"});
  assert.equal(result.stage,"review");
  assert.equal(result.entry.editorial_status,"approved");
  assert.equal(result.entry.version_no,5);
  assert.ok(client.calls.some(x=>x.sql.includes("INSERT INTO acl.editorial_review_decision")));
  assert.ok(client.calls.some(x=>x.sql.includes("UPDATE acl.entry_exchange_payload")));
  assert.ok(client.calls.some(x=>x.sql.includes("UPDATE acl.editorial_review_cycle")));
  const payloadWrite=client.calls.find(x=>x.sql.includes("UPDATE acl.entry_exchange_payload"));
  const payload=JSON.parse(payloadWrite.values[0]);
  assert.equal(payload.editorial.status,"approved");
  assert.equal(payload.metadata.revision,5);
  assert.equal(payloadWrite.values[1],createHash("sha256").update(payloadWrite.values[0],"utf8").digest("hex"));
});

test("submitter cannot review their own entry",async()=>{
  const context=await trustedContext("editor-1");
  const client=mockClient();
  await assert.rejects(
    recordEditorialReview(client,context,"ACL-1",{expectedVersion:4,decision:"approve"}),
    error=>error.code==="ACL_MAKER_CHECKER_VIOLATION" && error.statusCode===403,
  );
  assert.equal(client.calls.some(x=>x.sql.includes("INSERT INTO acl.editorial_review_decision")),false);
});

test("arbitrator must differ from the first reviewer",async()=>{
  const context=await trustedContext("reviewer-2");
  const client=mockClient({status:"under_arbitration",firstReviewer:"oidc:https://id.example:reviewer-2"});
  await assert.rejects(
    recordEditorialReview(client,context,"ACL-1",{expectedVersion:4,decision:"approve"}),
    error=>error.code==="ACL_ARBITRATOR_INDEPENDENCE_REQUIRED",
  );
});

test("a third principal can resolve arbitration",async()=>{
  const context=await trustedContext("arbitrator-3");
  const client=mockClient({status:"under_arbitration",firstReviewer:"reviewer-2"});
  const result=await recordEditorialReview(client,context,"ACL-1",{expectedVersion:4,decision:"approve"});
  assert.equal(result.stage,"arbitration");
  assert.equal(result.entry.editorial_status,"approved");
});

test("review decisions require the current entry version",async()=>{
  const context=await trustedContext();
  const client=mockClient({version:4});
  await assert.rejects(
    recordEditorialReview(client,context,"ACL-1",{expectedVersion:3,decision:"approve"}),
    error=>error.code==="ACL_VERSION_CONFLICT",
  );
});

test("arbitration cannot be escalated a second time",async()=>{
  const context=await trustedContext("arbitrator-3");
  const client=mockClient({status:"under_arbitration",firstReviewer:"reviewer-2"});
  await assert.rejects(
    recordEditorialReview(client,context,"ACL-1",{expectedVersion:4,decision:"arbitrate"}),
    error=>error.code==="ACL_INVALID_REVIEW",
  );
});
