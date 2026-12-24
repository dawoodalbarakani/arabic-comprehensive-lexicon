import { requirePermission } from "./authorization.mjs";
import { isTrustedRequestContext } from "./identity/context.mjs";

const RIGHTS = new Set(["public_domain", "open_license", "permission_granted", "restricted", "unknown"]);
const SOURCE_TYPES = new Set(["book", "journal", "corpus", "website", "manuscript", "recording", "archive", "other"]);
const MAX_EXCERPT_CODEPOINTS = 1000;

function requiredText(value, name, max = 2000) {
  if (typeof value !== "string" || value.trim() === "" || value.length > max) {
    throw new TypeError(`${name} must be a non-empty string of at most ${max} characters`);
  }
  return value.trim();
}

function assertContext(context) {
  if (!context || typeof context !== "object" ||
      typeof context.principalId !== "string" || typeof context.tenantId !== "string") {
    throw new TypeError("verified tenant request context is required");
  }
}

export function isSourceExportable(source) {
  if (!source || !RIGHTS.has(source.rights_status)) return false;
  if (source.rights_status === "public_domain") return true;
  if (source.rights_status === "open_license") return typeof source.license_name === "string" && source.license_name.trim() !== "";
  if (source.rights_status === "permission_granted") {
    return typeof source.license_name === "string" && source.license_name.trim() !== "";
  }
  return false;
}

export async function createSource(client, context, input) {
  assertContext(context);
  await requirePermission(client, context, "source.manage");
  if (!SOURCE_TYPES.has(input.sourceType)) throw new TypeError("sourceType is invalid");
  const title = requiredText(input.title, "title");
  const rightsStatus = input.rightsStatus ?? "unknown";
  if (!RIGHTS.has(rightsStatus)) throw new TypeError("rightsStatus is invalid");
  const licenseName = input.licenseName ?? null;
  if (rightsStatus === "open_license" && !licenseName) {
    throw new TypeError("open_license sources require licenseName");
  }
  if (rightsStatus === "permission_granted" && !licenseName) {
    throw new TypeError("permission_granted sources require a documented license or permission identifier");
  }
  const result = await client.query(
    `INSERT INTO acl.source
       (public_id, source_type, title, creator, publisher, publication_year,
        identifier_type, identifier_value, url, rights_status, license_name,
        rights_note, tenant_id)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
     RETURNING id, public_id, title, rights_status, license_name, verification_status`,
    [
      requiredText(input.publicId, "publicId", 160), input.sourceType, title,
      input.creator ?? null, input.publisher ?? null, input.publicationYear ?? null,
      input.identifierType ?? null, input.identifierValue ?? null, input.url ?? null,
      rightsStatus, licenseName, input.rightsNote ?? null, context.tenantId,
    ],
  );
  return result.rows[0];
}

export async function updateSourceRights(client, context, sourceId, input) {
  assertContext(context);
  await requirePermission(client, context, "source.manage");
  if (!RIGHTS.has(input.rightsStatus)) throw new TypeError("rightsStatus is invalid");
  if (["open_license", "permission_granted"].includes(input.rightsStatus) && !input.licenseName) {
    throw new TypeError("this rights status requires licenseName");
  }
  const selected = await client.query(
    "SELECT id, rights_status FROM acl.source WHERE id=$1 AND tenant_id=$2 FOR UPDATE",
    [sourceId, context.tenantId],
  );
  if (selected.rows.length !== 1) {
    const error = new Error("source not found");
    error.code = "ACL_SOURCE_NOT_FOUND";
    throw error;
  }
  const previous = selected.rows[0];
  const updated = await client.query(
    `UPDATE acl.source
        SET rights_status=$1, license_name=$2, rights_note=$3,
            verification_status='unverified', verified_by=NULL, verified_at=NULL
      WHERE id=$4 AND tenant_id=$5
      RETURNING id, rights_status, license_name, verification_status`,
    [input.rightsStatus, input.licenseName ?? null, input.rightsNote ?? null, sourceId, context.tenantId],
  );
  await client.query(
    `INSERT INTO acl.source_rights_event
       (source_id, actor_id, from_rights_status, to_rights_status, license_name, rights_note)
     VALUES ($1,$2,$3,$4,$5,$6)`,
    [sourceId, context.principalId, previous.rights_status, input.rightsStatus,
      input.licenseName ?? null, input.rightsNote ?? null],
  );
  return updated.rows[0];
}

export async function createAttestation(client, context, input) {
  assertContext(context);
  await requirePermission(client, context, "source.manage");
  const originalText = requiredText(input.originalText, "originalText", 10000);
  if ([...originalText].length > MAX_EXCERPT_CODEPOINTS) {
    throw new RangeError(`attestation excerpts are limited to ${MAX_EXCERPT_CODEPOINTS} Unicode code points`);
  }
  const locator = requiredText(input.locator, "locator", 500);\n  const quotationContext = input.quotationContext == null ? null : requiredText(input.quotationContext, "quotationContext", 1000);
  const source = await client.query(
    "SELECT id FROM acl.source WHERE id=$1 AND tenant_id=$2",
    [input.sourceId, context.tenantId],
  );
  if (source.rows.length !== 1) {
    const error = new Error("source not found");
    error.code = "ACL_SOURCE_NOT_FOUND";
    throw error;
  }
  const result = await client.query(
    `INSERT INTO acl.attestation
       (public_id, source_id, original_text, locator, quotation_context,
        attestation_type, date_from, date_to, rights_note, text_sha256)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
     RETURNING id, public_id, review_status, text_sha256`,
    [
      requiredText(input.publicId, "publicId", 160), input.sourceId, originalText, locator,
      quotationContext, input.attestationType ?? "textual",
      input.dateFrom ?? null, input.dateTo ?? null, input.rightsNote ?? null,
      input.textSha256 ?? null,
    ],
  );
  return result.rows[0];
}

export async function linkAttestationToSense(client, context, attestationId, senseId, relevanceNote = null) {
  assertContext(context);
  await requirePermission(client, context, "entry.edit");
  const result = await client.query(
    `INSERT INTO acl.attestation_sense(attestation_id, sense_id, relevance_note)
     SELECT a.id, s.id, $4
       FROM acl.attestation a
       JOIN acl.source src ON src.id=a.source_id
       JOIN acl.sense s ON s.id=$2
       JOIN acl.lexical_entry e ON e.id=s.entry_id
      WHERE a.id=$1 AND src.tenant_id=$3 AND e.tenant_id=$3
     RETURNING attestation_id, sense_id`,
    [attestationId, senseId, context.tenantId, relevanceNote],
  );
  if (result.rows.length !== 1) {
    const error = new Error("attestation or sense not found in current tenant");
    error.code = "ACL_PROVENANCE_LINK_DENIED";
    throw error;
  }
  return result.rows[0];
}

export async function verifySource(client, context, sourceId, verificationStatus) {
  assertContext(context);
  await requirePermission(client, context, "source.manage");
  if (!["metadata_verified", "rights_reviewed"].includes(verificationStatus)) {
    throw new TypeError("verificationStatus must be metadata_verified or rights_reviewed");
  }
  const result = await client.query(
    `UPDATE acl.source
        SET verification_status=$1, verified_by=$2, verified_at=now()
      WHERE id=$3 AND tenant_id=$4
        AND ($1 <> 'rights_reviewed' OR rights_status <> 'unknown')
      RETURNING id, verification_status, verified_by, verified_at`,
    [verificationStatus, context.principalId, sourceId, context.tenantId],
  );
  if (result.rows.length !== 1) {
    const error = new Error("source not found or rights status not reviewable");
    error.code = "ACL_SOURCE_VERIFICATION_DENIED";
    throw error;
  }
  return result.rows[0];
}

export async function reviewAttestation(client, context, attestationId, reviewStatus) {
  assertContext(context);
  await requirePermission(client, context, "source.manage");
  if (!["verified", "disputed", "rejected"].includes(reviewStatus)) {
    throw new TypeError("reviewStatus is invalid");
  }
  const result = await client.query(
    `UPDATE acl.attestation a
        SET review_status=$1, reviewed_by=$2, reviewed_at=now()
       FROM acl.source s
      WHERE a.source_id=s.id AND a.id=$3 AND s.tenant_id=$4
      RETURNING a.id, a.review_status, a.reviewed_by, a.reviewed_at`,
    [reviewStatus, context.principalId, attestationId, context.tenantId],
  );
  if (result.rows.length !== 1) {
    const error = new Error("attestation not found");
    error.code = "ACL_ATTESTATION_NOT_FOUND";
    throw error;
  }
  return result.rows[0];
}
