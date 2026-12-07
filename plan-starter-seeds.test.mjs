import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {buildPlanStarters} from './scripts/build-plan-starters.mjs';
import Starter from './dist/plan-starter.js';
import inventory from './test-support/editorial-starter-inventory.cjs';

test('editorial starting outlines preserve published categories without preselecting baseline courses',async()=>{
 const data=await buildPlanStarters();
 assert.deepEqual(data.items.map(item=>item.id).sort(),inventory.currentStarterIds());
 const uiu=data.items.find(item=>item.schoolId==='upper-iowa'),uc=data.items.find(item=>item.schoolId==='cumberlands');
 assert.equal(uiu.outlinedCredits,120);assert.equal(uiu.unallocatedCredits,0);
 assert.equal(uc.outlinedCredits,76);assert.equal(uc.unallocatedCredits,44);
 for(const item of data.items){
  assert.equal(item.author.alias,'DegreeSteps Research');assert.equal(item.reviewStatus,'community');
  assert.deepEqual(item.snapshot.choices,[]);
  const entry=Starter.createEntry(item.snapshot,{templateId:item.id,revision:item.revision});
  assert.equal(entry.model.completeExecutablePathway,false);
  assert.ok(entry.model.requirements.every(row=>row.options.length===0&&row.starterChoices.length===0));
  assert.equal(entry.model.auditProvenance.independentlyVerified,false);
 }
 for(const code of ['REL 120','MATH 107','ES 161','PSY 190','PS 100','ART 212','BA 352','FIN 310','BA 411','FIN 448','ART 211','HIST 110','BA 474'])assert.ok(!uiu.snapshot.requirements.some(row=>row.code===code),code+' is a baseline choice, not an unconditional degree requirement');
 assert.equal(uiu.snapshot.requirements.find(row=>row.id==='additional-electives').credits,30);
 assert.match(uiu.snapshot.requirements.find(row=>row.id==='general-business-emphasis').details,/at least two.*400/);
 assert.ok(uiu.snapshot.requirements.some(row=>row.code==='ENG 101'));
 assert.match(uc.snapshot.requirements.find(row=>row.id==='christian-faith').details,/MSMN 135 or MSMN 136/);
 assert.match(uc.snapshot.requirements.find(row=>row.id==='business-core').details,/BADM 436/);
 assert.ok(!uc.snapshot.requirements.some(row=>row.title==='Electives'&&row.credits===44));
 assert.equal(uc.snapshot.policies.alternativeMaxCredits.value,null);
 assert.equal(uiu.snapshot.policies.majorMinInstitutionCredits.value,null);
});

test('starter publication leaves original academic draft holds and reviewed library unchanged',async()=>{
 const ui=JSON.parse(await readFile('content/pathway-kits/upper-iowa/programs/bsba-general-business-120-fayette.json','utf8'));
 assert.equal(ui.review.status,'draft');
 const index=JSON.parse(await readFile('dist/data/plan-library-index.json','utf8'));
 assert.ok(!Object.keys(index.plans).some(id=>id.startsWith('seed-')));
 const data=await buildPlanStarters();assert.deepEqual(data,await buildPlanStarters());
});

test('APU AI starter keeps its named degree requirements and transfer limits without preselected credit',async()=>{
 const data=await buildPlanStarters();
 const item=data.items.find(candidate=>candidate.id==='seed-apus-artificial-intelligence-bs-online');
 assert.ok(item);
 const {snapshot}=item;
 assert.equal(snapshot.schoolName,'American Public University');
 assert.equal(snapshot.modality,'online');
 assert.equal(item.outlinedCredits,120);
 assert.equal(item.unallocatedCredits,0);
 assert.deepEqual(snapshot.choices,[]);
 const sectionCredits={};
 for(const row of snapshot.requirements)sectionCredits[row.section]=(sectionCredits[row.section]||0)+row.credits;
 assert.deepEqual(sectionCredits,{'General education':30,'AI major':57,'Open electives':30,'Final requirement':3});
 assert.deepEqual(snapshot.requirements.filter(row=>row.section==='General education'&&row.code).map(row=>row.code),['COMM120','ENGL110']);
 const electives=snapshot.requirements.find(row=>row.section==='Open electives');
 assert.equal(electives.code,undefined);
 assert.match(electives.details,/CSCI 240.*DATS 201/);
 assert.equal(snapshot.requirements.at(-1).code,'ARIN499');
 assert.deepEqual(Object.fromEntries(Object.entries(snapshot.policies).map(([key,policy])=>[key,policy.value])),{externalMaxCredits:90,alternativeMaxCredits:60,institutionMinCredits:30});
 const index=JSON.parse(await readFile('dist/data/publication-index.json','utf8'));
 assert.ok(!index.plans.some(plan=>plan.modelId===snapshot.programId));
});

test('reviewed Liberty replacements archive the outlines while preserving their snapshots',async()=>{
 const data=await buildPlanStarters();
 assert.deepEqual([...data.archivedSeedIds].sort(),[
  'seed-liberty-accounting-aa-online','seed-liberty-apologetics-aa-online','seed-liberty-religion-aa-online'
 ]);
 for(const id of data.archivedSeedIds){
  const item=data.items.find(candidate=>candidate.id===id);
  assert.equal(item.revision,1);
  assert.equal(item.snapshot.totalCredits,63);
  const entry=Starter.createEntry(item.snapshot,{templateId:item.id,revision:item.revision});
  assert.ok(entry.model.requirements.length>0);
 }
});
