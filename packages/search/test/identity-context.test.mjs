import test from "node:test";
import assert from "node:assert/strict";
import { resolveTrustedRequestContext } from "../src/identity/context.mjs";

const validClaims = {
  iss: "https://identity.example.test/",
  sub: "user-123",
  aud: ["acl-api"],
  exp: 2000,
  scope: "openid profile",
};
const options = {
  token: "opaque-token",
  tenantId: "tenant-id",
  issuer: validClaims.iss,
  audience: "acl-api",
  now: () => 1000,
  verifyToken: async () => validClaims,
  client: { query: async (_sql, values) => ({
    rows: values[1] === "oidc:https://identity.example.test/:user-123"
      ? [{ tenant_id: "tenant-id", tenant_key: "tenant-a", principal_id: values[1] }]
      : [],
  }) },
};

test("resolves issuer-scoped subject only after verified claims and active membership", async () => {
  const context = await resolveTrustedRequestContext(options);
  assert.equal(context.principalId, "oidc:https://identity.example.test/:user-123");
  assert.equal(context.tenantId, "tenant-id");
  assert.deepEqual(context.scopes, ["openid", "profile"]);
  assert.equal(Object.isFrozen(context), true);
});

test("rejects missing token and verifier", async () => {
  await assert.rejects(resolveTrustedRequestContext({ ...options, token: "" }), /token is required/);
  await assert.rejects(resolveTrustedRequestContext({ ...options, verifyToken: null }), /cryptographic verifier/);
});

test("rejects issuer and audience mismatch", async () => {
  await assert.rejects(resolveTrustedRequestContext({
    ...options, verifyToken: async () => ({ ...validClaims, iss: "https://evil.test" }),
  }), /issuer mismatch/);
  await assert.rejects(resolveTrustedRequestContext({
    ...options, verifyToken: async () => ({ ...validClaims, aud: "other-api" }),
  }), /audience mismatch/);
});

test("rejects expired and not-yet-valid tokens", async () => {
  await assert.rejects(resolveTrustedRequestContext({
    ...options, verifyToken: async () => ({ ...validClaims, exp: 1000 }),
  }), /expired/);
  await assert.rejects(resolveTrustedRequestContext({
    ...options, verifyToken: async () => ({ ...validClaims, nbf: 1001 }),
  }), /not active yet/);
});

test("rejects absent or inactive tenant membership", async () => {
  await assert.rejects(resolveTrustedRequestContext({
    ...options, client: { query: async () => ({ rows: [] }) },
  }), (error) => error.code === "ACL_MEMBERSHIP_REQUIRED");
});

test("does not accept principal IDs supplied outside the verified subject", async () => {
  const context = await resolveTrustedRequestContext({
    ...options,
    principalId: "attacker-controlled",
    verifyToken: async () => ({ ...validClaims, principalId: "attacker-controlled" }),
  });
  assert.notEqual(context.principalId, "attacker-controlled");
});

test("rejects malformed claims", async () => {
  await assert.rejects(resolveTrustedRequestContext({
    ...options, verifyToken: async () => ({ sub: "x" }),
  }), /claim iss is required/);
});
