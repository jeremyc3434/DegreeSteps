import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import Planner from '../dist/planner.js';
import CoursePlanView from '../dist/course-plan-view.js';

const read=path=>readFile(new URL('../'+path,import.meta.url),'utf8').then(JSON.parse);
const fixture=await read('test-support/fixtures/degree-expansion/dec10-purdue-global.json');
const [curriculum,baselines,quality,publication]=await Promise.all([
  read('dist/data/curricula/purdue-global.json'),read('dist/data/baseline-index.json'),
  read('dist/data/pathway-quality-report.json'),read('dist/data/publication-index.json')
]);
const capstones={'curriculum-purdue-global-bs-business-administration':'MT499','curriculum-purdue-global-bs-human-resource-management':'HR499','curriculum-purdue-global-bs-organizational-management':'MT497','curriculum-purdue-global-bs-communication':'CM499'};

for(const expected of fixture.programs){
  test(expected.modelId+' is a complete quarter-credit plan built only from Purdue Global’s published exam charts',async()=>{
    const model=curriculum.models.find(item=>item.id===expected.modelId);
    assert(model,expected.modelId);
    assert.equal(model.creditSystem,'quarter');
    assert.equal(model.totalCredits,180);
    assert.equal(model.requirements.reduce((sum,row)=>sum+row.credits,0),180);
    const baseline=baselines.baselines[[expected.modelId,expected.pathwayId,'online'].join('|')];
    assert.equal(baseline.researchStatus,'research-ready');
    assert.equal(baseline.summary.transferCredits,expected.transferCredits);
    // Purdue Global limits externally assessed prior learning to 75% (135 of 180 quarter credits).
    assert(baseline.summary.transferCredits<=135&&baseline.summary.transferCredits>=90);
    const outside=baseline.rows.filter(row=>row.provider!=='University');
    assert(outside.every(row=>['CLEP','DSST'].includes(row.provider)),'Only Purdue Global’s CLEP and DSST charts are used');
    for(const req of model.requirements)for(const option of req.options.filter(option=>option.provider!=='University')){
      assert.equal(option.evidence,'published',option.id);
      assert(option.sourceUrl?.startsWith('https://catalog.purdueglobal.edu/')||(option.sourceIds||[]).length,option.id);
    }
    const capstone=baseline.rows.find(row=>row.code===capstones[expected.modelId]);
    assert.equal(capstone?.provider,'University','Program capstones cannot be met by prior learning');
    const selections=Object.fromEntries(baseline.rows.map(row=>[row.requirementId,row.optionId]));
    const providers=[...new Set(model.requirements.flatMap(row=>row.options.map(option=>option.provider)))].filter(provider=>provider!=='University');
    const plan=Planner.generate(model,{providers,allowConditional:true,optionSelections:selections});
    assert.equal(plan.validation.academicCountsValid,true);
    assert.equal(plan.totals.external,expected.transferCredits);
    assert.deepEqual(CoursePlanView.build({program:model,plan,state:{learning:[]},match:{completed:[]}},{}).curriculumIssues,[]);
    const report=quality.programs.find(item=>item.modelId===expected.modelId);
    assert.equal(report.publication.ready,true);
    assert.equal(report.estimates.planning.rateEntryId,'purdue-global-online-2026-27-bachelors');
    assert(publication.plans.some(item=>item.modelId===expected.modelId));
  });
}
