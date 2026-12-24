import { createRemoteJWKSet, jwtVerify } from "jose";

function validateHttpsUrl(value, name, { allowInsecureLocalhost = false } = {}) {
  let url;
  try { url = new URL(value); } catch { throw new TypeError(`${name} must be a valid URL`); }
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (url.protocol !== "https:" && !(allowInsecureLocalhost && local && url.protocol === "http:")) {
    throw new TypeError(`${name} must use HTTPS`);
  }
  if (url.username || url.password || url.hash) {
    throw new TypeError(`${name} must not contain credentials or fragments`);
  }
  return url;
}

/**
 * OIDC-compatible JWT verifier using a remote JWKS endpoint.
 * jose handles signature verification, key rotation/cache, issuer, audience,
 * expiration and not-before checks. No token is decoded without verification.
 */
export function createOidcVerifier({
  jwksUri,
  issuer,
  audience,
  algorithms = ["RS256"],
  clockTolerance = 5,
  timeoutDuration = 5000,
  cooldownDuration = 30000,
  cacheMaxAge = 600000,
  allowInsecureLocalhost = false,
}) {
  if (typeof issuer !== "string" || issuer.trim() === "") throw new TypeError("OIDC issuer is required");
  if (typeof audience !== "string" || audience.trim() === "") throw new TypeError("OIDC audience is required");
  if (!Array.isArray(algorithms) || algorithms.length === 0 ||
      algorithms.some((algorithm) => !["RS256", "RS384", "RS512", "ES256", "ES384", "EdDSA"].includes(algorithm))) {
    throw new TypeError("OIDC algorithms must be an explicit safe allowlist");
  }
  const url = validateHttpsUrl(jwksUri, "jwksUri", { allowInsecureLocalhost });
  const jwks = createRemoteJWKSet(url, { timeoutDuration, cooldownDuration, cacheMaxAge });

  return async function verifyOidcToken(token) {
    if (typeof token !== "string" || token.trim() === "") throw new TypeError("bearer token is required");
    const { payload, protectedHeader } = await jwtVerify(token, jwks, {
      issuer,
      audience,
      algorithms,
      clockTolerance,
    });
    if ((Array.isArray(payload.aud) && payload.aud.length > 1 && payload.azp !== audience) ||\n        (payload.azp !== undefined && payload.azp !== audience)) {
      throw new Error("OIDC authorized party (azp) mismatch");
    }
    if (typeof payload.sub !== "string" || payload.sub.trim() === "") {
      throw new Error("OIDC subject is missing");
    }
    return Object.freeze({ ...payload, _aclSigningKeyId: protectedHeader.kid ?? null });
  };
}
