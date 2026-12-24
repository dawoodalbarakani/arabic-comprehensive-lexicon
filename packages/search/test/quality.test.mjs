import test from "node:test";
import assert from "node:assert/strict";
import example from "../../../examples/noun-entry.json" with { type: "json" };
import { buildCorpusQualityReport, evaluateEntryQuality, evaluateSearchRanking } from "../src/quality.mjs";

test("accepts the canonical example and reports quality warnings separately",()=>{
 const result=evaluateEntryQuality(example);
 assert.equal(result.entryId,example.id);
 assert.equal(result.publishable,true);
 assert.equal(result.issues.some((item)=>item.severity==="error"),false);
});

test("blocks E1 etymology without documented sources",()=>{
 const entry=structuredClone(example);
 entry.etymologies[0].certainty="E1";
 entry.etymologies[0].sourceIds=[];
 const result=evaluateEntryQuality(entry);
 assert.equal(result.publishable,false);
 assert.ok(result.issues.some((item)=>item.code==="ACL_E1_WITHOUT_SOURCE"));
});

test("blocks attested examples without attestation references",()=>{
 const entry=structuredClone(example);
 entry.senses[0].examples[0].exampleType="attested";
 const result=evaluateEntryQuality(entry);
 assert.equal(result.publishable,false);
 assert.ok(result.issues.some((item)=>item.code==="ACL_ATTESTED_EXAMPLE_WITHOUT_ATTESTATION"));
});

test("requires published sense and published history for published entries",()=>{
 const entry=structuredClone(example);
 entry.editorial.status="published";
 entry.senses[0].status="draft";
 const result=evaluateEntryQuality(entry);
 assert.equal(result.publishable,false);
 assert.ok(result.issues.some((item)=>item.code==="ACL_PUBLISHED_WITHOUT_PUBLISHED_SENSE"));
 assert.ok(result.issues.some((item)=>item.code==="ACL_PUBLISHED_HISTORY_MISSING"));
});

test("builds corpus report with a blocking quality gate",()=>{
 const entry=structuredClone(example);
 entry.etymologies[0].certainty="E1";
 entry.etymologies[0].sourceIds=[];
 const report=buildCorpusQualityReport([example,entry]);
 assert.equal(report.totalEntries,2);
 assert.equal(report.gate,"fail");
 assert.equal(report.errorCount,1);
});

test("computes precision recall MRR and nDCG for ranked results",async()=>{
 const report=await evaluateSearchRanking([
  {query:"كتاب",relevantIds:["A","B"]},
  {query:"قلم",relevantIds:["C"]},
 ],async(query)=>({results:query==="كتاب"?[{public_id:"A"},{public_id:"X"},{public_id:"B"}]:[{public_id:"C"}]}),{k:3});
 assert.equal(report.queryCount,2);
 assert.equal(report.precisionAtK,(2/3+1/3)/2);
 assert.equal(report.recallAtK,0.75);
 assert.equal(report.meanReciprocalRank,1);
 assert.ok(report.ndcgAtK>0.9);
 assert.equal(report.hitRateAtK,1);
});
