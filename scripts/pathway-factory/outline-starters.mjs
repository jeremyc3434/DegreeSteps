/** Source-bound display projections for editorial starting outlines. Academic
 * approvals, receiving awards, pricing and student records are never written. */
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve,posix} from 'node:path';
import Starter from '../../dist/plan-starter.js';

export const outlineRoot=resolve(import.meta.dirname,'../..');
const list=value=>Array.isArray(value)?value:[];
const hash=value=>createHash('sha256').update(value).digest('hex');
const text=value=>typeof value==='string'&&value.trim().length>0;
const date=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&!Number.isNaN(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;
const safePath=(path,prefix)=>text(path)&&path.startsWith(prefix)&&posix.normalize(path)===path&&!path.includes('\\')&&!path.split('/').includes('..');
const sum=rows=>rows.reduce((n,row)=>n+row.credits,0);
const same=(a,b)=>Math.abs(a-b)<0.001;

/** A reviewed mapping must account for every ledger row exactly once. Selected
 * example courses become category blocks unless the review explicitly says the
 * official requirement is a named course. No implicit electives or selections. */
export function projectOutline(document,{program,school,sources}){
 assert.equal(document.kind,'reviewed-plan-starter-projection');assert.equal(document.version,1);
 assert(/^seed-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(document.id),'Explicit starter identity required');
 assert.equal(document.review?.status,'reviewed');assert(date(document.review.checkedOn)&&text(document.review.by),'Dated editorial source review required');
 assert(text(program.modelId)&&text(program.title)&&text(program.catalog));
 assert(list(program.modalities).includes(document.modality),'Do not infer another delivery format from an online ledger');
 assert(['associate','bachelor','master','doctorate','specialist'].includes(program.level));
 assert(Number.isFinite(program.totalCredits)&&program.totalCredits>0);
 const creditSystem=program.creditSystem||school.creditSystem;assert(['semester','quarter','competency-unit'].includes(creditSystem),'Retain original academic units');
 const references=new Map(sources.map(source=>[source.id,source]));assert.equal(references.size,sources.length,'Unique source identities required');
 const rows=list(program.requirements),original=new Map(rows.map(row=>[row.id,row]));
 const scopedSources=new Set([...list(program.modelSourceIds),...rows.flatMap(row=>list(row.sourceIds)),...list(program.quotes).map(quote=>quote.sourceId),...Object.values(program.modelFields?.policyEvidence||{}).flatMap(fact=>list(fact.sourceIds))]);
 const primaryId=program.modelFields?.catalogIdentity?.sourceId;
 if(primaryId)assert.equal(document.sourceId,primaryId,'Keep the exact receiving degree/catalog identity');
 else assert(list(program.quotes).some(quote=>quote.sourceId===document.sourceId)||rows.some(row=>list(row.sourceIds).includes(document.sourceId)),'Primary source must be retained in the actual degree ledger');
 const reference=id=>{const source=references.get(id);assert(source&&scopedSources.has(id),'Unbound official source in this degree: '+id);assert(source.checkedOn<=document.review.checkedOn,'Source evidence cannot postdate its review');return source.url;};
 assert(rows.length&&original.size===rows.length&&rows.every(row=>text(row.id)&&text(row.title)&&Number.isFinite(row.credits)&&row.credits>0),'Unique positive-credit canonical ledger required');
 assert(same(sum(rows),program.totalCredits),'Incomplete or overcounted canonical ledger cannot become a full outline');
 assert(Array.isArray(document.requirements)&&document.requirements.length,'Explicit reviewed requirement projection required');
 const consumed=new Set();
 const requirements=document.requirements.map(spec=>{
  assert(['mandatory-course','choice-block'].includes(spec.kind),'Classify every course or choice block');
  assert(Array.isArray(spec.sourceRequirementIds)&&spec.sourceRequirementIds.length,'Bind each displayed row to canonical requirements');
  const selected=spec.sourceRequirementIds.map(id=>{const row=original.get(id);assert(row,'Unknown canonical requirement: '+id);assert(!consumed.has(id),'A canonical requirement cannot count twice: '+id);consumed.add(id);return row;});
  for(const field of ['institutionalOnly','transferRequired'])assert.equal(new Set(selected.map(row=>row[field]===true)).size,1,'Split requirements with different '+field+' restrictions');
  if(spec.kind==='mandatory-course')assert(selected.length===1&&text(selected[0].code),'Named mandatory courses need one original course identity');
  if(spec.upperLevel!==undefined)assert.equal(typeof spec.upperLevel,'boolean','An explicit reviewed level must be boolean');
  if(spec.kind==='choice-block'&&spec.upperLevel===true)assert(selected.every(row=>row.upper===true),'A reviewed upper-level choice cannot borrow lower-level baseline credits');
  assert(text(spec.title)&&text(spec.section),'Student-facing requirement name and section required');
  const requiredAtUniversity=selected[0].institutionalOnly===true,transferRequired=selected[0].transferRequired===true;
  assert(!(requiredAtUniversity&&transferRequired),'A course cannot require both institutional and transfer completion');
  return{id:spec.id,...(spec.kind==='mandatory-course'?{code:selected[0].code}:{}),title:spec.title,credits:sum(selected),section:spec.section,upperLevel:spec.kind==='mandatory-course'?selected[0].upper===true:spec.upperLevel===true,requiredAtUniversity,...(transferRequired?{transferRequired:true}:{}),sourceUrl:reference(spec.sourceId),...(spec.details?{details:spec.details}:{})};
 });
 assert.equal(consumed.size,original.size,'Every canonical requirement must appear once; do not hide missing allocations');
 assert(Array.isArray(document.policyFields)&&new Set(document.policyFields).size===document.policyFields.length,'Explicit policy field roster required');
 const policies={};
 for(const field of document.policyFields){
  const fact=program.modelFields?.policyEvidence?.[field];
  const booleanPolicy=field==='fourYearInstitutionMinimumIncludesReceivingInstitution';
  assert(fact&&(booleanPolicy?typeof fact.value==='boolean':Number.isFinite(fact.value)),'Only existing source-bound typed policies may be projected: '+field);
  if(fact.creditSystem)assert.equal(fact.creditSystem,creditSystem,'Do not convert policy units');
  assert(list(fact.sourceIds).length,'Policy requires its reviewed source');
  // All cited evidence must be retained, even though the public schema has one URL.
  const urls=fact.sourceIds.map(reference);
  policies[field]={value:fact.value,status:'published',sourceUrl:urls[0]};
 }
 const snapshot=Starter.normalize({kind:Starter.kind,version:Starter.version,schoolId:school.id,schoolName:program.modelFields?.school||school.name,programId:program.modelId,programName:program.title,catalogYear:program.catalog,modality:document.modality,level:program.level,creditSystem,totalCredits:program.totalCredits,sourceUrl:reference(document.sourceId),details:document.details,requirements,policies,choices:[]});
 assert(same(sum(snapshot.requirements),snapshot.totalCredits));
 return{id:document.id,snapshot,reviewedOn:document.review.checkedOn};
}

/** Hashes pin old research without pretending it was retrieved again today.
 * Sidecars bind content to its actual university URL. Supplemental captures can
 * clarify a choice block but cannot create an equivalency or ready pathway. */
export async function loadOutlineProjection(path,{root=outlineRoot}={}){
 assert(safePath(path,'content/plan-starter-manifests/')&&path.endsWith('.json'),'Local outline projection path required');
 const document=JSON.parse(await readFile(resolve(root,path),'utf8'));
 const pinned=async(ref,prefix)=>{
  assert(safePath(ref?.path,prefix)&&ref.path.endsWith('.json')&&/^[a-f0-9]{64}$/.test(ref.sha256||''),'Pinned canonical source file required');
  const body=await readFile(resolve(root,ref.path));assert.equal(hash(body),ref.sha256,'Canonical source changed: '+ref.path);return JSON.parse(body);
 };
 const [program,school]=await Promise.all([pinned(document.program,'content/pathway-kits/'),pinned(document.school,'content/pathway-kits/')]);
 assert.equal(document.school.path,'content/pathway-kits/'+school.id+'/school.json');
 assert(document.program.path.startsWith('content/pathway-kits/'+school.id+'/programs/'),'Exact school and program binding required');
 assert(program.modelId.startsWith('curriculum-'+school.id+'-'),'Canonical program belongs to another school');
 assert(Array.isArray(document.sources)&&document.sources.length,'Retained official source references required');
 const canonical=new Map([...list(school.sources),...list(program.sources)].map(source=>[source.id,source]));
 const sources=[];
 for(const ref of document.sources){
  const original=canonical.get(ref.id);assert(original,'Source not retained in canonical school/program: '+ref.id);
  for(const field of ['url','capture'])assert.equal(ref[field],original[field],'Original source '+field+' changed: '+ref.id);
  // Older school kits bind the capture path without duplicating its hash. The
  // projection still pins and verifies the actual body and successful receipt.
  if(original.sha256!==undefined)assert.equal(ref.sha256,original.sha256,'Original source sha256 changed: '+ref.id);
  assert.equal(ref.checkedOn,original.checkedOn||original.checked,'Keep the independent original source review date');
  assert(date(ref.checkedOn)&&safePath(ref.capture,'content/source-captures/')&&ref.capture.endsWith('.txt')&&/^[a-f0-9]{64}$/.test(ref.sha256||''),'Exact dated retained source required');
  const url=new URL(ref.url);assert(url.protocol==='https:'&&!url.username&&!url.password,'Official HTTPS source required');
  assert(original.kind==='university','Editorial requirement/policy references need university authority');
  const body=await readFile(resolve(root,ref.capture));assert.equal(hash(body),ref.sha256,'Immutable official body changed: '+ref.id);
  const receipt=JSON.parse(await readFile(resolve(root,ref.capture.replace(/\.txt$/,'.json')),'utf8'));assert.equal(receipt.url,ref.url);assert.equal(receipt.sha256,ref.sha256);assert(Number.isInteger(receipt.status)&&receipt.status>=200&&receipt.status<300,'An unsuccessful source retrieval is not degree evidence: '+ref.id);
  sources.push(ref);
 }
 return projectOutline(document,{program,school,sources});
}

export async function loadOutlineStarters({root=outlineRoot}={}){
 const directory='content/plan-starter-manifests';
 let files;try{files=await readdir(resolve(root,directory));}catch(error){if(error.code==='ENOENT')return[];throw error;}
 const items=[];for(const name of files.filter(name=>name.endsWith('.json')).sort())items.push(await loadOutlineProjection(directory+'/'+name,{root}));
 assert.equal(new Set(items.map(item=>item.id)).size,items.length,'Duplicate editorial starter identities');
 const scopes=items.map(item=>[item.snapshot.programId,item.snapshot.modality,item.snapshot.catalogYear].join('|'));
 assert.equal(new Set(scopes).size,scopes.length,'Duplicate degree/catalog/delivery outline');
 return items;
}
