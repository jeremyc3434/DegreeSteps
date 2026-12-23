import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import test from 'node:test';
import Planner from './dist/planner.js';
import {compileKit} from './scripts/pathway-factory/compile.mjs';
import {kitsRoot,loadKit,root} from './scripts/pathway-factory/lib.mjs';
import {verifyKit} from './scripts/pathway-factory/verify.mjs';
import {assessPathwayQuality} from './scripts/pathway-quality.mjs';

const asOf='2026-12-19',kit=await loadKit(join(kitsRoot,'snhu'));
const {doc}=compileKit(kit).documents.find(item=>item.path==='content/curricula/snhu-pathway-kit.json');
const plain=html=>html.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim();

const expected=[
  {slug:'ba-psychology',ext:84,inst:36,majInst:24,rule:/PSY within the range of course numbers 200 - 499/},
  {slug:'bs-information-technologies',ext:75,inst:45,majInst:30,rule:/15 credit\(s\) from CIS, CS, CYB, DAD, DAT, GAM, IT, MAT, or MIS/},
  {slug:'bs-healthcare-administration',ext:63,inst:57,majInst:36,rule:/9 credit\(s\) from CHE, HCM, HIM, IHP, OL, PHE, or QSO/},
  {slug:'bs-criminal-justice',ext:72,inst:48,majInst:36,rule:/12 credit\(s\) from ATH, CJ, COM, HSE, JUS, POL, PSY, or SOC/}
];

test('SNHU December 2026 undergraduate plans verify cleanly and pass publication quality',async()=>{
  assert.deepEqual((await verifyKit(kit,{asOf})).errors,[]);
  for(const item of expected){
    const model={...doc.models.find(entry=>entry.id==='curriculum-snhu-'+item.slug),sources:doc.sources};
    const route={...doc.routes.find(entry=>entry.id==='snhu-'+item.slug),modelId:model.id};
    const src=model.sources.find(s=>s.id==='snhu-catalog-fall-2026-'+item.slug);
    const body=readFileSync(join(root,src.capture),'utf8');
    assert.equal(createHash('sha256').update(body).digest('hex'),src.captureSha256,item.slug);
    assert.match(plain(JSON.parse(body).rulesRequirements),item.rule,item.slug);
    for(const allowConditional of [true,false]){
      const plan=Planner.generate(model,{providers:model.defaultProviders,allowConditional,priority:'transfer',completed:[]});
      assert.deepEqual(plan.validation.errors,[],item.slug+' cond='+allowConditional);
      assert.equal(assessPathwayQuality({model,plan,route,asOf}).publication.ready,true,item.slug+' cond='+allowConditional);
      assert.deepEqual([plan.totals.accounted,plan.totals.external,plan.totals.institutional,plan.totals.majorInstitutional],[120,item.ext,item.inst,item.majInst],item.slug);
      assert.equal(plan.rows.length,40,item.slug);
      assert(plan.rows.every(row=>row.status==='planned'&&!row.selectionRequired&&row.option.evidence==='published'),item.slug);
      const receiving=row=>row.option.receivingCode||row.option.code;
      assert.equal(new Set(plan.rows.map(receiving)).size,40,item.slug);
      assert.equal(plan.sequence.some(step=>step.executionBlocked),false,item.slug);
    }
  }
});
