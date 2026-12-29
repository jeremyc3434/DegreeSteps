'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const data=require('./dist/data/savings-assessment.json');
const {assess,shortlist}=require('./dist/savings-assessment-engine.js');
const library=require('./dist/data/plan-library-index.json');
const rates=require('./dist/data/plan-estimate-rates.json');
const catalog=require('./dist/data/publication-index.json');
const plan=id=>data.plans.find(item=>item.id===id);

test('assessment uses only the reviewed public undergraduate routes with their exact receiving units, pages and prices',()=>{
  assert.equal(data.asOf,[library.asOf,require('./dist/data/plan-estimate-rates.json').checkedOn].sort().at(-1));
  assert.deepEqual(data.subjects,library.subjects);
  const eligible=Object.entries(library.plans).filter(([,entry])=>entry.published&&entry.page&&entry.tier==='reviewed'&&['bachelor','associate'].includes(entry.level));
  assert.deepEqual(data.plans.map(p=>p.id).sort(),eligible.map(([id])=>id).sort());
  assert.equal(assess(data).length,data.plans.length);
  for(const item of data.plans){
    const source=library.plans[item.id];
    assert(catalog.plans.some(plan=>plan.modelId===source.modelId&&plan.publicationReady&&plan.routeIds.includes(item.id)));
    assert.equal(item.page,source.page);
    assert.equal(item.builder,'/portal.html?usePlan='+item.id);
    assert.equal(item.creditSystem,source.fit.creditSystem);
    assert.equal(item.modality,source.fit.modality);
    assert.deepEqual({outside:item.outside,university:item.university,total:item.total},source.start);
    assert.deepEqual(item.estimate,source.estimate?{min:source.estimate.min,max:source.estimate.max,partial:!!source.estimate.partial}:null);
    const timing=source.timing;
    const months=bound=>Math.ceil(Math.round((timing.outsideMonths[bound]+timing.universityTerms[bound]*timing.termMonths)*100)/100);
    assert.deepEqual(item.duration,timing?.termMonths?{min:months('min'),max:months('max')}:null,item.id);
    assert(item.sources.length>0);
    for(const link of item.sources){
      assert.equal(new URL(link.url).protocol,'https:');
      assert.match(link.checkedOn,/^\d{4}-\d{2}-\d{2}$/);
      assert(link.label.length);
    }
    for(const fact of source.fit.programRequirements||[]){
      if(fact.prominent)assert(item.caveats.includes(fact.detail),item.id+' must disclose '+fact.label);
    }
    if(!item.outside||!item.estimate||item.estimate.partial){
      assert.equal(item.savings,null);
      assert.equal(item.fullCost,null);
      assert(item.caveats.length);
    }
  }
});

test('budget and months compare the same full route at the boundaries of both planning ranges',()=>{
  const wgu=plan('wgu-catalog-ecceaa488637ac83');
  const single={...data,plans:[wgu]};
  assert.deepEqual(wgu.duration,{min:19,max:36}); // 7–12 months outside plus 2–4 six-month terms.
  assert.deepEqual(assess(single)[0].fit,{budget:null,months:null});
  assert.deepEqual(assess(single,{budget:'',months:null}),assess(single));
  for(const [budget,months,status] of [
    [String(wgu.estimate.max),'36','within'],[1000000,120,'within'],
    [wgu.estimate.min,19,'possible'],[wgu.estimate.max-0.01,35,'possible'],
    [wgu.estimate.min-0.01,18,'over'],[0,1,'over']
  ]){
    const result=assess(single,{budget,months,credits:90})[0];
    assert.deepEqual(result.fit,{budget:status,months:status});
    assert.equal(result.overlap,null);
    assert.deepEqual(result.duration,wgu.duration);
    assert.deepEqual(result.estimate,wgu.estimate);
  }
  for(const invalid of [{budget:'$500'},{budget:-1},{budget:true},{budget:Infinity},{budget:1000001},{months:0},{months:121},{months:'2.5'},{months:NaN},{months:[1]}]){
    assert.deepEqual(assess(data,invalid),[]);
  }
});

test('partial, outdated and unavailable evidence cannot establish a fit',()=>{
  const fit=p=>assess({...data,plans:[p]},{budget:100000,months:120})[0].fit;
  const partial=plan('columbia-southern-a-s-business-reviewed-2026');
  assert.deepEqual(fit(partial),{budget:'unknown',months:'within'});
  const campus=plan('liberty-business-residential');
  assert.deepEqual(fit(campus),{budget:'within',months:'unknown'});
  assert.deepEqual(fit({...partial,duration:undefined,estimate:null}),{budget:'unknown',months:'unknown'});
  assert.deepEqual(fit({...campus,duration:{min:25,max:12}}),{budget:'within',months:'unknown'});
  assert.deepEqual(fit({...plan('wgu-catalog-ecceaa488637ac83'),reviewPending:true}),{budget:'unknown',months:'unknown'});
});

test('a combined fit comes first even when a page was pinned, with every option still available',()=>{
  const missed=plan('liberty-business-residential'),both=plan('uagc-ba-business-administration'),possible=plan('wgu-catalog-ecceaa488637ac83');
  const subset={...data,plans:[missed,both,possible]};
  const options={subject:'business',level:'bachelor',planId:missed.id,credits:45};
  assert.equal(assess(subset,options)[0].id,missed.id);
  const results=assess(subset,{...options,budget:20000,months:30});
  assert.deepEqual(results.map(r=>r.id),[both.id,possible.id,missed.id]);
  assert.deepEqual(results.map(r=>r.fit),[
    {budget:'within',months:'within'},{budget:'within',months:'possible'},{budget:'over',months:'unknown'}
  ]);
  assert.equal(results[0].overlap.matched,45);
  assert.deepEqual(results[0].estimate,both.estimate);
  assert.deepEqual(results[0].duration,both.duration);
  assert.deepEqual(results[0].savings,both.savings);
  assert.equal(assess(subset,{budget:10000})[0].id,possible.id);
  assert.equal(assess(subset,{months:27})[0].id,both.id);
  assert.equal(assess(subset,{budget:1,months:1}).length,3);
  for(const p of data.plans){
    assert.equal(assess(data,{planId:p.id,subject:p.subjects[0],level:p.level,modality:p.modality})[0].id,p.id);
  }
});

test('45 semester credits replace at most 45 proposed outside slots, without repricing the full route or assigning credit',()=>{
  const before=JSON.stringify(data),args={subject:'business',modality:'campus'};
  const item=assess(data,{...args,credits:45})[0],base=plan(item.id);
  assert.equal(item.id,'liberty-business-residential');
  assert.deepEqual(item.overlap,{matched:45,remainingOutside:item.outside-45,remainingTotal:item.total-45});
  assert.equal(item.overlap.remainingOutside+item.university,item.overlap.remainingTotal);
  assert.deepEqual(item.estimate,base.estimate);
  assert.deepEqual(item.savings,base.savings);
  assert.equal(assess(data,{...args,credits:'44.99'})[0].overlap.remainingTotal,75.01);
  assert.equal(assess(data,{...args,credits:'.5'})[0].overlap.matched,0.5);
  const over=assess(data,{...args,credits:180})[0];
  assert.deepEqual(over.overlap,{matched:over.outside,remainingOutside:0,remainingTotal:over.university});
  for(const credits of [0,null,undefined,''])assert.equal(assess(data,{...args,credits})[0].overlap,null);
  for(const route of assess(data,{credits:45})){
    if(route.creditSystem!=='semester'||!route.outside)assert.equal(route.overlap,null);
    if(route.creditSystem==='quarter')assert.equal(route.unitLabel,'quarter credits');
    if(route.creditSystem==='competency-unit')assert.equal(route.unitLabel,'competency units');
  }
  assert.equal(JSON.stringify(data),before);
});

test('a pinned route stays inside explicitly requested study, school, degree and modality limits',()=>{
  const planId='wgu-catalog-ecceaa488637ac83';
  assert.equal(assess(data,{planId,subject:'business'})[0].id,planId);
  assert(assess(data,{planId,modality:'campus'}).every(item=>item.id!==planId&&item.modality==='campus'));
  assert(assess(data,{school:'Western Governors University',level:'bachelor',subject:'business',credits:'45'})
    .every(item=>item.school==='Western Governors University'&&item.level==='bachelor'&&item.subjects.includes('business')));
  assert.deepEqual(assess(data,{school:'Western Governors University',modality:'campus'}),[]);
  for(const options of [{subject:'abc'},{subject:'__proto__'},{modality:'hybrid'},{level:'master'},{credits:-1},{credits:181},{credits:'forty-five'},{credits:true},{credits:NaN}]){
    assert.deepEqual(assess(data,options),[]);
  }
  const incomplete=assess(data,{level:'bachelor',subject:'business'}).filter(p=>p.outside>0);
  const firstPartial=incomplete.findIndex(p=>p.estimate?.partial);
  assert(firstPartial>0);
  assert(incomplete.slice(firstPartial).every(p=>p.estimate?.partial||!p.estimate));
});

test('flat-term comparison pairs the same university load before and after transfer, including fees and outside spend',()=>{
  const item=plan('liberty-business-residential'),entry=rates.entries.find(e=>e.modelIds.includes(library.plans[item.id].modelId));
  assert.equal(entry.tuition.type,'banded-term');
  const charges=(units,load)=>{
    const {bandMin,termRate,partTimeRate}=entry.tuition;
    const terms=Math.ceil(units/load),last=units-(terms-1)*load;
    return entry.oneTimeFees+terms*entry.feesPerTerm+(terms-1)*termRate+
      (last<bandMin?last*partTimeRate:termRate);
  };
  const loads=Array.from({length:entry.pace.defaultMax-entry.pace.defaultMin+1},(_,i)=>entry.pace.defaultMin+i);
  const full=loads.map(load=>charges(item.total,load));
  const after=loads.map(load=>charges(item.university,load));
  const outsideLow=item.estimate.min-Math.min(...after),outsideHigh=item.estimate.max-Math.max(...after);
  assert(outsideHigh>=outsideLow&&outsideLow>0);
  const avoided=full.map((price,i)=>price-after[i]);
  assert.deepEqual(item.fullCost,{min:Math.min(...full),max:Math.max(...full)});
  assert.deepEqual(item.savings,{min:Math.min(...avoided)-outsideHigh,max:Math.max(...avoided)-outsideLow});
  assert.notEqual(item.savings.max,item.fullCost.max-item.estimate.min);
});

test('browser engine is pure, rejects invalid routes and needs no student data or network',()=>{
  const context={};
  vm.runInNewContext(fs.readFileSync(require.resolve('./dist/savings-assessment-engine.js'),'utf8'),context);
  const options={subject:'technology',modality:'online',credits:60};
  assert.equal(JSON.stringify(context.DegreeSavingsAssessment.assess(data,options)),JSON.stringify(assess(data,options)));
  const request={...options,level:'bachelor',priority:'cost'};
  assert.deepEqual(JSON.parse(JSON.stringify(context.DegreeSavingsAssessment.shortlist(data,request))),shortlist(data,request));
  const base=plan('liberty-business-residential');
  for(const patch of [{total:1},{outside:-5},{creditSystem:'hours'},{page:'https://example.org/'},{builder:'//example.org/'},{estimate:{...base.estimate,partial:true}}]){
    assert.deepEqual(assess({...data,plans:[{...base,...patch}]}),[]);
  }
});

test('an empty search offers only the smallest changes and keeps credits conditional',()=>{
  const {alternatives}=require('./dist/savings-assessment-engine.js');
  const request=Object.freeze({subject:'faith',modality:'campus',credits:45,budget:15000,months:30});
  assert.deepEqual(assess(data,request),[]);
  const choices=alternatives(data,request);
  assert.deepEqual(choices.map(c=>c.changes),[['modality'],['subject']]);
  assert.deepEqual(choices[0].plans,assess(data,{...request,modality:'online'}));
  assert.deepEqual(choices[1].plans,assess(data,{...request,subject:''}));
  assert(choices[0].plans.some(p=>p.overlap?.matched>0));
  assert(choices[1].plans.every(p=>p.modality==='campus'));
  assert.deepEqual(alternatives(data,{...request,modality:'online'}),[]);
  for(const invalid of [{months:0},{budget:'abc'},{credits:500},{subject:'bogus'},{school:'Unavailable'},{level:'invalid'},{modality:'invalid'}]){
    assert.deepEqual(alternatives(data,{...request,...invalid}),[]);
  }
});

test('every suggested change leads to exactly the public plans it promises',()=>{
  const {alternatives}=require('./dist/savings-assessment-engine.js');
  const schools=['',...new Set(data.plans.map(plan=>plan.school))];
  const defaults={school:'',subject:'',modality:'either',level:'either'};
  for(const school of schools)for(const subject of Object.keys(data.subjects))
    for(const modality of ['campus','online'])for(const level of ['associate','bachelor']){
      const input={school,subject,modality,level,credits:37};
      const matched=assess(data,input),options=alternatives(data,input);
      if(matched.length){assert.equal(options.length,0);continue;}
      assert(options.length>0 && options.length<=3);
      const seen=new Set();
      for(const {changes,plans} of options){
        const expanded={...input};
        for(const field of changes)expanded[field]=defaults[field];
        assert.deepEqual(plans,assess(data,expanded));
        for(const field of changes)assert.equal(assess(data,{...expanded,[field]:input[field]}).length,0);
        for(const plan of plans){
          assert(!seen.has(plan.id));
          seen.add(plan.id);
          assert.equal(plan.builder,'/portal.html?usePlan='+plan.id);
        }
      }
    }
});

test('a single unreachable limit surfaces the smallest known overrun without treating partial costs as cheaper',()=>{
  for(const [options,field] of [[{budget:0},'estimate'],[{months:1},'duration']]){
    const rows=assess(data,options),known=rows.filter(r=>Object.values(r.fit).includes('over'));
    assert(known.length>1);
    assert.equal(rows[0][field].min,Math.min(...known.map(r=>r[field].min)));
  }
});

function syntheticRoute(id,changes={}){
  return {id,title:'Business',school:'College',subjects:['business'],level:'bachelor',modality:'online',
    page:'/degree-plans/'+id+'/',builder:'/portal.html?usePlan='+id,
    creditSystem:'semester',total:120,outside:65,university:55,
    estimate:{min:5000,max:9000,partial:false},duration:{min:4,max:10},
    checkedOn:'2026-11-01',sources:[{label:'Catalog',url:'https://example.edu/catalog',checkedOn:'2026-11-01'}],
    ...changes};
}
const shortlistInput={level:'bachelor',subject:'business',modality:'online',priority:'cost'};
test('shortlists compare high ends and receiving-unit shares, with stable ties and isolated evidence',()=>{
  const plans=[
    syntheticRoute('quarter',{creditSystem:'quarter',total:180,outside:80,university:100,estimate:{min:1,max:15000,partial:false},duration:null}),
    syntheticRoute('semester'),
    syntheticRoute('competency',{creditSystem:'competency-unit',total:110,outside:58,university:52,duration:{min:3,max:18}}),
    syntheticRoute('partial',{total:100,outside:55,university:45,estimate:{min:1000,max:2000,partial:true},duration:{min:1,max:18}}),
    syntheticRoute('no-evidence',{outside:0,university:120,estimate:null,duration:{min:4,max:3}}),
    syntheticRoute('associate',{level:'associate'}),
    syntheticRoute('different-subject',{subjects:['faith']}),
    syntheticRoute('campus',{modality:'campus'})
  ];
  for(const [priority,rankable,expected] of [
    ['cost',3,['competency','semester','quarter']],
    ['time',3,['semester','competency','partial']],
    ['outside',4,['partial','semester','competency']]
  ]){
    const options={...shortlistInput,priority,planId:'quarter',credits:55,months:9,budget:1};
    const result=shortlist({...data,plans},options);
    assert.equal(result.total,5);
    assert.equal(result.rankable,rankable);
    assert.deepEqual(result.plans.map(p=>p.id),expected);
    assert(result.plans.every(p=>p.overlap===null&&p.fit.budget===null&&p.fit.months===null));
    assert.deepEqual(shortlist({...data,plans:[...plans].reverse()},options),result);
  }
});

test('pending, uncited and undated matches count as options but never win a recommendation',()=>{
  const source=syntheticRoute('a').sources[0];
  const plans=[
    {reviewPending:true},{checkedOn:null},{checkedOn:'2026-02-29'},{checkedOn:'3000-01-01'},
    {sources:[]},{sources:undefined},{sources:[source,{...source,checkedOn:''}]},
    {sources:[{...source,url:'http://example.edu'}]}
  ].map((patch,i)=>syntheticRoute('example-'+i,patch));
  for(const priority of ['cost','time','outside']){
    assert.deepEqual(shortlist({...data,plans},{...shortlistInput,priority}),{plans:[],total:plans.length,rankable:0});
  }
  const empty={plans:[],total:0,rankable:0};
  for(const invalid of [null,{},...[
    {level:undefined},{level:'either'},{level:'master'},{modality:'hybrid'},{subject:null},
    {subject:'__proto__'},{subject:0},{priority:'speed'},{priority:undefined}
  ].map(fields=>({...shortlistInput,...fields}))])assert.deepEqual(shortlist(data,invalid),empty);
  for(const invalid of [null,{}, {...data,asOf:null},{...data,version:0},{...data,plans:[null,syntheticRoute('bad',{total:140})]}])
    assert.deepEqual(shortlist(invalid,shortlistInput),empty);
});

test('every degree, format, subject and goal combination returns up to three exact reviewed assessment rows',()=>{
  const before=JSON.stringify(data);
  for(const level of ['associate','bachelor'])for(const modality of ['online','campus','either'])
    for(const subject of ['',...Object.keys(data.subjects)]){
      const filters={level,modality,subject},matches=assess(data,filters);
      for(const priority of ['cost','time','outside']){
        const result=shortlist(data,{...filters,priority});
        const metric=p=>priority==='cost'?p.estimate.max:priority==='time'?p.duration.max:-p.outside/p.total;
        const pool=matches.filter(p=>!p.reviewPending && (priority==='cost'?p.estimate?.partial===false:
          priority==='time'?p.duration!==null:p.outside>0));
        const scores=pool.map(metric).sort((a,b)=>a-b);
        assert.equal(result.total,matches.length);
        assert.equal(result.rankable,pool.length);
        assert.deepEqual(result.plans.map(metric),scores.slice(0,3));
        assert.equal(new Set(result.plans.map(p=>p.id)).size,result.plans.length);
        for(const p of result.plans){
          assert.deepEqual(p,pool.find(item=>item.id===p.id));
          assert.equal(library.plans[p.id].tier,'reviewed');
          assert.equal(library.plans[p.id].published,true);
        }
      }
    }
  assert.equal(JSON.stringify(data),before);
});
