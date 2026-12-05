import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {MSML_PROGRAM,MSML_RATE_ID,PROGRAM_URL,loadMSMLEvidence,authorMSMLRates} from './scripts/wgu-msml.mjs';
import {loadKit,normalizeText} from './scripts/pathway-factory/lib.mjs';
import {compileProgram} from './scripts/pathway-factory/compile.mjs';
import {buildProgramFit} from './scripts/program-fit-metadata.mjs';
import Planner from './dist/planner.js';
import Estimate from './dist/plan-estimate-engine.js';
import Facts from './dist/program-opportunities.js';

const read=async path=>JSON.parse(await readFile(new URL(path,import.meta.url),'utf8'));
const evidence=await loadMSMLEvidence(),original=await read('./content/estimates/plan-estimate-rates.json');
const feeReview=await read('./content/curricula/snapshots/wgu/bsmgt-202611-reviewed-university-policy.json');
const rates=authorMSMLRates(evidence,original,feeReview),kit=await loadKit('content/pathway-kits/wgu');
const model=compileProgram(kit,kit.programs.find(program=>program.modelId===MSML_PROGRAM.modelId));
for(const row of model.requirements)row.options.push({id:'university-'+row.id,provider:'University',code:row.code,title:row.title,credits:row.credits,creditSystem:model.creditSystem,creditOrigin:'institutional',sourceIds:row.sourceIds,evidence:'published'});
const plan=Planner.generate(model,{providers:[],allowConditional:false,completed:[]});

test('MSML has its own exact 31-CU edition price and literal tuition/resource evidence',async()=>{
 const entry=rates.entries.find(entry=>entry.id===MSML_RATE_ID),source=rates.sources.find(source=>source.id===entry.sourceIds[0]);
 assert.deepEqual(entry.modelIds,[model.id]);assert.deepEqual(entry.catalogs,['202007']);assert.equal(entry.degreeUnits,31);assert.equal(entry.creditSystem,'competency-unit');assert.equal(entry.modality,'online');
 assert.equal(entry.tuition.type,'paid-term');assert.equal(entry.tuition.termRate,4850);assert.equal(entry.feesPerTerm,200);assert.equal(entry.oneTimeFees,65);assert.equal(entry.termMonths,6);
 assert.equal(source.url,PROGRAM_URL);assert.equal(source.checkedOn,'2026-12-05');assert.equal(source.originalRetrievedAt,'2026-12-05T18:27:56.427Z');
 const body=await readFile(new URL(source.capture,import.meta.url),'utf8');
 assert.equal(createHash('sha256').update(body).digest('hex'),source.sha256);
 assert(normalizeText(body).includes('tuition per six-month term is $4,850'));
 assert(/e-books (?:and|&) resources fee (?:\+ )?\$ ?200/.test(normalizeText(body)));
 assert.equal(rates.sources.find(source=>source.id==='wgu-november-catalog').checkedOn,'2026-11-17','Reusing the institution-wide application fee does not refresh its review date');
 assert(!entry.sourceIds.some(id=>/mba/.test(id)),'Identical MBA tuition amounts cannot substitute another degree identity');
 assert.equal(entry.institutionMinimumUnits,undefined,'A conservative solver bound must not become the priced university minimum');
 assert.equal(entry.publishedTime,undefined,'A rate binding must not invent a duration statistic');
});

test('the actual complete MSML baseline receives billing and CBE fit with explicit planning ranges',()=>{
 assert.equal(plan.validation.academicCountsValid,true);assert.equal(plan.totals.institutional,31);assert.equal(plan.totals.external,0);
 const result=Estimate.calculate({program:model,plan,rates});
 assert.equal(result.available,true,result.reason);assert.equal(result.rateEntryId,MSML_RATE_ID);
 assert.deepEqual(result.costs.universityTuition,{min:9700,max:19400});assert.deepEqual(result.costs.universityFees,{min:465,max:865});
 assert.deepEqual(result.costs.knownRange,{min:10165,max:20265});assert.deepEqual(result.timing.universityTerms,{min:2,max:4});assert.equal(result.costs.complete,false);
 assert.equal(result.counts.remainingUniversityUnits,31);assert.equal(result.counts.outsideUnits,0);
 assert(result.notes.some(note=>/not a complete cost.*graduation-date promise/.test(note)));
 assert(result.assumptionsText?.some(note=>/planning assumption/.test(note))||JSON.stringify(result).includes('planning assumption'));
 const fit=buildProgramFit({model,plan,estimate:result,rates});
 assert.equal(fit.billing,'subscription');assert.equal(fit.selfPaced,true);assert.equal(fit.competencyBased,true);
 assert.equal(fit.sources.billing.url,PROGRAM_URL);assert.equal(fit.sources.billing.checkedOn,'2026-12-05');
 assert.equal(Facts.fitsFilters(fit,{selfPaced:true,competencyBased:true,billing:'subscription'}),true);
 assert.equal(Facts.fitsFilters(fit,{billing:'per-credit'}),false);
 for(const patch of [{catalog:'202612'},{totalCredits:30},{creditSystem:'semester'},{format:'Residential'},{school:'Another University'}])assert.equal(Estimate.calculate({program:{...model,...patch},plan,rates}).reasonCode,'degree-rate-mismatch');
 const unrelated={...model,id:'unreviewed-msml'};assert.equal(Estimate.calculate({program:unrelated,plan:{...plan,programId:unrelated.id},rates}).reasonCode,'degree-not-priced');
});

test('MSML rate authoring is additive and idempotent while historical sources, other prices and academics stay exact',()=>{
 const before=JSON.stringify({original,model,plan}),again=authorMSMLRates(evidence,rates,feeReview);
 assert.deepEqual(again,rates);assert.equal(JSON.stringify({original,model,plan}),before);
 assert.deepEqual(rates.entries.filter(entry=>entry.id!==MSML_RATE_ID),original.entries.filter(entry=>entry.id!==MSML_RATE_ID));
 for(const source of original.sources)assert.deepEqual(rates.sources.find(candidate=>candidate.id===source.id),source);
 for(const mutate of [
  copy=>copy.sources.find(source=>source.id==='wgu-november-catalog').checkedOn='2026-12-05',
  copy=>copy.entries.push({...structuredClone(rates.entries.find(entry=>entry.id===MSML_RATE_ID)),id:'another-msml-owner'}),
  copy=>{copy.entries.find(entry=>entry.id===MSML_RATE_ID).feesPerTerm=0;copy.entries.find(entry=>entry.id===MSML_RATE_ID).feeBreakdown[0].amount=0;}
 ]){const copy=structuredClone(rates);mutate(copy);assert.throws(()=>authorMSMLRates(evidence,copy,feeReview));}
});
