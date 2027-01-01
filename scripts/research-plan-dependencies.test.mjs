import assert from 'node:assert/strict';
import test from 'node:test';
import {currentPlanSources, indexPlanSources, planReviewLeads} from './research-plan-dependencies.mjs';

const base = 'https://example.edu/course?code=1';
const route = 'https://degreesteps.com/degree-plans/campus/';
function fixture() {
  function plan(id, modelId, keys, provider) {
    return {modelId, route:{id,modelId}, start:{tier:'reviewed'}, keys,
      baseline:{pathwayId:id,modelId,rows:[{provider},{provider}]}};
  }
  return {
    library:{registryRevision:'v1',plans:{
      campus:{tier:'reviewed',published:true,page:'/degree-plans/campus/',modelId:'internal'},
      online:{tier:'reviewed',published:true,page:'/degree-plans/other/',modelId:'other'}
    }},
    rates:{unpricedProviders:[],checkedOn:'2026-12-01', sources:[{id:'year',url:base+'#cost'},{id:'price',url:base+'0'}],
      entries:[{id:'campus-rate',sourceIds:['year'],modelIds:['internal','held']}],
      providers:[{provider:'Sophia',sourceIds:['price']}]},
    index:{registryRevision:'v1',kind:'degreesteps-plan-course-index',version:1,selectionPolicy:'publication-ready-models-v1',
      ratesCheckedOn:'2026-12-01', keys:['sophia:busi2090','other:busi2090','sophia#abc'],
      plans:{campus:plan('campus','internal',[0,2],'Sophia'),online:plan('online','other',[1],'Other')}},
    catalog:{courses:[
      {url:base+'1',provider:'Sophia Learning',id:'alias',codeAliases:['BUSI-2090']},
      {url:base+'1#listing',provider:'Sophia',id:'abc'},
      {url:null,provider:'Sophia',id:'unlinked',code:'BUSI2090'}
    ]}
  };
}

test('rates map to reviewed route IDs and provider baselines without making held models public',()=>{
  const input=fixture(), original=structuredClone(input);
  const index=indexPlanSources(input);
  const hits=planReviewLeads([base+'#other',base,base+'0',base+'00'],index);
  assert.deepEqual(hits,[
    {sourceUrl:base,sourceId:'year',via:'plan-rate',rateId:'campus-rate',planUrls:[route],unlistedModelIds:['held']},
    {sourceUrl:base+'0',sourceId:'price',via:'baseline-provider',provider:'Sophia',planUrls:[route]}
  ]);
  assert.deepEqual(input,original);
});

test('shared source links preserve distinct courses, listing IDs and provider-scoped aliases',()=>{
  const index=indexPlanSources(fixture());
  const hits=planReviewLeads([base+'1#other',base+'1'],index);
  assert.deepEqual(hits.map(h=>[h.courseId,h.listingsAtUrl,h.planUrls]),[['alias',2,[route]],['abc',2,[route]]]);
  assert.deepEqual(planReviewLeads(['https://example.edu/course','http://example.edu/course?code=11',
    'https://user@example.edu/course?code=11','bad'],index),[]);
});

test('stale or ambiguous inputs cannot silently redirect a plan review',()=>{
  for (const change of [
    x=>x.library.plans.campus.published=false, x=>x.library.registryRevision='stale',
    x=>x.library.plans.campus.modelId='unrelated', x=>x.library.plans.campus.page='/portal.html',
    x=>x.library.plans.campus.page=x.library.plans.online.page,
    x=>x.index.plans.campus.start.tier='draft', x=>x.index.plans.campus.keys.push(99),
    x=>x.index.plans.campus.baseline.pathwayId='online', x=>x.index.ratesCheckedOn='2025-12-01',
    x=>x.rates.entries[0].sourceIds=['unknown'], x=>x.rates.sources.push(x.rates.sources[0])
  ]) {
    const input=fixture();change(input);
    assert.throws(()=>indexPlanSources(input));
  }
});

test('Liberty campus tuition reaches the reviewed residential Business plan independently of online rates',async()=>{
  const rows=planReviewLeads(['https://www.liberty.edu/residential/tuition-and-fees/'],await currentPlanSources());
  const rate=rows.find(row=>row.rateId==='liberty-campus-2026-27');
  assert.ok(rate.planUrls.includes('https://degreesteps.com/degree-plans/liberty-business-residential/'));
  assert.ok(rate.planUrls.every(url => !url.includes('-online')));
  assert.ok(rate.planUrls.includes('https://degreesteps.com/degree-plans/liberty-psychology-bs-residential/'));
});

test('direct program citations and unpriced providers resolve through the canonical page',()=>{
  const input=fixture();
  input.index.plans.online.route.sources=[{url:base+'9#one'},{url:base+'9#two'}];
  input.rates.unpricedProviders.push({provider:'Other',sourceIds:['price']});
  const rows=planReviewLeads([base+'9',base+'0'],indexPlanSources(input));
  for(const match of [rows.find(x=>x.via==='program-source'),rows.find(x=>x.provider==='Other')]){
    assert.deepEqual(match.planUrls,['https://degreesteps.com/degree-plans/other/']);
  }
});
