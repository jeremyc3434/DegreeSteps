import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import Catalog from '../dist/program-catalog.js';
import {loadPublicPlans,renderPublicPlan} from './public-plan-pages.mjs';

const json=path=>readFile(new URL('../'+path,import.meta.url),'utf8').then(JSON.parse);
const [growth,sports,csuAssociates,umgcAI,wguAI,purdueGlobal,registry,publication,index,quality,aliases,base,directory]=await Promise.all([
  json('test-support/fixtures/degree-expansion/dec06-reviewed-growth.json'),
  json('test-support/fixtures/degree-expansion/dec07-sport-management.json'),
  json('test-support/fixtures/degree-expansion/dec07-csu-associates.json'),
  json('test-support/fixtures/degree-expansion/dec07-umgc-ai-applications.json'),
  json('test-support/fixtures/degree-expansion/dec07-wgu-ai-engineering.json'),
  json('test-support/fixtures/degree-expansion/dec10-purdue-global.json'),
  json('dist/data/curriculum-registry.json'),
  json('dist/data/publication-index.json'),
  json('dist/data/baseline-index.json'),
  json('dist/data/pathway-quality-report.json'),
  json('dist/data/degree-link-aliases.json'),
  json('dist/data/pathways.json'),
  json('dist/data/program-catalog.json')
]);
const programs=[...growth.programs,...sports.programs,...csuAssociates.programs,...umgcAI.programs,...wguAI.programs,...purdueGlobal.programs];

test('the reviewed cohort retains each exact route, credit allocation and academic unit',async()=>{
  const catalog=Catalog.attachRegistry(Catalog.merge(base,directory),registry);
  const files=new Map();
  for(const program of programs){
    const {modelId,pathwayId,school,level,totalCredits,transferCredits,officialUrl,nativeCourseCodes=[]}=program;
    const receipt=publication.plans.find(item=>item.modelId===modelId);
    assert(receipt?.publicationReady&&receipt.routeIds.includes(pathwayId),modelId);
    const entry=registry.models.find(item=>item.id===modelId);
    assert(entry?.readyTemplate&&entry.school===school&&entry.level===level,modelId);
    const route=catalog.pathways.find(item=>item.id===pathwayId);
    assert(route?.modelId===modelId&&route.level===level,modelId);
    const baseline=index.baselines[[modelId,pathwayId,'online'].join('|')];
    assert(baseline?.validation.academicCountsValid&&baseline.validation.policyChecksComplete,modelId);
    assert.deepEqual([baseline.summary.totalCredits,baseline.summary.transferCredits,baseline.summary.universityCredits],
      [totalCredits,transferCredits,totalCredits-transferCredits],modelId);
    assert.equal(baseline.rows.reduce((sum,row)=>sum+row.credits,0),totalCredits,modelId);
    assert(baseline.rows.every(row=>row.code&&row.optionId&&row.status==='planned'),modelId);
    if(program.transferByProvider){
      for(const [provider,credits] of Object.entries(program.transferByProvider)){
        assert.equal(baseline.rows.filter(row=>row.provider===provider).reduce((total,row)=>total+row.credits,0),credits,modelId+' '+provider);
      }
    }
    const nativeCodes=baseline.rows.filter(row=>row.provider==='University').map(row=>row.code.replace(/\W/g,'').toUpperCase());
    assert.equal(new Set(nativeCodes).size,nativeCodes.length,modelId);
    for(const code of nativeCourseCodes)assert(nativeCodes.includes(code),modelId+' retains '+code+' at the university');
    if(!files.has(entry.path))files.set(entry.path,await json('dist/'+entry.path));
    const model=files.get(entry.path).models.find(item=>item.id===modelId);
    assert.equal(model.creditSystem,school==='Western Governors University'?'competency-unit':['Walden University','Purdue University Global'].includes(school)?'quarter':'semester',modelId);
    if(pathwayId==='snhu-bs-sport-management'){
      const internship=model.requirements.find(row=>row.code==='SPT491');
      assert.equal(internship?.minimumCompletedCredits,60);
      assert(internship.prerequisiteSourceIds.includes('snhu-online-sport-internship-handbook'));
      assert(model.unresolved.some(task=>task.id==='snhu-sport-management-cumulative-gpa'));
    }
    if(officialUrl){
      assert.equal(route.url,officialUrl,modelId);
      assert(aliases.aliases.some(item=>item.url===officialUrl&&item.modelId===modelId&&item.pathwayId===pathwayId),modelId);
    }
    const report=quality.programs.find(item=>item.modelId===modelId);
    assert.deepEqual(report?.publication.reasonCodes,[],modelId);
    assert.equal(report.execution.awardedCreditsInBaseline,0,modelId);
    if(transferCredits===0||program.transferCreditsAtRelease===0) assert.equal(report.acceleration.mechanism,'self-paced',modelId);
    if(program.transferCreditsAtRelease!==undefined){
      assert(transferCredits>program.transferCreditsAtRelease,modelId+' increases the outside credits in the released schedule');
      assert.equal(report.metrics.conditionalOutsideCredits,0,modelId);
    }
  }
});

test('Walden public previews label degree hours as quarter credits',async()=>{
  const plans=await loadPublicPlans();
  const walden=plans.filter(plan=>programs.some(program=>program.school==='Walden University'&&program.modelId===plan.modelId));
  assert(walden.length>0);
  for(const plan of walden) assert.match(renderPublicPlan(plan),/About these numbers<\/summary><p>These are degree quarter credits/);
});
