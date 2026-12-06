import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRequire} from 'node:module';
import {spawnSync} from 'node:child_process';
const require=createRequire(import.meta.url),engine=require('./dist/rankings-engine.js');
const data=JSON.parse(fs.readFileSync(new URL('./dist/data/college-rankings.json',import.meta.url)));
const queue=JSON.parse(fs.readFileSync(new URL('./dist/data/rankings-expansion-priorities.json',import.meta.url)));
test('public membership is curated from source-bound relevance, independently of plan availability',()=>{assert(engine.validate(data));assert(data.schools.length>=50&&data.schools.length<=150);assert(data.curation.active);assert.equal(data.curation.publishedInstitutions,data.schools.length);assert(data.summary.researchUniverseInstitutions>3000);assert(data.schools.some(s=>s.actions.readyTemplates===0&&s.actions.startingPlans===0));assert(data.schools.every(s=>s.sourceIds.length&&s.levels.length&&s.relevance.sourceIds.length));assert(data.schools.every(s=>['reported-active','source-reviewed-institutional'].includes(s.accreditation?.status)));assert.equal(new Set(data.schools.map(s=>s.id)).size,data.schools.length);assert.equal(engine.profile(data,'Harvard University'),null);assert.equal(engine.profile(data,'Stanford University'),null);const national=JSON.parse(fs.readFileSync(new URL('./content/rankings/national/national-facts.json',import.meta.url)));assert(national.schools.length>3000);assert(data.schools.filter(s=>s.relevance.providerLeadOnly).every(s=>s.relevance.reasons.every(r=>r.kind==='provider-research-lead'&&r.scope.includes('not receiving-school verification'))));});
test('all reviewed plans and discoverable starting plans are either exactly bound or explicitly unassigned',()=>{
 const publication=JSON.parse(fs.readFileSync(new URL('./dist/data/publication-index.json',import.meta.url)));
 const starters=JSON.parse(fs.readFileSync(new URL('./dist/data/plan-starters.json',import.meta.url)));
 const archivedIds=new Set(starters.archivedSeedIds);
 const discoverableStarters=starters.items.filter(item=>!archivedIds.has(item.id));
 assert.equal(data.summary.readyTemplates+data.summary.unassignedReadyTemplates,publication.plans.length);
 assert.equal(data.summary.startingPlans+data.summary.unassignedStartingPlans,publication.confirmationPlans.filter(plan=>plan.buildable===true).length+discoverableStarters.length+1);
 for(const school of data.schools){
  for(const action of school.actions.startingPlanLinks||[]){
   const starterId=new URL(action.href,'https://degreesteps.com').searchParams.get('starterSeed');
   assert(!archivedIds.has(starterId));
  }
 }
 assert(data.unassignedPlanActions.every(p=>p.reason&&p.href.startsWith('portal.html?usePlan=')));
 const apus=data.schools.find(s=>s.id==='apus');
 assert.equal(apus.actions.programBrand,'American Public University');
 assert(!apus.aliases.includes('APU'));
 assert(!apus.aliases.includes('American Public University'));
});
test('expansion priorities derive from the same source revision and retain actionable gaps',()=>{assert.equal(queue.rankingRevision,data.revision);assert.equal(queue.automaticApprovals,false);assert(queue.priorities.length>30);assert(queue.priorities.every(p=>data.schools.some(s=>s.id===p.schoolId))); assert(queue.priorities.every(p=>p.schoolId&&p.nextActions.length&&p.degreeFamilies.length&&p.cohort.level==='bachelor'));assert(queue.priorities.every((p,i)=>p.priority===i+1&&p.rank===i+1));assert(queue.priorities.every(p=>p.degreeFamilies.every(f=>f.demandBasis.includes('no request-volume analytics'))));});
test('offline check mode is deterministic and does not rewrite generated artifacts',()=>{const files=['dist/data/college-rankings.json','dist/data/rankings-expansion-priorities.json'],before=files.map(p=>fs.readFileSync(new URL(p,import.meta.url),'utf8'));const result=spawnSync(process.execPath,['scripts/build-college-rankings.mjs','--check'],{cwd:new URL('.',import.meta.url),encoding:'utf8',timeout:30000});assert.equal(result.status,0,result.stdout+result.stderr);assert.deepEqual(files.map(p=>fs.readFileSync(new URL(p,import.meta.url),'utf8')),before);});

test('reviewed transfer policy display remains separate from unscored comparison inputs',()=>{for(const id of ['wgu','tesu','umpi']){const school=engine.profile(data,id,{level:'bachelor',modality:'online'});assert(school.transferPolicy.label);assert(school.transferPolicy.note);assert(school.transferPolicy.levels.includes('bachelor'));assert(school.transferPolicy.modalities.includes('online'));assert(school.transferPolicy.sourceIds.every(ref=>school.sources.some(s=>s.id===ref&&s.kind==='official')));assert.equal(school.rating.components.find(c=>c.id==='transfer').score,null);}const wgu=engine.profile(data,'wgu');assert.match(wgu.transferPolicy.comparisonGroup,/project-management-theoretical-bound/);});

test('Waldorf quoted program policy establishes relevance without publishing or scoring its held degree',()=>{const school=engine.profile(data,'waldorf',{level:'bachelor',modality:'campus'}),program=JSON.parse(fs.readFileSync(new URL('./content/pathway-kits/waldorf/programs/business-management-ba-residential-2026.json',import.meta.url))),publication=JSON.parse(fs.readFileSync(new URL('./dist/data/publication-index.json',import.meta.url)));assert.equal(school.unitid,'154518');assert.equal(school.accreditation.status,'reported-active');assert(school.relevance.reasons.some(r=>r.kind==='institutional-policy'&&r.sourceIds.includes('waldorf-campus-catalog-2026-2027')&&r.scope.includes('75-percent')));assert.equal(school.rating.components.find(c=>c.id==='transfer').score,null);assert.equal(school.actions.readyTemplates,0);assert.equal(school.actions.startingPlans,1);const starters=JSON.parse(fs.readFileSync(new URL('./dist/data/plan-starters.json',import.meta.url)));const outline=starters.items.find(item=>item.snapshot.programId===program.modelId);assert(outline);assert.equal(outline.reviewStatus,'community');assert.equal(outline.outlinedCredits,124);assert.equal(outline.choiceCount,0);assert(program.heldReason);assert(![...publication.plans,...publication.confirmationPlans].some(p=>p.modelId===program.modelId));});
