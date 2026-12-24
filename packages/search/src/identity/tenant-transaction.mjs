/**
 * Run work on one dedicated PostgreSQL transaction with transaction-local ACL
 * context. Pass a pg Pool (preferred) or an already checked-out pg Client.
 * Never use a shared pool.query facade: the GUC and query must share a session.
 */
export async function withTenantTransaction(database, context, operation) {
  if (!context || typeof context.tenantId !== "string" || context.tenantId.trim() === "") {
    throw new TypeError("context.tenantId is required");
  }
  if (typeof operation !== "function") throw new TypeError("operation must be a function");

  const ownsClient = typeof database?.connect === "function";
  const client = ownsClient ? await database.connect() : database;
  if (!client || typeof client.query !== "function") {
    if (ownsClient) client.release?.();
    throw new TypeError("database must be a pg Pool or checked-out Client");
  }

  let began = false;
  try {
    await client.query("BEGIN");
    began = true;
    await client.query(
      "SELECT set_config('acl.tenant_id', $1, true), set_config('acl.principal_id', $2, true)",
      [context.tenantId, typeof context.principalId === "string" ? context.principalId : ""],
    );
    const result = await operation(client);
    await client.query("COMMIT");
    began = false;
    return result;
  } catch (error) {
    if (began) {
      try { await client.query("ROLLBACK"); } catch { /* preserve original failure */ }
    }
    throw error;
  } finally {
    if (ownsClient) client.release();
  }
}
