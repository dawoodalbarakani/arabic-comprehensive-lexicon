import test from "node:test";
import assert from "node:assert/strict";
import { createAclHttpServer } from "../src/server.mjs";

const ISSUER="https://identity.example.test/";
function poolWithMembership(found=true){
 const calls=[];
 return {
  calls,
  connect:async()=>({
   query:async(sql,values)=>{
    calls.push({sql,values});
    if(sql==="BEGIN"||sql==="COMMIT"||sql==="ROLLBACK") return {rows:[]};
    if(sql.includes("FROM acl.tenant t")) return {rows:found?[{
      tenant_id:values[0],tenant_key:"tenant-a",principal_id:values[1],
    }]:[]};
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
