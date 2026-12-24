import test from "node:test";
import assert from "node:assert/strict";
import { buildPostgresSearchQuery, searchPostgres } from "../src/postgres.mjs";

const access = { principalId: "editor-1" };

test("requires a trusted principal access context", () => {
  assert.throws(() => buildPostgresSearchQuery("كتاب"), /access context is required/u);
  assert.throws(() => buildPostgresSearchQuery("كتاب", { access: { principalId: "" } }), /principalId/u);
});

test("compiles published and visibility/grant checks before count and pagination", () => {
  const compiled = buildPostgresSearchQuery("كِتاب", { access });
  assert.match(compiled.text, /e\.editorial_status = 'published'/u);
  assert.match(compiled.text, /e\.visibility = 'public'/u);
  assert.match(compiled.text, /acl\.entry_access_grant/u);
  assert.match(compiled.text, /grant_row\.principal_id = \$3/u);
  assert.match(compiled.text, /FROM best/u);
  assert.deepEqual(compiled.values.slice(0, 3), ["كِتاب", "كتاب", "editor-1"]);
  assert.equal(compiled.applied.access.principalId, "editor-1");
});

test("binds malicious-looking query and principal values", () => {
  const attack = "' OR 1=1; DROP SCHEMA acl CASCADE; --";
  const compiled = buildPostgresSearchQuery(attack, { access: { principalId: "user' OR true --" }, prefix: true });
  assert.equal(compiled.values[0], attack);
  assert.equal(compiled.values[2], "user' OR true --");
  assert.ok(!compiled.text.includes(attack));
  assert.ok(!compiled.text.includes("user' OR true --"));
});

test("escapes LIKE metacharacters in prefix values", () => {
  const compiled = buildPostgresSearchQuery("abc_%", { access, prefix: true });
  assert.equal(compiled.values[3], "abc\\_\\%%");
});

test("supports only allowlisted filters and binds their values", () => {
  const compiled = buildPostgresSearchQuery("كتاب", { access, filters: { languageCode: "ar", entryType: "word", tagCodes: ["msa", "classical"] } });
  assert.match(compiled.text, /e\.language_code = \$4/u);
  assert.match(compiled.text, /e\.entry_type = \$5/u);
  assert.match(compiled.text, /t\.code = ANY\(\$6::text\[\]\)/u);
  assert.deepEqual(compiled.values.slice(3, 6), ["ar", "word", ["msa", "classical"]]);
  assert.throws(() => buildPostgresSearchQuery("كتاب", { access, filters: { arbitrarySql: "x" } }), /Unsupported/u);
});

test("bounds page size and computes offset", () => {
  const compiled = buildPostgresSearchQuery("كتاب", { access, page: 3, pageSize: 500 });
  assert.deepEqual(compiled.pagination, { page: 3, pageSize: 100 });
  assert.deepEqual(compiled.values.slice(-2), [100, 200]);
});

test("executes with a pg-compatible client and maps pagination", async () => {
  let captured;
  const client = { async query(text, values) {
    captured = { text, values };
    return { rows: [{ id: "uuid", public_id: "ACL-1", matched_text: "كتاب", matched_field: "lemma", score: "1000", total_count: "1" }] };
  } };
  const result = await searchPostgres(client, "كتاب", { access });
  assert.equal(captured.values[0], "كتاب");
  assert.equal(captured.values[2], "editor-1");
  assert.equal(result.pagination.total, 1);
  assert.equal(result.results[0].score, 1000);
});

test("retains total count when the requested page has no rows", async () => {
  const client = { async query() {
    return { rows: [{ id: null, public_id: null, matched_text: null, matched_field: null, score: null, total_count: "4" }] };
  } };
  const result = await searchPostgres(client, "كتاب", { access, page: 9, pageSize: 2 });
  assert.equal(result.pagination.total, 4);
  assert.deepEqual(result.results, []);
  assert.equal(result.pagination.totalPages, 2);
});
