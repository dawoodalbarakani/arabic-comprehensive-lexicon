import { normalizeStrict } from "./normalize.mjs";

const FILTERS = {
  languageCode: (value, bind) => `e.language_code = ${bind(value)}`,
  entryType: (value, bind) => `e.entry_type = ${bind(value)}`,
  tagCodes: (value, bind) => `EXISTS (
    SELECT 1
    FROM acl.entry_tag et
    JOIN acl.tag t ON t.id = et.tag_id
    WHERE et.entry_id = e.id AND t.code = ANY(${bind(value)}::text[])
  )`,
};

function escapeLikePrefix(value) {
  return value.replace(/[\\%_]/gu, (character) => `\\${character}`) + "%";
}

/**
 * Compile a published-entry search into SQL plus positional values.
 * Only fixed SQL fragments are interpolated; all user input is bound.
 */
export function buildPostgresSearchQuery(query, options = {}) {
  if (typeof query !== "string" || query.trim() === "") {
    throw new TypeError("query must be a non-empty string");
  }

  const strictQuery = normalizeStrict(query);
  if (!strictQuery) throw new TypeError("query must contain searchable characters");

  const values = [];
  const bind = (value) => {
    values.push(value);
    return `$${values.length}`;
  };

  const originalParam = bind(query);
  const strictParam = bind(strictQuery);
  const prefixEnabled = options.prefix === true;
  const prefixParam = prefixEnabled ? bind(escapeLikePrefix(strictQuery)) : null;
  const tokenEnabled = options.token === true;
  const tokenParam = tokenEnabled ? bind(strictQuery) : null;

  const filters = [];
  for (const [key, value] of Object.entries(options.filters ?? {})) {
    if (value === undefined || value === null) continue;
    const compile = FILTERS[key];
    if (!compile) throw new TypeError(`Unsupported search filter: ${key}`);
    if (key === "tagCodes" && (!Array.isArray(value) || value.length === 0)) {
      throw new TypeError("tagCodes must be a non-empty array");
    }
    if (key !== "tagCodes" && (typeof value !== "string" || value.length === 0)) {
      throw new TypeError(`${key} must be a non-empty string`);
    }
    filters.push(compile(value, bind));
  }

  const matchConditions = [
    `(lemma.text_original = ${originalParam} OR lemma.search_key = ${strictParam}${prefixEnabled ? ` OR lemma.search_key LIKE ${prefixParam} ESCAPE E'\\\\'` : ""}${tokenEnabled ? ` OR position(' ' || ${tokenParam} || ' ' in ' ' || lemma.search_key || ' ') > 0` : ""})`,
  ];

  const formConditions = [
    `(form.form_text = ${originalParam} OR form.search_key = ${strictParam}${prefixEnabled ? ` OR form.search_key LIKE ${prefixParam} ESCAPE E'\\\\'` : ""}${tokenEnabled ? ` OR position(' ' || ${tokenParam} || ' ' in ' ' || form.search_key || ' ') > 0` : ""})`,
  ];

  const filterSql = filters.length ? ` AND ${filters.join(" AND ")}` : "";
  const limit = Number.isInteger(options.pageSize) && options.pageSize > 0
    ? Math.min(options.pageSize, 100) : 20;
  const page = Number.isInteger(options.page) && options.page > 0 ? options.page : 1;
  const limitParam = bind(limit);
  const offsetParam = bind((page - 1) * limit);

  const sql = `
WITH candidates AS (
  SELECT e.id, e.public_id, lemma.text_original AS matched_text,
         'lemma'::text AS matched_field,
         CASE WHEN lemma.text_original = ${originalParam} THEN 1000
              WHEN lemma.search_key = ${strictParam} THEN 900
              ELSE 700 END AS score
  FROM acl.lexical_entry e
  JOIN acl.lemma lemma ON lemma.entry_id = e.id
  WHERE e.editorial_status = 'published'${filterSql}
    AND ${matchConditions[0]}
  UNION ALL
  SELECT e.id, e.public_id, form.form_text AS matched_text,
         'form'::text AS matched_field,
         CASE WHEN form.form_text = ${originalParam} THEN 1000
              WHEN form.search_key = ${strictParam} THEN 900
              ELSE 700 END AS score
  FROM acl.lexical_entry e
  JOIN acl.lexical_form form ON form.entry_id = e.id
  WHERE e.editorial_status = 'published'${filterSql}
    AND ${formConditions[0]}
),
best AS (
  SELECT DISTINCT ON (id) id, public_id, matched_text, matched_field, score
  FROM candidates
  ORDER BY id, score DESC, matched_field ASC
),
page AS (
  SELECT * FROM best
  ORDER BY score DESC, public_id ASC
  LIMIT ${limitParam} OFFSET ${offsetParam}
),
totals AS (
  SELECT count(*)::bigint AS total_count FROM best
)
SELECT page.id, page.public_id, page.matched_text, page.matched_field,
       page.score, totals.total_count
FROM totals
LEFT JOIN page ON true
ORDER BY page.score DESC NULLS LAST, page.public_id ASC NULLS LAST`;

  return {
    text: sql,
    values,
    pagination: { page, pageSize: limit },
    applied: {
      normalizationProfile: "STRICT",
      prefix: prefixEnabled,
      token: tokenEnabled,
      status: "published",
      filters: options.filters ?? {},
    },
  };
}

/**
 * Execute against a pg-compatible client exposing query(text, values).
 */
export async function searchPostgres(client, query, options = {}) {
  if (!client || typeof client.query !== "function") {
    throw new TypeError("client must expose query(text, values)");
  }

  const compiled = buildPostgresSearchQuery(query, options);
  const result = await client.query(compiled.text, compiled.values);
  const total = result.rows.length ? Number(result.rows[0].total_count) : 0;

  return {
    query,
    results: result.rows
      .filter((row) => row.id !== null)
      .map(({ total_count, ...row }) => ({
        ...row,
        score: Number(row.score),
      })),
    pagination: {
      ...compiled.pagination,
      total,
      totalPages: Math.ceil(total / compiled.pagination.pageSize),
    },
    applied: compiled.applied,
  };
}
