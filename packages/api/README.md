# @acl/api

Authenticated Node.js HTTP API for the Arabic Comprehensive Lexicon. See [API specification](../../docs/18-API-v1.0.md) and [OpenAPI](../../docs/openapi-v1.yaml).

The host application must inject a cryptographic JWT verifier and a PostgreSQL Pool using a non-owner, non-BYPASSRLS runtime role. The package does not listen or deploy automatically.
