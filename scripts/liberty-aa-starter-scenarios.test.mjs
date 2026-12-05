import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import Starter from '../dist/plan-starter.js';
import {readLibertyAAStarterInputs,createLibertyAAStarterScenarios,buildLibertyAAStarterScenarios} from './liberty-aa-starter-scenarios.mjs';

const copy=value=>JSON.parse(JSON.stringify(value));
const inputs=await readLibertyAAStarterInputs(),before=JSON.stringify(inputs),items=createLibertyAAStarterScenarios(inputs);
const sameAcademic=['schoolId','schoolName','programName','programId','catalogYear','modality','level','creditSystem'];

test('each single degree card defaults to the complete source-bound 63-credit no-waiver requirement scenario',()=>{
 assert.equal(items.length,3);assert.equal(new Set(items.map(item=>item.id)).size,3);
 for(const item of items){
  const snapshot=item.snapshot,summary=Starter.summary(snapshot),univ=snapshot.requirements.find(row=>row.id==='univ-104');
  assert.equal(snapshot.totalCredits,63);assert.equal(summary.outlinedCredits,63);assert.equal(summary.unallocatedCredits,0);assert.equal(summary.completeRequirements,true);
  assert.equal(univ.code,'UNIV 104');assert.equal(univ.credits,3);assert.equal(univ.requiredAtUniversity,false);
  assert(univ.details.includes('suggested first semester'));assert(univ.details.includes('unless Liberty confirms your waiver'));
  assert.equal(univ.sourceUrl,snapshot.sourceUrl);assert.equal(new URL(univ.sourceUrl).hostname,'catalog.liberty.edu');
  assert(snapshot.details.includes('60-credit graduation minimum'));assert(snapshot.details.includes('no-waiver planning allocation'));
  assert.equal(snapshot.choices.length,0);assert(snapshot.requirements.every(row=>row.credits>0));
 }
});

test('the separate sixty-credit variant requires explicit Liberty confirmation and preserves academic identity',()=>{
 for(const item of items){
  assert.equal(item.variants.length,1);
  const variant=item.variants[0],snapshot=variant.snapshot;
  assert.equal(variant.id,'univ104-waived');assert.equal(variant.label,'Liberty confirmed my UNIV104 waiver');
  assert.equal(snapshot.totalCredits,60);assert.equal(Starter.summary(snapshot).outlinedCredits,60);assert.equal(snapshot.requirements.length,item.snapshot.requirements.length-1);
  assert(!snapshot.requirements.some(row=>row.id==='univ-104'));
  assert(snapshot.details.includes('use only after Liberty has confirmed your UNIV 104 waiver'));assert(snapshot.details.includes('No waiver is inferred from projected transfer credits'));
  for(const field of sameAcademic)assert.equal(snapshot[field],item.snapshot[field]);
  assert.deepEqual(snapshot.requirements,item.snapshot.requirements.filter(row=>row.id!=='univ-104'));
 }
});

test('elective categories stay open without turning proposed BIOL, ethics or accounting choices into required courses',()=>{
 for(const item of items)for(const snapshot of [item.snapshot,item.variants[0].snapshot]){
  for(const id of ['biol-101','ethc-101','math-121']){
   const row=snapshot.requirements.find(row=>row.id===id);
   assert(!row.code);assert(/Elective/.test(row.title));assert(row.details.includes('No course has been selected.'));
  }
  assert.equal(snapshot.choices.length,0);assert(snapshot.details.includes('Christian Leaders Institute eligibility are not assumed'));
 }
 const accounting=items.find(item=>item.id==='seed-liberty-accounting-aa-online').snapshot;
 assert.equal(accounting.requirements.find(row=>row.id==='acct-311').title,'ACCT Elective');assert.equal(accounting.requirements.find(row=>row.id==='acct-311').upperLevel,false);
 assert(!accounting.requirements.some(row=>row.id==='information-literacy'||row.id==='additional-electives'));
 assert(accounting.requirements.find(row=>row.id==='busi-201').details.includes('counted once'));
 assert(accounting.requirements.find(row=>row.id==='math-121').details.includes('Do not use BUSI 230 twice'));
 assert(accounting.requirements.find(row=>row.id==='busi-301').details.includes('unresolved BUSI 105'));
 assert.equal(accounting.requirements.reduce((sum,row)=>sum+row.credits,0),63);
});

test('capacity uses exact unrounded associate residency arithmetic without blanket alternative-credit permission',()=>{
 for(const item of items)for(const snapshot of [item.snapshot,item.variants[0].snapshot]){
  const p=snapshot.policies;
  assert.equal(p.institutionMinCredits.value,snapshot.totalCredits*.25);assert.equal(p.externalMaxCredits.value,snapshot.totalCredits*.75);
  assert.equal(p.majorInstitutionFraction.value,.25);assert.equal(p.majorResidencyBasisCredits.value,item.id.includes('accounting')?27:24);
  assert.equal(p.alternativeMaxCredits.value,null);assert.equal(p.alternativeMaxCredits.status,'unknown');
  assert.equal(p.institutionMinCredits.sourceUrl,inputs.review.residencySource.url);assert(snapshot.details.includes('derived from the published 25% associate-degree residency rule'));
  assert(snapshot.details.includes('at least 15 credits through Liberty'));assert(snapshot.details.includes('No fractional-credit rounding is assumed'));
 }
});

test('wrong degree sources, corrupted captures, changed legacy ledgers and unsupported automatic waivers fail closed',()=>{
 const mutations=[
  data=>data.programs[0].totalCredits=63,
  data=>data.programs[0].requirements[0].credits=4,
  data=>data.programs[0].modelId='curriculum-liberty-another-program',
  data=>data.programs[0].modalities=['campus'],
  data=>data.captures['accounting-aa-online'].body+='changed',
  data=>data.captures['accounting-aa-online'].meta.status=304,
  data=>data.review.programs[0].sourceCapture=data.review.programs[1].sourceCapture,
  data=>data.review.programs[0].quotes.push('No university residency is required'),
  data=>data.review.waiverReview.currentAutomaticEligibilityConfirmed=true,
  data=>data.review.alternateScenario.requires='Assume the waiver when planning outside coursework.',
  data=>data.policyBody=data.policyBody.replace('associate’s degree','bachelor’s degree'),
  data=>data.policyMeta.status=403,
  data=>data.review.residencySource.quote='Up to 75% of degree requirements may be accepted as transfer credit'
 ];
 for(const mutation of mutations){const bad=copy(inputs);mutation(bad);assert.throws(()=>createLibertyAAStarterScenarios(bad));}
});

test('the pure scenario adapter leaves historical sixty-credit models, policies, option IDs and source dates untouched',async()=>{
 assert.equal(JSON.stringify(inputs),before);assert.deepEqual(await buildLibertyAAStarterScenarios(),items);
 for(const p of inputs.programs){
  const actual=await readFile(new URL('../content/pathway-kits/liberty/programs/'+p.slug+'.json',import.meta.url),'utf8');
  assert.deepEqual(JSON.parse(actual),p);assert.equal(p.totalCredits,60);
  const legacy={modelId:p.modelId,totalCredits:p.totalCredits,requirements:p.requirements.map(row=>Object.fromEntries(['id','code','title','publishedRequirementTitle','credits','category','group','upper','institutionalOnly','sourceIds'].filter(key=>row[key]!==undefined).map(key=>[key,row[key]])))};
  assert.equal(createHash('sha256').update(JSON.stringify(legacy)).digest('hex'),inputs.review.programs.find(row=>row.slug===p.slug).baselineLedgerSha256);
  assert(p.modelFields.obligations.some(row=>row.title==='UNIV 104 evaluation'));
 }
 const entry=Starter.createEntry(items[0].snapshot,{id:'student-audit-liberty-source-scenario'});
 assert.equal(entry.model.completeExecutablePathway,false);assert.equal(entry.model.starterMode,true);assert.equal(entry.model.requirements.flatMap(row=>row.options).length,0);
 assert.equal(entry.model.institutionMinCredits,15.75);assert.equal(entry.model.externalMaxCredits,47.25);
});
