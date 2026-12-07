import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import Planner from '../dist/planner.js';
import CoursePlanView from '../dist/course-plan-view.js';
import {compilePathwayArtifacts} from './build-pathway-quality-report.mjs';
import {assembleProgramRequirements,validateProgramRequirementPacket} from './program-requirements-metadata.mjs';
import {compileKit} from './pathway-factory/compile.mjs';
import {loadKit,resolveKitDir} from './pathway-factory/lib.mjs';
import {verifyKit} from './pathway-factory/verify.mjs';

const asOf='2026-12-07';
const id='curriculum-apus-bachelor-of-science-in-sports-management';
const read=path=>readFile(new URL('../'+path,import.meta.url),'utf8');
const kit=await loadKit(resolveKitDir('apus'));
const {documents}=compileKit(kit);
const {doc}=documents.find(document=>document.doc.models.some(model=>model.id===id));
const model={...doc.models.find(model=>model.id===id),sources:doc.sources};
const [route]=doc.routes;
const entry={id,readyTemplate:true,level:'bachelor',modalities:['online'],routeIds:[route.id],checkedOn:asOf};

test('APU Sports Management reaches the nontraditional credit limit with exact published placements',async()=>{
  assert.deepEqual((await verifyKit(kit,{asOf})).errors,[]);
  const academic=JSON.parse(await read('dist/data/academic-registry.json'));
  const references=JSON.parse(await read('dist/data/research-references.json'));
  const {report,baselineIndex,publicationIndex}=compilePathwayArtifacts({models:[model],entries:[entry],catalog:{pathways:[route]},registry:academic,references,asOf});
  assert.deepEqual(publicationIndex.plans.map(receipt=>receipt.routeIds),[[route.id]]);
  assert.deepEqual(report.programs[0].publication.reasonCodes,[]);
  const [baseline]=Object.values(baselineIndex.baselines);
  assert.deepEqual([baseline.summary.totalCredits,baseline.summary.transferCredits,baseline.summary.universityCredits],[120,60,60]);
  assert.deepEqual(Object.fromEntries(baseline.rows.map(row=>[row.requirementId,row.optionId])),model.reviewedBaselineChoices.optionSelections);
  const outside=baseline.rows.filter(row=>row.provider!=='University');
  assert.equal(new Set(outside.map(row=>row.code)).size,20);
  assert(outside.every(row=>row.provider==='Sophia'&&row.status==='planned'));
  assert.deepEqual(Object.fromEntries(['general','major','elective','capstone'].map(category=>[category,model.requirements.filter(row=>row.category===category).reduce((n,row)=>n+row.credits,0)])),{general:30,major:36,elective:51,capstone:3});
  const marketing=model.requirements.find(row=>row.code==='MKTG201').options.find(option=>option.provider==='Sophia');
  assert.deepEqual([marketing.code,marketing.sourceUpper,marketing.receivingCode,marketing.upper],['SOPH-0085',true,'MKTG201',false]);
});

test('APU retains a named native fallback, exact senior prerequisites and the section advisory',async()=>{
  const optionSelections=Object.fromEntries(model.requirements.map(row=>[row.id,'university-'+row.id]));
  const native=Planner.generate(model,{providers:[],allowConditional:false,optionSelections});
  assert.equal(native.validation.valid,true);
  assert.deepEqual([native.totals.external,native.totals.institutional,native.totals.confirmed],[0,120,0]);
  assert.equal(new Set(native.rows.map(row=>row.option.code)).size,40);
  assert.equal(native.sequence.at(-1).code,'SPMT491');
  assert.equal(native.sequence.at(-1).minimumCompletedCredits,106);
  assert(!native.sequence.some(step=>step.executionBlocked));
  assert.deepEqual(CoursePlanView.build({program:model,plan:native,state:{learning:[]},match:{completed:[]}}).curriculumIssues,[]);
  const capstone=model.requirements.find(row=>row.id==='spmt491');
  assert.deepEqual(capstone.options.map(option=>option.code),['SPMT491','SPMT499']);
  assert.equal(capstone.prerequisites.length,39);
  assert(native.validation.personalTasks.some(task=>task.id==='apu-sports-sphe470-scheduling'));
  const evidence=validateProgramRequirementPacket(JSON.parse(await read('content/discovery/dec07-apu-sport-management-requirements.json')));
  const metadata=assembleProgramRequirements(model,[evidence]);
  assert.equal(metadata.length,3);
  assert(metadata.some(fact=>fact.prominent&&fact.courseCodes.includes('SPHE470')));
  assert.deepEqual(assembleProgramRequirements({...model,catalogYear:'2027-2028'},[evidence]),[]);
});
