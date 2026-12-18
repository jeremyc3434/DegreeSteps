import test from 'node:test';
import assert from 'node:assert/strict';
import {join,resolve} from 'node:path';
import {loadKit,kitsRoot,readJSON,list,inScope,parsePlacement} from './scripts/pathway-factory/lib.mjs';
import {compileKit,runGuards} from './scripts/pathway-factory/compile.mjs';
import {verifyKit} from './scripts/pathway-factory/verify.mjs';
import {applicableLibertyCLIReligionAwards,readLibertyCLIReligionReview} from './scripts/liberty-cli-religion-awards.mjs';
import Planner from './dist/planner.js';
import {assessPathwayQuality} from './scripts/pathway-quality.mjs';
import {libertyCLIShortfallReview as shortfallReview,libertyCLIHistoryShortfallReview as historyShortfallReview,libertyCLIPlacementReviews} from './scripts/liberty-cli-shortfall-review.mjs';

const review=await readLibertyCLIReligionReview(),kit=await loadKit(join(kitsRoot,'liberty'));
const currentDataAsOf='2026-12-18';
const shortfallCases=[
 {review:shortfallReview,target:shortfallReview.targets.find(target=>target.modelId==='curriculum-liberty-psychology-bs-online'),totals:[81,39,120],previousAsOf:'2026-11-28'},
 {review:historyShortfallReview,target:historyShortfallReview.targets.find(target=>target.modelId==='curriculum-liberty-history-bs-online'),totals:[72,48,120],optionSelections:{'geog-200':'university-geog-200'},previousAsOf:'2026-11-28'},
 ...libertyCLIPlacementReviews.map(review=>{
   const target=review.targets[0],outside=target.baseline.outsideCredits+3;
   return {review,target,totals:[outside,120-outside,120],previousAsOf:'2026-11-28'};
 })
];
const shortfalls=new Map(shortfallCases.map(item=>[item.target.modelId,item]));
const {doc}=compileKit(kit),awardIds=new Set(review.awards.map(award=>award.id));
const rows=kit.equivalencies.equivalencies.filter(row=>awardIds.has(row.optionId));
const rowIds=new Set(rows.map(row=>row.id));
const isReligionOption=option=>awardIds.has(option.id);
const batch5Programs=[
  'business-finance-bs-online',
  'business-hrm-bs-online',
  'business-marketing-analytics-bs-online',
  'criminal-justice-homeland-security-bs-online',
  'information-systems-bs-online',
  'interdisciplinary-studies-bs-online',
  'paralegal-studies-bs-online',
  'political-science-bs-online'
];
const newCognatePrograms=[
  'psychology-criminal-psychology-online',
  'psychology-developmental-psychology-online',
  'psychology-christian-counseling-online',
  'psychology-crisis-counseling-online',
  'psychology-military-resilience-online'
];

test('six reviewed CLI awards preserve 37 legacy placements and remain exact in the new online plans',()=>{
  assert.equal(rows.length,6);
  let legacyPlacements=0;
  const newPlacements=[];
  const businessPlacements=[];
  const accountingPlacements=[];
  const batch5Placements=[];
  for(const program of kit.programs){
    const model=doc.models.find(model=>model.id===program.modelId);
    const defaults=list(program.modelFields.defaultProviders);
    const addsCLI=Array.isArray(program.modelFields.defaultProviders)&&libertyCLIPlacementReviews.some(item=>item.targets[0].modelId===model.id);
    assert.deepEqual(list(model.defaultProviders),addsCLI?[...defaults,review.provider]:defaults,program.slug+' only adds CLI to an existing provider list for reviewed placements');
    for(const requirement of model.requirements){
      const expected=applicableLibertyCLIReligionAwards(review,{school:model.school,level:model.level,catalogYear:model.catalogYear||model.catalog,format:model.format,modality:list(model.modalities)[0],creditSystem:model.creditSystem,credits:requirement.credits,receivingCode:requirement.code,institutionalOnly:requirement.institutionalOnly,requiredAtUniversity:requirement.requiredAtUniversity});
      const options=requirement.options.filter(isReligionOption);
      const takesTheologyAtLiberty=['apologetics-aa-online-univ104','criminal-justice-aa-online-univ104','psychology-aa-online-univ104','religion-aa-online-univ104'].includes(program.slug);
      assert.deepEqual(options.map(option=>option.id),takesTheologyAtLiberty?[]:expected.map(award=>award.id),program.slug+'/'+requirement.id);
      if(!options.length)continue;
      const placements=options.map(option=>({program:program.slug,requirement:requirement.id,receivingCode:requirement.code,option:option.id,credits:option.credits}));
      if(newCognatePrograms.includes(program.slug))newPlacements.push(...placements);
      else if(program.slug==='business-aa-online-univ104')businessPlacements.push(...placements);
      else if(program.slug==='accounting-aa-online-univ104')accountingPlacements.push(...placements);
      else if(batch5Programs.includes(program.slug))batch5Placements.push(...placements);
      else legacyPlacements+=options.length;
      const shortfall=shortfalls.get(model.id)?.target,reviewed=shortfall&&requirement.id===shortfall.requirementId;
      assert.deepEqual(requirement.options.slice(-(options.length+(reviewed?1:0))).map(option=>option.id),[...options.map(option=>option.id),...(reviewed?[shortfall.newOptionId]:[])],'historical alternatives retain their order; only the reviewed target appends a separate choice: '+program.slug+'/'+requirement.id);
      for(const option of options){
        assert.equal(option.receivingCode,requirement.code);
        assert.equal(option.credits,requirement.credits);
        assert.notEqual(requirement.institutionalOnly,true);
        assert(/^[A-Z]+ \d{3}$/.test(option.receivingCode));
        assert(!/^(BIBL 104|RLGN)/.test(option.receivingCode));
      }
    }
  }
  assert.equal(legacyPlacements,37,'The original programs retain all 37 reviewed placements.');
  assert.deepEqual(newPlacements.sort((a,b)=>a.program.localeCompare(b.program)),newCognatePrograms.map(program=>({program,requirement:'theo-104',receivingCode:'THEO 104',option:'liberty-cli-the-101-to-theo-104',credits:4})).sort((a,b)=>a.program.localeCompare(b.program)));
  assert.deepEqual(businessPlacements,[{program:'business-aa-online-univ104',requirement:'theo-104',receivingCode:'THEO 104',option:'liberty-cli-the-101-to-theo-104',credits:4}]);
  assert.deepEqual(batch5Placements.sort((a,b)=>a.program.localeCompare(b.program)),batch5Programs.map(program=>({program,requirement:'theo-104',receivingCode:'THEO 104',option:'liberty-cli-the-101-to-theo-104',credits:4})).sort((a,b)=>a.program.localeCompare(b.program)),'Each December 18 Batch 5 online bachelor plan keeps the exact reviewed CLI THEO 104 award.');
  assert.deepEqual(accountingPlacements,[{program:'accounting-aa-online-univ104',requirement:'theo-104',receivingCode:'THEO 104',option:'liberty-cli-the-101-to-theo-104',credits:4}]);
  for(const row of rows){
    assert.equal(row.authored,true);
    assert.equal(row.status,'published');
    assert.deepEqual(row.scope,{all:true,levels:['associate','bachelor'],modalities:['online','campus'],catalogs:['2026–2027']});
    const program=kit.programs.find(program=>program.requirements.some(requirement=>requirement.code===row.receivingCode&&requirement.credits===row.credits));
    for(const change of [{level:'master'},{catalog:'2025–2026'},{modalities:['hybrid']}])assert.equal(inScope(row,{...program,...change},kit),false);
  }
});

test('CLI source quantities, transcript eligibility and receiving quantities remain separate throughout compilation',()=>{
  const provider=kit.providers.get(review.provider),sources=new Map([...kit.school.sources,...provider.sources].map(source=>[source.id,source]));
  for(const source of review.sources)assert(kit.school.sources.some(item=>item.id===source.id),'Liberty review evidence belongs to its school bibliography, not unrelated schools.');
  for(const award of review.awards){
    const course=provider.courses.find(course=>course.code===award.code);
    assert.equal(course.sourceCredits,null);
    assert.equal(course.sourceCreditSystem,undefined);
    assert.equal(course.providerListedCreditQuantity,award.providerListedCreditQuantity);
    assert.equal(course.sourceCreditStatus,'unknown');
    assert(course.identitySourceIds.every(id=>sources.get(id)?.kind==='provider'));
    assert(course.identitySourceIds.every(id=>!award.sourceIds.includes(id)));
  }
  for(const model of doc.models)for(const requirement of model.requirements)for(const option of requirement.options.filter(isReligionOption)){
    assert.equal(option.sourceCredits,undefined);
    assert.equal(option.sourceCreditSystem,undefined);
    assert.equal(option.sourceCreditStatus,'unknown');
    assert.equal(option.creditSystem,'semester');
    assert.equal(option.creditOrigin,'institutional');
    assert.equal(option.evidence,'conditional');
    assert.equal(option.preapprovalRequired,true);
    assert.equal(option.upper,false,'upper level follows the Liberty receiving course');
    assert.equal(option.costStatus,'unpriced-academic-pathway');
    assert.equal(option.cost,undefined);
    assert.equal(option.price,undefined);
    assert.equal(option.issuerReview.freeLearningAloneIsCredit,false);
    assert.equal(option.issuerReview.totalAcademicPathwayCostUSD,null);
    assert(option.conditions.some(condition=>/provider-listed course quantity and Liberty receiving credits are separate/.test(condition)));
    assert(!option.conditions.some(condition=>/three-credit Liberty award|no.proctor|zero.price route.*supported/i.test(condition)));
    for(const id of [...option.sourceIds,...option.identitySourceIds])assert(model.sources.some(source=>source.id===id),model.id+' cites '+id);
  }
});

test('Factory gates still reject excess awards, institution-only placements and unpublished candidates',async()=>{
  assert.deepEqual((await verifyKit(kit,{asOf:currentDataAsOf})).errors,[]);
  await runGuards(kit,doc);
  const make=()=>structuredClone(kit);
  const target=copy=>copy.programs.find(program=>program.slug==='religion-aa-online').requirements.find(requirement=>requirement.code==='BIBL 105');
  const universityOnly=make();target(universityOnly).institutionalOnly=true;
  assert((await verifyKit(universityOnly,{asOf:currentDataAsOf})).errors.some(error=>error.code==='institutional-only-option'));
  const excess=make();target(excess).credits=1;
  assert((await verifyKit(excess,{asOf:currentDataAsOf})).errors.some(error=>error.code==='over-award'));
  const unpublished=make();unpublished.equivalencies.equivalencies.find(row=>rowIds.has(row.id)).status='candidate';
  assert((await verifyKit(unpublished,{asOf:currentDataAsOf})).errors.some(error=>error.code==='placement-candidate'));
  for(const program of kit.programs)for(const requirement of program.requirements)for(const placement of list(requirement.optionRows).map(parsePlacement))if(rowIds.has(placement.row))assert.equal(rows.find(row=>row.id===placement.row).receivingCode,requirement.code);
});

test('reviewed online LES options remain ready and preserve historical four-credit records',async()=>{
  const registry=await readJSON(resolve(kitsRoot,'../../dist/data/curriculum-registry.json'));
  for(const id of ['curriculum-liberty-psychology-bs-online','curriculum-liberty-healthcare-administration-bs-online','curriculum-liberty-history-bs-online','curriculum-liberty-interdisciplinary-aa-online']){
    const entry=registry.models.find(entry=>entry.id===id),compiled=await readJSON(resolve(kitsRoot,'../../dist',entry.path));
    const model=compiled.models.find(model=>model.id===id);
    assert(model.requirements.some(requirement=>requirement.options.some(isReligionOption)),id+' includes the generated alternative');
    const providers=[...new Set(model.requirements.flatMap(requirement=>requirement.options.map(option=>option.provider)))].filter(provider=>provider!=='University');
    const plan=Planner.generate(model,{providers,allowConditional:true,priority:'transfer',completed:[],optimizationNodeBudget:12000});
    assert.equal(plan.validation.academicCountsValid,true,id);
    const quality=assessPathwayQuality({model,plan,asOf:currentDataAsOf});
    assert.equal(quality.publication.ready,true,id+': '+JSON.stringify(quality.findings.filter(finding=>finding.blocking)));
    assert(!plan.rows.some(row=>isReligionOption(row.option||{})),id+' retains its reviewed baseline choices');
    const requirement=model.requirements.find(requirement=>requirement.code==='THEO 104');
    const reviewed=shortfalls.get(id),shortfall=reviewed?.target,optionId=reviewed?shortfall.newOptionId:'liberty-cli-the-101-to-theo-104';
    assert.equal(Boolean(reviewed),id!=='curriculum-liberty-interdisciplinary-aa-online','The associate route retains a conditional choice.');
    const selected=Planner.generate(model,{providers,allowConditional:true,priority:'transfer',completed:[],optimizationNodeBudget:12000,optionSelections:{...reviewed?.optionSelections,[requirement.id]:optionId}});
    assert.equal(selected.rows.find(row=>row.requirementId===requirement.id).option.id,optionId,'an eligible explicit student choice overrides the retained baseline');
    const selectedQuality=assessPathwayQuality({model,plan:selected,asOf:currentDataAsOf});
    if(reviewed){
      assert.deepEqual([selected.totals.external,selected.totals.institutional,selected.totals.accounted],reviewed.totals);
      const source=selected.rows.find(row=>row.requirementId===requirement.id),balance=selected.rows.find(row=>row.requirementId===shortfall.balance.requirementId);
      assert.equal(source.credits,3);assert.equal(source.option.universityMapRecord.credits,4);assert.equal(balance.credits,1);assert.equal(balance.option.code,'INFT 151');
      assert.equal(source.option.reviewedTargetId,shortfall.id);assert.equal(source.option.reviewedProofSha256,reviewed.review.proofSha256);assert.equal(selectedQuality.publication.ready,true);
      assert.equal(assessPathwayQuality({model,plan:selected,asOf:reviewed.previousAsOf}).publication.ready,false,'The retained November29 provider route evidence cannot make a November28 research snapshot publication-ready.');
      const historical=requirement.options.find(option=>option.id===shortfall.fromOptionId);assert.equal(historical.credits,4);assert.equal(historical.evidence,'conditional');
      const invalid=Planner.generate(model,{providers,allowConditional:true,priority:'transfer',completed:[],optimizationNodeBudget:0,optionSelections:{[requirement.id]:historical.id}});
      assert(invalid.setupIssues.some(issue=>issue.code==='invalid_selection'&&issue.requirementId===requirement.id),'The raw four-credit option remains unavailable for new planning.');
      const completion={requirementId:requirement.id,optionId:historical.id,provider:historical.provider,sourceProvider:historical.provider,code:historical.code,credits:4,sourceCredits:3,creditSystem:'semester',sourceCreditSystem:'semester',status:'confirmed',learningId:'legacy-evaluated-cli-the101'};
      const snapshot=JSON.stringify(completion),legacy=Planner.generate(model,{providers,allowConditional:true,priority:'transfer',completed:[completion],optimizationNodeBudget:0});
      assert.equal(JSON.stringify(completion),snapshot);assert.equal(legacy.rows.find(row=>row.requirementId===requirement.id).option.id,historical.id);assert.equal(legacy.rows.find(row=>row.requirementId===requirement.id).status,'confirmed');
      assert.equal(legacy.rows.find(row=>row.requirementId===shortfall.balance.requirementId).credits,0);assert.equal(legacy.totals.accounted,120);
    }else{
      assert.equal(selectedQuality.publication.ready,false,'selecting an unapproved conditional award preserves the publication gate');
      assert(selectedQuality.findings.some(finding=>finding.blocking&&finding.code==='conditional-award'));
    }
  }
});
