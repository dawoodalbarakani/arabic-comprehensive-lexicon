import test from "node:test";
import assert from "node:assert/strict";
import { assertPublicReleaseReady, evaluatePublicReleaseReadiness } from "../src/release-gate.mjs";

function approval(){return {approvedBy:"editorial-board",approvedAt:"2026-12-24T00:00:00Z",evidenceRef:"ACL-DECISION-001"};}
function readyManifest(){
 const license=()=>({identifier:"LicenseRef-Test-Approved",...approval()});
 return {
  releaseVersion:"1.0.0",
  corpusSnapshotSha256:"a".repeat(64),
  licenses:{software:license(),schema:license(),documentation:license(),dataset:license(),attestations:license()},
  thirdPartyNotices:["NOTICE-001"],
  qualityReport:{gate:"pass"},
  sourceRightsSummary:{unknown:0,restricted:0},
  legalReview:approval(),
  editorialApproval:approval(),
  rightsExclusionReportSha256:"b".repeat(64),\n  qualityReportSha256:"c".repeat(64),
 };
}

test("blocks release when no manifest or licensing decisions exist",()=>{
 const result=evaluatePublicReleaseReadiness(null);
 assert.equal(result.ready,false);
 assert.ok(result.blockers.some((item)=>item.code==="MANIFEST_REQUIRED"));
 const empty=evaluatePublicReleaseReadiness({});
 assert.ok(empty.blockers.filter((item)=>item.code==="LICENSE_UNDECIDED").length===5);
});

test("requires separate approved license decisions for all scopes",()=>{
 const manifest=readyManifest();
 delete manifest.licenses.dataset;
 const result=evaluatePublicReleaseReadiness(manifest);
 assert.ok(result.blockers.some((item)=>item.code==="LICENSE_UNDECIDED"));
});

test("requires a source-rights summary and blocks unresolved rights",()=>{\n const missing=readyManifest();delete missing.sourceRightsSummary;\n assert.ok(evaluatePublicReleaseReadiness(missing).blockers.some((item)=>item.code==="SOURCE_RIGHTS_SUMMARY_REQUIRED"));
 const manifest=readyManifest();
 manifest.sourceRightsSummary.unknown=2;
 const result=evaluatePublicReleaseReadiness(manifest);
 assert.ok(result.blockers.some((item)=>item.code==="SOURCE_RIGHTS_UNRESOLVED"));
});

test("requires quality, legal and editorial approvals plus notices",()=>{
 const manifest=readyManifest();
 manifest.qualityReport.gate="fail";
 manifest.legalReview=null;
 manifest.editorialApproval=null;
 manifest.thirdPartyNotices=[];
 const result=evaluatePublicReleaseReadiness(manifest);
 assert.ok(result.blockers.some((item)=>item.code==="QUALITY_GATE_FAILED"));
 assert.ok(result.blockers.some((item)=>item.code==="LEGAL_REVIEW_REQUIRED"));
 assert.ok(result.blockers.some((item)=>item.code==="EDITORIAL_APPROVAL_REQUIRED"));
 assert.ok(result.blockers.some((item)=>item.code==="THIRD_PARTY_NOTICES_REQUIRED"));
});

test("accepts a complete manifest but never performs publication",()=>{
 const manifest=readyManifest();
 assert.equal(evaluatePublicReleaseReadiness(manifest).ready,true);
 assert.equal(assertPublicReleaseReady(manifest),true);
});
