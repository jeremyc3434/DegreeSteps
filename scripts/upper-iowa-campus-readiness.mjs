/** Read-only baseline audit of held UIU drafts using the existing optimizer and publication-quality gates. */
import {writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import Planner from '../dist/planner.js';
import {loadKit,sourceRefs,slug} from './pathway-factory/lib.mjs';
import {compileKit,compileProgram} from './pathway-factory/compile.mjs';
import {assessPathwayQuality} from './pathway-quality.mjs';

const root=resolve(import.meta.dirname,'..');
const receiptPath='content/pathway-kits/upper-iowa/reviews/upper-iowa-campus-publication-readiness-2026-11-29.json';

export async function auditUpperIowaCampus(){
 const kit=await loadKit(resolve(root,'content/pathway-kits/upper-iowa'));
 const factory=compileKit(kit),models=[];
 for(const program of kit.programs){
  const model=compileProgram(kit,program);
  // Match the registry's ordinary fallback for exact named university courses.
  // This is an audit copy, never a published document or invented outside award.
  for(const row of model.requirements)if(!row.options.some(o=>o.provider==='University'))row.options.push({id:'university-'+slug(row.id),provider:'University',title:row.title,code:row.code,credits:row.credits,upper:Boolean(row.upper),creditSystem:model.creditSystem,creditOrigin:'institutional',sourceIds:[...row.sourceIds],evidence:'published'});
  const used=new Set(sourceRefs(model).map(r=>r.id));
  const available=[...kit.school.sources,...(program.sources||[]),...[...kit.providers.values()].flatMap(p=>p.sources||[])];
  const indexed=new Map(available.map(s=>[s.id,s]));
  model.sources=[...used].map(id=>indexed.get(id)).filter(Boolean);
  const route=kit.school.routes.find(r=>program.routeIds.includes(r.id));
  const plan=Planner.generate(model,{providers:['Sophia'],allowConditional:true,priority:'transfer',completed:[],optimizationNodeBudget:12000});
  const quality=assessPathwayQuality({model,plan,route:{...route,modelId:model.id},asOf:'2026-11-29'});
  models.push({modelId:model.id,reviewStatus:program.review.status,factoryIncluded:factory.doc.models.some(m=>m.id===model.id),completeExecutablePathway:model.completeExecutablePathway,oneYearCompletionVerified:model.campusFinishStrategy.oneYearCompletionVerified,selectedOutsideCredits:plan.rows.filter(r=>r.option&&r.option.provider!=='University').reduce((n,r)=>n+r.credits,0),selectedUniversityCredits:plan.rows.filter(r=>r.option?.provider==='University').reduce((n,r)=>n+r.credits,0),selectedOutsideUpperCredits:plan.rows.filter(r=>r.option&&r.option.provider!=='University'&&r.option.upper===true).reduce((n,r)=>n+r.credits,0),selectedUniversityUpperCredits:plan.rows.filter(r=>r.option?.provider==='University'&&r.option.upper===true).reduce((n,r)=>n+r.credits,0),validation:plan.validation,quality});
 }
 return {kind:'upper-iowa-campus-publication-readiness',version:1,reviewedOn:'2026-11-29',status:'held-drafts-not-approved-for-publication',method:'Compile each draft independently, add only the registry-standard exact named University fallbacks to an audit copy, generate a fresh zero-record Sophia-conditional baseline and run the unchanged assessPathwayQuality gates. Factory compilation is checked separately.',publicGateChanges:false,customReadinessFlagIsPublicationGate:false,factoryReviewStatusesIncluded:['reviewed','migrated'],factoryCompiledModelIds:factory.doc.models.map(m=>m.id),factoryOutputDocuments:factory.documents.map(d=>d.path),factorySkipped:factory.skipped,oneYearFinishApproved:false,models};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const receipt=await auditUpperIowaCampus();
 if(receipt.factoryOutputDocuments.length)throw Error('Held UIU drafts must not emit a public document.');
 for(const model of receipt.models){
  if(model.reviewStatus!=='draft'||model.factoryIncluded||model.quality.publication.ready||model.quality.publication.buildable)throw Error('UIU unresolved degree must remain a nonpublishable, nonbuildable draft: '+model.modelId);
 }
 await writeFile(resolve(root,receiptPath),JSON.stringify(receipt,null,2)+'\n');
 console.log(JSON.stringify(receipt.models.map(m=>({modelId:m.modelId,reviewStatus:m.reviewStatus,factoryIncluded:m.factoryIncluded,status:m.quality.status,publication:m.quality.publication}))));
}
