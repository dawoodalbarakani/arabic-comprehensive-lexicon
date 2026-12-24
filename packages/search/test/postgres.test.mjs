import test from "node:test";
import assert from "node:assert/strict";
import { buildPostgresSearchQuery, searchPostgres } from "../src/postgres.mjs";

test("compiles strict search with placeholders and published-only visibility", () => {
  const compiled = buildPostgresSearchQuery("كِتاب");
  assert.match(compiled.text, /e\.editorial_status = 'published'/u);
  assert.match(compiled.text, /lemma\.search_key = \$2/u);
  assert.match(compiled.text, /form\.search_key = \$2/u);
  assert.deepEqual(compiled.values.slice(0, 2), ["كِتاب", "كتاب"]);
  assert.equal(compiled.applied.status, "published");
});

test("binds malicious-looking input instead of interpolating it", () => {
  const attack = "' OR 1=1; DROP SCHEMA acl CASCADE; --";
  const compiled = buildPostgresSearchQuery(attack, { prefix: true });
  assert.equal(compiled.values[0], attack);
  assert.ok(!compiled.text.includes(attack));
  assert.match(compiled.text, /LIKE \$3/u);
});

test("escapes LIKE metacharacters in prefix values", () => {
  const compiled = buildPostgresSearchQuery("abc_%", { prefix: true });
  assert.equal(compiled.values[2], "abc\\_\\%%");
});

test("supports only allowlisted filters and binds their values", () => {
  const compiled = buildPostgresSearchQuery("كتاب", {
    filters: { languageCode: "ar", entryType: "word", tagCodes: ["msa", "classical"] },
  });
  assert.match(compiled.text, /e\.language_code = \$3/u);
  assert.match(compiled.text, /e\.entry_type = \$4/u);
  assert.match(compiled.text, /t\.code = ANY\(\$5::text\[\]\)/u);
  assert.deepEqual(compiled.values.slice(2, 5), ["ar", "word", ["msa", "classical"]]);
  assert.throws(() => buildPostgresSearchQuery("كتاب", { filters: { arbitrarySql: "x" } }), /Unsupported/u);
});

test("bounds page size and computes offset", () => {
  const compiled = buildPostgresSearchQuery("كتاب", { page: 3, pageSize: 500 });
  assert.deepEqual(compiled.pagination, { page: 3, pageSize: 100 });
  assert.deepEqual(compiled.values.slice(-2), [100, 200]);
});

test("executes with a pg-compatible client and maps pagination", async () => {
  let captured;
  const client = {
    async query(text, values) {
      captured = { text, values };
      return { rows: [{ id: "uuid", public_id: "ACL-1", matched_text: "كتاب", matched_field: "lemma", score: "1000", total_count: "1" }] };
    },
  };
  const result = await searchPostgres(client, "كتاب");
  assert.equal(captured.values[0], "كتاب");
  assert.equal(result.pagination.total, 1);
  assert.equal(result.results[0].score, 1000);
});

test("retains total count when the requested page has no rows", async () => {
  const client = {
    async query() {
      return { rows: [{ id: null, public_id: null, matched_text: null, matched_field: null, score: null, total_count: "4" }] };
    },
  };
  const result = await searchPostgres(client, "كتاب", { page: 9, pageSize: 2 });
  assert.equal(result.pagination.total, 4);
  assert.deepEqual(result.results, []);
  assert.equal(result.pagination.totalPages, 2);
});
