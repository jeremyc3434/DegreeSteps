/** Rankings acceleration evidence: Purdue Global ExcelTrack (catalog-listed) and South College CBE scope; browser-friendly PDF links. No network. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createRequire} from 'node:module';
import {browserSourceUrl} from './scripts/browser-source-url.mjs';
const root=import.meta.dirname,json=async p=>JSON.parse(await readFile(resolve(root,p),'utf8'));
const norm=t=>String(t).normalize('NFKC').replace(/[\u2018\u2019]/g,"'").replace(/[\u201c\u201d]/g,'"').replace(/[\u2013\u2014]/g,'-').replace(/\s+/g,' ').trim().toLowerCase();

test('capture page ranges become #page=N links; other URLs are untouched',()=>{
  assert.equal(browserSourceUrl('https://www.tiffin.edu/a.pdf#pages=28,50'),'https://www.tiffin.edu/a.pdf#page=28');
  assert.equal(browserSourceUrl('https://uiu.edu/c.pdf#pages=25-28,234-239'),'https://uiu.edu/c.pdf#page=25');
  assert.equal(browserSourceUrl('https://x.edu/c.pdf#pages=1,15-16,21&columns=2'),'https://x.edu/c.pdf#page=15','a leading cover page is skipped');
  assert.equal(browserSourceUrl('https://x.edu/c.pdf#pages=1-4&columns=2'),'https://x.edu/c.pdf#page=1');
  assert.equal(browserSourceUrl('https://x.edu/policy#transfer'),'https://x.edu/policy#transfer');
  assert.equal(browserSourceUrl(''),'');
});

test('no public Rankings source link keeps the capture-only #pages= fragment',async()=>{
  const data=await json('dist/data/college-rankings.json');
  assert.equal((JSON.stringify(data).match(/#pages=/g)||[]).length,0);
  assert.ok(!(await readFile(resolve(root,'dist/rankings/index.html'),'utf8')).includes('#pages='));
  const tiffin=data.schools.find(s=>/Tiffin/.test(s.name));
  assert.ok(tiffin.sources.some(s=>/2026_27-Academic-Bulletin\.pdf#page=28$/.test(s.url)));
});

test('every Purdue Global and South College quote is retained verbatim in its capture',async()=>{
  const doc=await json('content/research/cbe-formats-2026-12-01.json'),pg=doc.schools[0];
  const text={};for(const s of pg.sources){assert.ok(s.url&&s.edition&&s.checkedOn==='2026-12-01'&&/^[0-9a-f]{64}$/.test(s.sha256)&&/^20\d\d-\d\d-\d\d$/.test(s.recheckBy),s.id);text[s.id]=norm(await readFile(resolve(root,s.capturePath),'utf8'));for(const q of s.quotes)assert.ok(text[s.id].includes(norm(q)),s.id+': '+q);}
  assert.match(pg.sources[0].documentSha256,/^[0-9a-f]{64}$/,'catalog PDF hash');
  for(const p of pg.programs)for(const e of p.evidence)assert.ok(text[e.sourceId].includes(norm(e.text)),p.id+': '+e.text);
  const south=doc.checks[0],st=norm(await readFile(resolve(root,south.capturePath),'utf8'));
  assert.equal(south.state,'not-found');for(const q of south.quotes)assert.ok(st.includes(norm(q)),q);
});

test('Purdue Global gets catalog-listed ExcelTrack format facts at both levels; South stays graduate and doctorate only (catalog-sourced DBA); no pace prediction',async()=>{
  const data=await json('dist/data/college-rankings.json'),defs=data.factDefinitions;
  const accel=s=>s.facts.map(f=>defs[f.definitionId]||f).filter(f=>f.dimension==='acceleration');
  const pg=data.schools.find(s=>s.id==='purdue-global'),south=data.schools.find(s=>s.id==='south-college');
  const pgLevels=new Set(accel(pg).flatMap(f=>f.levels));assert.deepEqual([...pgLevels].sort(),['bachelor','graduate']);
  assert.ok(accel(pg).every(f=>f.modalities.join()==='online'&&f.sourceIds.includes('purdue-global-catalog-2026-27-exceltrack')&&/Format opportunity only/.test(f.note)));
  assert.deepEqual([...new Set(accel(south).flatMap(f=>f.levels))].sort(),['doctorate','graduate']);
  assert.ok(accel(south).filter(f=>f.levels.includes('doctorate')).every(f=>f.sourceIds.includes('south-catalog-2026-dba')&&/not a completion prediction/.test(f.note)),'South doctorate format comes from the DBA catalog entry');
  const R=createRequire(import.meta.url)('./dist/rankings-engine.js');
  const row=R.profile(data,'purdue-global',{level:'bachelor'});assert.ok(row.rating.coverage>55,'acceleration is now documented for the bachelor cohort');
});
