import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { searchPostgres } from "../src/postgres.mjs";

const databaseUrl = process.env.ACL_TEST_DATABASE_URL;
const migrationPaths = [
  "../../../db/postgresql/001_initial_schema.sql",
  "../../../db/postgresql/002_search_indexes.sql",
  "../../../db/postgresql/003_search_security.sql",
];

test("PostgreSQL search enforces visibility and per-principal grants before count/page", {
  skip: !databaseUrl && "Set ACL_TEST_DATABASE_URL to a disposable PostgreSQL database",
}, async () => {
  const { default: pg } = await import("pg");
  const client = new pg.Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    for (const path of migrationPaths) {
      await client.query(await readFile(new URL(path, import.meta.url), "utf8"));
    }
    const indexes = await client.query(
      "SELECT to_regclass('acl.entry_access_grant_principal_permission_idx') AS grant_idx",
    );
    assert.ok(indexes.rows[0].grant_idx);

    await client.query("BEGIN");
    const rows = await client.query(`
      INSERT INTO acl.lexical_entry (public_id, entry_type, editorial_status, visibility)
      VALUES
        ('ACL-SEC-IT-1', 'word', 'published', 'restricted'),
        ('ACL-SEC-IT-2', 'word', 'published', 'restricted'),
        ('ACL-SEC-IT-3', 'word', 'published', 'public'),
        ('ACL-SEC-IT-4', 'word', 'draft', 'public')
      RETURNING id, public_id
    `);
    const byPublicId = Object.fromEntries(rows.rows.map((row) => [row.public_id, row.id]));

    await client.query(
      "INSERT INTO acl.lemma (entry_id, text_original, search_key) VALUES ($1,'كتاب','كتاب'),($2,'كتاب','كتاب'),($3,'كتاب','كتاب'),($4,'كتاب','كتاب')",
      [byPublicId["ACL-SEC-IT-1"], byPublicId["ACL-SEC-IT-2"], byPublicId["ACL-SEC-IT-3"], byPublicId["ACL-SEC-IT-4"]],
    );
    await client.query(
      "INSERT INTO acl.sense (public_id, entry_id, status) VALUES ('ACL-SEC-S-1',$1,'published'),('ACL-SEC-S-2',$2,'published'),('ACL-SEC-S-3',$3,'published'),('ACL-SEC-S-4',$4,'draft')",
      [byPublicId["ACL-SEC-IT-1"], byPublicId["ACL-SEC-IT-2"], byPublicId["ACL-SEC-IT-3"], byPublicId["ACL-SEC-IT-4"]],
    );
    await client.query(
      "INSERT INTO acl.entry_access_grant (entry_id, principal_id, permission_code) VALUES ($1,'editor-a','search'),($2,'editor-b','read')",
      [byPublicId["ACL-SEC-IT-1"], byPublicId["ACL-SEC-IT-2"]],
    );

    const editorA = await searchPostgres(client, "كتاب", { access: { principalId: "editor-a" } });
    assert.equal(editorA.pagination.total, 2);
    assert.deepEqual(editorA.results.map((row) => row.public_id).sort(), ["ACL-SEC-IT-1", "ACL-SEC-IT-3"]);

    const editorB = await searchPostgres(client, "كتاب", { access: { principalId: "editor-b" } });
    assert.equal(editorB.pagination.total, 2);
    assert.deepEqual(editorB.results.map((row) => row.public_id).sort(), ["ACL-SEC-IT-2", "ACL-SEC-IT-3"]);

    const unrelated = await searchPostgres(client, "كتاب", { access: { principalId: "editor-c" } });
    assert.equal(unrelated.pagination.total, 1);
    assert.deepEqual(unrelated.results.map((row) => row.public_id), ["ACL-SEC-IT-3"]);

    const page = await searchPostgres(client, "كتاب", {
      access: { principalId: "editor-c" }, page: 2, pageSize: 1,
    });
    assert.equal(page.pagination.total, 1);
    assert.equal(page.results.length, 0);

    await client.query("ROLLBACK");
  } catch (error) {
    try { await client.query("ROLLBACK"); } catch {}
    throw error;
  } finally {
    await client.end();
  }
});
