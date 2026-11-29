import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {tmpdir} from 'node:os';
import {dirname,join} from 'node:path';
import {loadKit} from './scripts/pathway-factory/lib.mjs';
import {compileKit,compileProgram} from './scripts/pathway-factory/compile.mjs';
import {auditUpperIowaCampus} from './scripts/upper-iowa-campus-readiness.mjs';
import {verifyKit} from './scripts/pathway-factory/verify.mjs';
import {checks} from './content/pathway-kits/upper-iowa/guards.mjs';
import {CONNECTED_WEB_FORMAT,validateConnectedWebCapture} from './scripts/pathway-factory/connected-web.mjs';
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

test('official captures retain HTTP provenance or independently pinned replayable native evidence',async()=>{
 const sources=[...kit.school.sources,...kit.programs.flatMap(p=>p.sources||[])];
 const review=JSON.parse(await readFile('content/pathway-kits/upper-iowa/reviews/upper-iowa-elective-native-capture-review-2026-11-29.json','utf8'));
 assert.equal(review.kind,'upper-iowa-elective-native-capture-review');assert.equal(review.version,1);assert.equal(review.reviewedOn,'2026-11-29');
 assert.ok(Array.isArray(review.sources)&&review.sources.length);
 for(const source of sources.filter(s=>s.id.startsWith('upper-iowa-campus-')&&s.capture)){
  const text=await readFile(source.capture,'utf8');
  const metadata=JSON.parse(await readFile(source.capture.replace(/\.txt$/,'.json'),'utf8'));
  assert.equal(metadata.url,source.url);
  assert.equal(metadata.sha256,createHash('sha256').update(text).digest('hex'));
  assert.equal(source.sha256,metadata.sha256);
  if(metadata.captureFormat===CONNECTED_WEB_FORMAT){
   const pinned=review.sources.find(row=>row.id===source.id);
   assert.ok(pinned?.toolResponseReceipt,'The academic review independently pins the native tool receipt for '+source.id);
   assert.equal(pinned.url,source.url);assert.equal(pinned.capture,source.capture);assert.equal(pinned.sha256,source.sha256);
   assert.equal(source.captureFormat,CONNECTED_WEB_FORMAT);assert.deepEqual(source.toolResponseReceipt,pinned.toolResponseReceipt);
   assert.deepEqual(metadata.extraction,pinned.extraction);assert.deepEqual(source.extraction,pinned.extraction);
   assert.equal(metadata.status,null);assert.equal(metadata.originHttpStatus,null);assert.equal(metadata.rawBodyCaptured,false);
   assert.deepEqual(metadata.toolResponseReceipt,pinned.toolResponseReceipt);assert.equal(metadata.citationRef,pinned.citationRef);
   await validateConnectedWebCapture({...metadata,text,toolResponseReceipt:pinned.toolResponseReceipt});
  }else assert.equal(metadata.status,200);
 }
 const source=kit.school.sources.find(s=>s.id==='upper-iowa-campus-bsba-current');
 const text=await readFile(source.capture,'utf8');
 assert.match(text,/Up to 60 credits \(51 lower, 9 upper\)/);
 assert.match(text,/Up to 90 credits \(78 lower, 12 upper\)/);
 const guide=sources.find(s=>s.id==='upper-iowa-campus-dmacc120-guide-2026');
 assert.ok(guide.capture);assert.match(await readFile(guide.capture,'utf8'),/Total Earned Credits: 120/);
 for(const code of ['soph-0006','soph-0008','soph-0009','soph-0020','soph-0022','soph-0023','soph-0025','soph-0048','soph-0071','soph-0078','soph-0083','soph-0090'])assert.ok(sources.find(s=>s.id===`upper-iowa-campus-sophia-${code}-identity`).capture);
 for(const code of ['art-211','hist-110','hist-111','graf-112','is-102','cj-224','edu-142','ba-474'])assert.ok(sources.find(s=>s.id===`upper-iowa-campus-course-${code}`).capture);
});

test('the reviewed native evidence rejects invented HTTP success and altered body or receipt bytes',async()=>{
 const review=JSON.parse(await readFile('content/pathway-kits/upper-iowa/reviews/upper-iowa-elective-native-capture-review-2026-11-29.json','utf8'));
 const source=review.sources.find(row=>row.id==='upper-iowa-campus-course-art-211');
 assert.ok(source?.toolResponseReceipt,'Use the independently reviewed ART 211 receipt');
 const text=await readFile(source.capture,'utf8');
 const metadata=JSON.parse(await readFile(source.capture.replace(/\.txt$/,'.json'),'utf8'));
 assert.deepEqual(metadata.toolResponseReceipt,source.toolResponseReceipt);assert.equal(metadata.sha256,source.sha256);
 const page={...metadata,text,toolResponseReceipt:source.toolResponseReceipt};
 await validateConnectedWebCapture(page);
 await assert.rejects(()=>validateConnectedWebCapture({...page,status:200}),/unknown origin HTTP status/);
 const altered=text+'Altered academic source text.\n';
 await assert.rejects(()=>validateConnectedWebCapture({...page,text:altered,sha256:createHash('sha256').update(altered).digest('hex')}),/exactly reconstruct/);
 const base=await mkdtemp(join(tmpdir(),'upper-iowa-native-receipt-'));
 try{
  const receiptPath=join(base,source.toolResponseReceipt.path),bytes=await readFile(source.toolResponseReceipt.path);
  await mkdir(dirname(receiptPath),{recursive:true});await writeFile(receiptPath,bytes);
  await validateConnectedWebCapture(page,{base});
  await writeFile(receiptPath,Buffer.concat([bytes,Buffer.from('\n')]));
  await assert.rejects(()=>validateConnectedWebCapture(page,{base}),/pinned actual tool response/);
 }finally{await rm(base,{recursive:true,force:true});}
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
 assert.equal(outside.reduce((s,r)=>s+r.credits,0),75);
 assert.equal(outside.length,25);
 for(const [receivingCode,providerCode] of [['ART 211','SOPH-0006'],['HIST 110','SOPH-0022'],['HIST 111','SOPH-0025'],['GRAF 112','SOPH-0009'],['IS 102','SOPH-0023'],['CJ 224','SOPH-0090'],['EDU 142','SOPH-0078'],['BA 474','SOPH-0083']]){
  const row=m.requirements.find(r=>r.code===receivingCode),option=row.options.find(o=>o.provider==='Sophia');
  assert.equal(row.group,'additional-electives');assert.equal(row.upper,receivingCode==='BA 474');
  assert.ok(row.sourceIds.includes('upper-iowa-campus-course-'+receivingCode.toLowerCase().replaceAll(' ','-')));
  assert.equal(option.code,providerCode);assert.equal(option.receivingCode,receivingCode);
  assert.equal(option.credits,3);assert.equal(option.upper,false);
  assert.ok(option.identitySourceIds.includes('upper-iowa-campus-sophia-'+providerCode.toLowerCase()+'-identity'));
  assert.equal(row.options.find(o=>o.provider==='University').upper,receivingCode==='BA 474');
 }
 const organizationalBehavior=m.requirements.find(r=>r.code==='BA 474');
 assert.deepEqual(organizationalBehavior.prerequisites,['ba-210']);
 assert.equal(organizationalBehavior.options.find(o=>o.provider==='Sophia').sourceUpper,true);
 assert.ok(organizationalBehavior.options.find(o=>o.provider==='Sophia').conditions.some(text=>/lower-division/.test(text)));
 for(const code of ['ANTH 110','COMM 107','COMM 221','SOC 240','ART 100','ENG 125','MUS 100','PHIL 150'])assert.ok(!m.requirements.some(r=>r.code===code));
 assert.equal(m.requirements.filter(r=>r.group==='additional-electives').reduce((s,r)=>s+r.credits,0),30);
 assert.equal(m.requirements.filter(r=>r.group==='additional-electives'&&r.options.some(o=>o.provider==='Sophia')).length,10);
 for(const code of ['PHIL 202','SOC 110'])assert.ok(m.requirements.find(r=>r.code===code)?.options.some(o=>o.provider==='Sophia'));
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
 const conventional=receipt.models.find(m=>m.modelId.includes('-120-'));
 assert.equal(conventional.selectedOutsideCredits,75);assert.equal(conventional.selectedUniversityCredits,45);
 assert.equal(conventional.selectedUniversityUpperCredits,30);
 assert.equal(conventional.selectedOutsideUpperCredits,0);
 assert.equal(conventional.quality.acceleration.eligible,true);assert.equal(conventional.quality.metrics.outsideFraction,0.625);
 assert.ok(!conventional.quality.publication.reasonCodes.includes('acceleration-not-established'));
 assert.equal(express.selectedOutsideCredits,45);assert.equal(express.selectedUniversityCredits,45);
});
