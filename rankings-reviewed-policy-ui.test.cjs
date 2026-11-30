'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const UI=require('./dist/rankings.js');

function fixture(policy,scope={level:'bachelor',modality:'online'}) {
  const rating={score:60,coverage:35,confidence:'limited',scope,interval:{min:20,max:85},components:[{id:'transfer',label:'Transfer opportunity',weight:30,status:'unknown',score:null,evidence:[],sourceIds:[]}]};
  return {id:'policy-fixture',name:'Policy Fixture College',rating,generalRating:rating,actions:{readyTemplates:0,startingPlans:0},sources:[{id:'official-policy',title:'Official reviewed policy',url:'https://college.example/transfer',kind:'official',checkedOn:'2026-11-30'}],transferPolicy:policy&&{...policy,levels:['bachelor'],modalities:['online'],sourceIds:['official-policy']}};
}
function displayedTransfer(item) {
  return UI.renderCard(item,0,{}).match(/<dt>Transfer opportunity<\/dt><dd class="rankings-fact-text">([^<]+)<\/dd>/)[1];
}

test('a program-specific theoretical bound is a reviewed policy, not a universal or scored transfer allowance',()=>{
  const item=fixture({label:'32 of 120 CUs remain nontransferable in the example degree',note:'The Project Management example has 32 nontransferable CUs. Its theoretical upper bound is not an established ACE basket; the actual evaluated award can be lower.',comparisonGroup:'bachelor-online-competency-unit-project-management-theoretical-bound'});
  const before=structuredClone(item.rating);
  assert.equal(displayedTransfer(item),'Program-specific transfer limits');
  assert.match(UI.renderCard(item,0,{}),/Reviewed bachelor’s online policy/);
  const evidence=UI.renderTransferPolicy(item);
  assert.match(evidence,/32 of 120 CUs remain nontransferable in the example degree/);
  assert.match(evidence,/Project Management/);
  assert.match(evidence,/Comparable transfer rating input: unknown/);
  assert.match(evidence,/https:\/\/college\.example\/transfer/);
  assert.deepEqual(item.rating,before,'displaying a reviewed policy must not change rating inputs or score');
});

test('source-category and residency policies retain their exact qualified labels while the comparable input remains unknown',()=>{
  const policies=[
    {label:'Up to 90 ACE/NCCRS credits in a 120-credit degree',note:'The separate mixed-credit possibility is conditional.',comparisonGroup:'bachelor-online-ace-nccrs-category-limit'},
    {label:'30 UMPI credits required for a 120-credit bachelor’s',note:'This residency rule is not a published universal transfer cap.',comparisonGroup:'bachelor-online-residency-rule'}
  ];
  for(const policy of policies){
    const item=fixture(policy);
    assert.equal(displayedTransfer(item),UI.esc(policy.label));
    assert.match(UI.renderTransferPolicy(item),/Comparable transfer rating input: unknown/);
    assert.ok(UI.renderTransferPolicy(item).includes(policy.note));
    assert.equal(item.rating.components[0].score,null);
  }
});

test('an undergraduate online policy cannot be borrowed by graduate, campus or hybrid views',()=>{
  const policy={label:'Reviewed undergraduate online policy',note:'Scoped policy',comparisonGroup:'scoped-policy'};
  for(const scope of [{level:'graduate',modality:'online'},{level:'bachelor',modality:'campus'},{level:'bachelor',modality:'hybrid'}]){
    const item=fixture(policy,scope);
    assert.equal(UI.reviewedTransferPolicy(item),null);
    assert.equal(displayedTransfer(item),'Not yet confirmed');
    assert.equal(UI.renderTransferPolicy(item),'');
  }
  const allModes=fixture(policy,{level:'bachelor',modality:'any'});
  assert.equal(displayedTransfer(allModes),policy.label);
  assert.match(UI.renderCard(allModes,0,{}),/Reviewed bachelor’s online policy/);
});

test('a provider research lead or unresolved official source does not become a reviewed transfer policy',()=>{
  const lead=fixture(null);
  lead.relevance={providerLeadOnly:true};
  assert.equal(displayedTransfer(lead),'Not yet confirmed');
  assert.match(UI.renderCard(lead,0,{}),/Provider-published research lead/);
  for(const source of [{id:'official-policy',kind:'provider'},{id:'different-source',kind:'official'}]){
    const item=fixture({label:'Unconfirmed provider claim',note:'Not institutional proof'});
    item.sources=[source];
    assert.equal(displayedTransfer(item),'Not yet confirmed');
    assert.equal(UI.renderTransferPolicy(item),'');
  }
});
