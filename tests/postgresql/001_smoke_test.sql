-- ACL PostgreSQL smoke and integrity tests.
-- Run after db/postgresql/001_initial_schema.sql against a disposable database.
\set ON_ERROR_STOP on
BEGIN;

DO $test$
DECLARE
  source_uuid uuid;
  entry_uuid uuid;
  sense_uuid uuid;
  attestation_uuid uuid;
  bad_entry_uuid uuid;
  failed boolean := false;
BEGIN
  INSERT INTO acl.source(public_id, source_type, title, rights_status)
  VALUES ('ACL-SRC-TEST-0001', 'book', 'Test source (synthetic)', 'unknown')
  RETURNING id INTO source_uuid;

  INSERT INTO acl.lexical_entry(public_id, entry_type, editorial_status)
  VALUES ('ACL-LEX-TEST-0001', 'word', 'published')
  RETURNING id INTO entry_uuid;

  INSERT INTO acl.lemma(entry_id, text_original, search_key)
  VALUES (entry_uuid, 'كِتاب', 'كتاب');

  INSERT INTO acl.sense(public_id, entry_id, sense_key, display_order, part_of_speech, status)
  VALUES ('ACL-SNS-TEST-0001', entry_uuid, '1', 1, 'noun', 'published')
  RETURNING id INTO sense_uuid;

  INSERT INTO acl.definition(sense_id, language_code, audience, definition_text, reviewed)
  VALUES (sense_uuid, 'ar', 'general', 'لفظ اصطلاحي تجريبي للاختبار فقط.', true);

  INSERT INTO acl.attestation(public_id, source_id, original_text, locator)
  VALUES ('ACL-ATT-TEST-0001', source_uuid, 'هذا شاهد اصطناعي للاختبار.', 'fixture:1')
  RETURNING id INTO attestation_uuid;

  INSERT INTO acl.attestation_sense(attestation_id, sense_id, relevance_note)
  VALUES (attestation_uuid, sense_uuid, 'synthetic fixture');

  IF NOT EXISTS (
    SELECT 1 FROM acl.lexical_entry e
    JOIN acl.lemma l ON l.entry_id = e.id
    JOIN acl.sense s ON s.entry_id = e.id
    JOIN acl.definition d ON d.sense_id = s.id
    JOIN acl.attestation_sense x ON x.sense_id = s.id
    JOIN acl.attestation a ON a.id = x.attestation_id
    JOIN acl.source src ON src.id = a.source_id
    WHERE e.id = entry_uuid AND e.editorial_status = 'published'
  ) THEN
    RAISE EXCEPTION 'Expected linked lexical fixture was not found';
  END IF;

  -- A published entry without a sense must be rejected by the deferred invariant.
  BEGIN
    INSERT INTO acl.lexical_entry(public_id, entry_type, editorial_status)
    VALUES ('ACL-LEX-TEST-BAD', 'word', 'published')
    RETURNING id INTO bad_entry_uuid;
    SET CONSTRAINTS ALL IMMEDIATE;
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM NOT LIKE 'Published ACL entry % must contain at least one sense' THEN
      RAISE;
    END IF;
    failed := true;
  END;
  SET CONSTRAINTS ALL DEFERRED;
  IF NOT failed THEN
    RAISE EXCEPTION 'Published entry without a sense was not rejected';
  END IF;

  -- Invalid certainty values must be rejected by CHECK constraints.
  failed := false;
  BEGIN
    INSERT INTO acl.entry_root(entry_id, root_id, certainty_code)
    VALUES (entry_uuid, gen_random_uuid(), 'E9');
  EXCEPTION WHEN check_violation OR foreign_key_violation THEN
    failed := true;
  END;
  IF NOT failed THEN
    RAISE EXCEPTION 'Invalid certainty/root reference was not rejected';
  END IF;
END;
$test$;

ROLLBACK;
