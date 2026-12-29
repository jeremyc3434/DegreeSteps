/* Acceptance uses the compiled local catalog, registry, ledgers and public APIs. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Catalog = require('./dist/program-catalog.js');
const Journey = require('./dist/journey-engine.js');
const Sheet = require('./dist/sheet-state.js');
const Compare = require('./dist/plan-comparison-engine.js');
const Facts = require('./dist/program-opportunities.js');
const Planner = require('./dist/planner.js');
const root = path.join(__dirname, 'dist');
const clone = value => JSON.parse(JSON.stringify(value));
const index = require('./dist/data/curriculum-registry.json');
const costs = require('./dist/data/cost-comparisons.json');
const requests = [];
const fetcher = async file => {
  requests.push(file);
  try { const value = JSON.parse(fs.readFileSync(path.join(root, file), 'utf8')); return {ok:true, json:async () => clone(value)}; }
  catch { return {ok:false, status:404}; }
};
const ready = (async () => {
  const merged = Catalog.merge(require('./dist/data/pathways.json'), require('./dist/data/program-catalog.json'));
  const catalog = await Catalog.loadIndex(merged, {fetcher, required:true});
  const models = await Catalog.loadModels(index.models.map(entry => entry.id), {fetcher, required:true});
  return {catalog, models};
})();
const pick = (catalog, modelId) => catalog.pathways.find(route => route.modelId === modelId);
const seed = (catalog, route) => Journey.initialize(Sheet.selectPathway(Sheet.initialize(null, null, catalog), route), null, catalog);
const targets = ['curriculum-liberty-psychology-bs-online', 'curriculum-snhu-catalog-8919d742796348bd', 'curriculum-wgu-bs-computer-science-reviewed'];
const inactiveStatuses=new Set(['planned','upcoming','approval-pending','inactive']);
const sourceModelIds=fs.readdirSync(path.join(__dirname,'content/curricula'),{withFileTypes:true}).filter(entry=>entry.isFile()&&entry.name.endsWith('.json')).flatMap(entry=>{
 const document=JSON.parse(fs.readFileSync(path.join(__dirname,'content/curricula',entry.name),'utf8'));
 return (document.models||document.programs||[]).filter(model=>!inactiveStatuses.has(model.status)).map(model=>model.id);
}).sort();
const standaloneModelIds=Catalog.modelFiles.map(file=>JSON.parse(fs.readFileSync(path.join(root,file),'utf8')).id).sort();
const reviewedNov27Cohort=require('./test-support/fixtures/degree-expansion/nov27-complete-degree-cohort.json');
const reviewedDec06Cohort=require('./test-support/fixtures/degree-expansion/dec06-reviewed-growth.json');
const reviewedSportCohort=require('./test-support/fixtures/degree-expansion/dec07-sport-management.json');
const reviewedCSUAssociates=require('./test-support/fixtures/degree-expansion/dec07-csu-associates.json');
const reviewedUMGCAI=require('./test-support/fixtures/degree-expansion/dec07-umgc-ai-applications.json');
const reviewedWGUAI=require('./test-support/fixtures/degree-expansion/dec07-wgu-ai-engineering.json');
const legacyAPUAssociateIds=[
 'curriculum-apus-associate-of-arts-in-business-administration',
 'curriculum-apus-associate-of-arts-in-criminal-justice',
 'curriculum-apus-associate-of-science-in-cybersecurity'
];

test('all active source and standalone curricula load once per file and preserve exact ledgers without personal awards', async () => {
  const {catalog, models} = await ready;
  const researchedReady=new Map([
    ['curriculum-snhu-bs-business-administration',{external:90,institutional:30}],
    ['curriculum-snhu-ba-psychology',{external:84,institutional:36}],
    ['curriculum-snhu-bs-information-technologies',{external:75,institutional:45}],
    ['curriculum-snhu-bs-healthcare-administration',{external:63,institutional:57}],
    ['curriculum-snhu-bs-criminal-justice',{external:72,institutional:48}],
    ['curriculum-snhu-bs-accounting',{external:69,institutional:51}],
    ['curriculum-snhu-bs-finance',{external:78,institutional:42}],
    ['curriculum-snhu-bs-marketing',{external:75,institutional:45}],
    ['curriculum-snhu-bs-human-resource-management',{external:81,institutional:39}],
    ['curriculum-snhu-bs-operations-management',{external:81,institutional:39}],
    ['curriculum-snhu-bs-cybersecurity',{external:66,institutional:54}],
    ['curriculum-snhu-bs-computer-science',{external:66,institutional:54}],
    ['curriculum-snhu-bs-data-analytics',{external:72,institutional:48}],
    ['curriculum-snhu-ba-communication',{external:78,institutional:42}],
    ['curriculum-snhu-ba-english',{external:66,institutional:54}],
    ['curriculum-snhu-ba-human-services',{external:63,institutional:57}],
    ['curriculum-snhu-ba-sociology',{external:66,institutional:54}],
    ['curriculum-snhu-ba-history',{external:69,institutional:51}],
    ['curriculum-snhu-bs-health-sciences',{external:69,institutional:51}],
    ['curriculum-umgc-bachelor-of-science-in-marketing',{external:79,institutional:41}],
    ['curriculum-umgc-bachelor-of-science-in-human-resource-management',{external:79,institutional:41}],
    ['curriculum-umgc-bachelor-of-science-in-accounting',{external:79,institutional:41}],
    ['curriculum-umgc-bachelor-of-science-in-psychology',{external:88,institutional:32}],
    ['curriculum-umgc-bachelor-of-science-in-criminal-justice',{external:85,institutional:35}],
    ['curriculum-umgc-bachelor-of-science-in-health-services-management',{external:73,institutional:47}],
    ['curriculum-umgc-bachelor-of-science-in-computer-science',{external:86,institutional:34}],
    ['curriculum-umgc-bachelor-of-science-in-cybersecurity-technology',{external:82,institutional:38}],
    ['curriculum-umgc-bachelor-of-science-in-cybersecurity-management-and-policy',{external:88,institutional:32}],
    ['curriculum-umgc-bachelor-of-science-in-data-science',{external:79,institutional:41}],
    ['curriculum-umgc-bachelor-of-science-in-computer-information-systems',{external:88,institutional:32}],
    ['curriculum-umgc-bachelor-of-arts-in-communication-studies',{external:82,institutional:38}],
    ['curriculum-umgc-bachelor-of-science-in-social-science',{external:88,institutional:32}],
    ['curriculum-umgc-bachelor-of-arts-in-history',{external:88,institutional:32}],
    ['curriculum-wgu-catalog-ecceaa488637ac83',{external:69,institutional:41}],
    ['curriculum-wgu-catalog-361f89603efa8208',{external:0,institutional:31}],
        ['curriculum-liberty-business-finance-bs-online',{external:66,institutional:54}],
    ['curriculum-liberty-business-hrm-bs-online',{external:72,institutional:48}],
    ['curriculum-liberty-business-marketing-analytics-bs-online',{external:69,institutional:51}],
    ['curriculum-liberty-criminal-justice-homeland-security-bs-online',{external:60,institutional:60}],
    ['curriculum-liberty-information-systems-bs-online',{external:60,institutional:60}],
    ['curriculum-liberty-interdisciplinary-studies-bs-online',{external:90,institutional:30}],
    ['curriculum-liberty-paralegal-studies-bs-online',{external:60,institutional:60}],
    ['curriculum-liberty-political-science-bs-online',{external:63,institutional:57}],
    ['liberty-business-residential',{external:83,institutional:37}],
    ['liberty-criminal-justice-online',{external:72,institutional:48}],
    ['liberty-criminal-justice-residential',{external:74,institutional:46}],
    ['curriculum-gcu-bsba-campus',{external:26,institutional:94}],
    ['curriculum-liberty-healthcare-administration-bs-online',{external:81,institutional:39}],
    ['curriculum-liberty-psychology-bs-online',{external:81,institutional:39}],
    // The ordinary journey keeps its existing non-CLI provider defaults.
    ['curriculum-liberty-history-bs-online',{external:72,institutional:48}],
    ['curriculum-liberty-human-services-bs-online',{external:66,institutional:54}],
    ['curriculum-liberty-psychology-addictions-online',{external:72,institutional:48}],
    ['curriculum-liberty-interdisciplinary-aa-online',{external:39,institutional:21}],
    ['curriculum-liberty-accounting-aa-online-univ104',{external:39,institutional:24}],
    ['curriculum-liberty-business-aa-online-univ104',{external:39,institutional:24}],
    ['curriculum-excelsior-bps-business-and-management',{external:75,institutional:45}],
    ['curriculum-excelsior-bs-national-security-no-concentration',{external:57,institutional:63}],
    ['curriculum-excelsior-bs-health-sciences-no-concentration',{external:69,institutional:51}],
    ['curriculum-excelsior-bs-business-accounting',{external:78,institutional:42}],
    ['curriculum-excelsior-bs-business-finance',{external:78,institutional:42}],
    ['curriculum-excelsior-bs-business-human-resources-management',{external:78,institutional:42}],
    ['curriculum-excelsior-bs-business-marketing',{external:78,institutional:42}],
    ['curriculum-liberty-criminal-justice-aa-online-univ104',{external:39,institutional:24}],
    ['curriculum-liberty-apologetics-aa-online-univ104',{external:32,institutional:31}],
    ['curriculum-liberty-religion-aa-online-univ104',{external:35,institutional:28}],
    ['curriculum-liberty-psychology-aa-online-univ104',{external:39,institutional:24}],
    ['curriculum-liberty-psychology-bs-residential',{external:75,institutional:45}],
    ['curriculum-umpi-maol-yourpace',{external:0,institutional:36}],
    ['curriculum-umpi-ba-business-leadership',{external:33,institutional:87}],
    ['curriculum-umpi-ba-business-project-management',{external:33,institutional:87}],
    ['curriculum-umpi-ba-business-accounting',{external:33,institutional:87}],
    ['curriculum-umpi-ba-business-marketing',{external:33,institutional:87}],
    ['curriculum-umpi-ba-psychology',{external:42,institutional:78}],
    ['curriculum-umpi-ba-criminal-justice',{external:36,institutional:84}],
    ['curriculum-wgu-bs-data-analytics-reviewed',{external:65,institutional:57}],
    ['curriculum-wgu-bs-cloud-network-engineering-general-reviewed',{external:37,institutional:72}],
    ['curriculum-wgu-bs-cloud-network-engineering-aws-reviewed',{external:37,institutional:75}],
    ['curriculum-wgu-bs-cloud-network-engineering-cisco-reviewed',{external:37,institutional:75}],
    ['curriculum-wgu-bs-cloud-network-engineering-azure-reviewed',{external:37,institutional:75}],
    ['curriculum-wgu-catalog-2e49db64c32dfc79',{external:78,institutional:39}],
    ['curriculum-wgu-catalog-689e417cff765fc9',{external:72,institutional:40}],
    ['curriculum-wgu-catalog-d6925a8fbb6e8d9a',{external:78,institutional:43}],
    ['curriculum-wgu-catalog-c023977432f945c3',{external:63,institutional:52}],
    ['curriculum-wgu-catalog-f5987d0b65c06f56',{external:63,institutional:52}],
    // The per-program evidence date also restores these eight published
    // WGU ledgers. Pin each reviewed mix independently of the other programs.
    ['curriculum-wgu-catalog-995901539a30b649',{external:38,institutional:53}],
    ['curriculum-wgu-catalog-1d1cb06c2d479685',{external:29,institutional:75}],
    ['curriculum-wgu-catalog-94e68cf7b91dec17',{external:63,institutional:47}],
    ['curriculum-wgu-catalog-4431e5205a7d441a',{external:61,institutional:49}],
    ['curriculum-wgu-catalog-93e0bd6d0c7171ac',{external:63,institutional:57}],
    ['curriculum-wgu-catalog-19be0ad2d1922f49',{external:40,institutional:66}],
    ['curriculum-wgu-catalog-a4bbd78b1b3233b7',{external:37,institutional:85}],
    ['curriculum-wgu-catalog-bc26f6f5019c6ee3',{external:28,institutional:94}],
    ['curriculum-wgu-catalog-358f1e10651bf3d8',{external:72,institutional:49}],
    ['curriculum-wgu-catalog-bf14bd14e87ae7aa',{external:64,institutional:48}],
    ['curriculum-wgu-bs-computer-science-reviewed',{external:51,institutional:70}],
    ['curriculum-wgu-catalog-3a9fedcacbfcccae',{external:61,institutional:59}],
    ['curriculum-wgu-catalog-d734fb4b04eded7c',{external:50,institutional:60}],
    ['curriculum-wgu-catalog-b2a8a37d4fbedabd',{external:0,institutional:34}],
    ['curriculum-wgu-catalog-b83ee97289a0732a',{external:0,institutional:35}],
    ['curriculum-wgu-catalog-c4a7efe739d67a5c',{external:0,institutional:36}],
    ['curriculum-purdue-global-bs-business-administration',{external:95,institutional:85}],
    ['curriculum-purdue-global-bs-human-resource-management',{external:95,institutional:85}],
    ['curriculum-purdue-global-bs-organizational-management',{external:130,institutional:50}],
    ['curriculum-purdue-global-bs-communication',{external:90,institutional:90}],
    ['curriculum-purdue-global-bs-sustainability',{external:125,institutional:55}],
    ['curriculum-purdue-global-bs-professional-studies',{external:115,institutional:65}],
    ['curriculum-purdue-global-bs-health-care-administration',{external:105,institutional:75}],
    ['curriculum-purdue-global-bs-aviation-management',{external:95,institutional:85}],
    ['curriculum-purdue-global-bs-accounting-and-analytics',{external:90,institutional:90}],
    ['curriculum-purdue-global-bs-cybersecurity',{external:90,institutional:90}],
    ['curriculum-capella-bs-business-administration-flexpath',{external:0,institutional:180}]
  ]);
  // These exact new baselines have separately published research outcomes;
  // their readiness does not grant another model or an unfinished course an award.
  const quality=require('./dist/data/pathway-quality-report.json');
  assert.equal(reviewedNov27Cohort.cases.length,14);
  assert.equal(new Set(reviewedNov27Cohort.cases.map(item=>item.modelId)).size,14);
  for(const item of reviewedNov27Cohort.cases)researchedReady.set(item.modelId,{external:item.outside,institutional:item.total-item.outside});
  const reviewedCohorts=[...reviewedDec06Cohort.programs,...reviewedSportCohort.programs,...reviewedCSUAssociates.programs,...reviewedUMGCAI.programs,...reviewedWGUAI.programs];
  const reviewedCohortsByModel=new Map(reviewedCohorts.map(item=>[item.modelId,item]));
  const publishedBaselines=require('./dist/data/baseline-index.json').baselines;
  for(const item of reviewedCohorts){
    assert(!researchedReady.has(item.modelId),item.modelId+' has only one reviewed starting baseline');
    researchedReady.set(item.modelId,{external:item.transferCredits,institutional:item.totalCredits-item.transferCredits});
  }
  const wguBounded=require('./content/pathway-kits/wgu/reviews/current-ledger-residency-2026-11-26.json'),wguMBA=require('./content/pathway-kits/wgu/reviews/mba-family-2026-11-26.json');
  const addedWGU=[...wguBounded.programs.map(program=>program.modelId),'curriculum-wgu-catalog-b2a8a37d4fbedabd','curriculum-wgu-catalog-b83ee97289a0732a','curriculum-wgu-catalog-c4a7efe739d67a5c'];
  assert.equal(addedWGU.length,8);assert.equal(wguMBA.programs.length,3);
  const msml=models.find(model=>model.id==='curriculum-wgu-catalog-361f89603efa8208');
  assert(msml);assert.equal(msml.catalog,'202007');assert.equal(msml.totalCredits,31);assert.equal(msml.requirements.length,10);
  assert(msml.requirements.every(row=>row.options.every(option=>option.provider==='University')),'The MSML baseline contains no approved outside graduate coursework');
  assert.equal(msml.externalCreditPolicyBasis,'residency-ceiling-only','A complete all-WGU baseline does not grant transfer permission');
  for(const modelId of addedWGU){const expected=researchedReady.get(modelId),outcome=quality.programs.find(program=>program.modelId===modelId);assert(expected&&outcome,modelId+' exact reviewed WGU expansion');assert.equal(outcome.publication.ready,true,modelId);assert.equal(outcome.metrics.degreeCredits,expected.external+expected.institutional,modelId);assert.equal(outcome.metrics.publishedOutsideCredits,expected.external,modelId);assert.equal(outcome.metrics.conditionalOutsideCredits,0,modelId);assert.equal(outcome.execution.awardedCreditsInBaseline,0,modelId);}
  for(const modelId of ['curriculum-liberty-interdisciplinary-aa-online','curriculum-liberty-psychology-bs-residential','curriculum-umpi-maol-yourpace','curriculum-wgu-bs-data-analytics-reviewed','curriculum-wgu-bs-cloud-network-engineering-general-reviewed','curriculum-wgu-bs-cloud-network-engineering-aws-reviewed','curriculum-wgu-bs-cloud-network-engineering-cisco-reviewed','curriculum-wgu-bs-cloud-network-engineering-azure-reviewed']){
    const outcome=quality.programs.find(program=>program.modelId===modelId),expected=researchedReady.get(modelId);
    assert(outcome,modelId);assert.equal(outcome.publication.ready,true,modelId);
    assert.equal(outcome.research.academicCountsValid,true,modelId);
    assert.equal(outcome.metrics.degreeCredits,expected.external+expected.institutional,modelId);
    assert.equal(outcome.metrics.publishedOutsideCredits,expected.external,modelId);
    assert.equal(outcome.metrics.conditionalOutsideCredits,0,modelId);
    assert.equal(outcome.execution.awardedCreditsInBaseline,0,modelId);
  }
  const observedReady=[];
  assert.deepEqual(index.models.filter(entry=>entry.path.startsWith('data/curricula/')).map(entry=>entry.id).sort(),sourceModelIds,'Every active researched source model must be registered');
  assert.deepEqual(index.models.filter(entry=>Catalog.modelFiles.includes(entry.path)).map(entry=>entry.id).sort(),standaloneModelIds,'Established standalone curricula must remain registered');
  assert.equal(catalog.curriculumRegistry.modelCount,sourceModelIds.length+standaloneModelIds.length);
  assert.deepEqual(models.map(model=>model.id).sort(),[...sourceModelIds,...standaloneModelIds].sort());
  for (const entry of index.models) {
    const reviewed=reviewedCohortsByModel.get(entry.id);
    const route = reviewed?catalog.pathways.find(item=>item.id===reviewed.pathwayId&&item.modelId===entry.id):pick(catalog, entry.id);
    assert(route, entry.id);
    const state = seed(catalog, route);
    let publishedBaseline;
    if(reviewed){
      publishedBaseline=publishedBaselines[[entry.id,route.id,'online'].join('|')];
      assert(publishedBaseline?.qualityReady&&publishedBaseline.researchStatus==='research-ready',entry.id);
      assert.equal(quality.programs.find(program=>program.modelId===entry.id)?.publication.ready,true,entry.id);
      state.scenarios[entry.id]={providers:[...new Set(publishedBaseline.rows.map(row=>row.provider).filter(provider=>provider&&provider!=='University'))],
        allowConditional:false,optionSelections:Object.fromEntries(publishedBaseline.rows.map(row=>[row.requirementId,row.optionId]))};
    }
    const before = JSON.stringify(state);
    const draft = Journey.buildDraft(state, catalog, models);
    assert(draft.plan, entry.id);
    assert.equal(draft.program.id, entry.id);
    assert.equal(draft.plan.rows.length, draft.program.requirements.length, entry.id);
    assert.equal(new Set(draft.plan.rows.map(row => row.requirementId)).size, draft.plan.rows.length, entry.id);
    if(entry.id==='curriculum-tesu-bs-international-business'){
      const ids=['international-business-introduction','international-business-elective-1','international-business-elective-2','international-business-elective-3'];
      const required=draft.program.requirements.filter(row=>row.transferRequired);
      assert.deepEqual(required.map(row=>row.id),ids);
      assert.equal(required.reduce((sum,row)=>sum+row.credits,0),12);
      for(const row of required){assert.deepEqual(row.options,[]);assert.equal(row.code,undefined);assert(row.sourceIds.includes('tesu-bs-international-business-current-2026-12-05'));}
      const gaps=draft.plan.rows.filter(row=>ids.includes(row.requirementId));
      assert.equal(gaps.length,4);assert(gaps.every(row=>row.option===null&&row.status==='unresolved'));
      assert.equal(draft.plan.totals.accounted,108,'The twelve transfer-required credits have no invented receiving-university fallback');
      assert.equal(draft.plan.validation.academicCountsValid,false);
      assert.deepEqual(draft.plan.validation.errors.filter(error=>error.code==='unfilled_requirement').map(error=>error.requirementId).sort(),[...ids].sort());
      assert.equal(researchedReady.has(entry.id),false);assert.equal(quality.programs.find(program=>program.modelId===entry.id).publication.ready,false);
    }else{
      assert.equal(draft.plan.totals.accounted, draft.program.totalCredits, entry.id);
      assert.equal(draft.plan.validation.academicCountsValid, true, entry.id);
    }
    assert.deepEqual(draft.targetIssues, [], entry.id);
    assert.equal(draft.plan.totals.confirmed, 0, entry.id);
    if(researchedReady.has(entry.id)){
      observedReady.push(entry.id);
      assert.equal(draft.plan.readiness,'review-ready','A complete sourced proposal can be ready to review without an individual award: '+entry.id);
      assert.deepEqual(draft.plan.validation.errors,[],entry.id);
      assert.equal(draft.plan.coverage.conditionalExternalCredits,0,entry.id);
      assert.equal(draft.plan.totals.external,researchedReady.get(entry.id).external,entry.id);
      assert.equal(draft.plan.totals.institutional,researchedReady.get(entry.id).institutional,entry.id);
      if(publishedBaseline)assert.deepEqual(draft.plan.rows.map(row=>[row.requirementId,row.option?.id??null,row.credits]),
        publishedBaseline.rows.map(row=>[row.requirementId,row.optionId,row.credits]),entry.id+' retains the reviewed starting choices');
      const balancePolicy=Planner.creditBalancePolicy(draft.program);
      const inactiveBalance=row=>balancePolicy?.balanceRequirementIds.includes(row.requirementId)&&row.credits===0&&row.option===null;
      assert(draft.plan.rows.every(row=>inactiveBalance(row)||(!row.selectionRequired&&row.option?.evidence==='published')),entry.id);
      const sourceIds=new Set(draft.program.sources.map(source=>source.id));
      for(const row of draft.plan.rows){
        if(inactiveBalance(row))continue;
        assert(row.option.sourceIds.length>0&&row.option.sourceIds.every(id=>sourceIds.has(id)),entry.id+' '+row.requirementId);
        assert.equal(row.status,'planned','Source review must not turn an unfinished course into completed learning: '+entry.id);
      }
    }else{
      // Since 2026-12-01 a documented policy answer (quoted, linked) clears the planner's policy check. Such a plan may be
      // planner-valid, but it still must not be publication-ready: its open course rows stay explicit at the confirmation tier.
      const outcome=quality.programs.find(program=>program.modelId===entry.id);
      if(draft.plan.readiness==='review-ready')assert(outcome&&outcome.publication.ready===false&&outcome.publication.buildable===true&&outcome.publication.schoolLevelBlockers.length===0&&outcome.publication.reasonCodes.length>0,'Open research or individual applicability must remain explicit: '+entry.id);
      else{
        assert.equal(draft.plan.readiness,'draft','Open research or individual applicability must remain explicit: '+entry.id);
        assert(draft.plan.validation.errors.length>0,entry.id+' needs a concrete reason for its draft status');
      }
    }
    if(legacyAPUAssociateIds.includes(entry.id)){
      assert.equal(researchedReady.has(entry.id),false,'A reviewed APU edition cannot silently promote its legacy open-slot model');
      assert.equal(draft.plan.readiness,'draft',entry.id);
      assert(draft.plan.validation.errors.length>0,entry.id+' retains its unresolved legacy choices');
    }
    assert.equal(draft.plan.costs.costComplete, false, entry.id);
    assert.equal(draft.plan.costs.total, null, entry.id);
    assert.equal(JSON.stringify(state), before, 'Build must not mutate saved records: ' + entry.id);
    if (draft.plan.costs.universityCredits > 0 && draft.input.universityRate === 0) assert.equal(draft.plan.costs.universityTuition, null, 'Unknown tuition must not become free: ' + entry.id);
  }
  assert.deepEqual(observedReady.sort(),[...researchedReady.keys()].sort());
  for (const file of new Set(index.models.map(entry => entry.path))) assert.equal(requests.filter(request => request === file).length, 1, file);
});

test('the exact November 27 cohort opens complete source-bound baselines without awarding unfinished courses',async()=>{
  const {catalog,models}=await ready;
  const quality=require('./dist/data/pathway-quality-report.json'),baselines=require('./dist/data/baseline-index.json');
  assert.equal(baselines.privateRecordsIncluded,false);
  assert.equal(reviewedNov27Cohort.expectedCount,14);assert.equal(reviewedNov27Cohort.cases.length,14);
  for(const item of reviewedNov27Cohort.cases){
    const route=pick(catalog,item.modelId),state=seed(catalog,route),before=JSON.stringify(state);
    const draft=Journey.buildDraft(state,catalog,models),program=draft.program,plan=draft.plan;
    const outcome=quality.programs.find(entry=>entry.modelId===item.modelId);
    const saved=Object.values(baselines.baselines).filter(entry=>entry.modelId===item.modelId&&entry.pathwayId===route.id);
    assert.equal(saved.length,1,item.modelId+' has one exact route baseline');
    const baseline=saved[0],sources=new Map(program.sources.map(source=>[source.id,source]));
    assert.equal(outcome.publication.ready,true,item.modelId);
    assert.equal(outcome.research.completeRequirementLedger,true,item.modelId);
    assert.equal(outcome.research.completeNamedBaseline,true,item.modelId);
    assert.equal(outcome.execution.awardedCreditsInBaseline,0,item.modelId);
    assert.deepEqual(outcome.findings.filter(finding=>finding.blocking||finding.category!=='student-task'),[],item.modelId+' has no unresolved research; individual admission and official-record tasks remain explicit');
    assert.equal(baseline.qualityReady,true,item.modelId);assert.equal(baseline.researchStatus,'research-ready',item.modelId);
    assert.equal(baseline.validation.academicCountsValid,true,item.modelId);
    assert.deepEqual([baseline.summary.totalCredits,baseline.summary.transferCredits,baseline.summary.universityCredits],[item.total,item.outside,item.total-item.outside],item.modelId);
    assert.equal(program.creditSystem,item.creditSystem,item.modelId);
    assert.equal(baseline.rows.length,program.requirements.length,item.modelId);
    const ledger=rows=>rows.map(row=>[row.requirementId,row.optionId||row.option?.id,row.credits,row.status]).sort((a,b)=>a[0].localeCompare(b[0]));
    assert.deepEqual(ledger(plan.rows),ledger(baseline.rows),item.modelId+' opens the whole saved researched baseline');
    assert.deepEqual([plan.totals.accounted,plan.totals.external,plan.totals.institutional,plan.totals.confirmed,plan.totals.reported],[item.total,item.outside,item.total-item.outside,0,0],item.modelId);
    for(const requirement of program.requirements){
      assert(requirement.sourceIds.length>0,item.modelId+' '+requirement.id+' has requirement evidence');
      for(const id of requirement.sourceIds)assert.match(sources.get(id)?.url||'',/^https:\/\//,item.modelId+' '+id);
      const row=plan.rows.find(entry=>entry.requirementId===requirement.id),option=row.option;
      assert.equal(row.status,'planned',item.modelId+' '+requirement.id+' is proposed, not earned');
      assert.equal(option.evidence,'published',item.modelId+' '+requirement.id);
      assert(option.sourceIds.length>0,item.modelId+' '+requirement.id+' has selected-course evidence');
      for(const id of option.sourceIds)assert.match(sources.get(id)?.url||'',/^https:\/\//,item.modelId+' '+id);
      if(option.provider!=='University'){
        assert(option.sourceCredits>0,item.modelId+' preserves the original outside quantity');
        assert(['semester','quarter','competency-unit'].includes(option.sourceCreditSystem),item.modelId+' preserves the original outside unit');
      }
    }
    assert.deepEqual(state.learning,[],item.modelId);assert.equal(JSON.stringify(state),before,item.modelId+' must not write personal learning');
  }
});

test('real Liberty Psychology, SNHU Business and WGU Computer Science switch without losing source records, statuses, notes or quotes', async () => {
  const {catalog, models} = await ready;
  const liberty = pick(catalog, targets[0]), source = models.find(model => model.id === liberty.modelId);
  let state = seed(catalog, liberty);
  const providers = ['Sophia', 'Study.com', 'StraighterLine'];
  state.learning = providers.map((provider, i) => {
    const requirement = source.requirements.find(req => req.options.some(option => option.provider === provider));
    const option = requirement.options.find(option => option.provider === provider);
    return {id:'acceptance-' + i, provider, code:option.code || option.id, title:option.title,
      credits:option.sourceCredits || option.bundleCredits || option.credits, creditSystem:option.sourceCreditSystem || option.creditSystem || 'semester',
      status:['earned', 'in-progress', 'saved'][i], privateNote:'Keep source note ' + i,
      evaluations:i ? [] : [{programId:source.id, requirementId:requirement.id, optionId:option.id, status:'confirmed'}]};
  });
  state.sheet.notes = {[source.id]:{'private-advisor-note':'My exact advisor note'}};
  state.scenarios[source.id] = {universityRate:432, fees:99, feesConfirmed:true, providerWeeks:{StraighterLine:7}, optionSelections:{}};
  const original = clone({learning:state.learning, notes:state.sheet.notes, quote:state.scenarios[source.id]});
  for (const modelId of [...targets, targets[0]]) {
    const route = pick(catalog, modelId);
    const remembered = Catalog.rememberPlan(state, Journey.buildDraft(state, catalog, models));
    state = Journey.applyAnswer(remembered, 'school', route.school, catalog);
    state = Journey.applyAnswer(state, 'degree', route.id, catalog);
    state.profile.modality = 'online';
    state.profile.classroomImportance = 'open';
    state = Journey.initialize(JSON.stringify(state), null, catalog);
    const draft = Journey.buildDraft(state, catalog, models);
    assert(draft.plan, modelId);
    assert.equal(draft.program.id, modelId);
    assert.equal(draft.plan.validation.academicCountsValid, true, modelId);
    assert.deepEqual(state.learning, original.learning, modelId);
    assert.deepEqual(state.sheet.notes, original.notes, modelId);
    assert.deepEqual(state.scenarios[source.id], original.quote, modelId);
    if (modelId !== source.id) assert.equal(draft.plan.totals.confirmed, 0, 'School confirmation is exact-degree specific');
  }
  assert(state.whatIf.snapshots.some(snapshot => snapshot.pathwayId === liberty.id));
  assert(state.whatIf.snapshots.every(snapshot => !('learning' in snapshot) && !('notes' in snapshot)));
});

test('real popular plans retain valid counts for time and cost priorities and use sourced prices without zero-tuition claims', async () => {
  const {catalog, models} = await ready;
  for (const modelId of targets) for (const priority of ['speed', 'cost']) {
    const state = seed(catalog, pick(catalog, modelId));
    state.profile.priority = priority;
    const draft = Journey.buildDraft(state, catalog, models);
    assert.equal(draft.plan.validation.academicCountsValid, true, modelId + ' ' + priority);
    assert.equal(draft.plan.totals.accounted, draft.program.totalCredits);
    if(draft.program.pricing?.model==='per-credit'&&Number.isFinite(draft.program.pricing.amount)){
      assert.equal(draft.plan.costs.universityTuition,draft.plan.totals.institutional*draft.program.pricing.amount,modelId+' uses its sourced tuition for a fresh plan');
      assert.equal(draft.input.universityRateBasis,'published-program-price');
      assert.equal(draft.input.universityRateSourceUrl,draft.program.pricing.sourceUrl);
    }else assert.equal(draft.plan.costs.universityTuition,null,modelId+' needs a price quote or subscription term estimate');
    assert.equal(draft.plan.costs.total, null);
  }
  const phoenix = Journey.buildDraft(seed(catalog, pick(catalog, 'curriculum-phoenix-cb-mba')), catalog, models);
  assert.equal(phoenix.input.universityRate, 300);
  assert.equal(phoenix.plan.costs.universityTuition, 9900);
  assert.equal(phoenix.input.universityRateBasis, 'published-program-price');
  assert.match(phoenix.input.universityRateSourceUrl, /^https:\/\//);
  const phoenixState=seed(catalog,pick(catalog,'curriculum-phoenix-cb-mba'));
  assert.equal(Compare.build(phoenixState,catalog,models,costs,{selectedIds:['current'],fromCourses:true}).scenarios[0].summary.universityTuitionRemaining,9900);
  const wguRoute = pick(catalog, targets[2]), state = seed(catalog, wguRoute);
  assert.equal(Facts.priceText(wguRoute), '$4,125 per 6 months');
  state.scenarios[wguRoute.modelId] = {providers:[], universitySubscriptionTerms:3};
  const wgu = Journey.buildDraft(state, catalog, models);
  assert.equal(wgu.plan.costs.universityTuition, 12375);
  assert.equal(wgu.plan.costs.universityRateBasis, 'student-estimated-subscription-terms');
  assert.match(wgu.plan.costs.subscriptionAssumption, /your estimate/);
  const compared=Compare.build(state,catalog,models,costs,{selectedIds:['current'],fromCourses:true}).scenarios[0].summary;
  assert.equal(compared.universityTuitionRemaining,12375);
  assert.equal(compared.universityTermsRemaining,3);
});

test('an actual SNHU free-elective award stays elective in comparison cells and totals', async () => {
  const {catalog, models} = await ready;
  const route = pick(catalog, targets[1]), model = models.find(model => model.id === route.modelId);
  const requirement = model.requirements.find(req => ['elective', 'electives'].includes(req.category));
  const option = requirement.options.find(option => option.provider === 'Sophia');
  const state = seed(catalog, route);
  state.learning = [{id:'actual-elective', provider:option.provider, code:option.code, title:option.title,
    credits:option.sourceCredits || option.credits, creditSystem:option.sourceCreditSystem || 'semester', status:'earned',
    evaluations:[{programId:model.id, requirementId:requirement.id, optionId:option.id, status:'confirmed'}]}];
  for (const category of ['electives', 'elective']) {
    const realModels = clone(models);
    realModels.find(m => m.id === model.id).requirements.find(req => req.id === requirement.id).category = category;
    const result = Compare.build(state, catalog, realModels, costs, {selectedIds:['current']});
    const scenario = result.scenarios[0], cell = result.matrix.find(row => row.course.recordIds.includes('actual-elective')).cells.current;
    assert.equal(scenario.summary.electiveCompletedCredits, requirement.credits, category);
    assert.equal(scenario.summary.requiredCompletedCredits, 0, category);
    assert.equal(cell.placementType, 'elective', category);
  }
});

test('the four established real curricula remain buildable with the expanded index', async () => {
  const {catalog, models} = await ready;
  const legacy = await Catalog.loadModels([], {fetcher, required:true});
  assert.equal(legacy.length, 4);
  for (const model of legacy) {
    const route = pick(catalog, model.id), state = seed(catalog, route);
    const draft = Journey.buildDraft(state, catalog, models);
    assert.equal(draft.program.id, model.id);
    assert.equal(draft.plan.totals.accounted, model.totalCredits);
    assert.equal(draft.plan.validation.academicCountsValid, true, model.id);
  }
});
