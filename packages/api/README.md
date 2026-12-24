# @acl/api

Authenticated tenant-scoped HTTP API for the Arabic Comprehensive Lexicon.

## PostgreSQL exchange adapter

The API wires `createPostgresExchangeAdapter()` by default. It implements NDJSON import/export against the current tenant transaction and preserves full ACL-ENTRY v1.0 payloads while projecting supported fields into relational tables.

Pass `exchangeAdapter: null` to explicitly disable the adapter, or inject a compatible adapter for a host-specific persistence layer. Import never publishes entries or senses. Export is blocked unless all referenced sources have rights-reviewed, export-eligible rights and all referenced attestations are verified.

See [ACL-POSTGRESQL-EXCHANGE v1.0](../../docs/23-POSTGRESQL-EXCHANGE-v1.0.md) for mapping, dry-run, limitations and migration details.

## Identity

The server accepts either a cryptographic `verifyToken` function or OIDC configuration (`oidc.jwksUri`, issuer and audience). Production JWKS URLs must use HTTPS. JWT authentication does not replace tenant membership or RBAC authorization.
