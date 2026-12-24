import { createHash } from "node:crypto";
import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
import schema from "../../../schemas/acl-entry.schema.json" with { type: "json" };
import { isTrustedRequestContext } from "./identity/context.mjs";

const ajv = new Ajv2020({ allErrors: true, strict: true, allowUnionTypes: true });
addFormats(ajv);
const validateEntry = ajv.compile(schema);

export class AclExchangeError extends Error {
  constructor(code, message, lineNumber = null, details = null) {
    super(message);
    this.name = "AclExchangeError";
    this.code = code;
    this.lineNumber = lineNumber;
    this.details = details;
  }
}

export function validateAclEntryV1(entry) {
  if (!validateEntry(entry)) {
    throw new AclExchangeError(
      "ACL_SCHEMA_VALIDATION_FAILED",
      "record does not conform to ACL-ENTRY v1.0",
      null,
      validateEntry.errors?.map((error) => ({
        instancePath: error.instancePath,
        keyword: error.keyword,
        message: error.message,
      })) ?? [],
    );
  }
  return entry;
}

function byteLength(value) {
  return Buffer.byteLength(value, "utf8");
}

function toLine(value) {
  return JSON.stringify(value);
}

/**
 * Stream validated ACL-ENTRY records as NDJSON.
 * canExport is mandatory: the caller must apply source and attestation rights.
 * onManifest receives the final SHA-256 and count after full iteration.
 */
export async function* exportAclEntries(entries, {
  canExport,
  onManifest = async () => {},
  maxRecordBytes = 1_000_000,
} = {}) {
  if (typeof canExport !== "function") {
    throw new TypeError("canExport rights predicate is required");
  }
  if (!entries || typeof entries[Symbol.asyncIterator] !== "function") {
    throw new TypeError("entries must be an async iterable");
  }
  const hash = createHash("sha256");
  let count = 0;
  const ids = new Set();
  for await (const entry of entries) {
    validateAclEntryV1(entry);
    if (ids.has(entry.id)) throw new AclExchangeError("ACL_DUPLICATE_ENTRY_ID", `duplicate entry id: ${entry.id}`);
    ids.add(entry.id);
    if (!(await canExport(entry))) {
      throw new AclExchangeError("ACL_EXPORT_RIGHTS_DENIED", `entry is not eligible for export: ${entry.id}`);
    }
    const line = toLine(entry);
    if (byteLength(line) > maxRecordBytes) {
      throw new AclExchangeError("ACL_RECORD_TOO_LARGE", `entry exceeds ${maxRecordBytes} bytes`);
    }
    const output = line + "\n";
    hash.update(output, "utf8");
    count += 1;
    yield output;
  }
  await onManifest(Object.freeze({
    format: "acl-entry-ndjson",
    formatVersion: "1.0",
    schemaVersion: "1.0",
    recordCount: count,
    sha256: hash.digest("hex"),
  }));
}

async function* linesFrom(input) {
  if (!input || typeof input[Symbol.asyncIterator] !== "function") {
    throw new TypeError("input must be an async iterable of NDJSON lines");
  }
  for await (const line of input) {
    if (typeof line !== "string") throw new TypeError("each NDJSON line must be a string");
    yield line;
  }
}

/**
 * Validate and import records through an injected persistence adapter.
 * The adapter must run in one withTenantTransaction and must never auto-publish.
 * Imported editorial status is reset to candidate; the original status is
 * supplied separately for provenance and review.
 */
export async function importAclEntries(input, {
  context,
  persistEntry,
  dryRun = false,
  maxRecordBytes = 1_000_000,
} = {}) {
  if (!isTrustedRequestContext(context)) {
    throw new TypeError("verified ACL request context is required");
  }
  if (typeof persistEntry !== "function") throw new TypeError("persistEntry callback is required");

  const ids = new Set();
  const results = [];
  let lineNumber = 0;
  for await (const rawLine of linesFrom(input)) {
    lineNumber += 1;
    if (rawLine.trim() === "") continue;
    if (byteLength(rawLine) > maxRecordBytes) {
      throw new AclExchangeError("ACL_RECORD_TOO_LARGE", "NDJSON record exceeds configured limit", lineNumber);
    }
    let entry;
    try {
      entry = JSON.parse(rawLine);
    } catch (error) {
      throw new AclExchangeError("ACL_INVALID_JSON", "invalid JSON record", lineNumber, error.message);
    }
    try {
      validateAclEntryV1(entry);
    } catch (error) {
      if (error instanceof AclExchangeError) {
        throw new AclExchangeError(error.code, error.message, lineNumber, error.details);
      }
      throw error;
    }
    if (ids.has(entry.id)) {
      throw new AclExchangeError("ACL_DUPLICATE_ENTRY_ID", `duplicate entry id: ${entry.id}`, lineNumber);
    }
    ids.add(entry.id);

    const originalEditorialStatus = entry.editorial.status;
    const candidate = structuredClone(entry);
    candidate.editorial.status = "candidate";
    const result = await persistEntry(candidate, {
      context,
      dryRun,
      originalEditorialStatus,
      effectiveEditorialStatus: "candidate",
      requiresHumanReview: true,
      lineNumber,
    });
    results.push(Object.freeze({ lineNumber, entryId: entry.id, result }));
  }
  return Object.freeze({
    imported: results.length,
    dryRun,
    results: Object.freeze(results),
  });
}
