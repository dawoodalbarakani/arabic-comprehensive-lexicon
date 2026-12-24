import test from "node:test";
import assert from "node:assert/strict";
import { createAclHttpServer } from "../src/server.mjs";
import example from "../../../examples/noun-entry.json" with { type: "json" };

const ISSUER="https://identity.example.test/";
function poolWithMembership(found=true){
 const calls=[];
 return {
  calls,
  connect:async()=>({
   query:async(sql,values)=>{
    calls.push({sql,values});
    if(sql==="BEGIN"||sql==="COMMIT"||sql==="ROLLBACK") return {rows:[]};
    if(sql.includes("SELECT DISTINCT rp.permission_code")) return {rows:[{permission_code:"entry.create"},{permission_code:"entry.read"}]};
    if(sql.includes("FROM acl.tenant t")) return {rows:found?[{
      tenant_id:values[0],tenant_key:"tenant-a",principal_id:values[1],
    }]:[]};
    if(sql.includes("SELECT DISTINCT rp.permission_code")) return {rows:[{permission_code:"entry.create"},{permission_code:"entry.read"}]};
    if(sql.includes("WITH candidates AS")) return {rows:[{
      id:"entry-1",public_id:"ACL-1",matched_text:"كتاب",matched_field:"lemma",score:900,total_count:"1",
    }]};
    return {rows:[]};
   },
   release:()=>{},
  }),
 };
}
async function start(server){
 await new Promise((resolve)=>server.listen(0,"127.0.0.1",resolve));
 return `http://127.0.0.1:${server.address().port}`;
}
async function stop(server){await new Promise((resolve,reject)=>server.close((e)=>e?reject(e):resolve()));}

test("health endpoint does not require identity or database",async()=>{
 const pool=poolWithMembership();const server=createAclHttpServer({
  pool,issuer:ISSUER,audience:"acl-api",now:()=>1000,verifyToken:async()=>{throw new Error("must not verify");},
 });
 const base=await start(server);
 try{
  const response=await fetch(base+"/healthz");
  assert.equal(response.status,200);
  assert.deepEqual(await response.json(),{status:"ok",service:"acl-api"});
  assert.equal(pool.calls.length,0);
 }finally{await stop(server);}
});

test("rejects missing bearer token before opening a database transaction",async()=>{
 const pool=poolWithMembership();const server=createAclHttpServer({
  pool,issuer:ISSUER,audience:"acl-api",now:()=>1000,verifyToken:async()=>({}),
 });
 const base=await start(server);
 try{
  const response=await fetch(base+"/v1/search?q=كتاب",{headers:{"x-acl-tenant-id":"tenant-1"}});
  assert.equal(response.status,401);
  assert.equal((await response.json()).error,"ACL_UNAUTHENTICATED");
  assert.equal(pool.calls.length,0);
 }finally{await stop(server);}
});

test("requires tenant selection header",async()=>{
 const pool=poolWithMembership();const server=createAclHttpServer({
  pool,issuer:ISSUER,audience:"acl-api",now:()=>1000,verifyToken:async()=>({}),
 });
 const base=await start(server);
 try{
  const response=await fetch(base+"/v1/search",{headers:{authorization:"Bearer token"}});
  assert.equal(response.status,400);
  assert.equal((await response.json()).error,"ACL_TENANT_REQUIRED");
 }finally{await stop(server);}
});

test("verifies membership in selected tenant before searching",async()=>{
 const pool=poolWithMembership(true);
 const server=createAclHttpServer({
  pool,issuer:ISSUER,audience:"acl-api",now:()=>1000,
  verifyToken:async(token)=>{assert.equal(token,"valid-token");return {
   iss:ISSUER,sub:"user-1",aud:"acl-api",exp:4102444800,scope:"openid profile",
  };},
 });
 const base=await start(server);
 try{
  const response=await fetch(base+"/v1/search?q=كتاب",{headers:{
   authorization:"Bearer valid-token","x-acl-tenant-id":"tenant-1",
  }});
  assert.equal(response.status,200);
  const body=await response.json();
  assert.equal(body.results[0].public_id,"ACL-1");
  assert.equal(body.pagination.total,1);
  assert.ok(pool.calls.some((call)=>call.sql.includes("set_config('acl.principal_id'")));
 }finally{await stop(server);}
});

test("rejects a principal without active tenant membership",async()=>{
 const pool=poolWithMembership(false);
 const server=createAclHttpServer({
  pool,issuer:ISSUER,audience:"acl-api",now:()=>1000,
  verifyToken:async()=>({iss:ISSUER,sub:"user-1",aud:"acl-api",exp:4102444800}),
 });
 const base=await start(server);
 try{
  const response=await fetch(base+"/v1/search?q=كتاب",{headers:{
   authorization:"Bearer valid-token","x-acl-tenant-id":"tenant-1",
  }});
  assert.equal(response.status,403);
  assert.equal((await response.json()).error,"ACL_MEMBERSHIP_REQUIRED");
  assert.equal(pool.calls.at(-1).sql,"ROLLBACK");
 }finally{await stop(server);}
});

test("maps cryptographic token verification failure to 401",async()=>{
 const pool=poolWithMembership();const server=createAclHttpServer({
  pool,issuer:ISSUER,audience:"acl-api",now:()=>1000,verifyToken:async()=>{throw new Error("invalid signature");},
 });
 const base=await start(server);
 try{
  const response=await fetch(base+"/v1/search?q=كتاب",{headers:{
   authorization:"Bearer bad-token","x-acl-tenant-id":"tenant-1",
  }});
  assert.equal(response.status,401);
  assert.equal((await response.json()).error,"ACL_INVALID_TOKEN");
  assert.equal(pool.calls.at(-1).sql,"ROLLBACK");
 }finally{await stop(server);}
});

test("rejects blank search and invalid pagination as client errors",async()=>{
 const pool=poolWithMembership();const server=createAclHttpServer({
  pool,issuer:ISSUER,audience:"acl-api",now:()=>1000,
  verifyToken:async()=>({iss:ISSUER,sub:"user-1",aud:"acl-api",exp:4102444800}),
 });
 const base=await start(server);
 try{
  const response=await fetch(base+"/v1/search?q=%20&page=0",{headers:{
   authorization:"Bearer valid-token","x-acl-tenant-id":"tenant-1",
  }});
  assert.equal(response.status,400);
  assert.equal((await response.json()).error,"ACL_INVALID_SEARCH_QUERY");
 }finally{await stop(server);}
});

test("returns 501 when import or export adapter is not configured",async()=>{
 const pool=poolWithMembership();
 const server=createAclHttpServer({
  pool,issuer:ISSUER,audience:"acl-api",now:()=>1000,exchangeAdapter:null,exchangeAdapter:null,
  verifyToken:async()=>({iss:ISSUER,sub:"user-1",aud:"acl-api",exp:4102444800}),
 });
 const base=await start(server);
 try{
  const headers={authorization:"Bearer valid-token","x-acl-tenant-id":"tenant-1"};
  const exportResponse=await fetch(base+"/v1/export",{headers});
  assert.equal(exportResponse.status,501);
  const importResponse=await fetch(base+"/v1/import",{method:"POST",headers:{...headers,"content-type":"application/x-ndjson"},body:"{}\n"});
  assert.equal(importResponse.status,501);
 }finally{await stop(server);}
});

test("exports schema-valid NDJSON through a rights-aware adapter",async()=>{
 const pool=poolWithMembership();
 async function* listEntries(){yield example;}
 const server=createAclHttpServer({
  pool,issuer:ISSUER,audience:"acl-api",now:()=>1000,
  verifyToken:async()=>({iss:ISSUER,sub:"user-1",aud:"acl-api",exp:4102444800}),
  exchangeAdapter:{listEntries:async()=>listEntries(),canExport:async()=>true},
 });
 const base=await start(server);
 try{
  const response=await fetch(base+"/v1/export",{headers:{
   authorization:"Bearer valid-token","x-acl-tenant-id":"tenant-1",
  }});
  assert.equal(response.status,200);
  assert.match(response.headers.get("content-type")??"",/application\/x-ndjson/u);
  assert.equal(response.headers.get("x-acl-export-record-count"),"1");
  const line=await response.text();
  assert.equal(JSON.parse(line).id,example.id);
 }finally{await stop(server);}
});

test("streams NDJSON import through injected persistence adapter",async()=>{
 const pool=poolWithMembership();
 const persisted=[];
 const server=createAclHttpServer({
  pool,issuer:ISSUER,audience:"acl-api",now:()=>1000,
  verifyToken:async()=>({iss:ISSUER,sub:"user-1",aud:"acl-api",exp:4102444800}),
  exchangeAdapter:{persistEntry:async(_client,entry,meta)=>{persisted.push({entry,meta});return "created";}},
 });
 const base=await start(server);
 try{
  const response=await fetch(base+"/v1/import?dryRun=true",{method:"POST",headers:{
   authorization:"Bearer valid-token","x-acl-tenant-id":"tenant-1","content-type":"application/x-ndjson",
  },body:JSON.stringify(example)+"\n"});
  assert.equal(response.status,200);
  const body=await response.json();
  assert.equal(body.imported,1);
  assert.equal(persisted[0].entry.editorial.status,"candidate");
  assert.equal(persisted[0].meta.dryRun,true);
 }finally{await stop(server);}
});
