import { validateAclEntryV1 } from "./exchange.mjs";

function issue(code, severity, path, message) {
  return Object.freeze({ code, severity, path, message });
}

export function evaluateEntryQuality(entry) {
  const issues = [];
  try {
    validateAclEntryV1(entry);
  } catch (error) {
    issues.push(issue("ACL_ENTRY_SCHEMA_INVALID", "error", error.lineNumber ?? "$", error.message));
    return Object.freeze({ entryId: entry?.id ?? null, publishable: false, issues });
  }

  if (entry.editorial.status === "published") {
    if (!entry.senses.some((sense) => sense.status === "published")) {
      issues.push(issue("ACL_PUBLISHED_WITHOUT_PUBLISHED_SENSE", "error", "senses", "published entries require at least one published sense"));
    }
    if (!entry.editorial.history.some((event) => event.status === "published")) {
      issues.push(issue("ACL_PUBLISHED_HISTORY_MISSING", "error", "editorial.history", "published status must appear in editorial history"));
    }
  }

  if (entry.editorial.status === "approved" && !entry.editorial.approvedBy) {
    issues.push(issue("ACL_APPROVAL_ACTOR_MISSING", "warning", "editorial.approvedBy", "approved entries should identify the approving editor"));
  }

  for (const [index, etymology] of (entry.etymologies ?? []).entries()) {
    if (etymology.certainty === "E1" && (!etymology.sourceIds || etymology.sourceIds.length === 0)) {
      issues.push(issue("ACL_E1_WITHOUT_SOURCE", "error", `etymologies[${index}].sourceIds`, "E1 etymology requires at least one documented source"));
    } else if (["E2", "E3", "E4"].includes(etymology.certainty) && (!etymology.sourceIds || etymology.sourceIds.length === 0)) {
      issues.push(issue("ACL_ETYM_SOURCE_RECOMMENDED", "warning", `etymologies[${index}].sourceIds`, "etymology hypothesis should cite supporting or competing sources"));
    }
  }

  for (const [senseIndex, sense] of entry.senses.entries()) {
    for (const [exampleIndex, example] of (sense.examples ?? []).entries()) {
      if (example.exampleType === "attested" && !example.attestationId) {
        issues.push(issue("ACL_ATTESTED_EXAMPLE_WITHOUT_ATTESTATION", "error",
          `senses[${senseIndex}].examples[${exampleIndex}].attestationId`,
          "attested examples must reference an attestation record"));
      }
    }
    if (!sense.definition.ar) {
      issues.push(issue("ACL_SENSE_WITHOUT_ARABIC_DEFINITION", "warning",
        `senses[${senseIndex}].definition.ar`, "Arabic definition is recommended for the Arabic-first lexicon"));
    }
  }

  for (const [index, form] of (entry.forms ?? []).entries()) {
    if (form.formType === "dialectal_variant" && (!form.region || form.region.length === 0)) {
      issues.push(issue("ACL_DIALECT_FORM_WITHOUT_REGION", "warning",
        `forms[${index}].region`, "dialectal forms should identify a region or geographic scope"));
    }
  }

  const declaredSources = new Set(entry.metadata.sourceIds ?? []);
  const referencedSources = new Set([
    ...(entry.metadata.sourceIds ?? []),
    ...(entry.forms ?? []).flatMap((item) => item.sourceIds ?? []),
    ...(entry.morphology ?? []).flatMap((item) => item.sourceIds ?? []),
    ...(entry.etymologies ?? []).flatMap((item) => item.sourceIds ?? []),
    ...(entry.relations ?? []).flatMap((item) => item.sourceIds ?? []),
  ]);
  for (const sourceId of referencedSources) {
    if (!declaredSources.has(sourceId)) {
      issues.push(issue("ACL_SOURCE_NOT_IN_METADATA", "warning", "metadata.sourceIds", `source ${sourceId} is referenced but not declared in metadata.sourceIds`));
    }
  }

  return Object.freeze({
    entryId: entry.id,
    publishable: !issues.some((item) => item.severity === "error"),
    issues: Object.freeze(issues),
  });
}

export function buildCorpusQualityReport(entries) {
  const byStatus = {};
  const allIssues = [];
  let publishable = 0;
  for (const entry of entries) {
    const status = entry?.editorial?.status ?? "invalid";
    byStatus[status] = (byStatus[status] ?? 0) + 1;
    const result = evaluateEntryQuality(entry);
    if (result.publishable) publishable += 1;
    allIssues.push(...result.issues.map((item) => ({ entryId: result.entryId, ...item })));
  }
  const errors = allIssues.filter((item) => item.severity === "error").length;
  const warnings = allIssues.filter((item) => item.severity === "warning").length;
  return Object.freeze({
    totalEntries: entries.length,
    publishableEntries: publishable,
    errorCount: errors,
    warningCount: warnings,
    byStatus: Object.freeze(byStatus),
    issues: Object.freeze(allIssues),
    gate: errors === 0 ? "pass" : "fail",
  });
}

function dcg(relevances) {
  return relevances.reduce((sum, relevance, index) =>
    sum + (relevance ? 1 / Math.log2(index + 2) : 0), 0);
}

/** Evaluate ranked search results against a human-curated binary relevance set. */
export async function evaluateSearchRanking(cases, search, { k = 10 } = {}) {
  if (!Array.isArray(cases) || cases.length === 0) throw new TypeError("non-empty evaluation cases are required");
  if (typeof search !== "function") throw new TypeError("search callback is required");
  if (!Number.isInteger(k) || k < 1 || k > 100) throw new TypeError("k must be an integer from 1 to 100");

  const metrics = [];
  for (const item of cases) {
    if (typeof item.query !== "string" || !Array.isArray(item.relevantIds) || item.relevantIds.length === 0) {
      throw new TypeError("each case requires query and non-empty relevantIds");
    }
    const response = await search(item.query);
    const results = Array.isArray(response) ? response : response.results;
    if (!Array.isArray(results)) throw new TypeError("search callback must return results array");
    const relevant = new Set(item.relevantIds);
    const ranked = results.slice(0, k).map((row) => relevant.has(row.public_id) ? 1 : 0);
    const hits = ranked.reduce((sum, value) => sum + value, 0);
    const first = ranked.indexOf(1);
    const idealCount = Math.min(k, relevant.size);
    const ideal = Array.from({ length: idealCount }, () => 1);
    metrics.push({
      query: item.query,
      precisionAtK: hits / k,
      recallAtK: hits / relevant.size,
      reciprocalRank: first < 0 ? 0 : 1 / (first + 1),
      ndcgAtK: idealCount ? dcg(ranked) / dcg(ideal) : 0,
      hit: hits > 0,
    });
  }

  const average = (key) => metrics.reduce((sum, item) => sum + item[key], 0) / metrics.length;
  return Object.freeze({
    queryCount: metrics.length,
    k,
    precisionAtK: average("precisionAtK"),
    recallAtK: average("recallAtK"),
    meanReciprocalRank: average("reciprocalRank"),
    ndcgAtK: average("ndcgAtK"),
    hitRateAtK: average("hit"),
    perQuery: Object.freeze(metrics.map(Object.freeze)),
  });
}
