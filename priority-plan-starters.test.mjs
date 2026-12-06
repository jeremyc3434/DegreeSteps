import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {buildPlanStarters} from './scripts/build-plan-starters.mjs';
import Starter from './dist/plan-starter.js';
import Workspace from './dist/plan-starter-workspace.js';
import Sheet from './dist/sheet-state.js';
import inventory from './test-support/editorial-starter-inventory.cjs';

const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
const hash=v=>createHash('sha256').update(JSON.stringify(canonical(v))).digest('hex');
const sum=rows=>rows.reduce((n,row)=>n+row.credits,0);
const pack=await buildPlanStarters();

test('four source-bound starting outlines are additive and both original campus starters remain identical',()=>{
 assert.deepEqual(pack.items.map(row=>row.id).sort(),inventory.currentStarterIds());
 assert.equal(new Set(pack.items.map(row=>row.id)).size,pack.items.length);
 for(const[id,expected]of Object.entries(inventory.releasedStarterHashes))assert.equal(createHash('sha256').update(JSON.stringify(pack.items.find(row=>row.id===id))).digest('hex'),expected,'Released starter stays unchanged: '+id);
 const previous={'seed-uiu-business-campus-120':'418158d1612649bdfd880c6b273e92bea78bf165672decc7b9cc746c48383acd','seed-cumberlands-business-campus':'14fec08473ba0687bc3ea09acc9078e9f9e73795c6b43d391d3b9cb7f9e382cf'};
 for(const [id,expected]of Object.entries(previous))assert.equal(hash(pack.items.find(row=>row.id===id)),expected);
 for(const item of pack.items){assert.deepEqual(Starter.normalize(item.snapshot),item.snapshot);assert.deepEqual(item.snapshot.choices,[]);assert.equal(item.reviewStatus,'community');}
});

test('Liberty shows a complete 63-credit no-waiver allocation and retains an explicit separate 60-credit waiver scenario',async()=>{
 for(const slug of ['accounting-aa-online','apologetics-aa-online','religion-aa-online']){
  const item=pack.items.find(row=>row.id==='seed-liberty-'+slug),normal=item.snapshot,variant=item.variants[0];
  assert.equal(item.variants.length,1);assert.equal(variant.id,'univ104-waived');
  assert.equal(normal.totalCredits,63);assert.equal(sum(normal.requirements),63);
  assert.equal(normal.requirements.find(row=>row.id==='univ-104').credits,3);
  assert.match(normal.details,/63-credit scenario includes UNIV 104/);
  assert.equal(variant.snapshot.totalCredits,60);assert.equal(sum(variant.snapshot.requirements),60);
  assert.match(variant.snapshot.details,/only after Liberty has confirmed/);
  assert.deepEqual(normal.requirements.filter(row=>row.id!=='univ-104'),variant.snapshot.requirements);
  assert.equal(normal.policies.institutionMinCredits.value,15.75);assert.equal(normal.policies.externalMaxCredits.value,47.25);
  assert.equal(variant.snapshot.policies.institutionMinCredits.value,15);assert.equal(variant.snapshot.policies.externalMaxCredits.value,45);
  assert.equal(normal.policies.alternativeMaxCredits.value,null);assert.match(normal.details,/derived from the published 25%/);
  const original=JSON.parse(await readFile(new URL('./content/pathway-kits/liberty/programs/'+slug+'.json',import.meta.url),'utf8'));
  assert.equal(original.totalCredits,60);assert(!original.requirements.some(row=>row.id==='univ-104'));
 }
});

test('TESU preserves its published blocks and transfer-only gaps without making featured GEC courses mandatory',()=>{
 const item=pack.items.find(row=>row.id==='seed-tesu-international-business'),s=item.snapshot;
 assert.equal(s.totalCredits,120);assert.equal(sum(s.requirements),120);assert.equal(s.requirements.length,24);
 const general=s.requirements.filter(row=>row.section.startsWith('General education:'));
 assert.equal(sum(general),45);assert.deepEqual(general.filter(row=>row.code).map(row=>row.code),['SOS-1100']);
 assert.match(general.find(row=>row.id==='human-cultures-choices').details,/Other approved/);
 assert(!s.requirements.some(row=>['SOC-2100','FIL-1100','EAS-1010'].includes(row.code)));
 assert.equal(sum(s.requirements.filter(row=>row.section==='Professional business requirements')),42);
 assert.equal(sum(s.requirements.filter(row=>row.section==='International Business area of study')),18);
 assert.equal(sum(s.requirements.filter(row=>row.section==='Electives')),15);
 assert.equal(sum(s.requirements.filter(row=>row.transferRequired)),12);
 assert.deepEqual(s.requirements.filter(row=>row.transferRequired).map(row=>row.credits),[3,9]);
 assert(s.requirements.filter(row=>row.transferRequired).every(row=>!row.code&&!row.requiredAtUniversity));
 assert.equal(s.policies.externalMaxCredits.value,105);assert.equal(s.policies.institutionMinCredits.value,15);assert.equal(s.policies.alternativeMaxCredits.value,90);
 assert.match(s.details,/12 upper-level credits/);assert.match(s.details,/at least three/);assert.match(s.details,/at least 18/);
});

test('the actual TESU starter opens without the incomplete-model solver and keeps all transfer-only credits unresolved',()=>{
 const item=pack.items.find(row=>row.id==='seed-tesu-international-business');
 const prepared=Workspace.prepareItem(Sheet.initialize(null,null,{pathways:[]}),item,{seed:true,catalog:{pathways:[]}}),{entry,state}=prepared;
 assert.equal(Workspace.entryFor(state).model.id,entry.model.id);
 const rows=Workspace.rowsFor(state,entry);
 assert.equal(sum(rows),120);assert(rows.every(row=>row.option===null));
 const ids=new Set(item.snapshot.requirements.filter(row=>row.transferRequired).map(row=>row.id));
 assert.equal(sum(rows.filter(row=>ids.has(row.requirementId))),12);
 assert.throws(()=>Starter.normalize({...item.snapshot,choices:[{requirementId:[...ids][0],provider:'University',code:'IB-9999',title:'Invented substitute',credits:3,creditSystem:'semester',creditOrigin:'institutional',upperLevel:false,status:'proposed'}]}),/transfer credit/);
});
