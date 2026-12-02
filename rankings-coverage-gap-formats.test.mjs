/** Coverage gap fill (2026-12-01): Capella FlexPath, Walden Tempo, UMPI YourPace, Dallas College BAS Management and WGU master's formats. No network. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
const root=import.meta.dirname,json=async p=>JSON.parse(await readFile(resolve(root,p),'utf8'));
const norm=t=>String(t).normalize('NFKC').replace(/[\u2018\u2019]/g,"'").replace(/[\u201c\u201d]/g,'"').replace(/[\u2013\u2014]/g,'-').replace(/\s+/g,' ').trim().toLowerCase();
const FILE='content/research/coverage-gap-formats-2026-12-01.json';

test('every format quote and program line is retained verbatim in its official capture, with full provenance',async()=>{
  const doc=await json(FILE);
  for(const s of doc.schools){const text={};
    for(const src of s.sources){
      assert.ok(src.url&&src.edition&&src.checkedOn==='2026-12-01'&&/^[0-9a-f]{64}$/.test(src.sha256)&&/^20\d\d-\d\d-\d\d$/.test(src.recheckBy),src.id);
      assert.equal((await json(src.capturePath.replace(/\.txt$/,'.json'))).sha256,src.sha256,src.id+' hash');
      text[src.id]=norm(await readFile(resolve(root,src.capturePath),'utf8'));
      for(const q of src.quotes)assert.ok(text[src.id].includes(norm(q)),src.id+': '+q);}
    for(const p of s.programs){assert.ok(['self-paced','competency-subscription'].includes(p.paceModel));assert.ok(p.notes.some(n=>/^Format opportunity only/.test(n)),p.id);for(const e of p.evidence)assert.ok(text[e.sourceId].includes(norm(e.text)),p.id+': '+e.text);}
  }
});

test('the gap programs are all recorded: 38 Capella FlexPath, 7 Walden Tempo, 18 UMPI YourPace, Dallas BASM, WGU master’s',async()=>{
  const doc=await json(FILE),n=id=>doc.schools.find(s=>s.id===id).programs.length;
  assert.equal(n('capella'),38);assert.equal(n('walden-university'),7);assert.equal(n('umpi'),18);assert.equal(n('ipeds-224615'),1);assert.ok(n('wgu')>=10);
  const umpi=doc.schools.find(s=>s.id==='umpi');assert.ok(!umpi.programs.some(p=>/\(UMF|UMFK\)/.test(p.title)),'other UMS campuses are not counted as UMPI');
});

test('Rankings shows documented formats at each degree level, as a format opportunity and never a pace prediction',async()=>{
  const data=await json('dist/data/college-rankings.json'),defs=data.factDefinitions;
  const accel=id=>{const s=data.schools.find(x=>x.id===id);return s.facts.map(f=>({...defs[f.definitionId],value:f.value})).filter(f=>f.dimension==='acceleration'&&f.value===100);};
  const levels=id=>new Set(accel(id).flatMap(f=>f.levels));
  assert.deepEqual([...levels('capella')].sort(),['bachelor','doctorate','graduate']);
  assert.ok(levels('wgu').has('graduate'));assert.ok(levels('umpi').has('graduate')&&levels('umpi').has('associate'));
  assert.ok(levels('ipeds-224615').has('bachelor'));
  for(const id of ['capella','wgu','umpi','ipeds-224615'])for(const f of accel(id))assert.match(f.note,/not predict|not a promised|format opportunity/i);
});
