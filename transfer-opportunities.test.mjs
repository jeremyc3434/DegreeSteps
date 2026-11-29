/** Research triage must find missed awards without granting degree placement or duplicate credit. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {loadKit} from './scripts/pathway-factory/lib.mjs';
import {transferOpportunities} from './scripts/pathway-factory/transfer-opportunities.mjs';
import {programCoverage,schoolReport,formatReport} from './scripts/pathway-factory/report.mjs';
import {draftRunMarkdown} from './scripts/pathway-factory/run-report.mjs';

function fixture(){
  const school={id:'demo',name:'Demo University',creditSystem:'semester',sources:[
    {id:'receiving-map',kind:'university',url:'https://college.example/transfer-map',capture:'content/source-captures/map.txt'},
    {id:'provider-original',kind:'provider',url:'https://provider.example/original-course',capture:'content/source-captures/original.txt'}
  ]};
  const original={code:'SOPH-1',title:'Original Course',aceId:'SOPH-1',sourceCredits:3,sourceCreditSystem:'semester',sourceCreditStatus:'verified',identitySourceIds:['provider-original'],sourceCreditVerification:{credits:3,creditSystem:'semester',sourceIds:['provider-original']}};
  const row={id:'soph1-to-eng101',provider:'Sophia',code:'SOPH-1',status:'published',receivingCode:'ENG 101',receivingTitle:'English Composition',credits:3,creditSystem:'semester',sourceIds:['receiving-map'],quotes:[{sourceId:'receiving-map',text:'ENG 101 English Composition: 3 credits'}],scope:{programs:['business'],catalogs:['2026'],modalities:['campus'],levels:['bachelor']},evidence:'conditional',extra:{upper:false}};
  const program={slug:'business',title:'Business',level:'bachelor',catalog:'2026',modalities:['campus'],totalCredits:3,review:{status:'draft'},requirements:[{id:'eng-101',code:'ENG 101',title:'English Composition',credits:3,optionRows:[]}]};
  const kit={school,equivalencies:{equivalencies:[row]},providers:new Map([['Sophia',{provider:'Sophia',sources:[],courses:[original]}]]),programs:[program]};
  return{kit,program,row,original};
}
const all=audit=>[...audit.omittedRequirementMatches,...audit.unallocatedReceivingAwards];

test('an omitted exact option is a research lead, not approved credit, and reports through the existing draft workflow',()=>{
  const {kit,program}=fixture(),before=JSON.stringify({school:kit.school,equivalencies:kit.equivalencies,program});
  const audit=transferOpportunities(kit,program),[lead]=audit.omittedRequirementMatches;
  assert.equal(lead.receivingCode,'ENG 101');assert.equal(lead.requirementId,'eng-101');assert.equal(lead.evidenceEligible,true);
  assert.equal(audit.automaticPlacement,false);assert.equal(audit.publicationApproval,false);assert.equal(audit.optimizationMaximumEstablished,false);
  assert.match(audit.evidenceEligibilityBasis,/No freshness or transfer approval/);
  assert.equal(JSON.stringify({school:kit.school,equivalencies:kit.equivalencies,program}),before,'reporting must not alter requirements or publication status');
  const coverage=programCoverage(kit,program);assert.equal(coverage.coveredCredits,0);assert.equal(coverage.compiles,false);
  const report=formatReport(schoolReport(kit,null));assert.match(report,/1 omitted exact match/);assert.match(report,/review placement and prerequisites/);
  const body=draftRunMarkdown({summary:{items:[]},kit,verification:{errors:[]}});assert.match(body,/Transfer placement research/);assert.match(body,/Sophia SOPH-1 -> ENG 101/);
  assert.ok(!Object.hasOwn(lead,'creditsSaved'));assert.ok(!Object.hasOwn(audit,'additionalTransferCredits'));
});

test('current UIU has all eight elective awards allocated; the prior51-credit choices would expose all eight leads',async()=>{
  const kit=await loadKit('content/pathway-kits/upper-iowa'),program=kit.programs.find(program=>program.slug.includes('120'));
  const replacements=[['ART 211','ANTH 110'],['HIST 110','COMM 107'],['HIST 111','COMM 221'],['GRAF 112','SOC 240'],['IS 102','ART 100'],['CJ 224','ENG 125'],['EDU 142','MUS 100'],['BA 474','PHIL 150']];
  const current=transferOpportunities(kit,program);
  assert.ok(!all(current).some(lead=>replacements.some(([code])=>code===lead.receivingCode)));
  const earlier=structuredClone(program);
  for(const[newCode,oldCode]of replacements){const row=earlier.requirements.find(row=>row.code===newCode);row.code=oldCode;row.id='prior-'+oldCode;}
  const audit=transferOpportunities(kit,earlier),leads=audit.unallocatedReceivingAwards.filter(lead=>replacements.some(([code])=>code===lead.receivingCode));
  assert.equal(leads.length,8);assert.ok(leads.every(lead=>lead.evidenceEligible&&lead.requirementId===null));
  assert.ok(leads.every(lead=>/Review degree eligibility/.test(lead.nextAction)),'an unused award does not prove free-elective eligibility');
  assert.equal(earlier.review.status,'draft');assert.equal(audit.publicationApproval,false);
});

test('scope changes exclude awards rather than inventing another program, catalog or modality entitlement',()=>{
  for(const mutate of [p=>p.slug='psychology',p=>p.catalog='2027',p=>p.modalities=['online'],p=>p.level='master']){
    const {kit,program}=fixture();mutate(program);const audit=transferOpportunities(kit,program);
    assert.equal(all(audit).length,0);assert.equal(audit.excludedOutOfScopeRows,1);
  }
});

test('an exact lower-division award can satisfy a named upper-level course without satisfying an upper-only restriction',async()=>{
  const kit=await loadKit('content/pathway-kits/upper-iowa');
  const program=structuredClone(kit.programs.find(program=>program.slug.includes('120')));
  const requirement=program.requirements.find(row=>row.code==='BA 474');
  assert.equal(requirement.upper,true);requirement.optionRows=[];
  let lead=transferOpportunities(kit,program).omittedRequirementMatches.find(row=>row.receivingCode==='BA 474');
  assert.ok(lead);assert.equal(lead.evidenceEligible,true);
  const award=kit.equivalencies.equivalencies.find(row=>row.id===lead.rowId);
  assert.equal(award.extra.upper,false);assert.equal(award.identity.sourceUpper,true);
  requirement.upperOnly=true;
  lead=transferOpportunities(kit,program).omittedRequirementMatches.find(row=>row.receivingCode==='BA 474');
  assert.equal(lead.evidenceEligible,false);assert.ok(lead.heldReasons.includes('receiving-level-does-not-meet-requirement'));
  assert.equal(award.extra.upper,false);assert.equal(award.identity.sourceUpper,true);
});

test('uncertain or contradictory credit facts remain visible with a reason and never become evidence-eligible',()=>{
  const mutations=[
    [f=>f.row.status='candidate','receiving-award-held'],
    [f=>delete f.row.evidence,'receiving-evidence-unsupported'],
    [f=>f.row.evidence='marketing','receiving-evidence-unsupported'],
    [f=>delete f.row.creditSystem,'receiving-units-unknown'],
    [f=>f.row.creditSystem='quarter','receiving-units-mismatch'],
    [f=>f.original.sourceCredits=null,'original-quantity-unverified'],
    [f=>delete f.original.sourceCreditSystem,'original-units-unknown'],
    [f=>f.original.sourceCreditSystem='quarter','original-units-mismatch'],
    [f=>f.row.credits=4,'receiving-award-exceeds-original'],
    [f=>f.program.requirements[0].institutionalOnly=true,'institutional-only-requirement'],
    [f=>f.program.requirements[0].credits=4,'requirement-quantity-mismatch'],
    [f=>f.program.requirements[0].upperOnly=true,'receiving-level-does-not-meet-requirement'],
    [f=>f.row.placements={business:{requirementId:'nonexistent'}},'explicit-placement-does-not-match-receiving-course'],
    [f=>f.kit.providers.clear(),'provider-identity-missing'],
    [f=>f.kit.school.sources[0].kind='article','receiving-source-kind-unsupported'],
    [f=>delete f.kit.school.sources[0].kind,'receiving-source-kind-unsupported'],
    [f=>delete f.kit.school.sources[0].capture,'captured-receiving-evidence-missing'],
    [f=>delete f.kit.school.sources[1].capture,'independent-original-quantity-evidence-missing']
  ];
  for(const[mutate,reason]of mutations){const f=fixture();mutate(f);const leads=all(transferOpportunities(f.kit,f.program));assert.equal(leads.length,1,reason);assert.equal(leads[0].evidenceEligible,false,reason);assert.ok(leads[0].heldReasons.includes(reason),reason);}
});

test('established official source-kind aliases remain eligible as metadata, without claiming source verification',()=>{
  const f=fixture();delete f.kit.school.sources[0].kind;f.kit.school.sources[0].type='official-university';f.kit.school.sources[1].kind='official-provider';
  const[lead]=all(transferOpportunities(f.kit,f.program));assert.equal(lead.evidenceEligible,true);
});

test('institutional originals may cite their issuing university, but alternative credits cannot borrow university quantity evidence',()=>{
  for(const kind of ['university','official-university']){
    const f=fixture();f.row.creditOrigin='institutional';f.kit.school.sources[1].kind=kind;
    const[lead]=all(transferOpportunities(f.kit,f.program));assert.equal(lead.evidenceEligible,true,kind);
  }
  const alternative=fixture();alternative.row.creditOrigin='alternative';alternative.kit.school.sources[1].kind='university';
  const[heldAlternative]=all(transferOpportunities(alternative.kit,alternative.program));assert.equal(heldAlternative.evidenceEligible,false);assert.ok(heldAlternative.heldReasons.includes('original-quantity-proof-reference-unresolved'));
  const receiving=fixture();receiving.row.creditOrigin='institutional';receiving.kit.school.sources[1].kind='university';receiving.kit.school.sources[1].url=receiving.kit.school.sources[0].url;
  const[heldReceiving]=all(transferOpportunities(receiving.kit,receiving.program));assert.equal(heldReceiving.evidenceEligible,false);assert.ok(heldReceiving.heldReasons.includes('original-quantity-proof-not-independent'));
});

test('one valid proof does not hide unresolved quantity proofs or ambiguous original identities',()=>{
  const f=fixture();f.original.identitySourceIds.push('missing-proof');f.original.sourceCreditVerification.sourceIds.push('missing-proof');
  let[lead]=all(transferOpportunities(f.kit,f.program));assert.equal(lead.evidenceEligible,false);assert.ok(lead.heldReasons.includes('original-quantity-proof-reference-unresolved'));
  const g=fixture();g.kit.providers.get('Sophia').courses.push({...g.original,sourceCredits:4});
  [lead]=all(transferOpportunities(g.kit,g.program));assert.equal(lead.evidenceEligible,false);assert.ok(lead.heldReasons.includes('provider-identity-ambiguous'));
});

test('the receiving map cannot also establish an independently sourced original quantity under another source id',()=>{
  for(const sameId of [false,true]){
    const f=fixture();
    if(sameId){f.original.identitySourceIds=['receiving-map'];f.original.sourceCreditVerification.sourceIds=['receiving-map'];}
    else f.kit.school.sources[1].url=f.kit.school.sources[0].url;
    const[lead]=all(transferOpportunities(f.kit,f.program));assert.equal(lead.evidenceEligible,false);assert.ok(lead.heldReasons.includes('independent-original-quantity-evidence-missing'));
  }
});

test('existing row or inline source assignments cannot be presented as additional unused source credit',()=>{
  const f=fixture();f.program.requirements.push({id:'other',code:'HUM 100',credits:3,optionRows:[{inline:{provider:'Sophia',code:'SOPH-1',aceId:'SOPH-1',credits:3}}]});
  let[lead]=all(transferOpportunities(f.kit,f.program));assert.equal(lead.evidenceEligible,false);assert.deepEqual(lead.sourceAlreadyAvailableInRequirementIds,['other']);
  f.program.requirements[0].optionRows=[{inline:{provider:'Sophia',code:'SOPH-1',aceId:'SOPH-1',credits:3}}];
  assert.equal(all(transferOpportunities(f.kit,f.program)).length,0,'an inline option already in the exact requirement is not omitted');
  const g=fixture();g.program.requirements=[{id:'open-choice',credits:3,optionRows:[g.row.id]}];
  assert.equal(all(transferOpportunities(g.kit,g.program)).length,0,'an exact award explicitly allocated to a different choice is not unused');
});

test('duplicate awards, duplicated receiving requirements and duplicate original-course aliases cannot create eligible leads',()=>{
  const f=fixture();f.kit.equivalencies.equivalencies.push(structuredClone(f.row));
  let leads=all(transferOpportunities(f.kit,f.program));assert.equal(leads.length,1);assert.equal(leads[0].evidenceEligible,false);assert.ok(leads[0].heldReasons.includes('duplicate-row-id'));assert.ok(leads[0].heldReasons.includes('duplicate-receiving-award'));
  const g=fixture();g.program.requirements.push({...g.program.requirements[0],id:'second-eng'});
  leads=all(transferOpportunities(g.kit,g.program));assert.equal(leads[0].evidenceEligible,false);assert.ok(leads[0].heldReasons.includes('ambiguous-receiving-requirement'));
  const h=fixture();h.kit.providers.get('Sophia').courses.push({...h.original,code:'ALIAS'});h.kit.equivalencies.equivalencies.push({...h.row,id:'alias-other-award',code:'ALIAS',receivingCode:'HUM 100'});h.program.requirements.push({id:'humanities',code:'HUM 100',credits:3});
  const[aliasLead]=all(transferOpportunities(h.kit,h.program));assert.equal(aliasLead.evidenceEligible,false);assert.ok(aliasLead.heldReasons.includes('source-course-already-available-elsewhere'));
});

test('readable reports bound lead detail while JSON retains the full research inventory',()=>{
  const f=fixture();for(let i=0;i<20;i++)f.kit.equivalencies.equivalencies.push({...f.row,id:'lead-'+i,receivingCode:'ART '+(200+i)});
  const report=schoolReport(f.kit,null),text=formatReport(report),audit=report.programs[0].transferOpportunities;
  assert.equal(all(audit).length,21);assert.equal(text.split('\n').filter(line=>line.includes(' -> ')).length,5);assert.match(text,/16 more research leads in --json output/);
});
