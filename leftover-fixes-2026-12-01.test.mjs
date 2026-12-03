import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import Planner from './dist/planner.js';

const text=path=>readFile(new URL(path,import.meta.url),'utf8');
const json=async path=>JSON.parse(await text(path));
const CATALOG_QUOTE='Prior to registering for any course at another institution, students must submit a Future Course Request to guarantee transferability.';

test('data/plan-freshness.json exists as a valid freshness file so the page request no longer 404s',async()=>{
  const file=await json('./dist/data/plan-freshness.json');
  assert.equal(file.kind,'plan-freshness');assert.equal(file.version,1);
  assert.match(file.generatedOn,/^\d{4}-\d{2}-\d{2}$/);
  assert.equal(file.scheduledRecheckDays,90);
  assert(file.plans&&typeof file.plans==='object'&&!Array.isArray(file.plans));
  for(const [id,entry] of Object.entries(file.plans)){
    if(entry.status==='rechecking')assert.match(entry.since,/^\d{4}-\d{2}-\d{2}$/,id);
    else if(entry.status==='due'){assert.match(entry.lastChecked,/^\d{4}-\d{2}-\d{2}$/,id);assert.match(entry.dueOn,/^\d{4}-\d{2}-\d{2}$/,id);}
    else assert.fail('unexpected freshness status for '+id+': '+entry.status);
  }
});

test('standalone Liberty plans carry the sourced Future Course Request step the student sees after the enrollment question',async()=>{
  const capture=await text('./content/source-captures/bda2fa4ed237b6d8.txt');
  assert(capture.replace(/\s+/g,' ').includes(CATALOG_QUOTE),'the quote is verbatim in the captured catalog');
  for(const file of ['liberty','liberty-criminal-justice-online','liberty-criminal-justice-residential']){
    const data=await json('./dist/data/'+file+'.json');
    const models=Array.isArray(data.models)?data.models:[data];
    assert(models.length,file);
    for(const model of models){
      const note=(model.unresolved||[]).find(item=>item.id==='liberty-future-course-request');
      assert(note,file+' '+model.id);
      assert.equal(note.kind,'school-preapproval');assert.equal(note.owner,'student');assert.equal(note.status,'personal-task');
      assert(JSON.stringify(note.quotes).replace(/\s+/g,' ').includes(CATALOG_QUOTE));
      assert(note.sourceIds.every(id=>model.sources.some(source=>source.id===id)),'every cited source is on the model');
    }
  }
});

test('the derived university credit-balance course is allocated by the planner, never seeded as a student selection',async()=>{
  const data=await json('./dist/data/curricula/liberty.json'),model=data.models.find(item=>item.id.includes('psychology')&&Planner.creditBalancePolicy(item));
  assert(model,'a Liberty model with a reviewed credit balance exists');
  const policy=Planner.creditBalancePolicy(model),id=policy.balanceRequirementIds[0];
  const base={providers:['Sophia','Study.com','CLEP'],allowConditional:true,completed:[],optionSelections:{}};
  const withBalance=Planner.validate(model,Planner.generate(model,{...base,optionSelections:{[id]:model.requirements.find(row=>row.id===id).options[0].id}}),{...base,optionSelections:{[id]:model.requirements.find(row=>row.id===id).options[0].id}});
  assert(JSON.stringify(withBalance).includes('invalid_selection'),'selecting the derived course is the conflict the planner reports');
  const portal=await text('./dist/portal.js');
  assert.match(portal,/const creditBalance=planner\?\.creditBalancePolicy\?\.\(model\);/,'public-plan seeding reads the balance policy for every school');
  assert.match(portal,/balancePolicy\?\.balanceRequirementIds\.includes\(req\.id\)\)continue;/,'starting-route seeding skips the derived course');
  assert.match(portal,/publicBalance\?\.balanceRequirementIds\.includes\(req\.id\)\) continue;/,'saved public plans skip the derived course');
});

test('after a quiz the phone start page puts the first result near the top and keeps the answer-more link on the chosen goal',async()=>{
  const css=await text('./dist/start.css'),html=await text('./dist/start.html'),js=await text('./dist/start.js');
  assert.match(css,/@media \(max-width: ?640px\)[\s\S]*\.start-after-quiz \.start-paths\s*\{[^}]*display:\s*none/);
  assert.match(js,/classList\?\.toggle\?\.\('start-after-quiz',Boolean\(quizIntent\)\)/);
  assert.match(html,/id="start-help-more"/);
  assert.match(js,/\$\('start-help-more'\)\.href='portal\.html\?'\+more/);
});
