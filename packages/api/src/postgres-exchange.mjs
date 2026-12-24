import { createHash } from "node:crypto";
import { normalizeStrict } from "../../search/src/normalize.mjs";

const ALLOWED_RIGHTS = new Set(["public_domain", "open_license", "permission_granted"]);

function digest(value) {
  return createHash("sha256").update(JSON.stringify(value), "utf8").digest("hex");
}
function localizedValue(value) {
  if (!value || typeof value !== "object") return null;
  return value.ar ?? value.en ?? value.und ?? null;
}
function collectReferences(value, result = { sourceIds: new Set(), attestationIds: new Set() }) {
  if (!value || typeof value !== "object") return result;
  if (Array.isArray(value)) {
    for (const item of value) collectReferences(item, result);
    return result;
  }
  for (const [key, item] of Object.entries(value)) {
    if (key === "sourceIds" && Array.isArray(item)) {
      for (const id of item) if (typeof id === "string") result.sourceIds.add(id);
    } else if (key === "attestationIds" && Array.isArray(item)) {
      for (const id of item) if (typeof id === "string") result.attestationIds.add(id);
    } else if (key === "attestationId" && typeof item === "string") {
      result.attestationIds.add(item);
    } else {
      collectReferences(item, result);
    }
  }
  return result;
}
function exchangeError(code, message) {
  const error = new Error(message);
  error.code = code;
  return error;
}
async function resolveReferences(client, tenantId, entry) {
  const refs = collectReferences(entry);
  const sourceIds = [...refs.sourceIds];
  const attestationIds = [...refs.attestationIds];
  const sourceRows = sourceIds.length
    ? (await client.query(
      "SELECT public_id, id FROM acl.source WHERE tenant_id=$1 AND public_id = ANY($2::text[])",
      [tenantId, sourceIds],
    )).rows : [];
  if (sourceRows.length !== sourceIds.length) {
    const found = new Set(sourceRows.map((row) => row.public_id));
    throw exchangeError("ACL_IMPORT_SOURCE_REFERENCE_NOT_FOUND",
      "one or more sourceIds do not identify a source in this tenant");
  }
  const attestationRows = attestationIds.length
    ? (await client.query(
      `SELECT a.public_id, a.id, a.source_id
         FROM acl.attestation a
         JOIN acl.source s ON s.id=a.source_id
        WHERE s.tenant_id=$1 AND a.public_id = ANY($2::text[])`,
      [tenantId, attestationIds],
    )).rows : [];
  if (attestationRows.length !== attestationIds.length) {
    throw exchangeError("ACL_IMPORT_ATTESTATION_REFERENCE_NOT_FOUND",
      "one or more attestationIds do not identify an attestation in this tenant");
  }
  return { sourceRows, attestationRows };
}

async function persistRelationalProjection(client, entry, context, refs) {
  const created = await client.query(
    `INSERT INTO acl.lexical_entry
       (public_id, entry_type, editorial_status, created_at, updated_at,
        created_by, updated_by, version_no, extensions, tenant_id)
     VALUES ($1,$2,'candidate',$3,$4,$5,$5,$6,$7::jsonb,$8)
     RETURNING id`,
    [
      entry.id, entry.entryType, entry.metadata.createdAt, entry.metadata.updatedAt,
      context.principalId, entry.metadata.revision ?? 1,
      JSON.stringify(entry.extensions ?? {}), context.tenantId,
    ],
  );
  const entryId = created.rows[0].id;
  const lemmaKey = normalizeStrict(entry.lemma.text);
  await client.query(
    `INSERT INTO acl.lemma
       (entry_id, text_original, search_key, display_diacritics, transliteration,
        language_code, script_code)
     VALUES ($1,$2,$3,$4,$5,$6,$7)`,
    [entryId, entry.lemma.text, lemmaKey, entry.lemma.displayDiacritics ?? null,
      entry.lemma.transliteration ?? null, entry.lemma.language, entry.lemma.script ?? "Arab"],
  );

  const formIds = new Map();
  for (const form of entry.forms ?? []) {
    const inserted = await client.query(
      `INSERT INTO acl.lexical_form
         (public_id, entry_id, form_text, search_key, form_type, features,
          register_code, region_code)
       VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7,$8)
       RETURNING id`,
      [form.id, entryId, form.text, normalizeStrict(form.text), form.formType,
        JSON.stringify({ ...(form.features ?? {}), aclRegister: form.register ?? [], aclRegion: form.region ?? [], aclSourceIds: form.sourceIds ?? [] }),
        (form.register ?? []).join("," ) || null, (form.region ?? []).join(",") || null],
    );
    formIds.set(form.id, inserted.rows[0].id);
  }

  for (const analysis of entry.morphology ?? []) {
    let rootId = null;
    if (analysis.root) {
      const root = await client.query(
        "SELECT id FROM acl.root WHERE language_code='ar' AND search_key=$1",
        [normalizeStrict(analysis.root)],
      );
      rootId = root.rows[0]?.id ?? null;
    }
    await client.query(
      `INSERT INTO acl.morphology_analysis
         (entry_id, analysis_type, root_id, pattern_text, features, clitics, confidence, source_note)
       VALUES ($1,$2,$3,$4,$5::jsonb,$6::jsonb,$7,$8)`,
      [entryId, analysis.analysisType, rootId, analysis.pattern ?? null,
        JSON.stringify({ ...(analysis.features ?? {}), aclRootText: analysis.root ?? null, aclSourceIds: analysis.sourceIds ?? [] }),
        JSON.stringify(analysis.clitics ?? []), analysis.confidence ?? null, analysis.root ?? null],
    );
  }

  for (const pronunciation of entry.pronunciations ?? []) {
    const formId = pronunciation.formId ? formIds.get(pronunciation.formId) : null;
    if (pronunciation.formId && !formId) {
      throw exchangeError("ACL_IMPORT_FORM_REFERENCE_NOT_FOUND", "pronunciation formId does not identify a form in this entry");
    }
    await client.query(
      `INSERT INTO acl.pronunciation
         (entry_id, form_id, system, value, variety_code, region_code, confidence)
       VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [formId ? null : entryId, formId, pronunciation.system, pronunciation.value,
        pronunciation.variety ?? null, pronunciation.region ?? null,
        pronunciation.confidence ?? null],
    );
  }

  const senseIds = new Map();
  for (let index = 0; index < entry.senses.length; index += 1) {
    const sense = entry.senses[index];
    const inserted = await client.query(
      `INSERT INTO acl.sense
         (public_id, entry_id, sense_key, display_order, part_of_speech, status)
       VALUES ($1,$2,$3,$4,$5,'draft')
       RETURNING id`,
      [sense.id, entryId, sense.label ?? sense.id, index + 1,
        sense.partOfSpeech ?? entry.partOfSpeech?.[0] ?? null],
    );
    const senseId = inserted.rows[0].id;
    senseIds.set(sense.id, senseId);
    for (const [language, definition] of Object.entries(sense.definition)) {
      await client.query(
        `INSERT INTO acl.definition
           (sense_id, language_code, audience, definition_text, usage_note, reviewed)
         VALUES ($1,$2,'general',$3,$4,false)`,
        [senseId, language, definition, localizedValue(sense.usageNote)],
      );
    }
    const attestationIds = new Set([
      ...(sense.attestationIds ?? []),
      ...(sense.examples ?? []).map((example) => example.attestationId).filter(Boolean),
    ]);
    for (const attestationPublicId of attestationIds) {
      const attestation = refs.attestationRows.find((row) => row.public_id === attestationPublicId);
      if (attestation) {
        await client.query(
          `INSERT INTO acl.attestation_sense(attestation_id,sense_id,relevance_note)
           VALUES ($1,$2,$3) ON CONFLICT DO NOTHING`,
          [attestation.id, senseId, null],
        );
      }
    }
  }

  for (const etymology of entry.etymologies ?? []) {
    const inserted = await client.query(
      `INSERT INTO acl.etymology_hypothesis
         (entry_id, classification, explanation, source_language, source_form, certainty_code)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
      [entryId, etymology.classification, etymology.explanation ?? null,
        etymology.sourceLanguage ?? null, etymology.sourceForm ?? null, etymology.certainty],
    );
    for (const sourcePublicId of etymology.sourceIds ?? []) {
      const source = refs.sourceRows.find((row) => row.public_id === sourcePublicId);
      await client.query(
        "INSERT INTO acl.etymology_source(hypothesis_id,source_id) VALUES ($1,$2) ON CONFLICT DO NOTHING",
        [inserted.rows[0].id, source.id],
      );
    }
  }

  for (const sourcePublicId of entry.metadata.sourceIds ?? []) {
    const source = refs.sourceRows.find((row) => row.public_id === sourcePublicId);
    await client.query(
      `INSERT INTO acl.entry_source(entry_id,source_id,contribution_type)
       VALUES ($1,$2,'general_reference') ON CONFLICT DO NOTHING`,
      [entryId, source.id],
    );
  }

  async function insertRelation(relation, sourceSenseId = null) {
    const targetColumn = relation.targetType === "entry" ? "target_entry_id" : "target_sense_id";
    const targetTable = relation.targetType === "entry" ? "lexical_entry" : "sense";
    const target = await client.query(
      `SELECT id FROM acl.${targetTable} WHERE public_id=$1${relation.targetType === "entry" ? " AND tenant_id=$2" : " AND entry_id IN (SELECT id FROM acl.lexical_entry WHERE tenant_id=$2)"}`,
      [relation.targetId, context.tenantId],
    );
    if (target.rows.length !== 1) {
      throw exchangeError("ACL_IMPORT_RELATION_TARGET_NOT_FOUND", "relation target is not visible in this tenant");
    }
    const sourceColumn = sourceSenseId ? "source_sense_id" : "source_entry_id";
    await client.query(
      `INSERT INTO acl.lexical_relation
         (relation_type,${sourceColumn},${targetColumn},direction,confidence,note)
       VALUES ($1,$2,$3,$4,$5,$6)`,
      [relation.type, sourceSenseId ?? entryId, target.rows[0].id,
        relation.direction ?? "outgoing", relation.confidence ?? null, relation.note ?? null],
    );
  }
  for (const relation of entry.relations ?? []) await insertRelation(relation);
  for (const sense of entry.senses) {
    for (const relation of sense.relations ?? []) await insertRelation(relation, senseIds.get(sense.id));
  }

  await client.query(
    `INSERT INTO acl.editorial_event(entry_id,event_type,to_status,actor_id,note,payload)
     VALUES ($1,'created','candidate',$2,$3,$4::jsonb)`,
    [entryId, context.principalId, "Imported as candidate; human editorial review required.",
      JSON.stringify({ importSchemaVersion: "1.0", originalStatus: entry.editorial.status })],
  );

  const candidate = structuredClone(entry);
  candidate.editorial.status = "candidate";
  for (const sense of candidate.senses) sense.status = "draft";
  const payload = JSON.stringify(candidate);
  await client.query(
    `INSERT INTO acl.entry_exchange_payload
       (entry_id,schema_version,payload,payload_sha256,imported_editorial_status,
        imported_sense_statuses,imported_by)
     VALUES ($1,'1.0',$2::jsonb,$3,$4,$5::jsonb,$6)`,
    [entryId, payload, digest(candidate), entry.editorial.status,
      JSON.stringify(Object.fromEntries(entry.senses.map((sense) => [sense.id, sense.status]))),
      context.principalId],
  );
  return { entryId, publicId: entry.id, status: "candidate", sensesCreated: senseIds.size };
}

/**
 * PostgreSQL implementation for the API's exchangeAdapter contract.
 * Must be called inside withTenantTransaction; all SQL values are parameterized.
 */
export function createPostgresExchangeAdapter() {
  return Object.freeze({
    async persistEntry(client, entry, { context, dryRun = false } = {}) {
      if (!context || typeof context.tenantId !== "string" || typeof context.principalId !== "string") {
        throw new TypeError("trusted tenant and principal context is required");
      }
      const refs = await resolveReferences(client, context.tenantId, entry);
      if (dryRun) {
        const duplicate = await client.query(
          "SELECT 1 FROM acl.lexical_entry WHERE tenant_id=$1 AND public_id=$2",
          [context.tenantId, entry.id],
        );
        if (duplicate.rows.length) throw exchangeError("ACL_DUPLICATE_ENTRY_ID", "entry already exists in this tenant");
        await client.query("SAVEPOINT acl_exchange_dry_run");
        try {
          await persistRelationalProjection(client, entry, context, refs);
          await client.query("ROLLBACK TO SAVEPOINT acl_exchange_dry_run");
          await client.query("RELEASE SAVEPOINT acl_exchange_dry_run");
          return { validated: true, status: "candidate", referencesChecked: refs.sourceRows.length + refs.attestationRows.length };
        } catch (error) {
          await client.query("ROLLBACK TO SAVEPOINT acl_exchange_dry_run");
          await client.query("RELEASE SAVEPOINT acl_exchange_dry_run");
          throw error;
        }
      }
      return persistRelationalProjection(client, entry, context, refs);
    },

    async listEntries(client, context) {
      const result = await client.query(
        `SELECT p.payload, e.editorial_status, e.updated_at, e.version_no,
                COALESCE((
                  SELECT jsonb_object_agg(s.public_id,s.status)
                    FROM acl.sense s WHERE s.entry_id=e.id
                ), '{}'::jsonb) AS sense_statuses
           FROM acl.entry_exchange_payload p
           JOIN acl.lexical_entry e ON e.id=p.entry_id
          WHERE e.tenant_id=$1
            AND (
              (e.editorial_status='published' AND e.visibility='public')
              OR EXISTS (
                SELECT 1 FROM acl.entry_access_grant g
                 WHERE g.entry_id=e.id AND g.principal_id=$2 AND g.permission_code='read'
              )
              OR EXISTS (
                SELECT 1
                  FROM acl.membership_role mr
                  JOIN acl.role_permission rp
                    ON rp.tenant_id=mr.tenant_id AND rp.role_id=mr.role_id
                 WHERE mr.tenant_id=e.tenant_id AND mr.principal_id=$2
                   AND rp.permission_code='entry.read'
              )
            )
          ORDER BY e.public_id ASC`,
        [context.tenantId, context.principalId],
      );
      return (async function* () {
        for (const row of result.rows) {
          const entry = structuredClone(row.payload);
          entry.editorial.status = row.editorial_status;
          for (const sense of entry.senses) {
            if (row.sense_statuses[sense.id]) sense.status = row.sense_statuses[sense.id];
          }
          entry.metadata.updatedAt = new Date(row.updated_at).toISOString();
          entry.metadata.revision = row.version_no;
          yield entry;
        }
      })();
    },

    async canExport(client, context, entry) {
      const refs = collectReferences(entry);
      const sourceIds = [...refs.sourceIds];
      const attestationIds = [...refs.attestationIds];
      if (!sourceIds.length && !attestationIds.length) return true;
      const sourceRows = sourceIds.length
        ? (await client.query(
          `SELECT public_id, rights_status, verification_status
             FROM acl.source WHERE tenant_id=$1 AND public_id=ANY($2::text[])`,
          [context.tenantId, sourceIds],
        )).rows : [];
      if (sourceRows.length !== sourceIds.length ||
          sourceRows.some((source) => !ALLOWED_RIGHTS.has(source.rights_status) || source.verification_status !== "rights_reviewed")) {
        return false;
      }
      const attestations = attestationIds.length
        ? (await client.query(
          `SELECT a.public_id, a.review_status, s.rights_status, s.verification_status
             FROM acl.attestation a JOIN acl.source s ON s.id=a.source_id
            WHERE s.tenant_id=$1 AND a.public_id=ANY($2::text[])`,
          [context.tenantId, attestationIds],
        )).rows : [];
      return attestations.length === attestationIds.length &&
        attestations.every((a) => a.review_status === "verified" &&
          ALLOWED_RIGHTS.has(a.rights_status) && a.verification_status === "rights_reviewed");
    },
  });
}
