-- ACL-SEARCH-POSTGRESQL v1.0 — additive search indexes.
-- Apply only after 001_initial_schema.sql on a disposable development database.
BEGIN;

CREATE INDEX IF NOT EXISTS lexical_entry_published_language_type_idx
  ON acl.lexical_entry(language_code, entry_type, id)
  WHERE editorial_status = 'published';

CREATE INDEX IF NOT EXISTS lemma_search_key_entry_idx
  ON acl.lemma(search_key, entry_id);

CREATE INDEX IF NOT EXISTS lexical_form_search_key_entry_idx
  ON acl.lexical_form(search_key, entry_id);

INSERT INTO acl.schema_migration(version, description)
VALUES ('002_search_indexes', 'Indexes for published Arabic lexical search')
ON CONFLICT (version) DO NOTHING;

COMMIT;
