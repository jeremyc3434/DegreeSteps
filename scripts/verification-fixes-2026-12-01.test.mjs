// Verification fixes 2026-12-01: evidence-based resolutions need quotes from captured official pages,
// school-wide pre-approval steps become student tasks, and the plans they unblock stay unblocked.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {normalizeText} from './pathway-factory/lib.mjs';
import {classifyModelFindings,EVIDENCE_RESOLUTIONS} from './pathway-quality.mjs';
import {SCHOOL_STUDENT_TASKS,applySchoolStudentTasks} from './school-student-tasks.mjs';

const root=resolve(import.meta.dirname,'..'),list=v=>Array.isArray(v)?v:[];
const read=async path=>JSON.parse(await readFile(join(root,path),'utf8'));
const captureText=async path=>normalizeText(await readFile(join(root,path),'utf8'));

test('every school pre-approval quote is printed in its captured catalog page',async()=>{
  for(const task of SCHOOL_STUDENT_TASKS){
    assert.ok(task.source.url.startsWith('https://'),task.id);
    assert.ok((await captureText(task.source.capture)).includes(normalizeText(task.quote)),task.id+' quote must be in '+task.source.capture);
    assert.ok(task.message.includes(task.quote.slice(-60))||task.message.includes('Request to Pursue Courses at Another Institution'),task.id+' message must carry the school’s wording');
  }
});

test('school tasks are added once, only for the matching school, level and plans with outside courses',()=>{
  const model={school:'Liberty University',level:'bachelor',sources:[],unresolved:['x'],requirements:[{id:'a',options:[{provider:'Sophia',code:'SOPH-1'}]}]};
  const once=applySchoolStudentTasks(model),twice=applySchoolStudentTasks({...model,...once});
  assert.equal(once.unresolved.filter(note=>note.id==='liberty-future-course-request').length,1);
  assert.deepEqual(twice.unresolved,once.unresolved);assert.equal(once.sources.length,1);
  const note=once.unresolved.at(-1);
  assert.deepEqual([note.owner,note.status,note.kind],['student','personal-task','school-preapproval']);
  assert.deepEqual(applySchoolStudentTasks({...model,school:'Other University'}),{});
  assert.deepEqual(applySchoolStudentTasks({...model,level:'master'}),{});
  assert.deepEqual(applySchoolStudentTasks({...model,requirements:[{id:'a',options:[{provider:'University',code:'BUSI 101'}]}]}),{});
  assert.equal(model.unresolved.length,1,'the input model is not modified');
});

test('an evidence-based resolution without its quote or linked source stays blocking',()=>{
  const source={id:'s',url:'https://example.edu/policy',checked:'2026-12-01'};
  const base={id:'m',school:'Example',sources:[source],requirements:[]};
  const quoted={field:'alternativeMaxCredits',status:'resolved',resolution:'no-separate-limit-published',sourceIds:['s'],quotes:[{sourceId:'s',text:'A quote.'}]};
  const codes=model=>classifyModelFindings(model,{asOf:'2026-12-01'}).filter(item=>item.blocking).map(item=>item.code);
  assert.deepEqual(codes({...base,policyReview:[quoted]}),[]);
  assert.deepEqual(codes({...base,policyReview:[{...quoted,quotes:[]}]}),['policy-unresolved']);
  assert.deepEqual(codes({...base,policyReview:[{...quoted,quotes:[{sourceId:'other',text:'A quote.'}]}]}),['policy-unresolved']);
  assert.deepEqual(codes({...base,sources:[{...source,url:'http://example.edu'}],policyReview:[quoted]}),['policy-unresolved']);
  assert.deepEqual(codes({...base,policyReview:[{...quoted,resolution:'some-other-review'}],}),[],'other resolved reviews keep their existing treatment');
  const note={id:'n',status:'resolved',resolution:'non-binding-for-plan',sourceIds:['s'],message:'Does not change this plan.'};
  assert.deepEqual(codes({...base,unresolved:[{...note,quotes:[{sourceId:'s',text:'A quote.'}]}]}),[]);
  assert.deepEqual(codes({...base,unresolved:[note]}),['unresolved-research']);
});

test('every evidence-based resolution in a pathway kit quotes its captured official source',async()=>{
  let checked=0;
  for(const school of await readdir(join(root,'content/pathway-kits'))){
    let kit;try{kit=await read(`content/pathway-kits/${school}/school.json`);}catch{continue;}
    const sources=new Map(list(kit.sources).map(source=>[source.id,source]));
    let programs=[];try{programs=(await readdir(join(root,`content/pathway-kits/${school}/programs`))).filter(name=>name.endsWith('.json'));}catch{}
    for(const name of programs){
      const program=await read(`content/pathway-kits/${school}/programs/${name}`),own=new Map(list(program.sources).map(source=>[source.id,source]));
      const items=[...list(program.modelFields?.policyReview),...list(program.modelFields?.unresolved)].filter(item=>item&&typeof item==='object'&&EVIDENCE_RESOLUTIONS.includes(item.resolution));
      for(const item of items){
        assert.ok(list(item.quotes).length,`${school}/${name}: ${item.field||item.id} needs a quote`);
        for(const quote of item.quotes){
          const source=own.get(quote.sourceId)||sources.get(quote.sourceId);
          assert.ok(source?.url?.startsWith('https://'),`${school}/${name}: ${quote.sourceId} needs an official https source`);
          assert.ok(source.capture,`${school}/${name}: ${quote.sourceId} needs a capture`);
          assert.ok((await captureText(source.capture)).includes(normalizeText(quote.text)),`${school}/${name}: quote not in ${source.capture}: ${quote.text}`);
          checked++;
        }
      }
    }
  }
  assert.ok(checked>=30,'expected the Excelsior, Liberty, Columbia Southern and Bellevue resolutions; checked '+checked);
});

test('published plans carry the Liberty Future Course Request and Strayer pre-approval tasks',async()=>{
  const registry=await read('dist/data/curriculum-registry.json');
  const counts={'Liberty University':0,'Strayer University':0};
  for(const path of new Set(registry.models.filter(entry=>entry.path.startsWith('data/curricula/')&&counts[entry.school]!==undefined).map(entry=>entry.path))){
    const doc=await read('dist/'+path);
    for(const model of list(doc.models||[doc])){
      if(counts[model.school]===undefined)continue;
      const id=model.school==='Liberty University'?'liberty-future-course-request':'strayer-request-to-pursue-courses';
      const note=list(model.unresolved).find(item=>item?.id===id);
      assert.ok(note,model.id+' needs '+id);
      assert.ok(note.sourceIds.every(sourceId=>model.sources.some(source=>source.id===sourceId&&source.url.startsWith('https://'))),model.id+' task source');
      counts[model.school]++;
    }
  }
  assert.ok(counts['Liberty University']>=22,'Liberty plans: '+counts['Liberty University']);
  assert.equal(counts['Strayer University'],8);
});

test('plans whose only blockers were documented policy answers are buildable; genuine questions stay blocked',async()=>{
  const index=await read('dist/data/publication-index.json');
  const buildable=new Set([...index.plans,...index.confirmationPlans].map(plan=>plan.modelId));
  for(const id of ['curriculum-excelsior-bs-business-no-concentration','curriculum-excelsior-bs-liberal-arts-no-concentration','curriculum-excelsior-bs-psychology','curriculum-columbia-southern-b-s-accounting','curriculum-umgc-bachelor-of-arts-in-history','curriculum-umgc-bachelor-of-science-in-social-science','curriculum-champlain-marketing-management','curriculum-liberty-accounting-aa-online','curriculum-liberty-computer-science-general-residential'])
    assert.ok(buildable.has(id),id+' should be buildable');
  for(const id of ['curriculum-champlain-integrated-studies','curriculum-liberty-business-aa-online','curriculum-liberty-psychology-aa-online','curriculum-liberty-accounting-bs-residential'])
    assert.ok(!buildable.has(id),id+' still has a genuine open question');
});
