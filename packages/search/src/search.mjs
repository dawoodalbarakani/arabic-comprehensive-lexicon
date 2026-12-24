import {
  normalizeExpanded,
  normalizeStrict,
} from "./normalize.mjs";

const BASE_SCORE = {
  EXACT_ORIGINAL: 1000,
  EXACT_STRICT: 900,
  PREFIX_STRICT: 700,
  TOKEN_STRICT: 600,
  EXPANDED: 400,
  FUZZY: 200,
};

function levenshteinWithin(left, right, maxDistance) {
  if (Math.abs(left.length - right.length) > maxDistance) return false;
  let previous = Array.from({ length: right.length + 1 }, (_, i) => i);

  for (let i = 1; i <= left.length; i += 1) {
    const current = [i];
    let rowMin = i;

    for (let j = 1; j <= right.length; j += 1) {
      const cost = left[i - 1] === right[j - 1] ? 0 : 1;
      const value = Math.min(
        current[j - 1] + 1,
        previous[j] + 1,
        previous[j - 1] + cost,
      );
      current[j] = value;
      rowMin = Math.min(rowMin, value);
    }

    if (rowMin > maxDistance) return false;
    previous = current;
  }

  return previous[right.length] <= maxDistance;
}

function passesFilters(document, filters = {}) {
  return Object.entries(filters).every(([key, expected]) => {
    if (expected === undefined || expected === null) return true;
    const actual = document.metadata?.[key];
    if (Array.isArray(expected)) return expected.includes(actual);
    return actual === expected;
  });
}

function searchableFields(document) {
  if (!Array.isArray(document.fields)) return [];
  return document.fields.filter(
    (field) => typeof field.text === "string" && typeof field.name === "string",
  );
}

function classifyMatch(query, field, options) {
  const original = field.text;
  const strictQuery = normalizeStrict(query);
  const strictText = normalizeStrict(original);

  if (query === original) {
    return { type: "EXACT_ORIGINAL", profile: "ORIGINAL", transform: null };
  }
  if (strictQuery === strictText) {
    return { type: "EXACT_STRICT", profile: "STRICT", transform: null };
  }
  if (options.prefix === true && strictText.startsWith(strictQuery)) {
    return { type: "PREFIX_STRICT", profile: "STRICT", transform: null };
  }

  if (options.token === true) {
    const tokens = strictText.split(" ").filter(Boolean);
    if (tokens.includes(strictQuery)) {
      return { type: "TOKEN_STRICT", profile: "STRICT", transform: null };
    }
  }

  if (options.expanded) {
    const queryKeys = [
      { value: strictQuery, transformation: null },
      ...normalizeExpanded(query, options.expanded),
    ];
    const textKeys = [
      { value: strictText, transformation: null },
      ...normalizeExpanded(original, options.expanded),
    ];
    for (const queryKey of queryKeys) {
      const match = textKeys.find(
        (textKey) =>
          textKey.value === queryKey.value &&
          (textKey.transformation !== null || queryKey.transformation !== null),
      );
      if (match) {
        return {
          type: "EXPANDED",
          profile: "EXPANDED",
          transform: queryKey.transformation ?? match.transformation,
        };
      }
    }
  }

  if (options.fuzzy === true) {
    const maxDistance = Number.isInteger(options.maxDistance)
      ? Math.max(0, Math.min(options.maxDistance, 2))
      : 1;
    if (
      strictQuery.length >= 3 &&
      levenshteinWithin(strictQuery, strictText, maxDistance)
    ) {
      return { type: "FUZZY", profile: "STRICT", transform: null };
    }
  }

  return null;
}

/**
 * Search documents with explicit field and match explanations.
 *
 * Document shape:
 * { id, fields: [{ name, text, weight? }], metadata?: { ... } }
 */
export function searchLexicon(documents, query, options = {}) {
  if (!Array.isArray(documents)) {
    throw new TypeError("documents must be an array");
  }
  if (typeof query !== "string" || query.trim() === "") {
    throw new TypeError("query must be a non-empty string");
  }

  const modes = {
    prefix: options.prefix === true,
    token: options.token === true,
    expanded: options.expanded ?? false,
    fuzzy: options.fuzzy === true,
    maxDistance: options.maxDistance,
  };

  const bestByDocument = new Map();

  for (const document of documents) {
    if (!document || typeof document.id !== "string") continue;
    if (!passesFilters(document, options.filters)) continue;

    for (const field of searchableFields(document)) {
      const match = classifyMatch(query, field, modes);
      if (!match) continue;

      const fieldWeight = Number.isFinite(field.weight) ? field.weight : 0;
      const transformPenalty =
        match.type === "EXPANDED"
          ? match.transform === "ta-marbuta-fold"
            ? 120
            : 60
          : 0;
      const score = BASE_SCORE[match.type] + fieldWeight - transformPenalty;
      const result = {
        id: document.id,
        metadata: document.metadata ?? {},
        matchedText: field.text,
        matchedField: field.name,
        matchType: match.type,
        normalizationProfile: match.profile,
        transformation: match.transform,
        score,
        scoreExplanation: {
          base: BASE_SCORE[match.type],
          fieldWeight,
          transformationPenalty: transformPenalty,
        },
      };

      const current = bestByDocument.get(document.id);
      if (
        !current ||
        result.score > current.score ||
        (result.score === current.score &&
          result.matchedField.localeCompare(current.matchedField) < 0)
      ) {
        bestByDocument.set(document.id, result);
      }
    }
  }

  const results = [...bestByDocument.values()].sort(
    (a, b) => b.score - a.score || a.id.localeCompare(b.id),
  );

  const page = Number.isInteger(options.page) && options.page > 0 ? options.page : 1;
  const pageSize =
    Number.isInteger(options.pageSize) && options.pageSize > 0
      ? Math.min(options.pageSize, 100)
      : 20;
  const start = (page - 1) * pageSize;

  return {
    query,
    results: results.slice(start, start + pageSize),
    pagination: {
      page,
      pageSize,
      total: results.length,
      totalPages: Math.ceil(results.length / pageSize),
    },
    applied: {
      normalizationProfile: "STRICT",
      prefix: modes.prefix,
      token: modes.token,
      expanded: modes.expanded,
      fuzzy: modes.fuzzy,
      filters: options.filters ?? {},
    },
  };
}
