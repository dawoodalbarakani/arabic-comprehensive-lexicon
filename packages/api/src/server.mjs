import { createServer } from "node:http";
import { createPostgresExchangeAdapter } from "./postgres-exchange.mjs";
import { createOidcVerifier } from "./oidc.mjs";
import { URL } from "node:url";
import { StringDecoder } from "node:string_decoder";
import { withTenantTransaction } from "../../search/src/identity/tenant-transaction.mjs";
import { resolveTrustedRequestContext } from "../../search/src/identity/context.mjs";
import { searchPostgres } from "../../search/src/postgres.mjs";
import { requirePermission } from "../../search/src/authorization.mjs";
import { exportAclEntries, importAclEntries } from "../../search/src/exchange.mjs";
import { createOidcVerifier } from "./oidc.mjs";


import { transitionEditorialStatus } from "../../search/src/editorial-workflow.mjs";
import { recordEditorialReview } from "../../search/src/editorial-governance.mjs";
import { updateEditorialEntry } from "../../search/src/editorial-write.mjs";
import { createSource, createAttestation, linkAttestationToSense, updateSourceRights, verifySource, reviewAttestation } from "../../search/src/source-provenance.mjs";

const MAX_BODY_BYTES = 64 * 1024;

function json(res, status, value) {
  const body = JSON.stringify(value);
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "content-length": Buffer.byteLength(body),
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
  });
  res.end(body);
}

async function readJson(req) {
  const contentType = req.headers["content-type"] ?? "";
  if (!contentType.toLowerCase().startsWith("application/json")) {
    const error = new Error("application/json content type required");
    error.statusCode = 415;
    error.code = "ACL_CONTENT_TYPE_UNSUPPORTED";
    throw error;
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) {
      const error = new Error("request body too large");
      error.statusCode = 413;
      error.code = "ACL_BODY_TOO_LARGE";
      throw error;
    }
    chunks.push(chunk);
  }
  if (size === 0) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    const error = new Error("invalid JSON body");
    error.statusCode = 400;
    error.code = "ACL_INVALID_JSON";
    throw error;
  }
}

async function* readNdjsonLines(req, maxTotalBytes = 50 * 1024 * 1024) {
  const contentType = req.headers["content-type"] ?? "";
  if (!contentType.toLowerCase().startsWith("application/x-ndjson")) {
    const error = new Error("application/x-ndjson content type required");
    error.statusCode = 415;
    error.code = "ACL_CONTENT_TYPE_UNSUPPORTED";
    throw error;
  }
  let buffer = "";
  let total = 0;

  const decoder = new StringDecoder("utf8");

  for await (const chunk of req) {
    total += chunk.length;
    if (total > maxTotalBytes) {
      const error = new Error("import body too large");
      error.statusCode = 413;
      error.code = "ACL_BODY_TOO_LARGE";
      throw error;
    }

    buffer += decoder.write(chunk);

    let newline;
    while ((newline = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, newline).replace(/\r$/u, "");
      buffer = buffer.slice(newline + 1);
      if (Buffer.byteLength(line, "utf8") > 1_000_000) {
        const error = new Error("NDJSON record too large");
        error.statusCode = 413;
        error.code = "ACL_RECORD_TOO_LARGE";
        throw error;
      }
      yield line;
    }
  }

  buffer += decoder.end();
  if (Buffer.byteLength(buffer, "utf8") > 1_000_000) {
    const error = new Error("NDJSON record too large");
    error.statusCode = 413;
    error.code = "ACL_RECORD_TOO_LARGE";
    throw error;
  }

  if (buffer.length > 0) yield buffer;
}

function bearerToken(req) {
  const header = req.headers.authorization;
  if (typeof header !== "string") return null;
  const match = /^Bearer\s+(.+)$/iu.exec(header);
  return match?.[1] ?? null;
}

function errorResponse(error) {
  const status = error.statusCode ??

    (error.code === "23505" || error.code === "ACL_DUPLICATE_ENTRY_ID" ? 409 :
      ["ACL_IMPORT_SOURCE_REFERENCE_NOT_FOUND", "ACL_IMPORT_ATTESTATION_REFERENCE_NOT_FOUND",
       "ACL_IMPORT_RELATION_TARGET_NOT_FOUND", "ACL_IMPORT_FORM_REFERENCE_NOT_FOUND"].includes(error.code) ? 422 :
      error instanceof TypeError || ["ACL_INVALID_JSON", "ACL_SCHEMA_VALIDATION_FAILED"].includes(error.code) ? 400 :
      ["ACL_RECORD_TOO_LARGE", "ACL_EXPORT_TOO_LARGE"].includes(error.code) ? 413 :
        error.code === "ACL_MEMBERSHIP_REQUIRED" ? 403 :
          error.code === "ACL_PERMISSION_DENIED" || error.code === "ACL_EXPORT_RIGHTS_DENIED" ? 403 :
            ["ACL_VERSION_CONFLICT","ACL_DUPLICATE_FORM_ID","ACL_DUPLICATE_SENSE_ID"].includes(error.code) ? 409 :
            error.code === "ACL_ENTRY_NOT_FOUND" || error.code === "ACL_SOURCE_NOT_FOUND" ? 404 :
            ["ACL_REVIEW_NOT_PENDING","ACL_REVIEW_CYCLE_NOT_FOUND","ACL_REVIEW_DECISION_REQUIRED"].includes(error.code) ? 409 :
            ["ACL_MAKER_CHECKER_VIOLATION","ACL_ARBITRATOR_INDEPENDENCE_REQUIRED"].includes(error.code) ? 403 :
            error.code === "ACL_INVALID_REVIEW" ? 400 : 500);

  return {
    status,
    body: {
      error: error.code ?? "ACL_INTERNAL_ERROR",
      message: status === 500 ? "internal server error" : error.message,
    },
  };
}

async function handleAuthenticated(req, client, context, url, exchangeAdapter) {
  if (req.method === "GET" && url.pathname === "/v1/search") {
    const query = url.searchParams.get("q") ?? "";
    const page = Number(url.searchParams.get("page") ?? 1);
    const pageSize = Number(url.searchParams.get("pageSize") ?? 20);
    if (!query.trim() || !Number.isInteger(page) || page < 1 ||
        !Number.isInteger(pageSize) || pageSize < 1 || pageSize > 100) {
      return { status: 400, body: { error: "ACL_INVALID_SEARCH_QUERY", message: "q, page or pageSize is invalid" } };
    }
    const filters = {};
    const languageCode = url.searchParams.get("language");
    const entryType = url.searchParams.get("entryType");
    if (languageCode) filters.languageCode = languageCode;
    if (entryType) filters.entryType = entryType;
    const result = await searchPostgres(client, query, {
      access: { principalId: context.principalId, tenantId: context.tenantId },
      page, pageSize, filters,
    });
    return { status: 200, body: result };
  }

  if (req.method === "POST" && url.pathname === "/v1/import") {
    if (typeof exchangeAdapter?.persistEntry !== "function") {
      return { status: 501, body: { error: "ACL_IMPORT_ADAPTER_UNAVAILABLE", message: "import persistence adapter is not configured" } };
    }
    await requirePermission(client, context, "entry.create");
    const dryRun = url.searchParams.get("dryRun") === "true";
    const result = await importAclEntries(readNdjsonLines(req), {
      context,
      dryRun,
      persistEntry: (entry, metadata) => exchangeAdapter.persistEntry(client, entry, metadata),
    });
    return { status: 200, body: result };
  }

  if (req.method === "GET" && url.pathname === "/v1/export") {
    if (typeof exchangeAdapter?.listEntries !== "function" || typeof exchangeAdapter?.canExport !== "function") {
      return { status: 501, body: { error: "ACL_EXPORT_ADAPTER_UNAVAILABLE", message: "export adapter is not configured" } };
    }
    await requirePermission(client, context, "entry.read");
    const entries = await exchangeAdapter.listEntries(client, context);
    const chunks = [];
    let manifest;
    let exportBytes = 0;
    for await (const line of exportAclEntries(entries, {
      canExport: (entry) => exchangeAdapter.canExport(client, context, entry),
      onManifest: async (value) => { manifest = value; },
    })) {
      exportBytes += Buffer.byteLength(line, "utf8");
      if (exportBytes > 50 * 1024 * 1024) {
        const error = new Error("export exceeds 50 MiB response limit");
        error.statusCode = 413;
        error.code = "ACL_EXPORT_TOO_LARGE";
        throw error;
      }
      chunks.push(line);
    }
    return {
      status: 200,
      raw: chunks.join(""),
      headers: {
        "content-type": "application/x-ndjson; charset=utf-8",
        "cache-control": "no-store",
        "x-acl-export-sha256": manifest.sha256,
        "x-acl-export-record-count": String(manifest.recordCount),
      },
    };
  }

  if (req.method === "GET" && url.pathname === "/v1/editorial/queue") {
    await requirePermission(client, context, "entry.review");
    const status = url.searchParams.get("status") ?? "under_review";
    const allowedStatuses = new Set(["under_review", "under_arbitration", "approved", "revised"]);
    if (!allowedStatuses.has(status)) {
      return { status: 400, body: { error: "ACL_INVALID_QUEUE_STATUS", message: "status is invalid" } };
    }
    const result = await client.query(
      `SELECT e.public_id, e.entry_type, e.editorial_status, e.version_no,
              e.updated_at, l.text_original AS lemma
         FROM acl.lexical_entry e
         LEFT JOIN acl.lemma l ON l.entry_id=e.id
        WHERE e.tenant_id=$1 AND e.editorial_status=$2
        ORDER BY e.updated_at ASC, e.id ASC
        LIMIT 100`,
      [context.tenantId, status],
    );
    return { status: 200, body: { status, entries: result.rows } };
  }

  const entryMatch = /^\/v1\/entries\/([^/]+)$/u.exec(url.pathname);
  if (req.method === "PATCH" && entryMatch) {
    const body = await readJson(req);
    const result = await updateEditorialEntry(
      client, context, decodeURIComponent(entryMatch[1]), body,
    );
    return { status: 200, body: result };
  }
  if (req.method === "GET" && entryMatch) {
    const publicId = decodeURIComponent(entryMatch[1]);
    const result = await client.query(
      `SELECT e.public_id, e.entry_type, e.editorial_status, e.version_no,
              l.text_original AS lemma,
              COALESCE(jsonb_agg(DISTINCT jsonb_build_object(
                'id', s.public_id, 'status', s.status, 'partOfSpeech', s.part_of_speech,
                'definitions', COALESCE((
                  SELECT jsonb_agg(jsonb_build_object('language', d.language_code, 'text', d.definition_text, 'audience', d.audience))
                  FROM acl.definition d WHERE d.sense_id=s.id
                ), '[]'::jsonb)
              )) FILTER (WHERE s.id IS NOT NULL AND s.status='published'), '[]'::jsonb) AS senses
         FROM acl.lexical_entry e
         LEFT JOIN acl.lemma l ON l.entry_id=e.id
         LEFT JOIN acl.sense s ON s.entry_id=e.id
        WHERE e.public_id=$1 AND e.tenant_id=$2
          AND ((e.editorial_status='published' AND e.visibility='public')
            OR EXISTS (SELECT 1 FROM acl.entry_access_grant g WHERE g.entry_id=e.id AND g.principal_id=$3 AND g.permission_code='read')
            OR EXISTS (
              SELECT 1 FROM acl.membership_role mr
              JOIN acl.role_permission rp ON rp.tenant_id=mr.tenant_id AND rp.role_id=mr.role_id
              WHERE mr.tenant_id=e.tenant_id AND mr.principal_id=$3
                AND rp.permission_code='entry.read'
            ))
        GROUP BY e.id, l.text_original`,
      [publicId, context.tenantId, context.principalId],
    );
    if (result.rows.length !== 1) {
      return { status: 404, body: { error: "ACL_ENTRY_NOT_FOUND", message: "lexical entry not found" } };
    }
    return { status: 200, body: result.rows[0] };
  }

  const reviewMatch = /^\/v1\/entries\/([^/]+)\/reviews$/u.exec(url.pathname);
  if (req.method === "POST" && reviewMatch) {
    const body = await readJson(req);
    const result = await recordEditorialReview(
      client, context, decodeURIComponent(reviewMatch[1]), body,
    );
    return { status: 200, body: result };
  }

  const transitionMatch = /^\/v1\/entries\/([^/]+)\/transitions$/u.exec(url.pathname);
  if (req.method === "POST" && transitionMatch) {
    const body = await readJson(req);
    const result = await transitionEditorialStatus(
      client, context, decodeURIComponent(transitionMatch[1]), body.toStatus,
      { expectedVersion: body.expectedVersion, note: body.note },
    );
    return { status: 200, body: result };
  }

  if (req.method === "POST" && url.pathname === "/v1/sources") {
    const result = await createSource(client, context, await readJson(req));
    return { status: 201, body: result };
  }

  if (req.method === "POST" && url.pathname === "/v1/attestations") {
    const result = await createAttestation(client, context, await readJson(req));
    return { status: 201, body: result };
  }

  const sourceRightsMatch = /^\/v1\/sources\/([^/]+)\/rights$/u.exec(url.pathname);
  if (req.method === "PATCH" && sourceRightsMatch) {
    const result = await updateSourceRights(
      client, context, decodeURIComponent(sourceRightsMatch[1]), await readJson(req),
    );
    return { status: 200, body: result };
  }

  const sourceVerifyMatch = /^\/v1\/sources\/([^/]+)\/verify$/u.exec(url.pathname);
  if (req.method === "POST" && sourceVerifyMatch) {
    const body = await readJson(req);
    const result = await verifySource(client, context, decodeURIComponent(sourceVerifyMatch[1]), body.verificationStatus);
    return { status: 200, body: result };
  }

  const attestationReviewMatch = /^\/v1\/attestations\/([^/]+)\/review$/u.exec(url.pathname);
  if (req.method === "POST" && attestationReviewMatch) {
    const body = await readJson(req);
    const result = await reviewAttestation(client, context, decodeURIComponent(attestationReviewMatch[1]), body.reviewStatus);
    return { status: 200, body: result };
  }

  const linkMatch = /^\/v1\/attestations\/([^/]+)\/senses\/([^/]+)$/u.exec(url.pathname);
  if (req.method === "POST" && linkMatch) {
    const body = await readJson(req);
    const result = await linkAttestationToSense(
      client, context, decodeURIComponent(linkMatch[1]), decodeURIComponent(linkMatch[2]),
      body.relevanceNote ?? null,
    );
    return { status: 201, body: result };
  }

  return { status: 404, body: { error: "ACL_ROUTE_NOT_FOUND", message: "route not found" } };
}

/**
 * Create an HTTP server. The caller owns listening, TLS termination, shutdown,
 * rate limiting and production DB pool configuration.
 */

export function createAclHttpServer({ pool, verifyToken, oidc, issuer, audience, now, exchangeAdapter = createPostgresExchangeAdapter() }) {

  if (!pool || typeof pool.connect !== "function") throw new TypeError("a PostgreSQL Pool is required");
  if (!issuer || !audience) throw new TypeError("issuer and audience are required");
  const tokenVerifier = typeof verifyToken === "function"
    ? verifyToken
    : oidc ? createOidcVerifier({ ...oidc, issuer, audience }) : null;
  if (typeof tokenVerifier !== "function") {
    throw new TypeError("provide a cryptographic verifyToken or OIDC JWKS configuration");
  }

  return createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://acl.local");
    if (req.method === "GET" && url.pathname === "/healthz") {
      return json(res, 200, { status: "ok", service: "acl-api" });
    }

    const token = bearerToken(req);
    const tenantId = req.headers["x-acl-tenant-id"];
    if (!token) return json(res, 401, { error: "ACL_UNAUTHENTICATED", message: "bearer token required" });
    if (typeof tenantId !== "string" || tenantId.trim() === "") {
      return json(res, 400, { error: "ACL_TENANT_REQUIRED", message: "x-acl-tenant-id required" });
    }

    try {
      const result = await withTenantTransaction(pool, { tenantId }, async (client) => {
        const context = await resolveTrustedRequestContext({
          token, tenantId, verifyToken: tokenVerifier, client, issuer, audience, ...(now ? { now } : {}),
        });
        await client.query(
          "SELECT set_config('acl.principal_id', $1, true)",
          [context.principalId],
        );
        return handleAuthenticated(req, client, context, url, exchangeAdapter);
      });
      if (result.raw !== undefined) {
        res.writeHead(result.status, result.headers ?? {});
        return res.end(result.raw);
      }
      return json(res, result.status, result.body);
    } catch (error) {
      const mapped = errorResponse(error);
      return json(res, mapped.status, mapped.body);
    }
  });
}
