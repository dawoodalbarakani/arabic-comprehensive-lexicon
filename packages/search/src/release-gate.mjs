const LICENSE_SCOPES = ["software", "schema", "documentation", "dataset", "attestations"];

function blocker(code, message) {
  return Object.freeze({ code, message });
}

function validApproval(value) {
  return value && typeof value.approvedBy === "string" && value.approvedBy.trim() !== "" &&
    typeof value.approvedAt === "string" && Number.isFinite(Date.parse(value.approvedAt)) &&
    typeof value.evidenceRef === "string" && value.evidenceRef.trim() !== "";
}

/**
 * Public release gate only. It never publishes, uploads or creates a GitHub Release.
 * License decisions are explicit inputs; this module does not choose a license.
 */
export function evaluatePublicReleaseReadiness(manifest) {
  const blockers = [];
  if (!manifest || typeof manifest !== "object") {
    return Object.freeze({ ready: false, blockers: Object.freeze([blocker("MANIFEST_REQUIRED", "release manifest is required")]) });
  }
  if (typeof manifest.releaseVersion !== "string" || !manifest.releaseVersion.trim()) {
    blockers.push(blocker("VERSION_REQUIRED", "releaseVersion is required"));
  }
  if (typeof manifest.corpusSnapshotSha256 !== "string" || !/^[0-9a-f]{64}$/u.test(manifest.corpusSnapshotSha256)) {
    blockers.push(blocker("SNAPSHOT_CHECKSUM_REQUIRED", "a valid corpus snapshot SHA-256 is required"));
  }
  for (const scope of LICENSE_SCOPES) {
    const license = manifest.licenses?.[scope];
    if (!license || typeof license.identifier !== "string" || !license.identifier.trim()) {
      blockers.push(blocker("LICENSE_UNDECIDED", `license decision missing for ${scope}`));
      continue;
    }
    if (!validApproval(license)) {
      blockers.push(blocker("LICENSE_APPROVAL_MISSING", `approved license evidence missing for ${scope}`));
    }
  }
  if (!Array.isArray(manifest.thirdPartyNotices) || manifest.thirdPartyNotices.length === 0) {
    blockers.push(blocker("THIRD_PARTY_NOTICES_REQUIRED", "third-party notices inventory is required"));
  }
  if (!manifest.qualityReport || manifest.qualityReport.gate !== "pass") {
    blockers.push(blocker("QUALITY_GATE_FAILED", "a passing corpus quality report is required"));
  }
  const rights = manifest.sourceRightsSummary;
  if (!rights || !Number.isInteger(rights.unknown) || !Number.isInteger(rights.restricted)) {
    blockers.push(blocker("SOURCE_RIGHTS_SUMMARY_REQUIRED", "source rights summary with unknown and restricted counts is required"));
  } else if (rights.unknown > 0 || rights.restricted > 0) {
    blockers.push(blocker("SOURCE_RIGHTS_UNRESOLVED", "unknown or restricted sources must be excluded or resolved"));
  }
  if (!manifest.qualityReportSha256 || !/^[0-9a-f]{64}$/u.test(manifest.qualityReportSha256)) {
    blockers.push(blocker("QUALITY_REPORT_REQUIRED", "quality report checksum is required"));
  }
  if (!validApproval(manifest.legalReview)) {
    blockers.push(blocker("LEGAL_REVIEW_REQUIRED", "documented legal review approval is required"));
  }
  if (!validApproval(manifest.editorialApproval)) {
    blockers.push(blocker("EDITORIAL_APPROVAL_REQUIRED", "editorial release approval is required"));
  }
  if (!manifest.qualityReportSha256 || !/^[0-9a-f]{64}$/u.test(manifest.qualityReportSha256)) {
    blockers.push(blocker("QUALITY_REPORT_REQUIRED", "quality report checksum is required"));
  }
  if (!manifest.rightsExclusionReportSha256 ||
      !/^[0-9a-f]{64}$/u.test(manifest.rightsExclusionReportSha256)) {
    blockers.push(blocker("RIGHTS_REPORT_REQUIRED", "rights exclusion report checksum is required"));
  }
  return Object.freeze({
    ready: blockers.length === 0,
    blockers: Object.freeze(blockers),
  });
}

export function assertPublicReleaseReady(manifest) {
  const result = evaluatePublicReleaseReadiness(manifest);
  if (!result.ready) {
    const error = new Error("public release is blocked by unresolved governance requirements");
    error.code = "ACL_PUBLIC_RELEASE_BLOCKED";
    error.blockers = result.blockers;
    throw error;
  }
  return true;
}
