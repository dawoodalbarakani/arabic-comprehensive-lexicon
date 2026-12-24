import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { generateKeyPair, exportJWK, SignJWT } from "jose";
import { createOidcVerifier } from "../src/oidc.mjs";

test("requires HTTPS JWKS URI except explicit localhost test mode",()=>{
 assert.throws(()=>createOidcVerifier({
  jwksUri:"http://jwks.example.test/keys",issuer:"https://issuer.example.test",audience:"acl",
 }),/HTTPS/u);
 assert.throws(()=>createOidcVerifier({
  jwksUri:"https://user:password@jwks.example.test/keys",issuer:"https://issuer.example.test",audience:"acl",
 }),/credentials/u);
});

test("verifies JWT signature, issuer, audience and expiry against remote JWKS",async()=>{
 const {publicKey,privateKey}=await generateKeyPair("RS256");
 const jwk=await exportJWK(publicKey);
 jwk.kid="acl-test-key";jwk.alg="RS256";jwk.use="sig";
 const jwksServer=createServer((req,res)=>{
  if(req.url!=="/jwks"){res.writeHead(404).end();return;}
  const body=JSON.stringify({keys:[jwk]});
  res.writeHead(200,{"content-type":"application/json","cache-control":"public, max-age=60"});
  res.end(body);
 });
 await new Promise((resolve)=>jwksServer.listen(0,"127.0.0.1",resolve));
 const jwksUri="http://127.0.0.1:"+jwksServer.address().port+"/jwks";
 try{
  const verifier=createOidcVerifier({
   jwksUri,issuer:"https://issuer.example.test",audience:"acl-api",
   allowInsecureLocalhost:true,clockTolerance:0,
  });
  const token=await new SignJWT({scope:"openid profile"})
   .setProtectedHeader({alg:"RS256",kid:"acl-test-key"})
   .setIssuer("https://issuer.example.test")
   .setAudience("acl-api")
   .setSubject("user-1")
   .setIssuedAt()
   .setExpirationTime("5m")
   .sign(privateKey);
  const claims=await verifier(token);
  assert.equal(claims.sub,"user-1");
  assert.equal(claims.iss,"https://issuer.example.test");
  assert.equal(claims._aclSigningKeyId,"acl-test-key");

  const tampered=token.slice(0,-2)+"xx";
  await assert.rejects(verifier(tampered));
 }finally{
  await new Promise((resolve)=>jwksServer.close(resolve));
 }
});

test("rejects multiple audiences without matching azp",async()=>{
 const {publicKey,privateKey}=await generateKeyPair("RS256");
 const jwk=await exportJWK(publicKey);jwk.kid="acl-test-key";jwk.alg="RS256";jwk.use="sig";
 const server=createServer((_req,res)=>{res.writeHead(200,{"cache-control":"max-age=60"});res.end(JSON.stringify({keys:[jwk]}));});
 await new Promise((resolve)=>server.listen(0,"127.0.0.1",resolve));
 try{
  const verify=createOidcVerifier({jwksUri:"http://127.0.0.1:"+server.address().port,issuer:"https://issuer.example.test",audience:"acl-api",allowInsecureLocalhost:true});
  const token=await new SignJWT({})
   .setProtectedHeader({alg:"RS256",kid:"acl-test-key"})
   .setIssuer("https://issuer.example.test")
   .setAudience(["acl-api","other-api"])
   .setSubject("user-1").setIssuedAt().setExpirationTime("5m").sign(privateKey);
  await assert.rejects(verify(token),/authorized party/u);
  const singleAudienceWrongAzp=await new SignJWT({azp:"other-client"})
   .setProtectedHeader({alg:"RS256",kid:"acl-test-key"})
   .setIssuer("https://issuer.example.test")
   .setAudience("acl-api")
   .setSubject("user-1").setIssuedAt().setExpirationTime("5m").sign(privateKey);
  await assert.rejects(verify(singleAudienceWrongAzp),/authorized party/u);
 }finally{await new Promise((resolve)=>server.close(resolve));}
});
