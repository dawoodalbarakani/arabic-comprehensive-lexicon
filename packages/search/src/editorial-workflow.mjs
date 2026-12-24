import { requirePermission } from "./authorization.mjs";
import { isTrustedRequestContext } from "./identity/context.mjs";

const TRANSITIONS = Object.freeze({
  discovered: Object.freeze({ candidate: "entry.edit" }),
  candidate: Object.freeze({ under_research: "entry.edit" }),
  under_research: Object.freeze({ draft: "entry.edit" }),
  draft: Object.freeze({ under_review: "entry.edit" }),
  // Human review decisions are recorded only through the dedicated reviews API.
  under_review: Object.freeze({}),
  under_arbitration: Object.freeze({}),
  approved: Object.freeze({
    draft: "entry.edit",
    published: "entry.publish",
  }),
  published: Object.freeze({
    revised: "entry.edit",
    deprecated: "entry.publish",
  }),
  revised: Object.freeze({ under_review: "entry.edit" }),
  deprecated: Object.freeze({ revised: "entry.review" }),
  rejected: Object.freeze({ candidate: "entry.edit" }),
});

function validateInput(entryPublicId, targetStatus, options) {
  if (typeof entryPublicId !== "string" || entryPublicId.trim() === "") {
    throw new TypeError("entryPublicId is required");
  }
  if (!Object.hasOwn(TRANSITIONS, targetStatus)) {
    throw new TypeError("target editorial status is invalid");
  }
  if (options.expectedVersion !== undefined &&
      (!Number.isInteger(options.expectedVersion) || options.expectedVersion < 1)) {
    throw new TypeError("expectedVersion must be a positive integer");
  }
  if (options.note !== undefined &&
      (typeof options.note !== "string" || options.note.length > 5000)) {
    throw new TypeError("note must be a string of at most 5000 characters");
  }
}

function eventTypeFor(target) {
  if (target === "approved" || target === "published" ||
      target === "rejected" || target === "deprecated") return target;
  return "status_changed";
}

/**
 * Transition an entry inside the caller's tenant-scoped transaction.
 * The row lock, status update and immutable audit event must share one tx.
 */
export async function transitionEditorialStatus(
  client, context, entryPublicId, targetStatus, options = {},
) {
  if (!client || typeof client.query !== "function") {
    throw new TypeError("client must expose query(text, values)");
  }
  if (!isTrustedRequestContext(context)) throw new TypeError("a verified ACL request context is required");
  validateInput(entryPublicId, targetStatus, options);

  const selected = await client.query(
    `SELECT id, public_id, editorial_status, version_no
       FROM acl.lexical_entry
      WHERE public_id = $1 AND tenant_id = $2
      FOR UPDATE`,
    [entryPublicId, context.tenantId],
  );
  if (selected.rows.length !== 1) {
    const error = new Error("lexical entry not found");
    error.code = "ACL_ENTRY_NOT_FOUND";
    error.statusCode = 404;
    throw error;
  }

  const current = selected.rows[0];
  const requiredPermission = TRANSITIONS[current.editorial_status]?.[targetStatus];
  if (!requiredPermission) {
    const error = new Error(`transition ${current.editorial_status} -> ${targetStatus} is not allowed`);
    error.code = "ACL_INVALID_TRANSITION";
    error.statusCode = 409;
    throw error;
  }

  await requirePermission(client, context, requiredPermission);

  if (options.expectedVersion !== undefined &&
      options.expectedVersion !== current.version_no) {
    const error = new Error("entry version conflict");
    error.code = "ACL_VERSION_CONFLICT";
    error.statusCode = 409;
    throw error;
  }

  const updated = await client.query(
    `UPDATE acl.lexical_entry
        SET editorial_status = $1,
            version_no = version_no + 1,
            updated_at = now(),
            updated_by = $2
      WHERE id = $3 AND tenant_id = $4 AND version_no = $5
      RETURNING id, public_id, editorial_status, version_no, updated_at`,
    [targetStatus, context.principalId, current.id, context.tenantId, current.version_no],
  );
  if (updated.rows.length !== 1) {
    const error = new Error("entry version conflict");
    error.code = "ACL_VERSION_CONFLICT";
    error.statusCode = 409;
    throw error;
  }

  if (targetStatus === "under_review") {
    await client.query(
      `INSERT INTO acl.editorial_review_cycle(entry_id, submitted_by, submitted_version)
       VALUES ($1,$2,$3)`,
      [current.id, context.principalId, updated.rows[0].version_no],
    );
  }

  if (targetStatus === "published") {
    const snapshotResult = await client.query(
      "SELECT payload FROM acl.entry_exchange_payload WHERE entry_id=$1 FOR UPDATE",
      [current.id],
    );
    if (snapshotResult.rows.length !== 1) {
      const error = new Error("entry exchange payload not found");
      error.code = "ACL_ENTRY_NOT_FOUND";
      error.statusCode = 404;
      throw error;
    }
    const payload = structuredClone(snapshotResult.rows[0].payload);
    payload.editorial = { ...payload.editorial, status: "published" };
    payload.metadata = {
      ...payload.metadata,
      updatedAt: new Date(updated.rows[0].updated_at).toISOString(),
      revision: updated.rows[0].version_no,
    };
    const { createHash } = await import("node:crypto");
    const serialized = JSON.stringify(payload);
    const sha256 = createHash("sha256").update(serialized, "utf8").digest("hex");
    await client.query(
      "UPDATE acl.entry_exchange_payload SET payload=$1::jsonb,payload_sha256=$2,updated_at=now() WHERE entry_id=$3",
      [serialized, sha256, current.id],
    );
    await client.query(
      `INSERT INTO acl.editorial_publication_snapshot
         (entry_id,version_no,schema_version,payload,payload_sha256,published_by)
       VALUES ($1,$2,'1.0',$3::jsonb,$4,$5)`,
      [current.id, updated.rows[0].version_no, serialized, sha256, context.principalId],
    );
  }

  const event = await client.query(
    `INSERT INTO acl.editorial_event
       (entry_id, event_type, from_status, to_status, actor_id, note, payload)
     VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)
     RETURNING id, event_at`,
    [
      current.id,
      eventTypeFor(targetStatus),
      current.editorial_status,
      targetStatus,
      context.principalId,
      options.note ?? null,
      JSON.stringify({
        previousVersion: current.version_no,
        version: updated.rows[0].version_no,
      }),
    ],
  );

  return Object.freeze({
    entry: updated.rows[0],
    event: event.rows[0],
    fromStatus: current.editorial_status,
    toStatus: targetStatus,
  });
}
