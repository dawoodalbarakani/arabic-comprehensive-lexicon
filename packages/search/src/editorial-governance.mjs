import { createHash } from "node:crypto";
import { requirePermission } from "./authorization.mjs";
import { isTrustedRequestContext } from "./identity/context.mjs";

const DECISIONS = new Set(["approve", "request_changes", "arbitrate", "reject"]);

function fail(code, message, statusCode = 400) {
  const error = new Error(message);
  error.code = code;
  error.statusCode = statusCode;
  throw error;
}
function digest(value) {
  return createHash("sha256").update(JSON.stringify(value), "utf8").digest("hex");
}
function validate(entryPublicId, input) {
  if (typeof entryPublicId !== "string" || !entryPublicId.trim() || entryPublicId.length > 128) {
    fail("ACL_INVALID_REVIEW", "entry public id is invalid");
  }
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    fail("ACL_INVALID_REVIEW", "review body must be an object");
  }
  if (!DECISIONS.has(input.decision)) fail("ACL_INVALID_REVIEW", "review decision is invalid");
  if (!Number.isInteger(input.expectedVersion) || input.expectedVersion < 1) {
    fail("ACL_INVALID_REVIEW", "expectedVersion must be a positive integer");
  }
  if (input.note !== undefined && (typeof input.note !== "string" || input.note.length > 5000)) {
    fail("ACL_INVALID_REVIEW", "note must be a string of at most 5000 characters");
  }
}

const REVIEW_STATUS = Object.freeze({
  approve: "approved",
  request_changes: "draft",
  arbitrate: "under_arbitration",
  reject: "rejected",
});
const ARBITRATION_STATUS = Object.freeze({
  approve: "approved",
  request_changes: "draft",
  reject: "rejected",
});

/**
 * Record a human review decision and transition the entry atomically.
 * The submitter and reviewer must be different principals. Arbitration
 * requires a third principal, distinct from both submitter and first reviewer.
 */
export async function recordEditorialReview(client, context, entryPublicId, input = {}) {
  if (!client || typeof client.query !== "function") throw new TypeError("client must expose query(text, values)");
  if (!isTrustedRequestContext(context)) throw new TypeError("a verified ACL request context is required");
  validate(entryPublicId, input);
  await requirePermission(client, context, "entry.review");

  const selected = await client.query(
    `SELECT e.id, e.public_id, e.editorial_status, e.version_no, p.payload
       FROM acl.lexical_entry e
       JOIN acl.entry_exchange_payload p ON p.entry_id=e.id
      WHERE e.public_id=$1 AND e.tenant_id=$2
      FOR UPDATE OF e,p`,
    [entryPublicId, context.tenantId],
  );
  if (selected.rows.length !== 1) fail("ACL_ENTRY_NOT_FOUND", "lexical entry not found", 404);
  const current = selected.rows[0];
  if (current.version_no !== input.expectedVersion) fail("ACL_VERSION_CONFLICT", "entry version conflict", 409);

  const stage = current.editorial_status === "under_review" ? "review" :
    current.editorial_status === "under_arbitration" ? "arbitration" : null;
  if (!stage) fail("ACL_REVIEW_NOT_PENDING", "entry is not awaiting review or arbitration", 409);

  const cycles = await client.query(
    `SELECT id, submitted_by
       FROM acl.editorial_review_cycle
      WHERE entry_id=$1 AND closed_at IS NULL
      ORDER BY created_at DESC
      LIMIT 1
      FOR UPDATE`,
    [current.id],
  );
  if (cycles.rows.length !== 1) fail("ACL_REVIEW_CYCLE_NOT_FOUND", "open review cycle not found", 409);
  const cycle = cycles.rows[0];
  if (cycle.submitted_by === context.principalId) {
    fail("ACL_MAKER_CHECKER_VIOLATION", "the submitter cannot review their own entry", 403);
  }

  if (stage === "arbitration") {
    if (input.decision === "arbitrate") fail("ACL_INVALID_REVIEW", "arbitration cannot be escalated again");
    const first = await client.query(
      "SELECT reviewer_id FROM acl.editorial_review_decision WHERE cycle_id=$1 AND stage='review'",
      [cycle.id],
    );
    if (first.rows.length !== 1) fail("ACL_REVIEW_DECISION_REQUIRED", "a first-stage review decision is required", 409);
    if (first.rows[0].reviewer_id === context.principalId) {
      fail("ACL_ARBITRATOR_INDEPENDENCE_REQUIRED", "the arbitrator must be different from the first reviewer", 403);
    }
  }

  const targetStatus = (stage === "review" ? REVIEW_STATUS : ARBITRATION_STATUS)[input.decision];
  if (!targetStatus) fail("ACL_INVALID_REVIEW", "decision is not valid for this review stage");
  const inserted = await client.query(
    `INSERT INTO acl.editorial_review_decision
       (cycle_id, entry_id, stage, reviewer_id, decision, note)
     VALUES ($1,$2,$3,$4,$5,$6)
     RETURNING id, event_at`,
    [cycle.id, current.id, stage, context.principalId, input.decision, input.note ?? null],
  );
  const updated = await client.query(
    `UPDATE acl.lexical_entry
        SET editorial_status=$1, version_no=version_no+1,
            updated_at=now(), updated_by=$2
      WHERE id=$3 AND tenant_id=$4 AND version_no=$5
      RETURNING public_id, editorial_status, version_no, updated_at`,
    [targetStatus, context.principalId, current.id, context.tenantId, input.expectedVersion],
  );
  if (updated.rows.length !== 1) fail("ACL_VERSION_CONFLICT", "entry version conflict", 409);

  const row = updated.rows[0];
  const payload = structuredClone(current.payload);
  payload.editorial = { ...payload.editorial, status: targetStatus };
  payload.metadata = {
    ...payload.metadata,
    updatedAt: new Date(row.updated_at).toISOString(),
    revision: row.version_no,
  };
  await client.query(
    "UPDATE acl.entry_exchange_payload SET payload=$1::jsonb,payload_sha256=$2,updated_at=now() WHERE entry_id=$3",
    [JSON.stringify(payload), digest(payload), current.id],
  );
  if (targetStatus !== "under_arbitration") {
    await client.query(
      "UPDATE acl.editorial_review_cycle SET closed_at=now() WHERE id=$1 AND closed_at IS NULL",
      [cycle.id],
    );
  }
  const event = await client.query(
    `INSERT INTO acl.editorial_event(entry_id,event_type,from_status,to_status,actor_id,note,payload)
     VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb)
     RETURNING id,event_at`,
    [current.id, targetStatus === "approved" ? "approved" :
      targetStatus === "rejected" ? "rejected" : "reviewed",
      current.editorial_status, targetStatus, context.principalId, input.note ?? null,
      JSON.stringify({ cycleId: cycle.id, reviewId: inserted.rows[0].id, stage, decision: input.decision,
        previousVersion: input.expectedVersion, version: row.version_no })],
  );
  return Object.freeze({ entry: row, review: inserted.rows[0], event: event.rows[0], stage, decision: input.decision });
}
