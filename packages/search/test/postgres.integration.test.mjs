import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { searchPostgres } from "../src/postgres.mjs";

const databaseUrl = process.env.ACL_TEST_DATABASE_URL;

test("PostgreSQL search integration: indexes, ranking, filters and draft isolation", {
  skip: !databaseUrl && "Set ACL_TEST_DATABASE_URL to a disposable PostgreSQL database",
}, async () => {
  const { default: pg } = await import("pg");
  const client = new pg.Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    const schema = await readFile(new URL("../../../db/postgresql/001_initial_schema.sql", import.meta.url), "utf8");
    await client.query(schema);
    await client.query(await readFile(new URL("../../../db/postgresql/002_search_indexes.sql", import.meta.url), "utf8"));
    const indexes = await client.query(
      "SELECT to_regclass('acl.lexical_entry_published_language_type_idx') AS published_idx, to_regclass('acl.lemma_search_key_entry_idx') AS lemma_idx, to_regclass('acl.lexical_form_search_key_entry_idx') AS form_idx",
    );
    assert.ok(indexes.rows[0].published_idx);
    assert.ok(indexes.rows[0].lemma_idx);
    assert.ok(indexes.rows[0].form_idx);

    await client.query("BEGIN");
    const published = await client.query(
      "INSERT INTO acl.lexical_entry (public_id, entry_type, editorial_status) VALUES ('ACL-SEARCH-IT-1', 'word', 'published') RETURNING id",
    );
    const draft = await client.query(
      "INSERT INTO acl.lexical_entry (public_id, entry_type, editorial_status) VALUES ('ACL-SEARCH-IT-2', 'word', 'draft') RETURNING id",
    );
    await client.query(
      "INSERT INTO acl.lemma (entry_id, text_original, search_key) VALUES ($1, $2, $3), ($4, $5, $6)",
      [published.rows[0].id, "كِتاب", "كتاب", draft.rows[0].id, "كتاب", "كتاب"],
    );
    await client.query(
      "INSERT INTO acl.sense (public_id, entry_id, status) VALUES ('ACL-SENSE-IT-1', $1, 'published'), ('ACL-SENSE-IT-2', $2, 'draft')",
      [published.rows[0].id, draft.rows[0].id],
    );

    const found = await searchPostgres(client, "كتاب");
    assert.equal(found.pagination.total, 1);
    assert.equal(found.results[0].public_id, "ACL-SEARCH-IT-1");

    const filtered = await searchPostgres(client, "كتاب", { filters: { languageCode: "ar", entryType: "word" } });
    assert.equal(filtered.pagination.total, 1);

    const prefix = await searchPostgres(client, "كت", { prefix: true });
    assert.equal(prefix.pagination.total, 1);
    await client.query("ROLLBACK");
  } catch (error) {
    try { await client.query("ROLLBACK"); } catch {}
    throw error;
  } finally {
    await client.end();
  }
});
