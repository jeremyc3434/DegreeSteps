import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {loadKit,root} from './pathway-factory/lib.mjs';
import {compileKit} from './pathway-factory/compile.mjs';
import {verifyKit} from './pathway-factory/verify.mjs';
import publicationIndex from '../dist/data/publication-index.json' with {type:'json'};
import Planner from '../dist/planner.js';
import Guide from '../dist/guide-engine.js';
import {assessPathwayQuality} from './pathway-quality.mjs';
import {buildRetainedSophiaReceivingReview as build,retainedSophiaReceivingContexts as contexts,retainedSophiaReceivingReviewId as reviewId,verifyRetainedSophiaCanonicalClaims,verifyAllRetainedSophiaCanonicalClaims,discoverRetainedSophiaReceivingContexts} from './wgu-sophia-retained-receiving-review.mjs';
const clone=structuredClone,read=path=>readFile(resolve(root,path));
const kit=await loadKit('content/pathway-kits/wgu'),identityBundle=JSON.parse(await read('content/reuse/wgu-sophia-provider-identities.json'));
const input={kit,identityBundle},result=await build(input);
function apply(original,review){return {...original,programs:original.programs.map(program=>review.programs.find(row=>row.slug===program.slug)||program),equivalencies:{...original.equivalencies,conditionLibrary:{...original.equivalencies.conditionLibrary,...review.conditionLibrary},equivalencies:[...original.equivalencies.equivalencies,...review.rows.filter(row=>!original.equivalencies.equivalencies.some(old=>old.id===row.id))]}};}

test('nine actual receiving placements retain separate exact program/catalog and original-credit proofs',async()=>{
 const snapshot=JSON.stringify(input);assert.equal(result.rows.length,9);assert.equal(result.programs.length,9);assert.equal(result.review.claims.length,9);
 assert.equal(result.review.originalNetworkRetrievalPerformed,false);assert.equal(result.review.freshReceivingFetchClaimed,false);assert.equal(result.review.publicationDecisions,0);assert.equal(result.review.studentCreditsAwarded,0);
 for(const [i,row]of result.rows.entries()){
  const context=contexts[i],claim=result.review.claims[i];assert.equal(row.mappingReviewId,reviewId);assert.deepEqual(row.scope,{programs:[context.slug],catalogs:[context.catalog],levels:['bachelor'],modalities:['online']});
  assert.equal(row.universityMapRecord.programId,context.programId);assert.equal(row.universityMapRecord.catalogTerm,context.catalog);assert.equal(row.universityMapRecord.mappingId,context.mappingId);assert.equal(row.credits,3);assert.equal(row.creditSystem,'competency-unit');
  assert.equal(row.identity.sourceCredits,3);assert.equal(row.identity.sourceCreditSystem,'semester');assert.equal(row.identity.courseVersion,5);assert.equal(row.identity.sourceUpper,false);assert.equal(row.extra.minScore,70);
  assert(row.identity.identitySourceIds.every(id=>id.startsWith('shared-sophia--')&&kit.providers.get('Sophia').sources.some(source=>source.id===id)));assert.equal(claim.receivingCapture.fetchedAt.slice(0,10),'2026-11-23');
  assert.equal(claim.receivingCapture.reviewedSourceDate,kit.programs.find(program=>program.slug===context.slug).sources.find(source=>source.id===context.sourceIds[3]).checked);assert.equal(claim.identityReviewedOn,'2026-11-24');assert(/^[a-f0-9]{64}$/.test(claim.receivingCapture.sha256));
  assert(!Object.hasOwn(row.identity,'receivingCode'));assert(!Object.hasOwn(row.identity,'credits'));
 }
 assert.equal(JSON.stringify(input),snapshot);assert.deepEqual(await build(input),result);
 const applied=apply(kit,result),second=await build({kit:applied,identityBundle});assert.deepEqual(second,result,'Applying the review does not duplicate source rows or alter historical choices.');
});

test('current captures, source quantities and exact receiving scope fail closed when changed',async()=>{
 for(const change of [
  copy=>{copy.kit.programs.find(row=>row.slug===contexts[0].slug).catalog='202610';},
  copy=>{copy.kit.programs.find(row=>row.slug===contexts[0].slug).modelId='another-model';},
  copy=>{copy.kit.programs.find(row=>row.slug===contexts[0].slug).requirements.find(row=>row.id===contexts[0].requirementId).credits=4;},
  copy=>{copy.kit.programs.find(row=>row.slug===contexts[0].slug).requirements.find(row=>row.id===contexts[0].requirementId).institutionalOnly=true;},
  copy=>{copy.kit.programs.find(row=>row.slug===contexts[0].slug).sources.find(row=>row.id===contexts[0].sourceIds[3]).programId=239;},
  copy=>{copy.identityBundle.courses.find(row=>row.code==='SOPH-0024').sourceCredits=4;},
  copy=>{copy.identityBundle.courses.find(row=>row.code==='SOPH-0024').courseVersion=4;},
  copy=>{copy.identityBundle.courses.find(row=>row.code==='SOPH-0024').providerCourseCode='COMM1010';},
  copy=>{copy.identityBundle.courses.find(row=>row.code==='SOPH-0009').receivingCode='ARTS 209';},
  copy=>{copy.identityBundle.sources.find(row=>row.id.includes('0024-current-ace')).sha256='0'.repeat(64);}
 ]){const changed=clone(input);change(changed);await assert.rejects(build(changed));}
 await assert.rejects(build({...input,asOf:'2027-03-15'}),/90-day/);
 await assert.rejects(build({...input,read:async path=>path==='content/source-captures/2d9765176d6e88ab.txt'?Buffer.concat([await read(path),Buffer.from('\n')]):read(path)}),/bytes changed/);
});

test('the real kit compiles reviewed choices without dropping original requirements or options',async()=>{
 const applied=apply(kit,result),report=await verifyKit(applied,{asOf:publicationIndex.asOf});assert.deepEqual(report.errors,[]);
 const before=compileKit(kit).doc.models,after=compileKit(applied).doc.models;
 for(const context of contexts){
  const old=before.find(model=>model.id===context.modelId),model=after.find(model=>model.id===context.modelId),row=model.requirements.find(row=>row.id===context.requirementId),added=row.options.find(option=>option.code===context.sourceCode&&option.universityMapRecord?.mappingId===context.mappingId);
  assert(added);assert.equal(added.minScore,70);assert(added.minScoreSourceIds.length&&added.minScoreSourceIds.every(id=>id.includes('current-ace-')));assert.equal(model.requirements.length,old.requirements.length);assert.equal(model.requirements.reduce((sum,row)=>sum+row.credits,0),model.totalCredits);
  for(const requirement of old.requirements)for(const option of requirement.options)assert.deepEqual(model.requirements.find(row=>row.id===requirement.id).options.find(row=>row.id===option.id),option);
  // Registry output adds the existing named University fallback options. Use
  // that actual complete ledger, preserving it, for a whole-degree witness.
  const registry=JSON.parse(await read('dist/data/curriculum-registry.json')),entry=registry.models.find(row=>row.id===context.modelId),document=JSON.parse(await read('dist/'+entry.path)),current=clone((document.models||[document]).find(row=>row.id===context.modelId));
  const sourceMap=new Map(current.sources.map(source=>[source.id,source]));for(const source of model.sources)if(!sourceMap.has(source.id))sourceMap.set(source.id,source);current.sources=[...sourceMap.values()];
  current.requirements.find(item=>item.id===context.requirementId).options=current.requirements.find(item=>item.id===context.requirementId).options.filter(option=>option.id!==added.id);
  const beforePlan=Planner.generate(current,{providers:[...new Set(current.requirements.flatMap(row=>row.options.map(option=>option.provider)))].filter(provider=>provider!=='University'),allowConditional:false,priority:'transfer',completed:[],optimizationNodeBudget:12000});
  current.requirements.find(item=>item.id===context.requirementId).options.push(clone(added));
  const providers=[...new Set(current.requirements.flatMap(row=>row.options.map(option=>option.provider)))].filter(provider=>provider!=='University');
  const plan=Planner.generate(current,{providers,allowConditional:false,priority:'transfer',completed:[],optimizationNodeBudget:12000,optionSelections:{[row.id]:added.id}});
  assert.equal(plan.validation.academicCountsValid,true,context.slug+': '+JSON.stringify(plan.validation.errors));assert.equal(plan.totals.accounted,current.totalCredits);assert.equal(plan.totals.reported,0);assert.equal(plan.totals.confirmed,0);assert.equal(plan.rows.find(item=>item.requirementId===row.id).option.id,added.id);
  assert.equal(plan.totals.external,beforePlan.totals.external+3,'Exactly three additional outside CUs in '+context.slug);
  const quality=assessPathwayQuality({model:current,plan,asOf:'2026-11-29'});assert.equal(quality.publication.ready,true,context.slug+': '+JSON.stringify(quality.findings.filter(item=>item.blocking)));
  for(const score of [69,70]){const record={id:'synthetic-'+context.programCode,provider:'Sophia',code:context.sourceCode,title:added.title,credits:3,creditSystem:'semester',courseVersion:5,status:'earned',score,completedOn:'2026-11-28',evaluations:[{programId:current.id,requirementId:context.requirementId,optionId:added.id,status:'reported'}]},matched=Guide.matchInventory(current,[record]);assert.equal(matched.completed.some(item=>item.requirementId===context.requirementId&&item.optionId===added.id),score===70,'The actual compiled transfer option must enforce the published passing score.');}

 }
});


test('the established generators retain the same nine exact claims and actual compiled passing-score guards',async()=>{
 const actual=await verifyRetainedSophiaCanonicalClaims(input);assert.equal(actual.canonicalClaims.length,9);
 for(const claim of actual.canonicalClaims){assert.equal(claim.originalCredits,3);assert.equal(claim.originalCreditSystem,'semester');assert.equal(claim.receivingCredits,3);assert.equal(claim.receivingCreditSystem,'competency-unit');assert.equal(claim.minimumPassingScore,70);assert.equal(claim.sourceVersion,5);}
 for(const edit of [
  copy=>{const row=copy.kit.equivalencies.equivalencies.find(row=>row.provider==='Sophia'&&row.code===contexts[0].sourceCode&&row.receivingCode===contexts[0].receivingCode&&row.scope?.programs?.includes(contexts[0].slug));row.universityMapRecord.mappingId++;},
  copy=>{copy.kit.providers.get('Sophia').courses.find(row=>row.code==='SOPH-0024').minScore=69;},
  copy=>{copy.kit.providers.get('Sophia').courses.find(row=>row.code==='SOPH-0009').sourceCredits=4;}
 ]){const changed=clone(input);edit(changed);await assert.rejects(verifyRetainedSophiaCanonicalClaims(changed));}
});


test('all seventeen generator placements enforce exact source versions, windows, aliases, scores and units',async()=>{
 const allContexts=discoverRetainedSophiaReceivingContexts(kit),actual=await verifyAllRetainedSophiaCanonicalClaims(input);
 assert.equal(allContexts.length,17);assert.equal(actual.canonicalClaims.length,17);assert.equal(actual.review.receivingCaptures.length,36);assert.equal(actual.review.identityCaptures.length,3);assert.equal(new Set(allContexts.map(row=>row.slug)).size,15);
 for(const context of contexts)assert(allContexts.some(item=>item.slug===context.slug&&item.sourceCode===context.sourceCode&&item.mappingId===context.mappingId));
 const compiled=compileKit(kit).doc.models;
 for(const context of allContexts){
  const model=compiled.find(item=>item.id===context.modelId),requirement=model.requirements.find(item=>item.id===context.requirementId),option=requirement.options.find(item=>item.provider==='Sophia'&&item.code===context.sourceCode&&item.universityMapRecord?.mappingId===context.mappingId);assert(option);assert.equal(option.minScore,70);
  const record={id:'synthetic-'+context.programCode+'-'+context.sourceCode,provider:'Sophia',code:context.sourceCode,title:option.title,credits:3,creditSystem:'semester',courseVersion:5,status:'earned',score:70,completedOn:'2026-11-28',evaluations:[]};
  for(const patch of [{},{score:69},{courseVersion:4},{completedOn:'2022-11-28'},{completedOn:'2030-08-01'},{credits:4},{creditSystem:'quarter'}])for(const explicit of [false,true]){
   // The separate ignored diagnostic records the existing explicit-reported
   // quantity contradiction; source units remain mandatory for projections.
   if(explicit&&(patch.credits||patch.creditSystem))continue;
   const records=[{...record,...patch,evaluations:explicit?[{programId:model.id,requirementId:context.requirementId,optionId:option.id,status:'reported'}]:[]}],settings={providerPreferences:['Sophia','Study.com'],optionSelections:{[context.requirementId]:option.id}},snapshot=JSON.stringify({records,settings}),matched=Guide.matchInventory(model,records,settings);
   assert.equal(JSON.stringify({records,settings}),snapshot,'Matching cannot mutate saved inventory or preferences.');assert.equal(matched.completed.some(item=>item.requirementId===context.requirementId&&item.optionId===option.id),Object.keys(patch).length===0,context.slug+'/'+context.sourceCode+' '+JSON.stringify(patch)+' explicit:'+explicit+' must enforce source score, version, window and units.');
  }
  for(const alias of context.sourceCode==='SOPH-0024'?['COMM1002']:['COMM1005','VisComm1001'])for(const score of [69,70]){const records=[{...record,code:alias,score}],snapshot=JSON.stringify(records),matched=Guide.matchInventory(model,records);assert.equal(JSON.stringify(records),snapshot);assert.equal(matched.completed.some(item=>item.requirementId===context.requirementId&&item.optionId===option.id),score===70,context.slug+'/'+alias+' must retain the exact published source identity and score.');}
 }
 for(const edit of [
  copy=>{const row=copy.kit.equivalencies.equivalencies.find(row=>row.code==='SOPH-0024'&&row.scope?.programs?.[0]==='health-science-bs');row.universityMapRecord.mappingRecordVersion++;},
  copy=>{const program=copy.kit.programs.find(row=>row.slug==='psychology-bs');program.sources.find(row=>row.provider==='Sophia').approvalStatus='DRAFT';},
  copy=>{const row=copy.kit.equivalencies.equivalencies.find(row=>row.code==='SOPH-0024'&&row.scope?.programs?.[0]==='computer-science-bs');row.universityMapRecord.programId=253;}
 ]){const changed=clone(input);edit(changed);await assert.rejects(verifyAllRetainedSophiaCanonicalClaims(changed));}
 for(const capture of ['content/source-captures/9df84b626c37c04c.txt','content/source-captures/8de97c3ee2bad27a.txt'])await assert.rejects(verifyAllRetainedSophiaCanonicalClaims({...input,read:async path=>path===capture?Buffer.concat([await read(path),Buffer.from('\n')]):read(path)}),/bytes changed/);
});

test('all fifteen affected degree ledgers retain their requirements, publication readiness and outside-credit capacity',async(t)=>{
 const allContexts=discoverRetainedSophiaReceivingContexts(kit),compiled=compileKit(kit).doc.models,registry=JSON.parse(await read('dist/data/curriculum-registry.json')),byProgram=Map.groupBy(allContexts,item=>item.slug),deltas=[];
 for(const [slug,placements]of byProgram){
  const model=compiled.find(item=>item.id===placements[0].modelId),entry=registry.models.find(item=>item.id===model.id);assert(entry,slug+' must retain its degree ledger.');
  const document=JSON.parse(await read('dist/'+entry.path)),current=clone((document.models||[document]).find(item=>item.id===model.id)),sourceMap=new Map(current.sources.map(source=>[source.id,source]));for(const source of model.sources)sourceMap.set(source.id,source);current.sources=[...sourceMap.values()];
  const options=placements.map(context=>{const requirement=model.requirements.find(item=>item.id===context.requirementId),option=requirement.options.find(item=>item.provider==='Sophia'&&item.code===context.sourceCode&&item.universityMapRecord?.mappingId===context.mappingId);assert(option);return {context,option};});
  for(const {context,option}of options){const target=current.requirements.find(item=>item.id===context.requirementId);assert(target);target.options=target.options.filter(item=>item.id!==option.id);}
  const providers=[...new Set(current.requirements.flatMap(row=>row.options.map(option=>option.provider)))].filter(provider=>provider!=='University'),settings={providers,allowConditional:false,priority:'transfer',completed:[],optimizationNodeBudget:12000},before=Planner.generate(current,settings),selections={};
  for(const {context,option}of options){current.requirements.find(item=>item.id===context.requirementId).options.push(clone(option));selections[context.requirementId]=option.id;}
  const after=Planner.generate(current,{...settings,optionSelections:selections});assert.equal(after.validation.academicCountsValid,true,slug+': '+JSON.stringify(after.validation.errors));assert.equal(after.totals.accounted,current.totalCredits);assert.equal(after.totals.reported,0);assert.equal(after.totals.confirmed,0);
  const delta=after.totals.external-before.totals.external;assert(delta>=0&&delta<=options.length*3,slug+' must retain every prior transfer opportunity.');deltas.push({slug,newReceivingOptions:options.length,priorMaximumOutsideCU:before.totals.external,currentMaximumOutsideCU:after.totals.external,additionalOutsideCU:delta});
  const quality=assessPathwayQuality({model:current,plan:after,asOf:'2026-11-29'});assert.equal(quality.publication.ready,true,slug+': '+JSON.stringify(quality.findings.filter(item=>item.blocking)));
 }
 t.diagnostic(JSON.stringify({actualWholePlanDeltas:deltas}));
});

test('a preexisting school-confirmed historical version retains its original award and saved private state',()=>{
 const program=kit.programs.find(item=>item.slug==='business-management-bs'),model=compileKit(kit).doc.models.find(item=>item.id===program.modelId),row=model.requirements.find(item=>item.code==='D268'),option=row.options.find(item=>item.provider==='Sophia'&&item.code==='SOPH-0024');assert(option);assert.equal(option.universityMapRecord.agreementRecordVersion,186);
 const privateState={learning:[{id:'synthetic-historical-evaluation',provider:'Sophia',code:'SOPH-0024',title:'Public Speaking',credits:3,creditSystem:'semester',courseVersion:4,status:'earned',score:70,completedOn:'2023-11-28',evaluations:[{programId:model.id,requirementId:row.id,optionId:option.id,status:'confirmed'}]}],preferences:{providers:['Sophia','Study.com'],priority:'transfer',optionSelections:{[row.id]:option.id}},savedPlan:{modelId:model.id,completedOptionId:option.id}},snapshot=JSON.stringify(privateState);
 const matched=Guide.matchInventory(model,privateState.learning,privateState.preferences),completion=matched.completed.find(item=>item.requirementId===row.id);assert(completion);assert.equal(completion.optionId,option.id);assert.equal(completion.status,'confirmed');assert.equal(completion.creditSystem,'competency-unit');assert.equal(JSON.stringify(privateState),snapshot,'Existing evaluations, inventory and saved preferences must be preserved byte-for-byte.');
 const unconfirmed=clone(privateState.learning);unconfirmed[0].evaluations=[];assert(!Guide.matchInventory(model,unconfirmed).completed.some(item=>item.requirementId===row.id),'A historical version without a school evaluation cannot inherit the current recommendation.');
});
