import { createHash } from "node:crypto";
import { normalizeStrict } from "./normalize.mjs";
import { requirePermission } from "./authorization.mjs";
import { isTrustedRequestContext } from "./identity/context.mjs";
import { applyEditorialEnrichment } from "./editorial-enrichment.mjs";

const FORM_TYPES = new Set(["inflected","derived","orthographic_variant","dialectal_variant","alternate_lemma","other"]);
const LANGUAGE = /^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/u;
const MAX_ITEMS = 100;

function fail(code, message, statusCode = 400) {
  const error = new Error(message); error.code = code; error.statusCode = statusCode; throw error;
}
function object(value, name) {
  if (!value || typeof value !== "object" || Array.isArray(value)) fail("ACL_INVALID_EDITORIAL_PATCH", name + " must be an object");
  return value;
}
function boundedText(value, name, max = 5000) {
  if (typeof value !== "string" || value.trim() === "" || value.length > max) fail("ACL_INVALID_EDITORIAL_PATCH", name + " must be a non-empty string of at most " + max + " characters");
  return value;
}
function publicId(value, name) { return boundedText(value, name, 128); }
function validatePatch(expectedVersion, patch) {
  if (!Number.isInteger(expectedVersion) || expectedVersion < 1) fail("ACL_INVALID_EDITORIAL_PATCH", "expectedVersion must be a positive integer");
  object(patch, "patch");
  const keys = Object.keys(patch);
  if (keys.length === 0 || keys.some((key) => !["lemma","forms","senses","roots","morphology","pronunciations","etymologies","relations","tags"].includes(key))) fail("ACL_INVALID_EDITORIAL_PATCH", "patch must contain lemma, forms or senses only");
  if (Object.hasOwn(patch, "lemma")) {
    object(patch.lemma, "lemma");
    if (Object.keys(patch.lemma).some((key) => key !== "text")) fail("ACL_INVALID_EDITORIAL_PATCH", "lemma supports text only");
    boundedText(patch.lemma.text, "lemma.text", 512);
  }
  if (Object.hasOwn(patch, "forms")) {
    if (!Array.isArray(patch.forms) || patch.forms.length > MAX_ITEMS) fail("ACL_INVALID_EDITORIAL_PATCH", "forms must be an array of at most 100 items");
    for (const [index, form] of patch.forms.entries()) {
      object(form, "forms[" + index + "]");
      if (Object.keys(form).some((key) => !["id","text","formType","features","register","region"].includes(key))) fail("ACL_INVALID_EDITORIAL_PATCH", "form contains unsupported fields");
      publicId(form.id, "form.id"); boundedText(form.text, "form.text", 512);
      if (!FORM_TYPES.has(form.formType)) fail("ACL_INVALID_EDITORIAL_PATCH", "form.formType is invalid");
      if (form.features !== undefined) object(form.features, "form.features");
      for (const key of ["register","region"]) if (form[key] !== undefined && (typeof form[key] !== "string" || form[key].length > 128)) fail("ACL_INVALID_EDITORIAL_PATCH", "form." + key + " is invalid");
    }
  }
  if (Object.hasOwn(patch, "senses")) {
    if (!Array.isArray(patch.senses) || patch.senses.length > MAX_ITEMS) fail("ACL_INVALID_EDITORIAL_PATCH", "senses must be an array of at most 100 items");
    for (const [index, sense] of patch.senses.entries()) {
      object(sense, "senses[" + index + "]");
      if (Object.keys(sense).some((key) => !["id","definition","partOfSpeech","domains","registers","periods","regions"].includes(key))) fail("ACL_INVALID_EDITORIAL_PATCH", "sense contains unsupported fields");
      publicId(sense.id, "sense.id"); object(sense.definition, "sense.definition");
      const languages = Object.keys(sense.definition);
      if (languages.length === 0 || languages.length > 12) fail("ACL_INVALID_EDITORIAL_PATCH", "sense.definition must contain 1 to 12 languages");
      for (const language of languages) {
        if (!LANGUAGE.test(language)) fail("ACL_INVALID_EDITORIAL_PATCH", "definition language code is invalid");
        boundedText(sense.definition[language], "sense.definition." + language, 10000);
      }
      if (sense.partOfSpeech !== undefined) boundedText(sense.partOfSpeech, "sense.partOfSpeech", 64);
      for (const field of ["domains","registers","periods","regions"]) if (sense[field] !== undefined && (!Array.isArray(sense[field]) || sense[field].length > 100 || sense[field].some((value) => typeof value !== "string" || value.trim() === "" || value.length > 128))) fail("ACL_INVALID_EDITORIAL_PATCH", "sense." + field + " is invalid");
    }
  }
}
function digest(value) { return createHash("sha256").update(JSON.stringify(value), "utf8").digest("hex"); }

/** Optimistic, tenant-scoped content patch; caller owns the surrounding tenant transaction. */
export async function updateEditorialEntry(client, context, entryPublicId, { expectedVersion, patch } = {}) {
  if (!client || typeof client.query !== "function") throw new TypeError("client must expose query(text, values)");
  if (!isTrustedRequestContext(context)) throw new TypeError("a verified ACL request context is required");
  publicId(entryPublicId, "entryPublicId"); validatePatch(expectedVersion, patch);
  await requirePermission(client, context, "entry.edit");

  const selected = await client.query(
    "SELECT e.id, e.public_id, e.editorial_status, e.version_no, l.text_original AS lemma_text, p.payload " +
    "FROM acl.lexical_entry e JOIN acl.lemma l ON l.entry_id=e.id " +
    "JOIN acl.entry_exchange_payload p ON p.entry_id=e.id " +
    "WHERE e.public_id=$1 AND e.tenant_id=$2 FOR UPDATE OF e,l,p",
    [entryPublicId, context.tenantId],
  );
  if (selected.rows.length !== 1) fail("ACL_ENTRY_NOT_FOUND", "lexical entry or editable exchange snapshot not found", 404);
  const current = selected.rows[0];
  if (current.version_no !== expectedVersion) fail("ACL_VERSION_CONFLICT", "entry version conflict", 409);

  const payload = structuredClone(current.payload);
  const changedFields = [];
  if (Object.hasOwn(patch, "lemma")) {
    const key = normalizeStrict(patch.lemma.text);
    await client.query("UPDATE acl.lemma SET text_original=$1, search_key=$2 WHERE entry_id=$3", [patch.lemma.text,key,current.id]);
    payload.lemma = { ...payload.lemma, text:patch.lemma.text, normalizedSearchKey:key };
    changedFields.push("lemma");
  }
  if (Object.hasOwn(patch, "forms")) {
    payload.forms ??= [];
    for (const form of patch.forms) {
      const result = await client.query(
        "INSERT INTO acl.lexical_form AS current_form(public_id,entry_id,form_text,search_key,form_type,features,register_code,region_code) " +
        "VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7,$8) " +
        "ON CONFLICT (public_id) DO UPDATE SET form_text=EXCLUDED.form_text, search_key=EXCLUDED.search_key, form_type=EXCLUDED.form_type, features=EXCLUDED.features, register_code=EXCLUDED.register_code, region_code=EXCLUDED.region_code " +
        "WHERE current_form.entry_id=EXCLUDED.entry_id RETURNING public_id",
        [form.id,current.id,form.text,normalizeStrict(form.text),form.formType,JSON.stringify(form.features ?? {}),form.register ?? null,form.region ?? null],
      );
      if (result.rows.length !== 1) fail("ACL_DUPLICATE_FORM_ID", "form id belongs to another entry", 409);
      const normalized = { id:form.id,text:form.text,formType:form.formType,features:form.features ?? {} };
      if (form.register !== undefined) normalized.register = form.register;
      if (form.region !== undefined) normalized.region = form.region;
      const index = payload.forms.findIndex((item) => item.id === form.id);
      if (index < 0) payload.forms.push(normalized); else payload.forms[index] = { ...payload.forms[index], ...normalized };
    }
    changedFields.push("forms");
  }
  if (Object.hasOwn(patch, "senses")) {
    payload.senses ??= [];
    for (const sense of patch.senses) {
      const result = await client.query(
        "INSERT INTO acl.sense AS current_sense(public_id,entry_id,sense_key,display_order,part_of_speech,status) " +
        "VALUES ($1,$2,NULL,COALESCE((SELECT max(display_order)+1 FROM acl.sense WHERE entry_id=$2),1),$3,'draft') " +
        "ON CONFLICT (public_id) DO UPDATE SET part_of_speech=EXCLUDED.part_of_speech WHERE current_sense.entry_id=EXCLUDED.entry_id RETURNING id,public_id,status",
        [sense.id,current.id,sense.partOfSpeech ?? null],
      );
      if (result.rows.length !== 1) fail("ACL_DUPLICATE_SENSE_ID", "sense id belongs to another entry", 409);
      const senseRow = result.rows[0];
      await client.query("DELETE FROM acl.definition WHERE sense_id=$1", [senseRow.id]);
      for (const [language, definition] of Object.entries(sense.definition)) {
        await client.query("INSERT INTO acl.definition(sense_id,language_code,audience,definition_text) VALUES ($1,$2,'general',$3)", [senseRow.id,language,definition]);
      }
      const normalized = { id:sense.id,definition:{...sense.definition},status:senseRow.status };
      if (sense.partOfSpeech !== undefined) normalized.partOfSpeech = sense.partOfSpeech;
      const index = payload.senses.findIndex((item) => item.id === sense.id);
      if (index < 0) payload.senses.push(normalized); else payload.senses[index] = { ...payload.senses[index], ...normalized };
    }
    changedFields.push("senses");
  }

  const enrichmentFields = await applyEditorialEnrichment(client, context, current, payload, patch);
  changedFields.push(...enrichmentFields);

  const updated = await client.query(
    "UPDATE acl.lexical_entry SET version_no=version_no+1,updated_at=now(),updated_by=$1 WHERE id=$2 AND tenant_id=$3 AND version_no=$4 RETURNING public_id,editorial_status,version_no,updated_at",
    [context.principalId,current.id,context.tenantId,expectedVersion],
  );
  if (updated.rows.length !== 1) fail("ACL_VERSION_CONFLICT", "entry version conflict", 409);
  const row = updated.rows[0];
  payload.editorial = { ...payload.editorial, status:row.editorial_status };
  payload.metadata = { ...payload.metadata, updatedAt:new Date(row.updated_at).toISOString(), revision:row.version_no };
  await client.query(
    "UPDATE acl.entry_exchange_payload SET payload=$1::jsonb,payload_sha256=$2,updated_at=now() WHERE entry_id=$3",
    [JSON.stringify(payload),digest(payload),current.id],
  );
  const event = await client.query(
    "INSERT INTO acl.editorial_event(entry_id,event_type,actor_id,note,payload) VALUES ($1,'note_added',$2,$3,$4::jsonb) RETURNING id,event_at",
    [current.id,context.principalId,"Editorial content updated",JSON.stringify({operation:"content_updated",changedFields,previousVersion:expectedVersion,version:row.version_no})],
  );
  return Object.freeze({ entry:row,event:event.rows[0],changedFields });
}
