import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {loadKit} from './scripts/pathway-factory/lib.mjs';
import {compileKit,compileProgram} from './scripts/pathway-factory/compile.mjs';
import {auditUpperIowaCampus} from './scripts/upper-iowa-campus-readiness.mjs';
import {verifyKit} from './scripts/pathway-factory/verify.mjs';
import {checks} from './content/pathway-kits/upper-iowa/guards.mjs';
const kit=await loadKit('content/pathway-kits/upper-iowa');
const program=kit.programs.find(p=>p.slug==='bsba-general-business-90-fayette');
const model=compileProgram(kit,program);
const doc={models:[model],sources:kit.school.sources};

test('the complete Fayette Express ledger verifies and compiles deterministically',async()=>{
 const result=await verifyKit(kit,{asOf:'2026-11-29'});
 assert.deepEqual(result.errors,[]);assert.deepEqual(result.warnings.filter(x=>x.code!=='draft'),[]);
 assert.deepEqual(compileProgram(kit,program),model);
 assert.equal(program.review.status,'draft');
 for(const check of checks)check({models:kit.programs.map(p=>compileProgram(kit,p)),sources:kit.school.sources});
});

test('the named provider scenario respects actual award levels, residency and source identity',()=>{
 const outside=model.requirements.flatMap(r=>r.options.filter(o=>o.provider==='Sophia').map(o=>({r,o})));
 assert.equal(outside.length,15);assert.equal(outside.reduce((s,{o})=>s+o.credits,0),45);
 assert.equal(new Set(outside.map(({o})=>o.code)).size,15);
 assert.equal(outside.filter(({o})=>o.upper).length,0);
 for(const {r,o} of outside){
  assert.equal(o.receivingCode,r.code);assert.deepEqual(o.sourceIds,['upper-iowa-sophia-partner-page']);
  assert.ok(o.identitySourceIds.length);assert.equal(o.creditSystem,'semester');
 }
 for(const code of ['FIN 341','BA 361']){
  const o=outside.find(({r})=>r.code===code).o;
  assert.equal(o.upper,false);assert.ok(o.conditions.some(x=>/lower-division/.test(x)));
 }
 assert.equal(model.totalCredits-45,45);
 assert.equal(model.requirements.filter(r=>r.upper&&!r.options.some(o=>o.provider==='Sophia')).reduce((s,r)=>s+r.credits,0),30);
});

test('course aliases, open category awards and AA block waivers are not silently inherited',()=>{
 for(const code of ['BA 302','BA 374','MATH 107','MATH 220','COMM 105']){
  assert.equal(model.requirements.find(r=>r.code===code).options.filter(o=>o.provider!=='University').length,0);
 }
 assert.equal(model.requirements.find(r=>r.code==='FYS 120').credits,3);
 assert.ok(model.rulesNotes.some(x=>/AA\/AS/.test(x))||model.transferPolicy.notes.some(x=>/AA\/AS/.test(x)));
 assert.equal(model.requirements.reduce((s,r)=>s+r.credits,0),90);
});

test('published prerequisites resolve without cycles and annual completion remains unverified',()=>{
 const rows=new Map(model.requirements.map(r=>[r.id,r]));
 const visit=(id,path=[])=>{
  assert.ok(rows.has(id),`Unknown prerequisite ${id}`);assert.ok(!path.includes(id),`Cycle at ${id}`);
  for(const p of rows.get(id).prerequisites||[])visit(p,[...path,id]);
 };
 for(const r of model.requirements)visit(r.id);
 assert.deepEqual(rows.get('ba-356').prerequisites,['math-220']);
 assert.deepEqual(rows.get('ba-423').prerequisites,['ba-210','math-220']);
 assert.equal(model.campusFinishStrategy.oneYearCompletionVerified,false);
 assert.ok(model.campusFinishStrategy.schedulingNotes.some(x=>/fall session 2.*spring sessions 3 and 4/.test(x)));
 assert.ok(model.unresolved.some(x=>/90 earned credits/.test(x)));
});

test('guards reject a conventional cap on the Express degree and invented upper-level awards',()=>{
 const wrongCap=structuredClone(doc);wrongCap.models[0].externalMaxCredits=90;
 assert.throws(()=>checks[0](wrongCap));
 const wrongUpper=structuredClone(doc);
 wrongUpper.models[0].requirements.find(r=>r.code==='FIN 341').options[0].upper=true;
 assert.throws(()=>checks[1](wrongUpper));
 const wrongReady=structuredClone(doc);wrongReady.models[0].completeExecutablePathway=true;
 assert.throws(()=>checks[2](wrongReady));
});

test('new official captures retain successful HTTP provenance and matching text hashes',async()=>{
 const sources=[...kit.school.sources,...kit.programs.flatMap(p=>p.sources||[])];
 for(const source of sources.filter(s=>s.id.startsWith('upper-iowa-campus-')&&s.capture)){
  const text=await readFile(source.capture,'utf8');
  const metadata=JSON.parse(await readFile(source.capture.replace(/\.txt$/,'.json'),'utf8'));
  assert.equal(metadata.status,200);assert.equal(metadata.url,source.url);
  assert.equal(metadata.sha256,createHash('sha256').update(text).digest('hex'));
  assert.equal(source.sha256,metadata.sha256);
 }
 const source=kit.school.sources.find(s=>s.id==='upper-iowa-campus-bsba-current');
 const text=await readFile(source.capture,'utf8');
 assert.match(text,/Up to 60 credits \(51 lower, 9 upper\)/);
 assert.match(text,/Up to 90 credits \(78 lower, 12 upper\)/);
 const guide=sources.find(s=>s.id==='upper-iowa-campus-dmacc120-guide-2026');
 assert.ok(guide.capture);assert.match(await readFile(guide.capture,'utf8'),/Total Earned Credits: 120/);
 for(const code of ['soph-0008','soph-0020','soph-0048','soph-0071'])assert.ok(sources.find(s=>s.id===`upper-iowa-campus-sophia-${code}-identity`).capture);
});

test('the conventional version retains its own 120-credit total and transfer limits',()=>{
 const conventional=kit.programs.find(p=>p.slug==='bsba-general-business-120-fayette');
 assert.ok(conventional);
 const m=compileProgram(kit,conventional);
 assert.equal(m.requirements.length,40);assert.equal(m.totalCredits,120);
 assert.equal(m.externalMaxCredits,90);
 assert.equal(m.policyEvidence.lowerDivisionTransferMaxCredits.value,78);
 assert.equal(m.policyEvidence.upperDivisionTransferMaxCredits.value,12);
 assert.equal(new Set(m.requirements.map(r=>r.code)).size,40);
 const outside=m.requirements.filter(r=>r.options.some(o=>o.provider==='Sophia'));
 assert.equal(outside.reduce((s,r)=>s+r.credits,0),51);
 assert.equal(m.requirements.filter(r=>r.group==='additional-electives').reduce((s,r)=>s+r.credits,0),30);
 assert.ok(m.rulesNotes.some(x=>/balance|universal/i.test(x)));
 assert.equal(m.campusFinishStrategy.oneYearCompletionVerified,false);
});

test('the preserved annual table keeps empty session cells and exposes the spring timetable collision',async()=>{
 const receipt=JSON.parse(await readFile('content/pathway-kits/upper-iowa/reviews/upper-iowa-campus-schedule-2026-11-29.json','utf8'));
 assert.deepEqual(receipt.annualRows.find(r=>r.code==='BA 356').sessions,[2]);
 assert.deepEqual(receipt.annualRows.find(r=>r.code==='MATH 220').sessions,[3,4]);
 const labor=receipt.timetableRows.find(r=>r.cells[0].startsWith('BA 411 '));
 const derivatives=receipt.timetableRows.find(r=>r.cells[0].startsWith('FIN 448 '));
 assert.equal(labor.cells[2],derivatives.cells[2]);assert.equal(labor.cells[3],derivatives.cells[3]);
 assert.equal(labor.cells[2],'9:25 am - 10:40 am');
});

test('complete named ledgers remain unpublished drafts with real program policy holds',async()=>{
 const result=compileKit(kit);
 assert.deepEqual(result.doc.models,[]);
 assert.deepEqual(result.documents,[]);assert.equal(kit.school.publish,undefined);
 assert.equal(result.skipped.length,2);
 const receipt=await auditUpperIowaCampus();
 for(const row of receipt.models){
  assert.equal(row.reviewStatus,'draft');assert.equal(row.factoryIncluded,false);
  assert.equal(row.quality.research.completeRequirementLedger,true);
  assert.equal(row.quality.publication.ready,false);assert.equal(row.quality.publication.buildable,false);
  assert.ok(row.quality.publication.schoolLevelBlockers.includes('policy-unresolved'));
  assert.ok(row.quality.findings.some(f=>f.code==='policy-unresolved'&&f.field==='requiredCourseNumbering'));
  assert.equal(row.oneYearCompletionVerified,false);
 }
 const express=receipt.models.find(m=>m.modelId.includes('-90-'));
 assert.ok(express.quality.findings.some(f=>f.code==='policy-unresolved'&&f.field==='expressCapstoneEligibility'));
});
