/* The generated registry must preserve the reviewed award's actual scope. */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),Planner=require('./dist/planner.js'),View=require('./dist/course-plan-view.js');
const registry=require('./dist/data/curriculum-registry.json'),awards=require('./content/transfer-awards/liberty-named-awards-2026-11.json');
const byId=new Map(awards.awards.map(award=>[award.id,award])),packs=new Map();
const providerReview=require('./content/catalog/sophia-liberty-baseline-identities-reviewed-2026-11-18.json');
const reviewedIdentities=new Map(providerReview.courses.map(course=>[course.aceId,course]));
const baselineReview=require('./content/curricula/snapshots/liberty/expanded-online-baseline-review-2026-11-19.json'),reviewedScopes=new Map(baselineReview.scopes.map(scope=>[scope.modelId,scope]));
const modelFor=entry=>{if(!packs.has(entry.path))packs.set(entry.path,JSON.parse(fs.readFileSync('./dist/'+entry.path)));const payload=packs.get(entry.path);return(payload.models||[payload]).find(model=>model.id===entry.id);};
const sharedBundle=require('./content/reuse/liberty-undergraduate-awards.json'),associateReview=require('./content/curricula/snapshots/liberty/associate-shared-award-scope-reviewed-2026-12-05.json'),studyIdentityReview=require('./content/catalog/liberty-cj-study-identities-reviewed-2026-11-18.json');
const divinityReviewId='liberty-online-divinity-aa-gen-ed-placement-2026-12-06';
const divinityBiologyModels=new Map(['apologetics','religion'].map(degree=>[
 'curriculum-liberty-'+degree+'-aa-online-univ104','curriculum-liberty-'+degree+'-aa-online'
]));
const associateIdentityTargets=new Map([
 ...['accounting-aa-online','apologetics-aa-online','religion-aa-online'].map(slug=>['curriculum-liberty-'+slug+'|biol-101|liberty-named-study-com-sdcm-0001-biol-101',['study-sdcm-0001-v5','Study.com','SDCM-0001','BIOL 101']]),
 ...['apologetics-aa-online','religion-aa-online'].map(slug=>['curriculum-liberty-'+slug+'|hius-221|sophia-soph-0022',['sophia-soph-0022-v4','Sophia','SOPH-0022','HIUS 221']])
]);
function reviewedAssociateIdentity(model,requirement,option){
 const expected=associateIdentityTargets.get(model.id+'|'+requirement.id+'|'+option.id);if(!expected)return null;
 const scope=associateReview.programs.find(program=>program.modelId===model.id),lineage=option.sharedAwardProvenance,course=sharedBundle.providerCourses.find(course=>course.id===expected[0]);assert(scope&&lineage&&course);
 assert.equal(associateReview.reviewStatus,'approved');assert.equal(associateReview.reviewedOn,'2026-12-05');assert.equal(model.school,'Liberty University');assert.equal(model.format,'Online');assert.equal(model.level,'associate');assert.equal(model.catalogYear,'2026-2027');assert.equal(model.totalCredits,60);assert.equal(scope.retainedLedgerCredits,60);assert.equal(requirement.category,'general');assert.notEqual(requirement.institutionalOnly,true);
 assert.equal(lineage.bundleId,sharedBundle.id);assert.equal(lineage.providerCourseId,course.id);assert.equal(option.provider,expected[1]);assert.equal(option.code,expected[2]);assert.equal(option.receivingCode,expected[3]);assert.equal(requirement.code,expected[3]);assert.equal(option.evidence,'published');assert.equal(option.sourceCreditStatus,'verified-current-provider-and-ace');assert.equal(option.credits,requirement.credits);assert.equal(option.credits,3);assert.equal(option.creditSystem,'semester');assert.equal(model.creditSystem,'semester');assert.equal(option.eligibilityReview.status,'current-provider-version-reviewed');assert.equal(option.eligibilityReview.eligibleToStart,true);
 const award=sharedBundle.awards.find(award=>award.id===lineage.awardId),rule=sharedBundle.placementRules.find(rule=>rule.id===lineage.placementRuleId);assert(award&&rule);assert.equal(award.providerCourseId,course.id);assert.equal(award.scope.level,'associate');assert.equal(award.scope.modality,'online');assert.equal(award.scope.catalog,model.catalogYear);assert(award.scope.programIds.includes(model.id));assert.equal(rule.kind,'exact');assert(rule.modelIds.includes(model.id)&&rule.awardIds.includes(award.id));
 const originalReview=course.provider==='Study.com'?studyIdentityReview:providerReview,original=originalReview.courses.find(row=>row.aceId===option.code);assert(original&&original.activeOffering);assert.equal(originalReview.checkedOn,'2026-11-18');
 assert.equal(course.courseVersion,String(original.aceVersion));assert.equal(option.courseVersion,course.courseVersion);assert.equal(option.providerCourseCode,original.providerCourseCode);assert.equal(option.sourceCredits,original.sourceCredits);assert.equal(option.sourceCreditSystem,original.sourceCreditSystem);assert.equal(option.recommendationStart,original.recommendationStart);assert.equal(option.recommendationEnd,original.recommendationEnd);assert.equal(option.sourceCreditEvidence.status,'reviewed');assert(course.identitySourceIds.every(id=>option.sourceCreditEvidence.sourceIds.includes(id)&&option.recommendationPeriodSourceIds.includes(id)&&option.sourceCreditVerification.sourceIds.includes(id)));assert.equal(option.sourceCreditVerification.credits,original.sourceCredits);assert.equal(option.sourceCreditVerification.creditSystem,original.sourceCreditSystem);
 if(course.provider==='Study.com'){assert.equal(option.sourceCredits,3);assert.equal(option.courseVersion,'5');assert.equal(option.providerCoursePassingPercent,original.minimumPassingScore);assert.equal(course.scopeAdoptionReview.sourceReviewId,originalReview.id);assert.equal(course.scopeAdoptionReview.sourceCheckedOn,originalReview.checkedOn);assert.equal(course.scopeAdoptionReview.newReceivingAwardCreated,false);}
 for(const id of course.identitySourceIds){
  const shared=sharedBundle.sources.find(source=>source.id===id),retained=model.sources.find(source=>source.id===id),originalSource=originalReview.sources.find(source=>source.id===shared?.originalSourceId);assert(shared&&retained&&originalSource);assert(['ace','provider'].includes(shared.kind));assert(shared.roles.includes('provider-identity'));assert(!award.sourceIds.includes(id));assert(option.identitySourceIds.includes(id));
  assert.equal(shared.url,originalSource.url);assert.equal(retained.url,originalSource.url);assert.equal(shared.checkedOn||shared.checked,originalSource.checkedOn||originalSource.checked);assert.equal(retained.checkedOn||retained.checked,originalSource.checkedOn||originalSource.checked);assert.equal(shared.sha256||shared.sourceHtmlSha256,originalSource.sha256||originalSource.sourceHtmlSha256);assert.equal(retained.sourceContentHash,shared.sourceContentHash);
 }
 assert([...award.sourceIds,...award.scopeSourceIds,...rule.sourceIds].every(id=>option.sourceIds.includes(id)&&model.sources.some(source=>source.id===id)));
 const placement=option.degreePlacementEvidence;assert.equal(placement.modelId,model.id);assert.equal(placement.requirementId,requirement.id);assert.equal(placement.placementType,'exact-named-requirement');assert.equal(placement.receivingCode,award.receivingCode);assert.equal(placement.credits,requirement.credits);assert(placement.sourceIds.includes(scope.degreeSource.id));
 const degree=model.sources.find(source=>source.id===scope.degreeSource.id),bytes=fs.readFileSync(scope.degreeSource.capture);assert(degree);assert.equal(degree.url,scope.degreeSource.url);assert.equal(degree.checked,'2026-11-20');assert.equal(require('node:crypto').createHash('sha256').update(bytes).digest('hex'),scope.degreeSource.sha256);assert(scope.quotes.every(quote=>bytes.toString('utf8').includes(quote)));
 return course;
}

function verifyDivinityBiologyPlacement(model,requirement,option,award){
 const historicalId=divinityBiologyModels.get(model.id);
 assert(historicalId,'The placement review applies only to the two exact Divinity schedules');
 const historical=modelFor(registry.models.find(entry=>entry.id===historicalId));
 const original=historical.requirements.find(row=>row.id==='biol-101').options.find(item=>item.id===option.id);
 assert.equal(option.id,'liberty-named-study-com-sdcm-0001-biol-101');
 assert.equal(requirement.id,'biol-101');
 assert.equal(requirement.category,'general');
 assert.equal(model.totalCredits,63);
 assert(reviewedAssociateIdentity(historical,historical.requirements.find(row=>row.id==='biol-101'),original));
 assert.deepEqual(option.priorReceivingAwardReview,original.sharedAwardProvenance);
 const retainedFields=['provider','code','url','courseVersion','sourceCredits','sourceCreditSystem','sourceCreditStatus','sourceCreditEvidence','sourceCreditVerification','recommendationStart','recommendationEnd','recommendationPeriodSourceIds','identitySourceIds','receivingCode','sourcePage'];
 for(const field of retainedFields)assert.deepEqual(option[field],original[field],field);
 assert.equal(option.receivingMapStatus,'published-exact-named-requirement');
 assert.equal(option.evidenceType,'official-receiving-school-equivalency');
 assert.equal(option.mappingResearchClosed,true);
 const {modelId,catalogYear,modality,requirementId,receivingCode,credits,creditSystem,placementType,sourceIds}=option.degreePlacementEvidence;
 assert.deepEqual([modelId,catalogYear,modality,requirementId,receivingCode,credits,creditSystem,placementType],
  [model.id,'2026-2027','online',requirement.id,award.receivingCode,requirement.credits,'semester','exact-named-requirement']);
 const sources=new Map(model.sources.map(source=>[source.id,source.url]));
 assert([...option.sourceIds,...sourceIds,...option.identitySourceIds].every(id=>sources.has(id)));
 assert(sourceIds.some(id=>requirement.sourceIds.includes(id)&&sources.get(id).startsWith('https://catalog.liberty.edu/undergraduate/colleges-schools/rawlings-divinity/')));
 const primary=awards.sources.find(source=>source.provider===option.provider&&source.modality===modality);
 assert(option.sourceIds.some(id=>sources.get(id)===primary.url));
 assert.equal(option.credits,requirement.credits);
 assert.equal(option.creditSystem,model.creditSystem);
}
test('compiled named awards keep undergraduate, delivery, quantity and source boundaries',()=>{
 let seen=0,published=0,conditional=0;
 const divinityPlacements=new Set();
 for(const entry of registry.models){const model=modelFor(entry),mode=model.format==='Online'?'online':model.format==='Residential'?'campus':null;
  for(const req of model.requirements)for(const option of req.options){const award=byId.get(option.id);if(!award)continue;seen++;
   assert.equal(model.school,awards.school);assert(award.degreeLevels.includes(model.level));assert(award.modalities.includes(mode));assert.equal(req.institutionalOnly===true,false);if(option.evidence==='published'){
    published++;const scope=reviewedScopes.get(model.id),placement=option.degreePlacementEvidence,eligibility=option.eligibilityReview;
    if(option.mappingReviewId===divinityReviewId){
     verifyDivinityBiologyPlacement(model,req,option,award);
     assert(!divinityPlacements.has(model.id),'Duplicate Divinity Biology placement');
     divinityPlacements.add(model.id);
     continue;
    }
    if(option.sharedAwardProvenance){
     const bundle=require('./content/reuse/liberty-undergraduate-awards.json'),shared=bundle.awards.find(a=>a.id===option.sharedAwardProvenance.awardId),course=bundle.providerCourses.find(c=>c.id===option.sharedAwardProvenance.providerCourseId),rule=bundle.placementRules.find(r=>r.id===option.sharedAwardProvenance.placementRuleId);
     assert(shared&&course&&rule);assert.equal(option.mappingReviewId,bundle.id);assert.equal(option.receivingMapStatus,'published-shared-reviewed-award');assert.equal(option.mappingResearchClosed,true);assert.equal(option.evidenceType,'official-receiving-school-equivalency');
     assert.equal(shared.scope.school,model.school);assert.equal(shared.scope.catalog,model.catalogYear||model.catalog);assert.equal(shared.scope.modality,mode);assert(shared.scope.programIds.includes(model.id));assert(rule.modelIds.includes(model.id));
     assert.equal(placement.modelId,model.id);assert.equal(placement.requirementId,req.id);assert.equal(placement.catalogYear,shared.scope.catalog);assert.equal(placement.modality,mode);assert.equal(placement.receivingCode,shared.receivingCode);assert.equal(placement.credits,req.credits);assert.equal(placement.creditSystem,model.creditSystem);
     assert.equal(option.code,course.code);assert.equal(option.sourceCredits,course.sourceCredits);assert.equal(option.sourceCreditSystem,course.sourceCreditSystem);assert.equal(option.courseVersion,course.courseVersion);assert.equal(eligibility.eligibleToStart,true);assert.equal(eligibility.status,'current-provider-version-reviewed');
     assert(option.recommendationStart<=bundle.checkedOn&&option.recommendationEnd>=bundle.checkedOn);assert([...shared.sourceIds,...shared.scopeSourceIds,...rule.sourceIds].every(id=>option.sourceIds.includes(id)&&model.sources.some(source=>source.id===id)));
    }else{
    assert(scope,'Published named awards require the exact expanded baseline review');assert.equal(model.format,scope.format);assert.equal(model.catalogYear,scope.catalogYear);assert.equal(option.provider,'Sophia');
    assert.equal(option.mappingResearchClosed,true);assert.equal(option.receivingMapStatus,'published-online-receiving-award');assert.equal(option.evidenceType,'official-receiving-school-equivalency');
    assert.equal(placement.modelId,model.id);assert.equal(placement.requirementId,req.id);assert.equal(placement.catalogYear,scope.catalogYear);assert.equal(placement.modality,'online');assert.equal(placement.receivingCode,option.receivingCode);assert.equal(placement.credits,req.credits);assert.equal(placement.creditSystem,model.creditSystem);
    assert.equal(eligibility.reviewId,baselineReview.id);assert.equal(eligibility.checkedOn,baselineReview.checkedOn);assert.equal(eligibility.status,'current-provider-version-reviewed');assert.equal(eligibility.eligibleToStart,true);assert.equal(eligibility.recommendationPeriodStatus,'reviewed-current-window');
    assert(option.recommendationStart<=baselineReview.checkedOn&&option.recommendationEnd>=baselineReview.checkedOn);assert.equal(option.sourceCreditStatus,'verified-current-provider-and-ace');
    }
   }else{conditional++;assert.equal(option.evidence,'conditional','Other named awards retain their unresolved evidence condition');}
   assert.equal(option.credits,req.credits);assert.equal(option.creditSystem,model.creditSystem);assert.equal(option.receivingCode,award.receivingCode);
   if(option.sourceCreditStatus==='verified-current-provider-and-ace'){
    const identity=reviewedIdentities.get(option.code),associateIdentity=reviewedAssociateIdentity(model,req,option);if(!associateIdentity){assert(identity,'Only an independently reviewed identity can establish source credits');assert.equal(option.provider,'Sophia');assert.equal(option.sourceCredits,identity.sourceCredits);assert.equal(option.sourceCreditSystem,identity.sourceCreditSystem);assert.equal(option.sourceCreditEvidence.status,'reviewed');}
    const sourceIds=new Set(model.sources.map(source=>source.id));assert(option.sourceCreditEvidence.sourceIds.length>0&&option.sourceCreditEvidence.sourceIds.every(id=>sourceIds.has(id)));assert(option.recommendationPeriodSourceIds.length>0&&option.recommendationPeriodSourceIds.every(id=>sourceIds.has(id)));
   }else{assert.equal(option.sourceCreditStatus,'unknown');assert.equal(option.sourceCredits,undefined,'A receiving guide alone cannot establish independent provider credits');assert.equal(option.sourceCreditSystem,undefined);}
   assert.match(option.sourceCreditBasis,/unknown|not-established|receiving|independent/i);
   const ids=new Set(model.sources.map(source=>source.id));for(const id of option.sourceIds)assert(ids.has(id));
   const primary=awards.sources.find(source=>source.provider===option.provider&&source.modality===mode);if(option.sharedAwardProvenance){const bundle=require('./content/reuse/liberty-undergraduate-awards.json'),course=bundle.providerCourses.find(c=>c.id===option.sharedAwardProvenance.providerCourseId);assert.equal(option.url,course.url);assert(option.sourceIds.some(id=>model.sources.find(s=>s.id===id)?.url===primary.url));}else{assert.equal(option.url,primary.url);assert.equal(option.sourcePage,award.sourcePages[primary.id]);}
   if(option.placementType!=='elective')assert([req.code,...(req.allowedCourseCodes||[])].includes(option.receivingCode));
   if(req.upperOnly)assert.equal(option.upper,true);
  }
 }
 assert.deepEqual(divinityPlacements,new Set(divinityBiologyModels.keys()));
 assert(seen>0,'New researched awards must reach actual degree requirements');assert(published>0,'Exact independently reviewed baseline matches must be usable');assert(conditional>0,'Unreviewed named awards must keep their conditions');
});
test('only the exact five associate placements reuse the separately reviewed independent identity lineage',()=>{
 let checked=0;
 for(const [target]of associateIdentityTargets){const [modelId,requirementId,optionId]=target.split('|'),entry=registry.models.find(entry=>entry.id===modelId);assert(entry);const model=modelFor(entry),requirement=model.requirements.find(row=>row.id===requirementId),option=requirement.options.find(option=>option.id===optionId);assert(option);assert(reviewedAssociateIdentity(model,requirement,option));checked++;}
 assert.equal(checked,5);
 const entry=registry.models.find(entry=>entry.id==='curriculum-liberty-accounting-aa-online'),model=modelFor(entry),requirement=model.requirements.find(row=>row.id==='biol-101'),option=requirement.options.find(option=>option.id==='liberty-named-study-com-sdcm-0001-biol-101');
 const mutations=[(m,r,o)=>o.sourceCredits=4,(m,r,o)=>o.courseVersion='4',(m,r,o)=>o.identitySourceIds=[...o.sourceIds],(m,r,o)=>o.sharedAwardProvenance.awardId='unreviewed-award',(m,r,o)=>m.format='Residential',(m,r,o)=>o.recommendationEnd='2035-01-01'];
 for(const mutate of mutations){const m=JSON.parse(JSON.stringify(model)),r=m.requirements.find(row=>row.id===requirement.id),o=r.options.find(value=>value.id===option.id);mutate(m,r,o);assert.throws(()=>reviewedAssociateIdentity(m,r,o));}
 assert.equal(reviewedAssociateIdentity({...model,id:'unreviewed-degree'},requirement,option),null,'Another degree cannot inherit the exception');
});
test('an online-only Sophia education award never appears in a residential or graduate model',()=>{
 const award=awards.awards.find(item=>item.code==='SOPH-0098');assert(award);assert.deepEqual(award.modalities,['online']);
 let online=0;
 for(const entry of registry.models){const model=modelFor(entry),matches=model.requirements.flatMap(req=>req.options).filter(option=>option.id===award.id);if(model.format==='Residential'||['master','doctorate','specialist'].includes(model.level))assert.equal(matches.length,0,model.id);if(model.format==='Online')online+=matches.length;}
 assert(online>0,'A scoped new award remains useful where it is applicable');
});
test('each expanded plan accounts for its sourced degree without placeholder research credits',()=>{
 const ids=['curriculum-liberty-healthcare-administration-bs-online','curriculum-liberty-psychology-bs-residential'];
 for(const id of ids){const entry=registry.models.find(item=>item.id===id);assert(entry,id);const model=modelFor(entry);assert.equal(entry.coverage,'complete');assert.equal(model.totalCredits,120);assert.equal(model.requirements.reduce((sum,row)=>sum+row.credits,0),120);assert(!model.requirements.some(row=>row.researchGap));assert.equal(model.completeExecutablePathway,false);assert(model.requirements.some(row=>row.options.some(option=>option.provider!=='University')));
  const plan=Planner.generate(model,{providers:['Sophia','Study.com','StraighterLine','CLEP'],allowConditional:true,priority:'transfer'}),view=View.build({program:model,plan,state:{learning:[]}});assert.equal(plan.validation.academicCountsValid,true);assert.deepEqual(view.curriculumIssues,[]);assert.equal(view.sections.reduce((sum,section)=>sum+section.credits,0),120);
  const sources=new Map(model.sources.map(source=>[source.id,source]));
  for(const item of model.graduationRequirements){
   assert([item.description,item.detail].some(value=>typeof value==='string'&&value.trim().length>0),id+' '+item.id+' keeps a readable graduation condition');
   assert(item.sourceIds.length>0&&item.sourceIds.every(sourceId=>/^https:\/\/catalog\.liberty\.edu\/undergraduate\//.test(sources.get(sourceId)?.url)),id+' '+item.id+' is bound to the official degree catalog');
  }
  const gradeRule=model.graduationRequirements.find(item=>item.id==='major-minimum-grade');assert(gradeRule);assert.match(gradeRule.detail||gradeRule.description,/at least C in upper-level courses in the major/i);
  const upperMajor=model.requirements.filter(row=>row.category==='major'&&row.upper);assert(upperMajor.length>0);assert(upperMajor.every(row=>row.minimumGrade==='C'),'The readable grade condition must also be enforced on actual upper-major requirements');
  assert.equal(plan.totals.confirmed,0,'A source-reviewed proposed ledger is not an individual school award');
 }
});
test('new routes consider their reviewed sources by default and preserve the student’s provider choices',()=>{
 const Catalog=require('./dist/program-catalog.js'),Sheet=require('./dist/sheet-state.js'),Journey=require('./dist/journey-engine.js'),catalog=Catalog.attachRegistry(Catalog.merge(require('./dist/data/pathways.json'),require('./dist/data/program-catalog.json')),registry);
 for(const id of ['curriculum-liberty-healthcare-administration-bs-online','curriculum-liberty-psychology-bs-residential']){
  const model=modelFor(registry.models.find(entry=>entry.id===id)),route=catalog.pathways.find(route=>route.modelId===id);
  const state=Journey.initialize(Sheet.selectPathway(Sheet.initialize(null,null,catalog),route),null,catalog);state.profile.modality=route.modalities[0];state.profile.proctoringPreference='open';
  const fresh=Journey.buildDraft(state,catalog,[model]);assert.deepEqual(fresh.input.providers,model.defaultProviders);assert(fresh.input.providers.includes('StraighterLine'));
  state.scenarios[id]={providers:['Sophia']};const before=JSON.stringify(state),narrow=Journey.buildDraft(state,catalog,[model]);assert.deepEqual(narrow.input.providers,['Sophia']);assert.equal(JSON.stringify(state),before);assert.deepEqual(narrow.state.scenarios[id].providers,['Sophia']);
  const prepared=narrow.state.scenarios[id],mapped=[...new Set(model.requirements.flatMap(req=>req.options.map(option=>option.provider)))].filter(provider=>provider!=='University');assert.deepEqual(prepared.mappedProvidersReviewed,mapped);
  // The worksheet's settings adapter must see that all current sources were
  // reviewed, rather than treating StraighterLine as a newly enabled source.
  const settings=Sheet.scenario(narrow.state,id),added=mapped.filter(provider=>!settings.mappedProvidersReviewed.includes(provider));assert.deepEqual(added,[]);
  state.scenarios[id]={providers:[],mappedProvidersReviewed:['Sophia']};assert.deepEqual(Journey.buildDraft(state,catalog,[model]).input.providers,[]);
  delete state.scenarios[id];state.profile.proctoringPreference='avoid';const avoided=Journey.buildDraft(state,catalog,[model]);assert(avoided.input.providers.includes('CLEP'),'Assessment preferences do not disable a whole source');assert(!avoided.plan.rows.some(row=>row.status==='planned'&&row.option?.provider==='CLEP'),'A fresh future plan excludes the reviewed monitored exam options');
 }
});
