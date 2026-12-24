import test from "node:test";
import assert from "node:assert/strict";
import { updateEditorialEntry } from "../../search/src/editorial-write.mjs";
import { resolveTrustedRequestContext } from "../../search/src/identity/context.mjs";

const issuer = "https://identity.example.test/";
const claims = { iss:issuer,sub:"editor-1",aud:"acl-api",exp:4102444800 };
async function context(client) {
  return resolveTrustedRequestContext({token:"verified",tenantId:"tenant-a",verifyToken:async()=>claims,client,issuer,audience:"acl-api"});
}
function fixtureClient() {
  const calls=[];
  const payload={id:"ACL-ENTRY-1",schemaVersion:"1.0",entryType:"word",lemma:{text:"كتاب",normalizedSearchKey:"كتاب",language:"ar",script:"Arab"},forms:[],senses:[{id:"ACL-SENSE-1",definition:{ar:"تعريف قديم"},status:"draft"}],editorial:{status:"draft"},metadata:{revision:3,updatedAt:"2026-01-01T00:00:00.000Z"}};
  return {calls,async query(sql,values=[]) {
    calls.push({sql,values});
    if(sql.includes("FROM acl.tenant t")) return {rows:[{tenant_id:"tenant-a",tenant_key:"tenant-a",principal_id:"oidc:"+issuer+"editor-1"}]};
    if(sql.includes("SELECT DISTINCT rp.permission_code")) return {rows:[{permission_code:"entry.edit"}]};
    if(sql.includes("FROM acl.lexical_entry e JOIN acl.lemma")) return {rows:[{id:"entry-uuid",public_id:"ACL-ENTRY-1",editorial_status:"draft",version_no:3,lemma_text:"كتاب",payload}]};
    if(sql.includes("UPDATE acl.lexical_entry SET version_no")) return {rows:[{public_id:"ACL-ENTRY-1",editorial_status:"draft",version_no:4,updated_at:new Date("2026-12-24T00:00:00.000Z")}]};
    if(sql.includes("RETURNING id,event_at")) return {rows:[{id:"event-1",event_at:new Date("2026-12-24T00:00:00.000Z")}]};
    if(sql.includes("RETURNING id,public_id,status")) return {rows:[{id:"sense-uuid",public_id:values[0],status:"draft"}]};
    if(sql.includes("RETURNING public_id")) return {rows:[{public_id:values[0]}]};
    return {rows:[]};
  }};
}
test("updates lemma, form, sense definitions and exchange snapshot with audit/version",async()=>{
  const client=fixtureClient(),ctx=await context(client);
  const result=await updateEditorialEntry(client,ctx,"ACL-ENTRY-1",{expectedVersion:3,patch:{
    lemma:{text:"كِتاب"},forms:[{id:"ACL-FORM-1",text:"كُتُب",formType:"inflected",features:{number:"plural"}}],
    senses:[{id:"ACL-SENSE-1",definition:{ar:"مجموعة أوراق مكتوبة",en:"A written work"},partOfSpeech:"noun"}],
  }});
  assert.equal(result.entry.version_no,4); assert.deepEqual(result.changedFields,["lemma","forms","senses"]);
  for(const fragment of ["UPDATE acl.lemma","INSERT INTO acl.lexical_form","DELETE FROM acl.definition","UPDATE acl.entry_exchange_payload","INSERT INTO acl.editorial_event"]) assert.ok(client.calls.some((call)=>call.sql.includes(fragment)),fragment);
});
test("rejects stale optimistic version before content writes",async()=>{
  const client=fixtureClient(),ctx=await context(client);
  await assert.rejects(updateEditorialEntry(client,ctx,"ACL-ENTRY-1",{expectedVersion:2,patch:{lemma:{text:"مختلف"}}}),(e)=>e.code==="ACL_VERSION_CONFLICT"&&e.statusCode===409);
  assert.equal(client.calls.some((call)=>call.sql.includes("UPDATE acl.lemma")),false);
});
test("rejects unsupported fields and malformed definitions",async()=>{
  const client=fixtureClient(),ctx=await context(client);
  await assert.rejects(updateEditorialEntry(client,ctx,"ACL-ENTRY-1",{expectedVersion:3,patch:{editorialStatus:"published"}}),(e)=>e.code==="ACL_INVALID_EDITORIAL_PATCH");
  await assert.rejects(updateEditorialEntry(client,ctx,"ACL-ENTRY-1",{expectedVersion:3,patch:{senses:[{id:"S-1",definition:{ar:""}}]}}),(e)=>e.code==="ACL_INVALID_EDITORIAL_PATCH");
});
test("does not reveal entries outside the active tenant",async()=>{
  const client=fixtureClient(),ctx=await context(client);
  client.query=async(sql)=>sql.includes("SELECT DISTINCT rp.permission_code")?{rows:[{permission_code:"entry.edit"}]}:sql.includes("FROM acl.lexical_entry e JOIN acl.lemma")?{rows:[]}:{rows:[]};
  await assert.rejects(updateEditorialEntry(client,ctx,"ACL-OTHER-TENANT",{expectedVersion:1,patch:{lemma:{text:"نص"}}}),(e)=>e.code==="ACL_ENTRY_NOT_FOUND"&&e.statusCode===404);
});
