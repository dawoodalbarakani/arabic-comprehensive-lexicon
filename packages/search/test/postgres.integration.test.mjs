import test from "node:test";
import { createServer as createHttpServer } from "node:http";
import { generateKeyPair, exportJWK, SignJWT } from "jose";
import { createAclHttpServer } from "../../api/src/server.mjs";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { searchPostgres } from "../src/postgres.mjs";
import { resolveTrustedRequestContext } from "../src/identity/context.mjs";
import { withTenantTransaction } from "../src/identity/tenant-transaction.mjs";
import { importAclEntries, exportAclEntries } from "../src/exchange.mjs";
import { createPostgresExchangeAdapter } from "../../api/src/postgres-exchange.mjs";
import example from "../../../examples/noun-entry.json" with { type: "json" };

const databaseUrl = process.env.ACL_TEST_DATABASE_URL;
const migrationPaths = [
  "../../../db/postgresql/001_initial_schema.sql",
  "../../../db/postgresql/002_search_indexes.sql",
  "../../../db/postgresql/003_search_security.sql",
  "../../../db/postgresql/004_identity_tenancy.sql",
  "../../../db/postgresql/005_rls.sql",
  "../../../db/postgresql/006_editorial_workflow.sql",
  "../../../db/postgresql/007_source_provenance.sql",
  "../../../db/postgresql/008_exchange_payload.sql",
  "../../../db/postgresql/009_editorial_governance.sql",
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
    const governanceTables = await client.query(
      "SELECT to_regclass('acl.editorial_review_cycle') AS review_cycle, to_regclass('acl.editorial_review_decision') AS review_decision, to_regclass('acl.editorial_publication_snapshot') AS publication_snapshot",
    );
    assert.ok(governanceTables.rows[0].review_cycle);
    assert.ok(governanceTables.rows[0].review_decision);
    assert.ok(governanceTables.rows[0].publication_snapshot);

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
    const sourceFixture = await client.query(
      "INSERT INTO acl.source(public_id, source_type, title, rights_status) VALUES ('ACL-SOURCE-1','book','Test Source','unknown') RETURNING id",
    );
    const rightsEvent = await client.query(
      "INSERT INTO acl.source_rights_event(source_id, actor_id, from_rights_status, to_rights_status, rights_note) VALUES ($1,'test-editor','unknown','restricted','Rights review required') RETURNING id",
      [sourceFixture.rows[0].id],
    );
    await client.query("SAVEPOINT rights_event_update_attempt");
    await assert.rejects(
      client.query("UPDATE acl.source_rights_event SET rights_note='tampered' WHERE id=$1", [rightsEvent.rows[0].id]),
      /append-only/u,
    );
    await client.query("ROLLBACK TO SAVEPOINT rights_event_update_attempt");
    await client.query("RELEASE SAVEPOINT rights_event_update_attempt");
    const auditEvent = await client.query(
      "INSERT INTO acl.editorial_event(entry_id, event_type, actor_id, note) VALUES ($1,'note_added','test-editor','immutable test') RETURNING id",
      [byPublicId["ACL-SEC-IT-3"]],
    );
    await client.query("SAVEPOINT audit_update_attempt");
    await assert.rejects(
      client.query("UPDATE acl.editorial_event SET note='tampered' WHERE id=$1", [auditEvent.rows[0].id]),
      /append-only/u,
    );
    await client.query("ROLLBACK TO SAVEPOINT audit_update_attempt");
    await client.query("RELEASE SAVEPOINT audit_update_attempt");
    await client.query("SAVEPOINT audit_delete_attempt");
    await assert.rejects(
      client.query("DELETE FROM acl.editorial_event WHERE id=$1", [auditEvent.rows[0].id]),
      /append-only/u,
    );
    await client.query("ROLLBACK TO SAVEPOINT audit_delete_attempt");
    await client.query("RELEASE SAVEPOINT audit_delete_attempt");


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

    const tenantContext = await client.query(
      "SELECT id FROM acl.tenant WHERE tenant_key = 'acl-default'",
    );
    const defaultTenantIdForSearch = tenantContext.rows[0].id;

    const editorA = await searchPostgres(client, "كتاب", { access: { principalId: "editor-a", tenantId: defaultTenantIdForSearch } });
    assert.equal(editorA.pagination.total, 2);
    assert.deepEqual(editorA.results.map((row) => row.public_id).sort(), ["ACL-SEC-IT-1", "ACL-SEC-IT-3"]);

    const editorB = await searchPostgres(client, "كتاب", { access: { principalId: "editor-b", tenantId: defaultTenantIdForSearch } });
    assert.equal(editorB.pagination.total, 2);
    assert.deepEqual(editorB.results.map((row) => row.public_id).sort(), ["ACL-SEC-IT-2", "ACL-SEC-IT-3"]);

    const unrelated = await searchPostgres(client, "كتاب", { access: { principalId: "editor-c", tenantId: defaultTenantIdForSearch } });
    assert.equal(unrelated.pagination.total, 1);
    assert.deepEqual(unrelated.results.map((row) => row.public_id), ["ACL-SEC-IT-3"]);

    const page = await searchPostgres(client, "كتاب", {
      access: { principalId: "editor-c", tenantId: defaultTenantIdForSearch }, page: 2, pageSize: 1,
    });
    assert.equal(page.pagination.total, 1);
    assert.equal(page.results.length, 0);


    const tenantRows = await client.query(
      "SELECT id FROM acl.tenant WHERE tenant_key = 'acl-default'",
    );
    assert.equal(tenantRows.rows.length, 1);
    const defaultTenantId = tenantRows.rows[0].id;
    const legacyTenantRows = await client.query(
      "SELECT count(*)::int AS n FROM acl.lexical_entry WHERE tenant_id = $1",
      [defaultTenantId],
    );
    assert.equal(legacyTenantRows.rows[0].n, 4);

    await client.query(
      "INSERT INTO acl.tenant(tenant_key, display_name) VALUES ('acl-test-tenant-b','Tenant B')",
    );
    const tenantBForIsolation = await client.query(
      "SELECT id FROM acl.tenant WHERE tenant_key='acl-test-tenant-b'",
    );
    const foreignEntry = await client.query(
      "INSERT INTO acl.lexical_entry (public_id, entry_type, editorial_status, visibility, tenant_id) VALUES ('ACL-TENANT-B-1','word','published','public',$1) RETURNING id",
      [tenantBForIsolation.rows[0].id],
    );
    await client.query(
      "INSERT INTO acl.lemma(entry_id, text_original, search_key) VALUES ($1,'كتاب','كتاب')",
      [foreignEntry.rows[0].id],
    );
    await client.query(
      "INSERT INTO acl.sense(public_id, entry_id, status) VALUES ('ACL-TENANT-B-S1',$1,'published')",
      [foreignEntry.rows[0].id],
    );
    const tenantASearch = await searchPostgres(client, "كتاب", {
      access: { principalId: "editor-c", tenantId: defaultTenantIdForSearch },
    });
    assert.ok(tenantASearch.results.every((row) => row.public_id !== "ACL-TENANT-B-1"));
    const tenantBSearch = await searchPostgres(client, "كتاب", {
      access: { principalId: "editor-c", tenantId: tenantBForIsolation.rows[0].id },
    });
    assert.deepEqual(tenantBSearch.results.map((row) => row.public_id), ["ACL-TENANT-B-1"]);

    await client.query("CREATE ROLE acl_rls_test NOLOGIN");
    await client.query("GRANT USAGE ON SCHEMA acl TO acl_rls_test");
    await client.query("GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA acl TO acl_rls_test");

    await client.query("SAVEPOINT rls_test");
    await client.query(
      "SELECT set_config('acl.tenant_id', $1, true), set_config('acl.principal_id', 'rls-test-user', true)",
      [defaultTenantIdForSearch],
    );
    await client.query("SET LOCAL ROLE acl_rls_test");
    const visibleTenantRows = await client.query("SELECT public_id FROM acl.lexical_entry ORDER BY public_id");
    assert.ok(visibleTenantRows.rows.every((row) => row.public_id !== "ACL-TENANT-B-1"));
    assert.ok(visibleTenantRows.rows.some((row) => row.public_id === "ACL-SEC-IT-3"));
    const hiddenUpdate = await client.query(
      "UPDATE acl.lexical_entry SET editorial_status='draft' WHERE public_id='ACL-TENANT-B-1'",
    );
    assert.equal(hiddenUpdate.rowCount, 0);
    await assert.rejects(
      client.query(
        "INSERT INTO acl.lexical_entry(public_id, entry_type, editorial_status, tenant_id) VALUES ('ACL-RLS-CROSS-TENANT','word','draft',$1)",
        [tenantBForIsolation.rows[0].id],
      ),
      (error) => error.code === "42501",
    );
    await client.query("ROLLBACK TO SAVEPOINT rls_test");
    await client.query("RELEASE SAVEPOINT rls_test");

    await client.query("INSERT INTO acl.principal(id) VALUES ('acl-identity-test-user')");
    await client.query(
      "INSERT INTO acl.tenant_membership(tenant_id, principal_id, status) VALUES ($1,'acl-identity-test-user','active')",
      [defaultTenantId],
    );
    const role = await client.query(
      "INSERT INTO acl.role_definition(tenant_id, role_key, label_ar, label_en) VALUES ($1,'editor','محرر','Editor') RETURNING id",
      [defaultTenantId],
    );
    await client.query(
      "INSERT INTO acl.role_permission(tenant_id, role_id, permission_code) VALUES ($1,$2,'entry.edit')",
      [defaultTenantId, role.rows[0].id],
    );
    await client.query(
      "INSERT INTO acl.membership_role(tenant_id, principal_id, role_id) VALUES ($1,'acl-identity-test-user',$2)",
      [defaultTenantId, role.rows[0].id],
    );
    const resolved = await client.query(
      "SELECT count(*)::int AS n FROM acl.membership_role mr JOIN acl.role_permission rp ON rp.tenant_id=mr.tenant_id AND rp.role_id=mr.role_id WHERE mr.tenant_id=$1 AND mr.principal_id='acl-identity-test-user' AND rp.permission_code='entry.edit'",
      [defaultTenantId],
    );
    assert.equal(resolved.rows[0].n, 1);

    const rolePrincipal = "oidc:https://id.example:role-search";
    await client.query("INSERT INTO acl.principal(id) VALUES ($1)", [rolePrincipal]);
    await client.query(
      "INSERT INTO acl.tenant_membership(tenant_id, principal_id, status) VALUES ($1,$2,'active')",
      [defaultTenantId, rolePrincipal],
    );
    const searchRole = await client.query(
      "INSERT INTO acl.role_definition(tenant_id, role_key, label_ar) VALUES ($1,'searcher','باحث') RETURNING id",
      [defaultTenantId],
    );
    await client.query(
      "INSERT INTO acl.role_permission(tenant_id, role_id, permission_code) VALUES ($1,$2,'entry.search')",
      [defaultTenantId, searchRole.rows[0].id],
    );
    await client.query(
      "INSERT INTO acl.membership_role(tenant_id, principal_id, role_id) VALUES ($1,$2,$3)",
      [defaultTenantId, rolePrincipal, searchRole.rows[0].id],
    );
    const roleSearch = await searchPostgres(client, "كتاب", {
      access: { principalId: rolePrincipal, tenantId: defaultTenantIdForSearch },
    });
    assert.equal(roleSearch.pagination.total, 3);
    assert.ok(roleSearch.results.some((row) => row.public_id === "ACL-SEC-IT-1"));


    const tenantB = await client.query(
      "SELECT id FROM acl.tenant WHERE tenant_key='acl-test-tenant-b'",
    );
    const foreignRole = await client.query(
      "INSERT INTO acl.role_definition(tenant_id, role_key, label_ar) VALUES ($1,'foreign','دور') RETURNING id",
      [tenantB.rows[0].id],
    );
    await assert.rejects(
      client.query(
        "INSERT INTO acl.membership_role(tenant_id, principal_id, role_id) VALUES ($1,'acl-identity-test-user',$2)",
        [defaultTenantId, foreignRole.rows[0].id],
      ),
    );
    await client.query("ROLLBACK");
  } catch (error) {
    try { await client.query("ROLLBACK"); } catch {}
    throw error;
  } finally {
    await client.end();
  }
});


test("PostgreSQL exchange adapter performs a tenant-scoped round trip", {
  skip: !databaseUrl && "Set ACL_TEST_DATABASE_URL to a disposable PostgreSQL database",
}, async () => {
  const { default: pg } = await import("pg");
  const pool = new pg.Pool({ connectionString: databaseUrl, max: 2 });
  const issuer = "https://acl-exchange-test.example";
  const subject = "postgres-exchange-integration";
  const principalId = "oidc:" + issuer + ":" + subject;
  try {
    const tenant = await pool.query("SELECT id FROM acl.tenant WHERE tenant_key='acl-default'");
    const tenantId = tenant.rows[0].id;
    await pool.query("INSERT INTO acl.principal(id) VALUES ($1) ON CONFLICT DO NOTHING", [principalId]);
    await pool.query("INSERT INTO acl.tenant_membership(tenant_id,principal_id,status) VALUES ($1,$2,'active') ON CONFLICT (tenant_id,principal_id) DO UPDATE SET status='active'", [tenantId,principalId]);
    const adapter = createPostgresExchangeAdapter();
    await withTenantTransaction(pool,{tenantId,principalId},async(client)=>{
      const context = await resolveTrustedRequestContext({
        token:"fixture",tenantId,issuer,audience:"acl-exchange-test",now:()=>1000,
        verifyToken:async()=>({iss:issuer,sub:subject,aud:"acl-exchange-test",exp:4102444800}),client
      });
      const entry = structuredClone(example);
      entry.id = "ACL-POSTGRES-EXCHANGE-ROUNDTRIP";
      entry.forms[0].id = "ACL-FRM-POSTGRES-EXCHANGE";
      entry.senses[0].id = "ACL-SNS-POSTGRES-EXCHANGE";
      const dry = await importAclEntries((async function*(){yield JSON.stringify(entry);})(),{
        context,dryRun:true,persistEntry:(value,meta)=>adapter.persistEntry(client,value,meta)
      });
      assert.equal(dry.imported,1);
      const count = await client.query("SELECT count(*)::int AS n FROM acl.lexical_entry WHERE tenant_id=$1 AND public_id=$2",[tenantId,entry.id]);
      assert.equal(count.rows[0].n,0);
      const imported = await importAclEntries((async function*(){yield JSON.stringify(entry);})(),{
        context,persistEntry:(value,meta)=>adapter.persistEntry(client,value,meta)
      });
      assert.equal(imported.imported,1);
      await client.query(
        "INSERT INTO acl.entry_access_grant(entry_id,principal_id,permission_code) SELECT id,$2,'read' FROM acl.lexical_entry WHERE tenant_id=$3 AND public_id=$1",
        [entry.id, context.principalId, tenantId],
      );
      const iterator = await adapter.listEntries(client,context);
      const exported=[];
      for await (const value of iterator) if(value.id===entry.id) exported.push(value);
      assert.equal(exported.length,1);
      assert.equal(exported[0].editorial.status,"candidate");
      assert.equal(exported[0].senses[0].status,"draft");
      assert.equal(exported[0].lemma.text,entry.lemma.text);
      let manifest;
      const chunks=[];
      for await(const line of exportAclEntries((async function*(){yield exported[0];})(),{
        canExport:(value)=>adapter.canExport(client,context,value),
        onManifest:async(value)=>{manifest=value;}
      })) chunks.push(line);
      assert.equal(chunks.length,1);
      assert.equal(manifest.recordCount,1);
      assert.equal(manifest.sha256.length,64);

      const sourcePublicId = "ACL-EXCHANGE-RIGHTS-UNKNOWN";
      await client.query(
        "INSERT INTO acl.source(public_id,source_type,title,rights_status,tenant_id) VALUES ($1,'book','Rights test source','unknown',$2)",
        [sourcePublicId, tenantId],
      );
      const rightsEntry = structuredClone(example);
      rightsEntry.id = "ACL-POSTGRES-EXCHANGE-RIGHTS-BLOCK";
      rightsEntry.forms[0].id = "ACL-FRM-POSTGRES-RIGHTS";
      rightsEntry.senses[0].id = "ACL-SNS-POSTGRES-RIGHTS";
      rightsEntry.metadata.sourceIds = [sourcePublicId];
      const rightsImport = await importAclEntries((async function*(){ yield JSON.stringify(rightsEntry); })(), {
        context, persistEntry: (value, meta) => adapter.persistEntry(client, value, meta),
      });
      assert.equal(rightsImport.imported, 1);
      assert.equal(await adapter.canExport(client, context, rightsEntry), false,
        "unknown or unreviewed source rights must block export");
      const visibleIds = [];
      for await (const visible of await adapter.listEntries(client, context)) visibleIds.push(visible.id);
      assert.ok(!visibleIds.includes(rightsEntry.id), "entries without a read grant must not be exported");
    });
  } finally {
    await pool.end();
  }
});


test("OIDC-authenticated HTTP import/export completes against PostgreSQL and tenant RBAC", {
  skip: !databaseUrl && "Set ACL_TEST_DATABASE_URL to a disposable PostgreSQL database",
}, async () => {
  const { default: pg } = await import("pg");
  const pool = new pg.Pool({ connectionString: databaseUrl, max: 4 });
  const issuer = "https://acl-api-exchange-test.example/";
  const audience = "acl-api-exchange-test";
  const subject = "http-exchange-integration";
  const principalId = "oidc:" + issuer + ":" + subject;
  const { publicKey, privateKey } = await generateKeyPair("RS256");
  const jwk = await exportJWK(publicKey);
  jwk.kid = "acl-api-exchange-test-key";
  jwk.alg = "RS256";
  jwk.use = "sig";
  const jwksServer = createHttpServer((_req, res) => {
    res.writeHead(200, { "content-type": "application/json", "cache-control": "public, max-age=60" });
    res.end(JSON.stringify({ keys: [jwk] }));
  });
  let api;
  try {
    const tenant = await pool.query(
      "INSERT INTO acl.tenant(tenant_key,display_name) VALUES ('acl-exchange-http-test','HTTP exchange test tenant') RETURNING id",
    );
    const tenantId = tenant.rows[0].id;
    await pool.query("INSERT INTO acl.principal(id) VALUES ($1) ON CONFLICT DO NOTHING", [principalId]);
    await pool.query("INSERT INTO acl.tenant_membership(tenant_id,principal_id,status) VALUES ($1,$2,'active') ON CONFLICT (tenant_id,principal_id) DO UPDATE SET status='active'", [tenantId,principalId]);
    const role = await pool.query(
      "INSERT INTO acl.role_definition(tenant_id,role_key,label_ar) VALUES ($1,'exchange-api-integration','اختبار التبادل') RETURNING id",
      [tenantId],
    );
    await pool.query("INSERT INTO acl.role_permission(tenant_id,role_id,permission_code) VALUES ($1,$2,'entry.create'),($1,$2,'entry.read'),($1,$2,'entry.edit')", [tenantId,role.rows[0].id]);
    await pool.query("INSERT INTO acl.membership_role(tenant_id,principal_id,role_id) VALUES ($1,$2,$3)", [tenantId,principalId,role.rows[0].id]);

    await new Promise((resolve) => jwksServer.listen(0, "127.0.0.1", resolve));
    const jwksUri = "http://127.0.0.1:" + jwksServer.address().port + "/jwks";
    api = createAclHttpServer({
      pool, issuer, audience,
      oidc: { jwksUri, allowInsecureLocalhost: true },
    });
    await new Promise((resolve) => api.listen(0, "127.0.0.1", resolve));
    const base = "http://127.0.0.1:" + api.address().port;
    const token = await new SignJWT({ scope: "openid profile" })
      .setProtectedHeader({ alg: "RS256", kid: jwk.kid })
      .setIssuer(issuer).setAudience(audience).setSubject(subject)
      .setIssuedAt().setExpirationTime("5m").sign(privateKey);
    const entry = structuredClone(example);
    entry.id = "ACL-POSTGRES-HTTP-EXCHANGE";
    entry.forms[0].id = "ACL-FRM-POSTGRES-HTTP";
    entry.senses[0].id = "ACL-SNS-POSTGRES-HTTP";
    entry.pronunciations[0].formId = entry.forms[0].id;
    const headers = {
      authorization: "Bearer " + token,
      "x-acl-tenant-id": tenantId,
      "content-type": "application/x-ndjson",
    };
    const imported = await fetch(base + "/v1/import", {
      method: "POST", headers, body: JSON.stringify(entry) + "\n",
    });
    const importText = await imported.text();
    assert.equal(imported.status, 200, importText);
    const importedBody = JSON.parse(importText);
    assert.equal(importedBody.imported, 1);

    const relationTarget = structuredClone(example);
    relationTarget.id = "ACL-POSTGRES-HTTP-RELATION-TARGET";
    relationTarget.forms[0].id = "ACL-FRM-POSTGRES-HTTP-RELATION-TARGET";
    relationTarget.senses[0].id = "ACL-SNS-POSTGRES-HTTP-RELATION-TARGET";
    const targetImport = await fetch(base + "/v1/import", {
      method: "POST", headers, body: JSON.stringify(relationTarget) + "\n",
    });
    const targetImportText = await targetImport.text();
    assert.equal(targetImport.status, 200, targetImportText);
    assert.equal(JSON.parse(targetImportText).imported, 1);

    await pool.query("INSERT INTO acl.root(root_text,search_key,language_code,root_type) VALUES ('ك ت ب','ك ت ب','ar','consonantal') ON CONFLICT (language_code,search_key) DO NOTHING");
    await pool.query("INSERT INTO acl.tag(vocabulary,code,label_ar,label_en) VALUES ('domain','education','تعليم','Education') ON CONFLICT (vocabulary,code) DO NOTHING");
    await pool.query(
      "INSERT INTO acl.source(public_id,source_type,title,rights_status,verification_status,verified_by,verified_at,tenant_id) VALUES ($1,'book','مرجع اختبار','public_domain','rights_reviewed',$2,now(),$3)",
      ["ACL-SRC-POSTGRES-HTTP-ENRICH",principalId,tenantId],
    );
    const edited = await fetch(base + "/v1/entries/" + encodeURIComponent(entry.id), {
      method: "PATCH",
      headers: {
        authorization: headers.authorization,
        "x-acl-tenant-id": tenantId,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        expectedVersion: 1,
        patch: {
          lemma: { text: "كِتاب المُحرر" },
          forms: [{ id: entry.forms[0].id, text: "كُتُب مُحررة", formType: "inflected", features: { number: "plural" } }],
          senses: [{ id: entry.senses[0].id, definition: { ar: "تعريف تحريري محدث", en: "An edited definition" }, domains: ["education"] }],
          roots: [{ text: "ك ت ب", rootType: "consonantal", relationType: "root_of", confidence: 0.95, certainty: "E2", sourceIds: ["ACL-SRC-POSTGRES-HTTP-ENRICH"] }],
          morphology: [{ analysisType: "root_pattern", root: "ك ت ب", pattern: "فِعال", confidence: 0.9, sourceIds: ["ACL-SRC-POSTGRES-HTTP-ENRICH"] }],
          pronunciations: [{ system: "IPA", value: "/kiˈtaːb/", variety: "الفصحى المعاصرة", formId: entry.forms[0].id, sourceIds: ["ACL-SRC-POSTGRES-HTTP-ENRICH"] }],
          etymologies: [{ classification: "inherited_arabic", certainty: "E3", explanation: "فرضية تحريرية تحتاج إلى مراجعة", sourceIds: ["ACL-SRC-POSTGRES-HTTP-ENRICH"] }],
          tags: [{ vocabulary: "domain", code: "education" }],
          relations: [{ type: "synonym", targetType: "sense", targetId: relationTarget.senses[0].id, direction: "outgoing", confidence: 0.75, note: "اختبار علاقة دلالية", sourceIds: ["ACL-SRC-POSTGRES-HTTP-ENRICH"] }],
        },
      }),
    });
    const editText = await edited.text();
    assert.equal(edited.status, 200, editText);
    const editBody = JSON.parse(editText);
    assert.equal(editBody.entry.version_no, 2);
    assert.deepEqual(editBody.changedFields, ["lemma", "forms", "senses", "roots", "morphology", "pronunciations", "etymologies", "relations", "tags", "senseTags"]);

    const exported = await fetch(base + "/v1/export", {
      headers: { authorization: headers.authorization, "x-acl-tenant-id": tenantId },
    });
    const exportText = await exported.text();
    assert.equal(exported.status, 200, exportText);
    assert.ok(Number(exported.headers.get("x-acl-export-record-count")) >= 1);
    const exportedRecords = exportText.trim().split("\n").map((line) => JSON.parse(line));
    const exportedEntry = exportedRecords.find((record) => record.id === entry.id);
    assert.ok(exportedEntry);
    assert.equal(exportedEntry.editorial.status, "candidate");
    assert.equal(exportedEntry.senses[0].status, "draft");
    assert.equal(exportedEntry.lemma.text, "كِتاب المُحرر");
    assert.equal(exportedEntry.forms[0].text, "كُتُب مُحررة");
    assert.equal(exportedEntry.senses[0].definition.ar, "تعريف تحريري محدث");
    assert.equal(exportedEntry.senses[0].definition.en, "An edited definition");
    assert.equal(exportedEntry.metadata.revision, 2);
    assert.equal(exportedEntry.roots, undefined, "root links are stored in the namespaced extension, not as a non-schema top-level field");
    assert.equal(exportedEntry.morphology[0].root, "ك ت ب");
    assert.equal(exportedEntry.pronunciations[0].value, "/kiˈtaːb/");
    assert.equal(exportedEntry.pronunciations[0].formId, entry.forms[0].id);
    assert.equal(exportedEntry.etymologies[0].certainty, "E3");
    assert.deepEqual(exportedEntry.senses[0].domains, ["education"]);
    assert.deepEqual(exportedEntry.extensions.aclEditorialEnrichment.tags, [{ vocabulary: "domain", code: "education" }]);
    assert.deepEqual(exportedEntry.extensions.aclEditorialEnrichment.roots[0].sourceIds, ["ACL-SRC-POSTGRES-HTTP-ENRICH"]);
    assert.deepEqual(exportedEntry.morphology[0].sourceIds, ["ACL-SRC-POSTGRES-HTTP-ENRICH"]);
    assert.deepEqual(exportedEntry.pronunciations[0].sourceIds, ["ACL-SRC-POSTGRES-HTTP-ENRICH"]);
    assert.deepEqual(exportedEntry.etymologies[0].sourceIds, ["ACL-SRC-POSTGRES-HTTP-ENRICH"]);
    assert.deepEqual(exportedEntry.relations[0].sourceIds, ["ACL-SRC-POSTGRES-HTTP-ENRICH"]);
    const sourceLinks = await pool.query(
      "SELECT (SELECT count(*) FROM acl.entry_root_source ers JOIN acl.source s ON s.id=ers.source_id WHERE ers.entry_id=(SELECT id FROM acl.lexical_entry WHERE public_id=$1) AND s.public_id=$2) AS root_links, (SELECT count(*) FROM acl.etymology_source es JOIN acl.etymology_hypothesis h ON h.id=es.hypothesis_id JOIN acl.source s ON s.id=es.source_id WHERE h.entry_id=(SELECT id FROM acl.lexical_entry WHERE public_id=$1) AND s.public_id=$2) AS etymology_links, (SELECT count(*) FROM acl.entry_source es JOIN acl.source s ON s.id=es.source_id WHERE es.entry_id=(SELECT id FROM acl.lexical_entry WHERE public_id=$1) AND es.contribution_type='morphology' AND s.public_id=$2) AS morphology_links",
      [entry.id,"ACL-SRC-POSTGRES-HTTP-ENRICH"],
    );
    assert.deepEqual(sourceLinks.rows[0], { root_links: "1", etymology_links: "1", morphology_links: "1" });
    assert.deepEqual(exportedEntry.relations[0], { type: "synonym", targetType: "sense", targetId: relationTarget.senses[0].id, direction: "outgoing", note: "اختبار علاقة دلالية", confidence: 0.75, sourceIds: ["ACL-SRC-POSTGRES-HTTP-ENRICH"] });
  } finally {
    if (api?.listening) await new Promise((resolve) => api.close(resolve));
    if (jwksServer.listening) await new Promise((resolve) => jwksServer.close(resolve));
    await pool.end();
  }
});
