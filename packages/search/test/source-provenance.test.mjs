import test from "node:test";
import assert from "node:assert/strict";
import { resolveTrustedRequestContext } from "../src/identity/context.mjs";
import {
  createAttestation, createSource, isSourceExportable, linkAttestationToSense,
  reviewAttestation, updateSourceRights, verifySource,
} from "../src/source-provenance.mjs";

const claims = { iss: "https://id.example", sub: "source-editor", aud: "acl", exp: 5000 };
async function context() {
  return resolveTrustedRequestContext({
    token: "verified", tenantId: "tenant-1", issuer: claims.iss, audience: "acl",
    now: () => 1000, verifyToken: async () => claims,
    client: { query: async (_sql, values) => ({ rows: [{
      tenant_id: values[0], tenant_key: "tenant-a", principal_id: values[1],
    }] }) },
  });
}
function permittedClient() {
  const calls=[];
  return { calls, query: async (sql, values) => {
    calls.push({sql,values});
    if (sql.includes("SELECT DISTINCT rp.permission_code")) return {rows:[{permission_code:"source.manage"},{permission_code:"entry.edit"}]};
    if (sql.includes("SELECT id, rights_status")) return {rows:[{id:"source-1",rights_status:"unknown"}]};
    if (sql.includes("INSERT INTO acl.source_rights_event")) return {rows:[{id:"event-1"}]};
    if (sql.includes("INSERT INTO acl.source")) return {rows:[{id:"source-1",public_id:"SRC-1",title:"Test",rights_status:values[9],license_name:values[10],verification_status:"unverified"}]};
    if (sql.includes("SELECT id FROM acl.source")) return {rows:[{id:"source-1"}]};
    if (sql.includes("INSERT INTO acl.attestation_sense")) return {rows:[{attestation_id:"att-1",sense_id:"sense-1"}]};
    if (sql.includes("INSERT INTO acl.attestation")) return {rows:[{id:"att-1",public_id:"ATT-1",review_status:"candidate",text_sha256:values[9]}]};
    if (sql.includes("INSERT INTO acl.attestation_sense")) return {rows:[{attestation_id:"att-1",sense_id:"sense-1"}]};
    if (sql.includes("UPDATE acl.source") && sql.includes("verification_status=$1")) return {rows:[{id:"source-1",verification_status:values[0]}]};
    if (sql.includes("UPDATE acl.attestation")) return {rows:[{id:"att-1",review_status:values[0]}]};
    if (sql.includes("UPDATE acl.source")) return {rows:[{id:"source-1",rights_status:values[0],license_name:values[1]}]};
    return {rows:[]};
  }};
}

test("creates source with rights metadata under source.manage", async () => {
  const trusted=await context(); const client=permittedClient();
  const result=await createSource(client,trusted,{
    publicId:"SRC-1",sourceType:"book",title:"معجم تجريبي",rightsStatus:"open_license",licenseName:"CC BY 4.0",
  });
  assert.equal(result.rights_status,"open_license");
  assert.equal(client.calls.at(-1).values[12],"tenant-1");
});

test("requires license evidence for open-license and permission-granted sources", async () => {
  const trusted=await context(); const client=permittedClient();
  await assert.rejects(createSource(client,trusted,{
    publicId:"SRC-2",sourceType:"book",title:"Title",rightsStatus:"open_license",
  }),/licenseName/u);
});

test("records rights changes as an audit event", async () => {
  const trusted=await context(); const client=permittedClient();
  await updateSourceRights(client,trusted,"source-1",{
    rightsStatus:"restricted",rightsNote:"Permission not established",
  });
  assert.ok(client.calls.some((call)=>call.sql.includes("INSERT INTO acl.source_rights_event")));
});

test("creates short attestation excerpts and rejects oversized quotations", async () => {
  const trusted=await context(); const client=permittedClient();
  const result=await createAttestation(client,trusted,{
    publicId:"ATT-1",sourceId:"source-1",originalText:"هذا شاهد قصير",locator:"ص 12",
  });
  assert.equal(result.review_status,"candidate");
  await assert.rejects(createAttestation(client,trusted,{
    publicId:"ATT-2",sourceId:"source-1",originalText:"ع".repeat(1001),locator:"ص 13",
  }),/1000 Unicode code points/u);
});

test("links attestations only within the active tenant", async () => {
  const trusted=await context(); const client=permittedClient();
  const result=await linkAttestationToSense(client,trusted,"att-1","sense-1");
  assert.equal(result.sense_id,"sense-1");
});

test("supports source and attestation review lifecycle", async () => {
  const trusted=await context(); const client=permittedClient();
  assert.equal((await verifySource(client,trusted,"source-1","metadata_verified")).verification_status,"metadata_verified");
  assert.equal((await reviewAttestation(client,trusted,"att-1","verified")).review_status,"verified");
});

test("public export requires explicit rights evidence", () => {
  assert.equal(isSourceExportable({rights_status:"public_domain"}),true);
  assert.equal(isSourceExportable({rights_status:"open_license",license_name:"CC BY 4.0"}),true);
  assert.equal(isSourceExportable({rights_status:"permission_granted",license_name:"PERM-123"}),true);
  assert.equal(isSourceExportable({rights_status:"unknown"}),false);
  assert.equal(isSourceExportable({rights_status:"restricted"}),false);
});
