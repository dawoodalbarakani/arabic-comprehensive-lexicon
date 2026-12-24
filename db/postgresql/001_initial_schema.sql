-- ACL-DATA v1.0 draft — PostgreSQL initial schema
-- Review-only migration. Apply only to an empty disposable development database.
-- Requires PostgreSQL 13+ for gen_random_uuid().
BEGIN;
CREATE SCHEMA acl;
CREATE TABLE acl.schema_migration (version text PRIMARY KEY, description text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE acl.lexical_entry (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), public_id text NOT NULL UNIQUE,
 entry_type text NOT NULL CHECK (entry_type IN ('word','multiword_expression','idiom','abbreviation','symbol')),
 language_code text NOT NULL DEFAULT 'ar', script_code text NOT NULL DEFAULT 'Arab',
 editorial_status text NOT NULL CHECK (editorial_status IN ('discovered','candidate','under_research','draft','under_review','under_arbitration','approved','published','revised','deprecated','rejected')),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 created_by text, updated_by text, version_no integer NOT NULL DEFAULT 1 CHECK (version_no > 0),
 extensions jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(extensions) = 'object')
);
CREATE TABLE acl.lemma (
 entry_id uuid PRIMARY KEY REFERENCES acl.lexical_entry(id) ON DELETE RESTRICT,
 text_original text NOT NULL CHECK (length(text_original) > 0), search_key text NOT NULL CHECK (length(search_key) > 0),
 display_diacritics boolean, transliteration text, language_code text NOT NULL DEFAULT 'ar', script_code text NOT NULL DEFAULT 'Arab'
);
CREATE INDEX lemma_search_key_idx ON acl.lemma(search_key);
CREATE INDEX lemma_text_original_idx ON acl.lemma(text_original);
CREATE TABLE acl.lexical_form (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), public_id text NOT NULL UNIQUE,
 entry_id uuid NOT NULL REFERENCES acl.lexical_entry(id) ON DELETE RESTRICT,
 form_text text NOT NULL CHECK (length(form_text) > 0), search_key text NOT NULL CHECK (length(search_key) > 0),
 form_type text NOT NULL CHECK (form_type IN ('inflected','derived','orthographic_variant','dialectal_variant','alternate_lemma','other')),
 features jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(features) = 'object'),
 register_code text, region_code text, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX lexical_form_entry_idx ON acl.lexical_form(entry_id);
CREATE INDEX lexical_form_search_idx ON acl.lexical_form(search_key);
CREATE TABLE acl.root (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), root_text text NOT NULL, search_key text NOT NULL,
 language_code text NOT NULL DEFAULT 'ar',
 root_type text NOT NULL DEFAULT 'consonantal' CHECK (root_type IN ('consonantal','quadriliteral','extended','other')),
 UNIQUE(language_code, search_key)
);
CREATE TABLE acl.entry_root (
 entry_id uuid NOT NULL REFERENCES acl.lexical_entry(id) ON DELETE RESTRICT,
 root_id uuid NOT NULL REFERENCES acl.root(id) ON DELETE RESTRICT,
 relation_type text NOT NULL DEFAULT 'root_of', confidence numeric(4,3) CHECK (confidence BETWEEN 0 AND 1),
 certainty_code text CHECK (certainty_code IN ('E1','E2','E3','E4','E5')), editorial_note text,
 PRIMARY KEY(entry_id, root_id, relation_type)
);
CREATE TABLE acl.sense (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), public_id text NOT NULL UNIQUE,
 entry_id uuid NOT NULL REFERENCES acl.lexical_entry(id) ON DELETE RESTRICT,
 sense_key text, display_order integer NOT NULL DEFAULT 1 CHECK (display_order > 0),
 part_of_speech text, status text NOT NULL CHECK (status IN ('draft','under_review','approved','published','deprecated')),
 created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(entry_id, sense_key)
);
CREATE INDEX sense_entry_order_idx ON acl.sense(entry_id, display_order);
CREATE TABLE acl.definition (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), sense_id uuid NOT NULL REFERENCES acl.sense(id) ON DELETE RESTRICT,
 language_code text NOT NULL, audience text NOT NULL DEFAULT 'general' CHECK (audience IN ('general','academic','child','specialist')),
 definition_text text NOT NULL CHECK (length(definition_text) > 0), usage_note text,
 is_preferred boolean NOT NULL DEFAULT false, reviewed boolean NOT NULL DEFAULT false,
 UNIQUE(sense_id, language_code, audience, definition_text)
);
CREATE INDEX definition_sense_language_idx ON acl.definition(sense_id, language_code);
CREATE TABLE acl.morphology_analysis (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), entry_id uuid NOT NULL REFERENCES acl.lexical_entry(id) ON DELETE RESTRICT,
 analysis_type text NOT NULL CHECK (analysis_type IN ('root_pattern','inflection','derivation','segmentation','other')),
 root_id uuid REFERENCES acl.root(id) ON DELETE RESTRICT, pattern_text text,
 features jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(features) = 'object'),
 clitics jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(clitics) = 'array'),
 confidence numeric(4,3) CHECK (confidence BETWEEN 0 AND 1), source_note text
);
CREATE INDEX morphology_entry_idx ON acl.morphology_analysis(entry_id);
CREATE TABLE acl.pronunciation (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), entry_id uuid REFERENCES acl.lexical_entry(id) ON DELETE RESTRICT,
 form_id uuid REFERENCES acl.lexical_form(id) ON DELETE RESTRICT,
 system text NOT NULL CHECK (system IN ('IPA','phonetic_arabic','transliteration','audio_reference')),
 value text NOT NULL CHECK (length(value) > 0), variety_code text, region_code text,
 confidence numeric(4,3) CHECK (confidence BETWEEN 0 AND 1),
 CHECK ((entry_id IS NOT NULL)::integer + (form_id IS NOT NULL)::integer = 1)
);
CREATE TABLE acl.etymology_hypothesis (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), entry_id uuid NOT NULL REFERENCES acl.lexical_entry(id) ON DELETE RESTRICT,
 classification text NOT NULL CHECK (classification IN ('inherited_arabic','arabic_derivation','arabized','loanword','coined','modern_formation','unknown','disputed')),
 explanation text, source_language text, source_form text,
 certainty_code text NOT NULL CHECK (certainty_code IN ('E1','E2','E3','E4','E5')), is_preferred boolean NOT NULL DEFAULT false
);
CREATE INDEX etymology_entry_idx ON acl.etymology_hypothesis(entry_id);
CREATE TABLE acl.lexical_relation (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 relation_type text NOT NULL CHECK (relation_type IN ('synonym','near_synonym','antonym','hypernym','hyponym','meronym','holonym','derived_from','derives','inflection_of','variant_of','loan_relation','see_also','collocation')),
 source_entry_id uuid REFERENCES acl.lexical_entry(id) ON DELETE RESTRICT,
 source_sense_id uuid REFERENCES acl.sense(id) ON DELETE RESTRICT,
 target_entry_id uuid REFERENCES acl.lexical_entry(id) ON DELETE RESTRICT,
 target_sense_id uuid REFERENCES acl.sense(id) ON DELETE RESTRICT,
 direction text NOT NULL DEFAULT 'outgoing' CHECK (direction IN ('outgoing','incoming','symmetric')),
 confidence numeric(4,3) CHECK (confidence BETWEEN 0 AND 1), note text,
 CHECK ((source_entry_id IS NOT NULL)::integer + (source_sense_id IS NOT NULL)::integer = 1),
 CHECK ((target_entry_id IS NOT NULL)::integer + (target_sense_id IS NOT NULL)::integer = 1),
 CHECK (source_entry_id IS DISTINCT FROM target_entry_id OR source_sense_id IS DISTINCT FROM target_sense_id)
);
CREATE INDEX lexical_relation_source_entry_idx ON acl.lexical_relation(source_entry_id);
CREATE INDEX lexical_relation_target_entry_idx ON acl.lexical_relation(target_entry_id);
CREATE INDEX lexical_relation_source_sense_idx ON acl.lexical_relation(source_sense_id);
CREATE INDEX lexical_relation_target_sense_idx ON acl.lexical_relation(target_sense_id);
CREATE TABLE acl.source (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), public_id text NOT NULL UNIQUE,
 source_type text NOT NULL CHECK (source_type IN ('book','journal','corpus','website','manuscript','recording','archive','other')),
 title text NOT NULL, creator text, publisher text, publication_year integer, edition text,
 identifier_type text, identifier_value text, url text, access_date date,
 rights_status text NOT NULL DEFAULT 'unknown' CHECK (rights_status IN ('public_domain','open_license','permission_granted','restricted','unknown')),
 license_name text, rights_note text, metadata jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(metadata) = 'object')
);
CREATE INDEX source_title_idx ON acl.source(title);
CREATE INDEX source_identifier_idx ON acl.source(identifier_type, identifier_value);
CREATE TABLE acl.attestation (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), public_id text NOT NULL UNIQUE,
 source_id uuid NOT NULL REFERENCES acl.source(id) ON DELETE RESTRICT,
 original_text text NOT NULL CHECK (length(original_text) > 0), normalized_search_text text,
 locator text, quotation_context text,
 attestation_type text NOT NULL DEFAULT 'textual' CHECK (attestation_type IN ('textual','spoken','lexicographic','corpus','editorial_example')),
 date_from integer, date_to integer, date_note text, rights_note text,
 CHECK (date_from IS NULL OR date_to IS NULL OR date_from <= date_to)
);
CREATE INDEX attestation_source_locator_idx ON acl.attestation(source_id, locator);
CREATE TABLE acl.attestation_sense (
 attestation_id uuid NOT NULL REFERENCES acl.attestation(id) ON DELETE RESTRICT,
 sense_id uuid NOT NULL REFERENCES acl.sense(id) ON DELETE RESTRICT, relevance_note text,
 PRIMARY KEY(attestation_id, sense_id)
);
CREATE TABLE acl.etymology_source (
 hypothesis_id uuid NOT NULL REFERENCES acl.etymology_hypothesis(id) ON DELETE RESTRICT,
 source_id uuid NOT NULL REFERENCES acl.source(id) ON DELETE RESTRICT, PRIMARY KEY(hypothesis_id, source_id)
);
CREATE TABLE acl.entry_root_source (
 entry_id uuid NOT NULL, root_id uuid NOT NULL, relation_type text NOT NULL,
 source_id uuid NOT NULL REFERENCES acl.source(id) ON DELETE RESTRICT,
 PRIMARY KEY(entry_id, root_id, relation_type, source_id),
 FOREIGN KEY(entry_id, root_id, relation_type) REFERENCES acl.entry_root(entry_id, root_id, relation_type) ON DELETE RESTRICT
);
CREATE TABLE acl.tag (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 vocabulary text NOT NULL CHECK (vocabulary IN ('domain','register','period','region','variety','usage','grammar')),
 code text NOT NULL, label_ar text NOT NULL, label_en text,
 parent_id uuid REFERENCES acl.tag(id) ON DELETE RESTRICT, UNIQUE(vocabulary, code)
);
CREATE TABLE acl.entry_tag (
 entry_id uuid NOT NULL REFERENCES acl.lexical_entry(id) ON DELETE RESTRICT,
 tag_id uuid NOT NULL REFERENCES acl.tag(id) ON DELETE RESTRICT, PRIMARY KEY(entry_id, tag_id)
);
CREATE TABLE acl.sense_tag (
 sense_id uuid NOT NULL REFERENCES acl.sense(id) ON DELETE RESTRICT,
 tag_id uuid NOT NULL REFERENCES acl.tag(id) ON DELETE RESTRICT, PRIMARY KEY(sense_id, tag_id)
);
CREATE TABLE acl.editorial_event (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), entry_id uuid NOT NULL REFERENCES acl.lexical_entry(id) ON DELETE RESTRICT,
 event_type text NOT NULL CHECK (event_type IN ('created','status_changed','reviewed','approved','published','revised','deprecated','rejected','note_added')),
 from_status text, to_status text, actor_id text, event_at timestamptz NOT NULL DEFAULT now(),
 note text, payload jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(payload) = 'object')
);
CREATE INDEX editorial_event_entry_time_idx ON acl.editorial_event(entry_id, event_at DESC);
CREATE TABLE acl.entry_source (
 entry_id uuid NOT NULL REFERENCES acl.lexical_entry(id) ON DELETE RESTRICT,
 source_id uuid NOT NULL REFERENCES acl.source(id) ON DELETE RESTRICT,
 contribution_type text NOT NULL CHECK (contribution_type IN ('lemma_attestation','morphology','etymology','definition','general_reference','other')),
 note text, PRIMARY KEY(entry_id, source_id, contribution_type)
);


-- Deferred invariant: a published entry must have at least one sense.
CREATE FUNCTION acl.assert_published_entry_has_sense() RETURNS trigger
LANGUAGE plpgsql AS $acl$
DECLARE
  affected_entry_ids uuid[];
  affected_entry_id uuid;
  current_status text;
BEGIN
  IF TG_TABLE_NAME = 'lexical_entry' THEN
    affected_entry_ids := ARRAY[NEW.id];
  ELSIF TG_OP = 'DELETE' THEN
    affected_entry_ids := ARRAY[OLD.entry_id];
  ELSIF TG_OP = 'UPDATE' THEN
    affected_entry_ids := ARRAY[OLD.entry_id, NEW.entry_id];
  ELSE
    affected_entry_ids := ARRAY[NEW.entry_id];
  END IF;

  FOREACH affected_entry_id IN ARRAY affected_entry_ids LOOP
    SELECT editorial_status INTO current_status
    FROM acl.lexical_entry WHERE id = affected_entry_id;

    IF current_status = 'published'
       AND NOT EXISTS (SELECT 1 FROM acl.sense WHERE entry_id = affected_entry_id) THEN
      RAISE EXCEPTION 'Published ACL entry % must contain at least one sense', affected_entry_id;
    END IF;
  END LOOP;
  RETURN NULL;
END;
$acl$;

CREATE CONSTRAINT TRIGGER lexical_entry_published_sense_ck
AFTER INSERT OR UPDATE OF editorial_status ON acl.lexical_entry
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW EXECUTE FUNCTION acl.assert_published_entry_has_sense();

CREATE CONSTRAINT TRIGGER sense_published_entry_ck
AFTER INSERT OR UPDATE OR DELETE ON acl.sense
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW EXECUTE FUNCTION acl.assert_published_entry_has_sense();

-- Search keys are derived by the application under the approved Arabic policy.
-- The source text is always retained unchanged.
INSERT INTO acl.schema_migration(version, description)
VALUES ('001_initial_schema', 'Initial ACL relational schema (draft)');
COMMIT;
