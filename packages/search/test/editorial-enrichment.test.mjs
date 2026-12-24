import test from "node:test";
import assert from "node:assert/strict";
import { updateEditorialEntry } from "../src/editorial-write.mjs";
import { resolveTrustedRequestContext } from "../src/identity/context.mjs";

const issuer="https://identity.example.test/";
const claims={iss:issuer,sub:"editor-1",aud:"acl-api",exp:4102444800};
async function context(client){return resolveTrustedRequestContext({token:"verified",tenantId:"tenant-a",verifyToken:async()=>claims,client,issuer,audience:"acl-api"});}
function fixtureClient(){
 const calls=[];
 const payload={id:"ACL-ENTRY-ENRICH",schemaVersion:"1.0",entryType:"word",lemma:{text:"كتاب",normalizedSearchKey:"كتاب",language:"ar",script:"Arab"},forms:[],senses:[{id:"ACL-SENSE-ENRICH",definition:{ar:"قديم"},status:"draft"}],roots:[],morphology:[],pronunciations:[],etymologies:[],relations:[],tags:[],editorial:{status:"draft"},metadata:{revision:1,updatedAt:"2026-01-01T00:00:00.000Z"}};
 return {calls,async query(sql,values=[]){
  calls.push({sql,values});
  if(sql.includes("SELECT DISTINCT rp.permission_code"))return {rows:[{permission_code:"entry.edit"}]};
  if(sql.includes("FROM acl.tenant t"))return {rows:[{tenant_id:"tenant-a",tenant_key:"tenant-a",principal_id:"oidc:"+issuer+"editor-1"}]};
  if(sql.includes("FROM acl.lexical_entry e JOIN acl.lemma"))return {rows:[{id:"entry-uuid",public_id:"ACL-ENTRY-ENRICH",editorial_status:"draft",version_no:1,payload}]};
  if(sql.includes("INSERT INTO acl.root"))return {rows:[{id:"root-uuid"}]};
  if(sql.includes("SELECT id,root_type FROM acl.root"))return {rows:[{id:"root-uuid",root_type:"consonantal"}]};
  if(sql.includes("SELECT id FROM acl.root WHERE language_code='ar'"))return {rows:[{id:"root-uuid"}]};
  if(sql.includes("INSERT INTO acl.morphology_analysis"))return {rows:[{id:"morph-uuid"}]};
  if(sql.includes("INSERT INTO acl.pronunciation"))return {rows:[{id:"pron-uuid"}]};
  if(sql.includes("RETURNING id,public_id,status"))return {rows:[{id:"sense-uuid",public_id:values[0],status:"draft"}]};
  if(sql.includes("INSERT INTO acl.etymology_hypothesis"))return {rows:[]};
  if(sql.includes("INSERT INTO acl.entry_tag"))return {rows:[{tag_id:"tag-uuid"}]};
  if(sql.includes("SELECT id FROM acl.sense WHERE public_id"))return {rows:[{id:"sense-uuid"}]};
  if(sql.includes("INSERT INTO acl.sense_tag"))return {rows:[{tag_id:"domain-tag"}]};
  if(sql.includes("UPDATE acl.lexical_entry SET version_no"))return {rows:[{public_id:"ACL-ENTRY-ENRICH",editorial_status:"draft",version_no:2,updated_at:new Date("2026-12-24T00:00:00.000Z")}]};
  if(sql.includes("RETURNING id,event_at"))return {rows:[{id:"event-1",event_at:new Date("2026-12-24T00:00:00.000Z")}]};
  if(sql.includes("UPDATE acl.entry_exchange_payload"))return {rows:[]};
  return {rows:[]};
 }};
}
test("persists root, morphology, pronunciation, etymology and controlled tags atomically",async()=>{
 const client=fixtureClient(),ctx=await context(client);
 const result=await updateEditorialEntry(client,ctx,"ACL-ENTRY-ENRICH",{expectedVersion:1,patch:{
  roots:[{text:"ك ت ب",rootType:"consonantal",relationType:"root_of",confidence:0.95,certainty:"E2"}],
  morphology:[{analysisType:"root_pattern",root:"ك ت ب",pattern:"فِعال",confidence:0.9}],
  pronunciations:[{system:"IPA",value:"/kiˈtaːb/",variety:"الفصحى المعاصرة"}],
  etymologies:[{classification:"inherited_arabic",certainty:"E3",explanation:"فرضية تحتاج مراجعة",sourceIds:[]}],
  tags:[{vocabulary:"domain",code:"language"}],
  senses:[{id:"ACL-SENSE-ENRICH",definition:{ar:"تعريف جديد"},domains:["education"]}],
 }});
 assert.equal(result.entry.version_no,2);
 for(const fragment of ["SELECT id,root_type FROM acl.root","INSERT INTO acl.entry_root","INSERT INTO acl.morphology_analysis","INSERT INTO acl.pronunciation","INSERT INTO acl.etymology_hypothesis","INSERT INTO acl.entry_tag","INSERT INTO acl.sense_tag","UPDATE acl.entry_exchange_payload","INSERT INTO acl.editorial_event"])assert.ok(client.calls.some(c=>c.sql.includes(fragment)),fragment);
 assert.deepEqual(result.changedFields,["senses","roots","morphology","pronunciations","etymologies","tags","senseTags"]);
});
test("rejects invalid enrichment classifications and unsupported vocabulary",async()=>{
 const client=fixtureClient(),ctx=await context(client);
 await assert.rejects(updateEditorialEntry(client,ctx,"ACL-ENTRY-ENRICH",{expectedVersion:1,patch:{etymologies:[{classification:"speculative",certainty:"E9"}]}}),(e)=>e.code==="ACL_INVALID_EDITORIAL_PATCH");
 await assert.rejects(updateEditorialEntry(client,ctx,"ACL-ENTRY-ENRICH",{expectedVersion:1,patch:{tags:[{vocabulary:"uncontrolled",code:"x"}]}}),(e)=>e.code==="ACL_INVALID_EDITORIAL_PATCH");
});
test("rejects cross-tenant relation targets without inserting a relation",async()=>{
 const client=fixtureClient(),ctx=await context(client);
 client.query=async(sql,values=[])=>{
  if(sql.includes("SELECT DISTINCT rp.permission_code"))return {rows:[{permission_code:"entry.edit"}]};
  if(sql.includes("FROM acl.tenant t"))return {rows:[{tenant_id:"tenant-a",tenant_key:"tenant-a",principal_id:"oidc:"+issuer+"editor-1"}]};
  if(sql.includes("FROM acl.lexical_entry e JOIN acl.lemma"))return {rows:[{id:"entry-uuid",public_id:"ACL-ENTRY-ENRICH",editorial_status:"draft",version_no:1,payload:{lemma:{text:"كتاب"},senses:[]}}]};
  if(sql.includes("SELECT id FROM acl.lexical_entry WHERE public_id"))return {rows:[]};
  return {rows:[]};
 };
 await assert.rejects(updateEditorialEntry(client,ctx,"ACL-ENTRY-ENRICH",{expectedVersion:1,patch:{relations:[{type:"synonym",targetType:"entry",targetId:"ACL-OTHER-TENANT"}]}}),(e)=>e.code==="ACL_INVALID_RELATION_TARGET"&&e.statusCode===422);
});
