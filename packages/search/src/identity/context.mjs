const REQUIRED = ["iss", "sub", "aud", "exp"];
const TRUSTED_CONTEXT = Symbol("acl.trusted-request-context");

function fail(message) {
  throw new TypeError(message);
}

function invalidToken(message) {
  const error = new Error(message);
  error.code = "ACL_INVALID_TOKEN";
  error.statusCode = 401;
  throw error;
}

function hasAudience(aud, expected) {
  return Array.isArray(aud) ? aud.includes(expected) : aud === expected;
}

/**
 * Resolve an authenticated request identity.
 *
 * verifyToken MUST perform cryptographic signature verification and enforce
 * the issuer's algorithm/key policy. This function performs additional
 * claim checks and verifies active ACL membership in PostgreSQL.
 *
 * Never pass request-body principal IDs here. token is the bearer credential
 * extracted by trusted HTTP middleware; tenantId is a route selection, not
 * proof of membership.
 */
export async function resolveTrustedRequestContext({
  token,
  tenantId,
  verifyToken,
  client,
  issuer,
  audience,
  now = () => Math.floor(Date.now() / 1000),
}) {
  if (typeof token !== "string" || token.length === 0) fail("token is required");
  if (typeof tenantId !== "string" || tenantId.trim() === "") fail("tenantId is required");
  if (typeof verifyToken !== "function") fail("verifyToken must be a cryptographic verifier");
  if (!client || typeof client.query !== "function") fail("client must expose query(text, values)");
  if (typeof issuer !== "string" || !issuer) fail("issuer is required");
  if (typeof audience !== "string" || !audience) fail("audience is required");

  let claims;
  try {
    claims = await verifyToken(token);
  } catch {
    invalidToken("token signature or issuer validation failed");
  }
  if (!claims || typeof claims !== "object" || Array.isArray(claims)) invalidToken("verified claims must be an object");
  for (const name of REQUIRED) {
    if (claims[name] === undefined || claims[name] === null || claims[name] === "") invalidToken(`token claim ${name} is required`);
  }
  if (claims.iss !== issuer) invalidToken("token issuer mismatch");
  if (!hasAudience(claims.aud, audience)) invalidToken("token audience mismatch");
  if (!Number.isFinite(claims.exp) || claims.exp <= now()) invalidToken("token is expired");
  if (claims.nbf !== undefined && (!Number.isFinite(claims.nbf) || claims.nbf > now())) {
    invalidToken("token is not active yet");
  }
  if (typeof claims.sub !== "string" || claims.sub.trim() === "") invalidToken("token subject is invalid");

  // Issuer-scoped stable subject prevents collisions across identity providers.
  const principalId = `oidc:${claims.iss}:${claims.sub}`;
  const membership = await client.query(
    `SELECT t.id AS tenant_id, t.tenant_key, p.id AS principal_id
       FROM acl.tenant t
       JOIN acl.tenant_membership m ON m.tenant_id = t.id
       JOIN acl.principal p ON p.id = m.principal_id
      WHERE t.tenant_key = $1
        AND t.status = 'active'
        AND m.status = 'active'
        AND p.status = 'active'
        AND p.id = $2
      LIMIT 1`,
    [tenantId, principalId],
  );
  if (membership.rows.length !== 1) {
    const error = new Error("active tenant membership required");
    error.code = "ACL_MEMBERSHIP_REQUIRED";
    throw error;
  }

  const row = membership.rows[0];
  return Object.freeze({
    [TRUSTED_CONTEXT]: true,
    principalId: row.principal_id,
    tenantId: row.tenant_id,
    tenantKey: row.tenant_key,
    issuer: claims.iss,
    subject: claims.sub,
    scopes: Object.freeze(Array.isArray(claims.scope) ? [...claims.scope] :
      (typeof claims.scope === "string" ? claims.scope.trim().split(" ").filter(Boolean) : [])),
    authenticatedAt: now(),
  });
}

export function isTrustedRequestContext(value) {
  return Boolean(value && typeof value === "object" && value[TRUSTED_CONTEXT] === true);
}
