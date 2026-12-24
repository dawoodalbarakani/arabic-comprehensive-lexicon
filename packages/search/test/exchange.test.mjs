import test from "node:test";
import assert from "node:assert/strict";
import example from "../../../examples/noun-entry.json" with { type: "json" };
import { resolveTrustedRequestContext } from "../src/identity/context.mjs";
import {
  AclExchangeError, exportAclEntries, importAclEntries, validateAclEntryV1,
} from "../src/exchange.mjs";

const claims={iss:"https://id.example",sub:"import-user",aud:"acl",exp:5000};
async function context(){
 return resolveTrustedRequestContext({
  token:"verified",tenantId:"tenant-1",issuer:claims.iss,audience:"acl",
  now:()=>1000,verifyToken:async()=>claims,
  client:{query:async(_sql,values)=>({rows:[{tenant_id:values[0],tenant_key:"tenant-a",principal_id:values[1]}]})},
 });
}
async function* entries(items){for(const item of items) yield item;}
async function* lines(items){for(const item of items) yield item;}

test("validates the complete ACL-ENTRY v1.0 example against JSON Schema",()=>{
 assert.equal(validateAclEntryV1(example),example);
});

test("rejects invalid schema records with actionable validation errors",()=>{
 assert.throws(()=>validateAclEntryV1({...example,schemaVersion:"2.0"}),
  (error)=>error instanceof AclExchangeError && error.code==="ACL_SCHEMA_VALIDATION_FAILED" && error.details.length>0);
});

test("exports NDJSON with a rights gate and SHA-256 manifest",async()=>{
 let manifest;
 const chunks=[];
 for await(const chunk of exportAclEntries(entries([example]),{
  canExport:async()=>true,onManifest:async(value)=>{manifest=value;},
 })) chunks.push(chunk);
 assert.equal(chunks.length,1);
 assert.equal(chunks[0].endsWith("\n"),true);
 assert.equal(JSON.parse(chunks[0]).id,example.id);
 assert.equal(manifest.recordCount,1);
 assert.equal(manifest.sha256.length,64);
});

test("blocks export when source rights are not approved",async()=>{
 const iterator=exportAclEntries(entries([example]),{canExport:async()=>false});
 await assert.rejects(iterator.next(),(error)=>error.code==="ACL_EXPORT_RIGHTS_DENIED");
});

test("imports only as candidate and requires trusted context",async()=>{
 const trusted=await context();
 const seen=[];
 const result=await importAclEntries(lines([JSON.stringify(example)]),{
  context:trusted,persistEntry:async(entry,meta)=>{seen.push({entry,meta});return "created";},
 });
 assert.equal(result.imported,1);
 assert.equal(seen[0].entry.editorial.status,"candidate");
 assert.equal(seen[0].meta.originalEditorialStatus,"draft");
 assert.equal(seen[0].meta.requiresHumanReview,true);
 assert.equal(seen[0].meta.effectiveEditorialStatus,"candidate");
});

test("rejects forged context and duplicate identifiers",async()=>{
 await assert.rejects(importAclEntries(lines([JSON.stringify(example)]),{
  context:{tenantId:"tenant-1",principalId:"forged"},persistEntry:async()=>{},
 }),/verified ACL request context/u);
 const trusted=await context();
 await assert.rejects(importAclEntries(lines([JSON.stringify(example),JSON.stringify(example)]),{
  context:trusted,persistEntry:async()=>{},
 }),(error)=>error.code==="ACL_DUPLICATE_ENTRY_ID" && error.lineNumber===2);
});

test("reports malformed JSON and oversized lines with line numbers",async()=>{
 const trusted=await context();
 await assert.rejects(importAclEntries(lines(["{bad json"]),{
  context:trusted,persistEntry:async()=>{},
 }),(error)=>error.code==="ACL_INVALID_JSON" && error.lineNumber===1);
 await assert.rejects(importAclEntries(lines(["x".repeat(100)]),{
  context:trusted,persistEntry:async()=>{},maxRecordBytes:10,
 }),(error)=>error.code==="ACL_RECORD_TOO_LARGE" && error.lineNumber===1);
});

test("dry-run is forwarded to the persistence adapter",async()=>{
 const trusted=await context();let dryRunSeen=false;
 const result=await importAclEntries(lines([JSON.stringify(example)]),{
  context:trusted,dryRun:true,persistEntry:async(_entry,meta)=>{dryRunSeen=meta.dryRun;return "validated";},
 });
 assert.equal(dryRunSeen,true);
 assert.equal(result.dryRun,true);
});
