/** Walden kit: BS in Business Administration (course-based) from the Feb 2026 catalog, the Student Handbook and Walden's own Sophia list. No network. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {loadKit,kitsRoot,root} from './scripts/pathway-factory/lib.mjs';
import {compileKit,serializePublished} from './scripts/pathway-factory/compile.mjs';
import {verifyKit} from './scripts/pathway-factory/verify.mjs';

const waldenCaptureDate='2026-12-06',ID='curriculum-walden-university-bs-business-administration',ROUTE='walden-university-bs-business-administration';
const kit=await loadKit(join(kitsRoot,'walden-university'));
const {doc}=compileKit(kit);
const model=doc.models.find(m=>m.id===ID);
const json=async path=>JSON.parse(await readFile(resolve(root,path),'utf8'));
const norm=t=>String(t||'').normalize('NFKC').replace(/[\u2018\u2019]/g,"'").replace(/[\u201c\u201d]/g,'"').replace(/[\u2013\u2014]/g,'-').replace(/\s+/g,' ').trim().toLowerCase();

test('the Walden kit verifies and publishes exactly content/curricula/walden-university.json',async()=>{
  // Shared Sophia records include ACE captures from December 7. The combined
  // kit review date is separate from Walden's original capture dates.
  assert.deepEqual((await verifyKit(kit,{asOf:'2026-12-13'})).errors,[]);
  assert.equal(serializePublished(doc),await readFile(resolve(root,'content/curricula/walden-university.json'),'utf8'),'stale; run the Walden add script and npm run factory:publish');
  assert.deepEqual(doc.models.map(m=>m.id),[ID,`${ID}-tempo`,'curriculum-walden-university-bs-criminal-justice-tempo','curriculum-walden-university-bs-early-childhood-studies-tempo','curriculum-walden-university-bs-public-health-tempo','curriculum-walden-university-bs-nursing-rn-bsn-tempo','curriculum-walden-university-mba-tempo','curriculum-walden-university-ms-human-resource-management-tempo'],'course-based BSBA plus the five undergraduate and two graduate Tempo Learning® plans');
  for(const program of kit.programs)assert.ok(program.requirements.every(r=>r.quotes?.length&&r.sourceIds.length),`${program.slug}: every requirement cites a quoted source`);
});

test('Walden captures bind their quotes to primary sources, dates and verified hashes',async()=>{
  const own=[...kit.school.sources,...kit.programs.flatMap(program=>program.sources||[])].filter(s=>s.capture);
  assert.ok(own.length>=9);
  const hosts={
    university:['academics.waldenu.edu','academicguides.waldenu.edu','www.waldenu.edu','lgapi-us.libapps.com'],
    accreditor:['www.acenet.edu'],
    provider:['www.sophia.org','cdn2.sophia.org']
  };
  const hashPattern=/^[0-9a-f]{64}$/;
  const text={};
  for(const s of own){
    const url=new URL(s.url);
    assert.equal(url.protocol,'https:',s.id);
    assert.ok(hosts[s.kind]?.includes(url.hostname),s.id);
    assert.match(s.checked,/^2026-12-0[126]$/,s.id);
    const body=await readFile(resolve(root,s.capture));
    const receipt=await json(s.capture.replace(/\.txt$/,'.json'));
    const hash=createHash('sha256').update(body).digest('hex');
    assert.equal(receipt.url,s.url,s.id);
    assert.equal(receipt.status,200,s.id);
    const captureDates=s.checked===waldenCaptureDate?[waldenCaptureDate]:['2026-12-01','2026-12-02'];
    assert.ok(captureDates.includes(receipt.fetchedAt.slice(0,10)),s.id);
    assert.equal(receipt.sha256,hash,s.id);
    if(s.checked!==waldenCaptureDate){
      assert.ok(s.edition,s.id);
      assert.match(s.recheckBy,/^20\d\d-\d\d-\d\d$/,s.id);
      assert.match(s.documentSha256,hashPattern,s.id);
    }
    assert.match(s.captureSha256||s.sha256||s.documentSha256,hashPattern,s.id);
    if(s.documentSha256)assert.equal(s.documentSha256,receipt.documentSha256||hash,s.id);
    if(s.captureSha256||s.sha256)assert.equal(s.captureSha256||s.sha256,hash,s.id);
    if(s.sourceContentHash)assert.equal(s.sourceContentHash,'sha256:'+hash,s.id);
    text[s.id]=norm(body.toString('utf8'));
  }
  let n=0;const walk=o=>{if(Array.isArray(o))o.forEach(walk);else if(o&&typeof o==='object'){if(o.sourceId&&typeof o.text==='string'&&text[o.sourceId]){n++;assert.ok(text[o.sourceId].includes(norm(o.text)),o.sourceId+': '+o.text.slice(0,60));}Object.values(o).forEach(walk);}};
  for(const p of kit.programs)walk(p);walk(kit.equivalencies);
  assert.ok(n>150,'quotes checked: '+n);
});

test('handbook and catalog policies stay exact in quarter credits',()=>{
  assert.equal(model.creditSystem,'quarter');assert.equal(model.totalCredits,181);
  assert.equal(model.requirements.reduce((sum,r)=>sum+r.credits,0),181,'real units add up to the degree');
  assert.equal(model.externalMaxCredits,135);assert.equal(model.institutionMinCredits,45);assert.equal(model.upperMinCredits,60);
  assert.deepEqual(model.requirements.filter(r=>r.institutionalOnly).map(r=>r.id).sort(),['busi-4925','hmnt-1001'],'HMNT 1001 and the capstone are taken at Walden');
  const outside=model.requirements.flatMap(r=>(r.options||[]).filter(o=>o.provider!=='University'));
  assert.ok(outside.length>0&&outside.every(o=>o.provider==='Sophia'),'outside options come only from Walden’s own Sophia list');
  assert.ok(outside.every(o=>o.upper===false),'Sophia credit never counts toward the 60 upper-level credits');
  const upperPlaced=model.requirements.filter(r=>r.upper).flatMap(r=>(r.options||[]).filter(o=>o.provider==='Sophia'));
  assert.deepEqual(upperPlaced.filter(o=>o.evidence==='conditional').map(o=>o.receivingCode).sort(),['BUSI 3010','HRMG 3001','MRKT 3001']);
  const publishedUpperPlacement=upperPlaced.filter(o=>o.evidence==='published');
  assert.equal(publishedUpperPlacement.length,1);
  const [finance]=publishedUpperPlacement;
  assert.equal(finance.code,'SOPH-0033');
  assert.equal(finance.receivingCode,'FNCE 3001');
  assert.equal(finance.credits,5);
  assert.equal(finance.creditSystem,'quarter');
  assert.equal(finance.sourceCredits,3);
  assert.equal(finance.sourceCreditSystem,'semester');
  assert.equal(finance.sourceUpper,false);
  assert.equal(finance.upper,false);
  assert.deepEqual(finance.mappingEvidence.sourceIds,['walden-course-bsba-oda-finance-award-20261206']);
  assert.deepEqual(finance.degreePlacementEvidence.sourceIds,['walden-course-bsba-degree-20261206','walden-course-bsba-oda-finance-award-20261206']);
  assert.deepEqual(finance.identitySourceIds,['walden-course-bsba-soph-0033-ace-20261206','walden-course-bsba-soph-0033-offer-20261206','walden-course-bsba-soph-0033-syllabus-20261206']);
  assert.ok(model.requirements.filter(r=>!r.upper).flatMap(r=>(r.options||[]).filter(o=>o.provider==='Sophia')).every(o=>o.evidence==='published'),'every other row is a published school-list match');
});

test('take-next keeps the capstone last',()=>{
  const cap=model.requirements.find(r=>r.id==='busi-4925');
  assert.equal(cap.prerequisites.length,model.requirements.length-1);
});

test('the reviewed baseline uses course-based tuition and excludes conditional transfers',async()=>{
  assert.equal(model.pricing.amount,360);assert.equal(model.pricing.period,'quarter credit');
  const rates=await json('dist/data/plan-estimate-rates.json'),entry=rates.entries.find(e=>e.modelIds.includes(ID));
  assert.equal(entry.tuition.rate,360);assert.equal(entry.feesPerTerm,185);assert.equal(entry.creditSystem,'quarter');
  assert.ok(entry.missing.some(m=>/3\/1\/2027/.test(m)),'the higher March 2027 rate is disclosed');
  const plan=(await json('dist/data/plan-library-index.json')).plans[ROUTE];
  assert.equal(plan.tier,'reviewed');assert.equal(plan.published,true);
  assert.deepEqual(plan.questions,[]);
  assert.deepEqual(plan.start,{outside:95,university:86,total:181});
  const baselines=await json('dist/data/baseline-index.json');
  const baseline=Object.values(baselines.baselines).find(row=>row.modelId===ID&&row.pathwayId===ROUTE);
  assert.equal(baseline.rows.find(row=>row.requirementId==='fnce-3001').optionId,'sophia-soph-0033-fnce-3001');
  for(const id of ['busi-3010','hrmg-3001','mrkt-3001'])assert.equal(baseline.rows.find(row=>row.requirementId===id).provider,'University');
  assert.equal(plan.fit.tuitionLabel,'$360 per quarter credit');
  assert.ok(plan.estimate.min>86*360&&plan.estimate.max>=plan.estimate.min);
});
