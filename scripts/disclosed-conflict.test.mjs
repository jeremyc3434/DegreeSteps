/* The disclosed-source-conflict status is the one reviewed way a school-level research note stops blocking a plan from opening.
 * It is narrow (Walden master's Tempo plans with both handbook transfer rows quoted and no incoming award), keeps the plan at the
 * confirm-with-school tier, and every missing proof falls back to the ordinary blocking research item. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import Planner from '../dist/planner.js';
import Sheet from '../dist/sheet-state.js';
import {classifyModelFindings,assessPathwayQuality,disclosedConflictProof,COURSE_LEVEL_FINDINGS} from './pathway-quality.mjs';
import {questionsFor} from './build-plan-library-index.mjs';

const copy=value=>JSON.parse(JSON.stringify(value));
const doc=JSON.parse(readFileSync(new URL('../dist/data/curricula/walden-university.json',import.meta.url),'utf8'));
const asOf='2026-12-02';
const IDS=['curriculum-walden-university-mba-tempo','curriculum-walden-university-ms-human-resource-management-tempo'];
const model=id=>copy(doc.models.find(item=>item.id===id));
const assess=(m)=>assessPathwayQuality({model:m,plan:Planner.generate(m,{providers:[],allowConditional:true,priority:'transfer',completed:[]}),asOf});
const codes=m=>classifyModelFindings(m,{asOf}).filter(item=>item.blocking).map(item=>item.code);

test('the two Walden Tempo master’s plans open at confirm-with-school with one disclosed conflict and never become publication-ready',()=>{
 for(const id of IDS){
  const m=model(id),found=classifyModelFindings(m,{asOf}),conflict=found.filter(item=>item.code==='disclosed-source-conflict');
  assert.equal(conflict.length,1,id);assert.equal(conflict[0].category,'conditional-policy');assert.equal(conflict[0].blocking,true,'still an open item the student must confirm');
  assert(!found.some(item=>item.code==='unresolved-research'));
  const result=assess(m);
  assert.equal(result.research.status,'conditional');assert.equal(result.publication.ready,false);assert.equal(result.publication.buildable,true);assert.deepEqual(result.publication.schoolLevelBlockers,[]);
  assert.deepEqual(result.publication.reasonCodes,['disclosed-source-conflict']);
  const questions=questionsFor(result.findings);
  assert.equal(questions.length,3);
  assert.match(questions[0],/doesn’t say which one applies to Tempo Learning students\. Confirm with Walden before counting any transfer credit; this estimate assumes no transfer\./);
  assert.match(questions[1],/25 quarter credits/);assert.match(questions[2],/15 semester credits/);
 }
});

test('the status is the only new course-level code and the general unresolved-research rule is unchanged',()=>{
 assert(COURSE_LEVEL_FINDINGS.includes('disclosed-source-conflict'));assert(!COURSE_LEVEL_FINDINGS.includes('unresolved-research'));
 for(const id of IDS){
  // Plain prose, a "source conflict noted" label and an untyped note still block the same Walden plan.
  for(const note of ['The handbook has two transfer rows and we did not decide which applies.',{message:'Two rows.',status:'source-conflict-noted',sourceIds:['walden-handbook-mba-transfer']},{kind:'degree-research-notice',topic:'handbook-transfer-rows',message:'Two rows.'}]){
   const m=model(id);m.unresolved=[note];
   assert.deepEqual(codes(m),['unresolved-research']);const result=assess(m);assert.equal(result.publication.buildable,false);assert.deepEqual(result.publication.schoolLevelBlockers,['unresolved-research']);
  }
  // A disclosed conflict does not hide an additional unresolved note.
  const m=model(id);m.unresolved.push('A separate research item remains.');assert.deepEqual(codes(m).sort(),['disclosed-source-conflict','unresolved-research']);assert.equal(assess(m).publication.buildable,false);
 }
});

test('an incomplete, altered or out-of-scope disclosure falls back to a blocking research item',()=>{
 const changes={
  'another school':m=>m.school='Other University',
  'a bachelor’s program':m=>m.level='bachelor',
  'a campus format':m=>m.format='Residential',
  'quarter credit system':m=>m.creditSystem='quarter',
  'per-credit pricing':m=>m.pricing.model='per-credit',
  'an incoming outside award is proposed':m=>{m.requirements[0].options=[{id:'x',provider:'Sophia',code:'SOPH-0001',credits:3}];},
  'status not disclosed':m=>m.unresolved[0].status='source-conflict-noted',
  'resolution changed':m=>m.unresolved[0].resolution='accepted',
  'estimate no longer assumes no transfer':m=>m.unresolved[0].estimateAssumesNoTransfer=false,
  'topic changed':m=>m.unresolved[0].topic='anything-else',
  'only one row':m=>m.unresolved[0].rows.pop(),
  'a duplicated row':m=>m.unresolved[0].rows[1].id=m.unresolved[0].rows[0].id,
  'unknown row id':m=>m.unresolved[0].rows[0].id='some-other-row',
  'credits do not match the quote':m=>m.unresolved[0].rows[0].credits=20,
  'credit unit does not match the quote':m=>m.unresolved[0].rows[1].creditSystem='quarter',
  'two rows in the same unit':m=>{m.unresolved[0].rows[1].creditSystem='quarter';m.unresolved[0].rows[1].quote=m.unresolved[0].rows[1].quote.replace('semester','quarter');},
  'an excluded course is not in the quote':m=>m.unresolved[0].rows[0].excludedCourses.push('ZZZZ 0000'),
  'no excluded courses':m=>m.unresolved[0].rows[0].excludedCourses=[],
  'quote does not name the start window':m=>m.unresolved[0].rows[1].quote=m.unresolved[0].rows[1].quote.replace('prior to May 2024','at some time'),
  'row source is not part of the plan’s policy sources':m=>m.policySourceIds=m.policySourceIds.filter(id=>id!==m.unresolved[0].rows[0].sourceId),
  'row source unknown':m=>m.unresolved[0].rows[0].sourceId='nope',
  'catalog source unknown':m=>m.unresolved[0].catalogSourceId='nope',
  'row source is not a university source':m=>m.sources.find(s=>s.id===m.unresolved[0].rows[0].sourceId).kind='provider',
  'catalog source is not a Walden page':m=>m.sources.find(s=>s.id===m.unresolved[0].catalogSourceId).url='https://example.com/catalog',
  'source review is stale':m=>m.sources.find(s=>s.id===m.unresolved[0].rows[0].sourceId).checked='2026-01-01',
  'no external-maximum evidence':m=>delete m.policyEvidence.externalMaxCredits
 };
 for(const id of IDS)for(const [name,change] of Object.entries(changes)){
  const m=model(id);change(m);
  const found=classifyModelFindings(m,{asOf});
  assert(!found.some(item=>item.code==='disclosed-source-conflict'),id+': '+name);
  assert(found.some(item=>item.code==='unresolved-research'&&item.blocking===true),id+': '+name);
  assert.equal(assess(m).publication.buildable,false,id+': '+name);
 }
 assert.equal(disclosedConflictProof(model(IDS[0]),model(IDS[0]).unresolved[0],{asOf:'2027-06-01'}),null,'a disclosure whose sources were last checked more than 90 days ago is not current');
 assert.equal(disclosedConflictProof(model(IDS[0]),'plain text',{asOf}),null);
});

test('the plan library carries the notice for both plans, keeps them at confirmation and offers a matching email question',()=>{
 const index=JSON.parse(readFileSync(new URL('../dist/data/plan-library-index.json',import.meta.url),'utf8'));
 for(const route of ['walden-university-mba-tempo','walden-university-ms-human-resource-management-tempo']){
  const entry=index.plans[route];
  assert.equal(entry.tier,'confirmation');assert.equal(entry.published,false);assert.equal(entry.buildable,true);assert.equal(entry.questions.length,3);assert.equal(entry.disclosedConflict,true);
  assert.deepEqual(Sheet.schoolQuestions(index,route),entry.questions.map(q=>q.replace(/^./,c=>c.toUpperCase())));
  const email=Sheet.schoolEmail(index,route,{school:'Walden University',title:'Walden degree'});
  assert.match(email.body,/two transfer rules/);assert.match(email.body,/which applies to Tempo Learning|Which rule applies to me/);assert.doesNotMatch(email.body,/open to new students/);
 }
 assert.deepEqual(Object.entries(index.plans).filter(([,entry])=>entry.disclosedConflict).map(([route])=>route).sort(),['walden-university-mba-tempo','walden-university-ms-human-resource-management-tempo'],'only the two reviewed Walden plans carry a disclosed conflict');
 assert(Object.values(index.plans).every(entry=>!entry.disclosedConflict||entry.tier==='confirmation'&&entry.published===false));
});
