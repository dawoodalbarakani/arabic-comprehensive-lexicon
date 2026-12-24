import test from "node:test";
import assert from "node:assert/strict";
import { searchLexicon } from "../src/search.mjs";

const documents = [
  {
    id: "entry-2",
    fields: [{ name: "lemma", text: "كتب", weight: 20 }],
    metadata: { dialect: "msa", status: "published" },
  },
  {
    id: "entry-1",
    fields: [{ name: "lemma", text: "كَتَبَ", weight: 20 }],
    metadata: { dialect: "msa", status: "published" },
  },
  {
    id: "entry-3",
    fields: [{ name: "definition", text: "تدوين الكلام", weight: 5 }],
    metadata: { dialect: "yemeni", status: "draft" },
  },
];

test("original exact match ranks above strict normalized match", () => {
  const result = searchLexicon(documents, "كَتَبَ");
  assert.equal(result.results[0].id, "entry-1");
  assert.equal(result.results[0].matchType, "EXACT_ORIGINAL");
  assert.equal(result.results[1].matchType, "EXACT_STRICT");
});

test("strict exact match explains field and normalization profile", () => {
  const result = searchLexicon(documents, "كتب");
  assert.equal(result.results[0].matchType, "EXACT_ORIGINAL");
  assert.equal(result.results[0].matchedField, "lemma");
  assert.equal(result.results[1].normalizationProfile, "STRICT");
});

test("prefix and token matching are opt-in", () => {
  const prefix = searchLexicon(documents, "كت", { prefix: true });
  assert.ok(prefix.results.some((item) => item.matchType === "PREFIX_STRICT"));

  const token = searchLexicon([
    { id: "x", fields: [{ name: "definition", text: "هذا كتاب مفيد" }] },
  ], "كتاب", { token: true });
  assert.equal(token.results[0].matchType, "TOKEN_STRICT");
});

test("expanded matching is opt-in and penalizes ta marbuta folding", () => {
  const data = [{ id: "school", fields: [{ name: "lemma", text: "مدرسة" }] }];
  assert.equal(searchLexicon(data, "مدرسه").results.length, 0);
  const result = searchLexicon(data, "مدرسه", {
    expanded: { "ta-marbuta-fold": true },
  });
  assert.equal(result.results[0].matchType, "EXPANDED");
  assert.equal(result.results[0].transformation, "ta-marbuta-fold");
  assert.equal(result.results[0].scoreExplanation.transformationPenalty, 120);
});

test("filters are applied before result generation", () => {
  const result = searchLexicon(documents, "كتب", {
    filters: { dialect: "msa", status: "published" },
  });
  assert.ok(result.results.every((item) => item.metadata.status === "published"));
});

test("pagination has stable secondary ordering and bounded page size", () => {
  const data = ["c", "a", "b"].map((id) => ({
    id,
    fields: [{ name: "lemma", text: "نور" }],
  }));
  const result = searchLexicon(data, "نور", { page: 1, pageSize: 2 });
  assert.deepEqual(result.results.map((item) => item.id), ["a", "b"]);
  assert.equal(result.pagination.total, 3);
  assert.equal(result.pagination.totalPages, 2);
});

test("invalid query and document input are rejected", () => {
  assert.throws(() => searchLexicon([], "  "), /non-empty/);
  assert.throws(() => searchLexicon({}, "test"), /array/);
});
