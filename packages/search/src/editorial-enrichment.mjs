import { normalizeStrict } from "./normalize.mjs";

const ROOT_TYPES = new Set(["consonantal","quadriliteral","extended","other"]);
const ROOT_RELATIONS = new Set(["root_of","derived_from","related_to","uncertain"]);
const ANALYSIS_TYPES = new Set(["root_pattern","inflection","derivation","segmentation","other"]);
const PRONUNCIATION_SYSTEMS = new Set(["IPA","phonetic_arabic","transliteration","audio_reference"]);
const ETYMOLOGY_TYPES = new Set(["inherited_arabic","arabic_derivation","arabized","loanword","coined","modern_formation","unknown","disputed"]);
const CERTAINTY = new Set(["E1","E2","E3","E4","E5"]);
const RELATIONS = new Set(["synonym","near_synonym","antonym","hypernym","hyponym","meronym","holonym","derived_from","derives","inflection_of","variant_of","loan_relation","see_also","collocation"]);
const DIRECTIONS = new Set(["outgoing","incoming","symmetric"]);
const TAG_VOCABULARIES = new Set(["domain","register","period","region","variety","usage","grammar"]);
const MAX_ITEMS = 100;

function invalid(message) { const error=new Error(message);error.code="ACL_INVALID_EDITORIAL_PATCH";error.statusCode=400;throw error; }
function object(value,name) { if(!value||typeof value!=="object"||Array.isArray(value)) invalid(name+" must be an object");return value; }
function text(value,name,max=2000) { if(typeof value!=="string"||!value.trim()||value.length>max) invalid(name+" must be a non-empty string of at most "+max+" characters");return value.trim(); }
function list(value,name,validator) {
 if(!Array.isArray(value)||value.length>MAX_ITEMS) invalid(name+" must be an array of at most 100 items");
 for(let i=0;i<value.length;i++) validator(value[i],name+"["+i+"]");
}
function confidence(value,name) { if(value!==undefined&&(typeof value!=="number"||!Number.isFinite(value)||value<0||value>1)) invalid(name+" must be between 0 and 1"); }
function validateEnrichment(patch) {
 if(Object.hasOwn(patch,"roots")) list(patch.roots,"roots",(v,n)=>{
  object(v,n);if(Object.keys(v).some(k=>!["text","rootType","relationType","languageCode","confidence","certainty","editorialNote","sourceIds"].includes(k)))invalid(n+" contains unsupported fields");if(!ROOT_TYPES.has(v.rootType??"consonantal"))invalid(n+".rootType is invalid");
  if(v.relationType!==undefined&&!ROOT_RELATIONS.has(v.relationType))invalid(n+".relationType is invalid");
  text(v.text,n+".text",256);if(v.languageCode!==undefined)text(v.languageCode,n+".languageCode",16);
  confidence(v.confidence,n+".confidence");if(v.certainty!==undefined&&!CERTAINTY.has(v.certainty))invalid(n+".certainty is invalid");
  if(v.editorialNote!==undefined)text(v.editorialNote,n+".editorialNote",2000);
  if(v.sourceIds!==undefined){if(!Array.isArray(v.sourceIds)||v.sourceIds.length>100)invalid(n+".sourceIds must be an array");for(const id of v.sourceIds)text(id,n+".sourceIds[]",160);}
 });
 if(Object.hasOwn(patch,"morphology")) list(patch.morphology,"morphology",(v,n)=>{
  object(v,n);if(Object.keys(v).some(k=>!["analysisType","root","pattern","features","clitics","confidence","sourceIds"].includes(k)))invalid(n+" contains unsupported fields");if(!ANALYSIS_TYPES.has(v.analysisType))invalid(n+".analysisType is invalid");
  if(v.root!==undefined)text(v.root,n+".root",256);if(v.pattern!==undefined)text(v.pattern,n+".pattern",256);
  if(v.features!==undefined)object(v.features,n+".features");
  if(v.clitics!==undefined&&(!Array.isArray(v.clitics)||v.clitics.some(x=>typeof x!=="string")))invalid(n+".clitics must be an array of strings");
  if(v.sourceIds!==undefined){if(!Array.isArray(v.sourceIds)||v.sourceIds.length>100)invalid(n+".sourceIds must be an array");for(const id of v.sourceIds)text(id,n+".sourceIds[]",160);}
  if(v.features!==undefined&&Object.values(v.features).some(x=>x!==null&&!["string","number","boolean"].includes(typeof x)))invalid(n+".features values must be scalar");
  confidence(v.confidence,n+".confidence");
 });
 if(Object.hasOwn(patch,"pronunciations")) list(patch.pronunciations,"pronunciations",(v,n)=>{
  object(v,n);if(Object.keys(v).some(k=>!["system","value","variety","region","formId","confidence","sourceIds"].includes(k)))invalid(n+" contains unsupported fields");if(!PRONUNCIATION_SYSTEMS.has(v.system))invalid(n+".system is invalid");
  text(v.value,n+".value",1000);for(const k of ["variety","region"])if(v[k]!==undefined)text(v[k],n+"."+k,128);
  if(v.formId!==undefined)text(v.formId,n+".formId",128);confidence(v.confidence,n+".confidence");
  if(v.sourceIds!==undefined){if(!Array.isArray(v.sourceIds)||v.sourceIds.length>100)invalid(n+".sourceIds must be an array");for(const id of v.sourceIds)text(id,n+".sourceIds[]",160);}
 });
 if(Object.hasOwn(patch,"etymologies")) list(patch.etymologies,"etymologies",(v,n)=>{
  object(v,n);if(Object.keys(v).some(k=>!["classification","certainty","explanation","sourceLanguage","sourceForm","sourceIds","competingHypotheses"].includes(k)))invalid(n+" contains unsupported fields");if(!ETYMOLOGY_TYPES.has(v.classification))invalid(n+".classification is invalid");
  if(!CERTAINTY.has(v.certainty))invalid(n+".certainty is invalid");
  for(const k of ["explanation","sourceLanguage","sourceForm"])if(v[k]!==undefined&&v[k]!==null)text(v[k],n+"."+k,4000);
  if(v.sourceIds!==undefined){if(!Array.isArray(v.sourceIds)||v.sourceIds.length>100)invalid(n+".sourceIds must be an array");for(const id of v.sourceIds)text(id,n+".sourceIds[]",160);}
  if(v.competingHypotheses!==undefined&&(!Array.isArray(v.competingHypotheses)||v.competingHypotheses.some(x=>typeof x!=="string")))invalid(n+".competingHypotheses must be an array of strings");
 });
 if(Object.hasOwn(patch,"relations")) list(patch.relations,"relations",(v,n)=>{
  object(v,n);if(Object.keys(v).some(k=>!["type","targetType","targetId","direction","note","sourceIds","confidence"].includes(k)))invalid(n+" contains unsupported fields");
  if(!["entry","sense"].includes(v.targetType))invalid(n+".targetType is invalid");
  if(!RELATIONS.has(v.type))invalid(n+".type is invalid");
  text(v.targetId,n+".targetId",128);
  if(v.direction!==undefined&&!DIRECTIONS.has(v.direction))invalid(n+".direction is invalid");
  confidence(v.confidence,n+".confidence");if(v.note!==undefined)text(v.note,n+".note",2000);
  if(v.sourceIds!==undefined){if(!Array.isArray(v.sourceIds)||v.sourceIds.length>100)invalid(n+".sourceIds must be an array");for(const id of v.sourceIds)text(id,n+".sourceIds[]",160);}
 });
 if(Object.hasOwn(patch,"tags")) list(patch.tags,"tags",(v,n)=>{
  object(v,n);if(!TAG_VOCABULARIES.has(v.vocabulary))invalid(n+".vocabulary is invalid");text(v.code,n+".code",128);
 });
 if(Object.hasOwn(patch,"senses")) for(const [i,sense] of patch.senses.entries()) for(const field of ["domains","registers","periods","regions"]) if(Object.hasOwn(sense,field)) {
  list(sense[field],"senses["+i+"]."+field,(value,n)=>text(value,n,128));
 }
}

/** Replace only explicitly supplied enrichment collections within the caller's tenant transaction. */
export async function applyEditorialEnrichment(client,context,entry,payload,patch) {
 validateEnrichment(patch);
 const changed=[];
 if(Object.hasOwn(patch,"roots")) {
  await client.query("DELETE FROM acl.entry_root_source WHERE entry_id=$1",[entry.id]);
  await client.query("DELETE FROM acl.entry_root WHERE entry_id=$1",[entry.id]);
  payload.extensions ??= {}; payload.extensions.aclEditorialEnrichment ??= {}; payload.extensions.aclEditorialEnrichment.roots=[];
  for(const root of patch.roots) {
   const language=root.languageCode??"ar", key=normalizeStrict(root.text);
   let result=await client.query(
    "INSERT INTO acl.root(root_text,search_key,language_code,root_type) VALUES ($1,$2,$3,$4) ON CONFLICT(language_code,search_key) DO NOTHING RETURNING id",
    [root.text,key,language,root.rootType??"consonantal"]);
   let rootId=result.rows[0]?.id;
   if(!rootId){result=await client.query("SELECT id FROM acl.root WHERE language_code=$1 AND search_key=$2",[language,key]);rootId=result.rows[0]?.id;}
   if(!rootId)throw new Error("root upsert failed");
   const relationType=root.relationType??"root_of";
   await client.query("INSERT INTO acl.entry_root(entry_id,root_id,relation_type,confidence,certainty_code,editorial_note) VALUES ($1,$2,$3,$4,$5,$6)",
    [entry.id,rootId,relationType,root.confidence??null,root.certainty??null,root.editorialNote??null]);
   const sourceIds=[];for(const publicId of root.sourceIds??[]){const linked=await client.query("INSERT INTO acl.entry_root_source(entry_id,root_id,relation_type,source_id) SELECT $1,$2,$3,id FROM acl.source WHERE public_id=$4 AND tenant_id=$5 RETURNING source_id",[entry.id,rootId,relationType,publicId,context.tenantId]);if(linked.rows.length!==1){const e=new Error("root source is not available in this tenant");e.code="ACL_INVALID_SOURCE_REFERENCE";e.statusCode=422;throw e;}sourceIds.push(publicId);}
   payload.extensions.aclEditorialEnrichment.roots.push({text:root.text,normalizedSearchKey:key,language,rootType:root.rootType??"consonantal",relationType,...(root.confidence!==undefined?{confidence:root.confidence}:{}),...(root.certainty?{certainty:root.certainty}:{}),...(root.editorialNote?{editorialNote:root.editorialNote}:{}),...(sourceIds.length?{sourceIds}:{})});
  }
  changed.push("roots");
 }
 if(Object.hasOwn(patch,"morphology")) {
  await client.query("DELETE FROM acl.morphology_analysis WHERE entry_id=$1",[entry.id]);
  await client.query("DELETE FROM acl.entry_source WHERE entry_id=$1 AND contribution_type='morphology'",[entry.id]);
  payload.morphology=[];
  for(const item of patch.morphology) {
   let rootId=null;
   if(item.root){const root=await client.query("SELECT id FROM acl.root WHERE language_code='ar' AND search_key=$1",[normalizeStrict(item.root)]);rootId=root.rows[0]?.id??null;if(!rootId){const e=new Error("morphology root is not registered");e.code="ACL_INVALID_ROOT_REFERENCE";e.statusCode=422;throw e;}}
   const result=await client.query(
    "INSERT INTO acl.morphology_analysis(entry_id,analysis_type,root_id,pattern_text,features,clitics,confidence,source_note) VALUES ($1,$2,$3,$4,$5::jsonb,$6::jsonb,$7,$8) RETURNING id",
    [entry.id,item.analysisType,rootId,item.pattern??null,JSON.stringify(item.features??{}),JSON.stringify(item.clitics??[]),item.confidence??null,item.sourceNote??null]);
   const sourceIds=[];for(const publicId of item.sourceIds??[]){const source=await client.query("SELECT id FROM acl.source WHERE public_id=$1 AND tenant_id=$2",[publicId,context.tenantId]);if(source.rows.length!==1){const e=new Error("morphology source is not available in this tenant");e.code="ACL_INVALID_SOURCE_REFERENCE";e.statusCode=422;throw e;}await client.query("INSERT INTO acl.entry_source(entry_id,source_id,contribution_type) VALUES ($1,$2,'morphology') ON CONFLICT DO NOTHING",[entry.id,source.rows[0].id]);sourceIds.push(publicId);}
   payload.morphology.push({analysisType:item.analysisType,...(item.root?{root:item.root}:{}),...(item.pattern?{pattern:item.pattern}:{}),...(item.features?{features:item.features}:{}),...(item.clitics?{clitics:item.clitics}:{}),...(item.confidence!==undefined?{confidence:item.confidence}:{}),...(sourceIds.length?{sourceIds}:{})});
  }
  changed.push("morphology");
 }
 if(Object.hasOwn(patch,"pronunciations")) {
  await client.query("DELETE FROM acl.pronunciation WHERE entry_id=$1 OR form_id IN (SELECT id FROM acl.lexical_form WHERE entry_id=$1)",[entry.id]);
  payload.pronunciations=[];
  for(const item of patch.pronunciations) {
   let formId=null;
   if(item.formId){const form=await client.query("SELECT id FROM acl.lexical_form WHERE public_id=$1 AND entry_id=$2",[item.formId,entry.id]);if(form.rows.length!==1){const e=new Error("pronunciation form does not belong to this entry");e.code="ACL_INVALID_FORM_REFERENCE";e.statusCode=422;throw e;}formId=form.rows[0].id;}
   const result=await client.query(
    "INSERT INTO acl.pronunciation(entry_id,form_id,system,value,variety_code,region_code,confidence) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id",
    [formId?null:entry.id,formId,item.system,item.value,item.variety??null,item.region??null,item.confidence??null]);
   const sourceIds=[];for(const publicId of item.sourceIds??[]){const source=await client.query("SELECT id FROM acl.source WHERE public_id=$1 AND tenant_id=$2",[publicId,context.tenantId]);if(source.rows.length!==1){const e=new Error("pronunciation source is not available in this tenant");e.code="ACL_INVALID_SOURCE_REFERENCE";e.statusCode=422;throw e;}sourceIds.push(publicId);}
   payload.pronunciations.push({system:item.system,value:item.value,...(item.variety?{variety:item.variety}:{}),...(item.region?{region:item.region}:{}),...(sourceIds.length?{sourceIds}:{}),...(item.confidence!==undefined?{confidence:item.confidence}:{})});
  }
  changed.push("pronunciations");
 }
 if(Object.hasOwn(patch,"etymologies")) {
  await client.query("DELETE FROM acl.etymology_source es USING acl.etymology_hypothesis h WHERE es.hypothesis_id=h.id AND h.entry_id=$1",[entry.id]);
  await client.query("DELETE FROM acl.etymology_hypothesis WHERE entry_id=$1",[entry.id]);
  payload.etymologies=[];
  for(const item of patch.etymologies) {
   const hypothesis=await client.query("INSERT INTO acl.etymology_hypothesis(entry_id,classification,explanation,source_language,source_form,certainty_code,is_preferred) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id",
    [entry.id,item.classification,item.explanation??null,item.sourceLanguage??null,item.sourceForm??null,item.certainty,false]);
   const sourceIds=[];
   for(const publicId of item.sourceIds??[]) {
    const source=await client.query("SELECT id FROM acl.source WHERE public_id=$1 AND tenant_id=$2",[publicId,context.tenantId]);
    if(source.rows.length!==1){const e=new Error("etymology source is not available in this tenant");e.code="ACL_INVALID_SOURCE_REFERENCE";e.statusCode=422;throw e;}
    await client.query("INSERT INTO acl.etymology_source(hypothesis_id,source_id) VALUES ($1,$2) ON CONFLICT DO NOTHING",[hypothesis.rows[0].id,source.rows[0].id]);
    sourceIds.push(publicId);
   }
   payload.etymologies.push({classification:item.classification,certainty:item.certainty,...(item.explanation?{explanation:item.explanation}:{}),...(item.sourceLanguage?{sourceLanguage:item.sourceLanguage}:{}),...(item.sourceForm?{sourceForm:item.sourceForm}:{}),...(sourceIds.length?{sourceIds}:{}),...(item.competingHypotheses?.length?{competingHypotheses:item.competingHypotheses}:{})});
  }
  changed.push("etymologies");
 }
 if(Object.hasOwn(patch,"relations")) {
  await client.query("DELETE FROM acl.lexical_relation WHERE source_entry_id=$1 OR source_sense_id IN (SELECT id FROM acl.sense WHERE entry_id=$1)",[entry.id]);
  payload.relations=[];
  for(const relation of patch.relations) {
   let targetEntryId=null,targetSenseId=null;
   if(relation.targetType==="sense"){
    const target=await client.query("SELECT s.id AS sense_id,e.id AS entry_id FROM acl.sense s JOIN acl.lexical_entry e ON e.id=s.entry_id WHERE s.public_id=$1 AND e.tenant_id=$2",[relation.targetId,context.tenantId]);
    if(target.rows.length!==1){const e=new Error("target sense is not available in this tenant");e.code="ACL_INVALID_RELATION_TARGET";e.statusCode=422;throw e;}
    targetSenseId=target.rows[0].sense_id;targetEntryId=target.rows[0].entry_id;
   } else {
    const target=await client.query("SELECT id FROM acl.lexical_entry WHERE public_id=$1 AND tenant_id=$2",[relation.targetId,context.tenantId]);
    if(target.rows.length!==1){const e=new Error("target entry is not available in this tenant");e.code="ACL_INVALID_RELATION_TARGET";e.statusCode=422;throw e;}
    targetEntryId=target.rows[0].id;
   }
   if(targetEntryId===entry.id){const e=new Error("self relation is not allowed at entry scope");e.code="ACL_INVALID_RELATION_TARGET";e.statusCode=422;throw e;}
   await client.query("INSERT INTO acl.lexical_relation(relation_type,source_entry_id,target_entry_id,target_sense_id,direction,confidence,note) VALUES ($1,$2,$3,$4,$5,$6,$7)",
    [relation.type,entry.id,targetSenseId?null:targetEntryId,targetSenseId,relation.direction??"outgoing",relation.confidence??null,relation.note??null]);
   const sourceIds=[];for(const publicId of relation.sourceIds??[]){const source=await client.query("SELECT id FROM acl.source WHERE public_id=$1 AND tenant_id=$2",[publicId,context.tenantId]);if(source.rows.length!==1){const e=new Error("relation source is not available in this tenant");e.code="ACL_INVALID_SOURCE_REFERENCE";e.statusCode=422;throw e;}sourceIds.push(publicId);}
   payload.relations.push({type:relation.type,targetType:relation.targetType,targetId:relation.targetId,...(relation.direction?{direction:relation.direction}:{}),...(relation.note?{note:relation.note}:{}),...(sourceIds.length?{sourceIds}:{}),...(relation.confidence!==undefined?{confidence:relation.confidence}:{})});
  }
  changed.push("relations");
 }
 if(Object.hasOwn(patch,"tags")) {
  await client.query("DELETE FROM acl.entry_tag WHERE entry_id=$1",[entry.id]);
  payload.extensions ??= {}; payload.extensions.aclEditorialEnrichment ??= {}; payload.extensions.aclEditorialEnrichment.tags=[];
  for(const tag of patch.tags) {
   const inserted=await client.query("INSERT INTO acl.entry_tag(entry_id,tag_id) SELECT $1,id FROM acl.tag WHERE vocabulary=$2 AND code=$3 RETURNING tag_id",[entry.id,tag.vocabulary,tag.code]);
   if(inserted.rows.length!==1){const e=new Error("tag does not exist in the controlled vocabulary");e.code="ACL_INVALID_TAG_REFERENCE";e.statusCode=422;throw e;}
   payload.extensions.aclEditorialEnrichment.tags.push({vocabulary:tag.vocabulary,code:tag.code});
  }
  changed.push("tags");
 }
 if(Object.hasOwn(patch,"senses")) {
  const vocabFields={domains:"domain",registers:"register",periods:"period",regions:"region"};
  const resetSenseTags=new Set();
  for(const sense of patch.senses) for(const [field,vocabulary] of Object.entries(vocabFields)) if(Object.hasOwn(sense,field)) {
   const row=await client.query("SELECT id FROM acl.sense WHERE public_id=$1 AND entry_id=$2",[sense.id,entry.id]);
   if(row.rows.length!==1){const e=new Error("sense is not in this entry");e.code="ACL_INVALID_SENSE_REFERENCE";e.statusCode=422;throw e;}
   if(!resetSenseTags.has(sense.id)){await client.query("DELETE FROM acl.sense_tag WHERE sense_id=$1",[row.rows[0].id]);resetSenseTags.add(sense.id);}
   for(const code of sense[field]) {
    const inserted=await client.query("INSERT INTO acl.sense_tag(sense_id,tag_id) SELECT $1,id FROM acl.tag WHERE vocabulary=$2 AND code=$3 RETURNING tag_id",[row.rows[0].id,vocabulary,code]);
    if(inserted.rows.length!==1){const e=new Error("tag does not exist in the controlled vocabulary");e.code="ACL_INVALID_TAG_REFERENCE";e.statusCode=422;throw e;}
   }
   const inPayload=payload.senses?.find((item)=>item.id===sense.id);
   if(inPayload)inPayload[field]=[...sense[field]];
  }
  if(resetSenseTags.size)changed.push("senseTags");
 }
 return changed;
}
