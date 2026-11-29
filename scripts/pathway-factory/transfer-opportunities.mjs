/** Read-only research leads. This report neither allocates credit nor verifies source bodies. */
import {list,inScope,parsePlacement,rowStatus,sourceIndex,mergeProviderIdentity,programUnits,courseCodeKey,requirementMatcher} from './lib.mjs';

const positive=value=>Number.isFinite(value)&&value>0;
const unique=values=>[...new Set(values)].sort();
const origin=(row,identity)=>String(row.provider||'').toLowerCase()+'|'+courseCodeKey(identity?.aceId||row.code);
const declaredCapture=source=>Boolean(source?.url&&source?.capture);
const sourceKind=source=>({'official-university':'university','official-provider':'provider','official-accreditor':'accreditor'}[source?.kind||source?.type]||source?.kind||source?.type);

/** Metadata completeness is a triage signal, never a substitute for verifyKit or academic review. */
function evidenceGaps(kit,program,row,identity,index){
  const gaps=[];
  if(rowStatus(row)!=='published')gaps.push('receiving-award-held');
  if(!['published','conditional'].includes(row.evidence))gaps.push('receiving-evidence-unsupported');
  const units=row.creditSystem||row.impliedCreditSystem;
  if(!units)gaps.push('receiving-units-unknown');
  else if(units!==programUnits(kit,program))gaps.push('receiving-units-mismatch');
  if(!positive(row.credits))gaps.push('receiving-quantity-unknown');
  const ids=list(row.sourceIds),sources=ids.map(id=>index.get(id)?.source);
  const quotes=list(row.quotes);
  if(!ids.length||sources.some(source=>!declaredCapture(source))||!quotes.length||quotes.some(quote=>!ids.includes(quote.sourceId)||!String(quote.text||'').trim()))gaps.push('captured-receiving-evidence-missing');
  if(sources.some(source=>!['university','provider'].includes(sourceKind(source))))gaps.push('receiving-source-kind-unsupported');
  if(!identity)gaps.push('provider-identity-missing');
  else{
    if(identity.sourceCreditStatus!=='verified'||!positive(identity.sourceCredits))gaps.push('original-quantity-unverified');
    if(!identity.sourceCreditSystem)gaps.push('original-units-unknown');
    else if(identity.sourceCreditSystem!==programUnits(kit,program))gaps.push('original-units-mismatch');
    if(positive(identity.sourceCredits)&&positive(row.credits)&&identity.sourceCreditSystem===units&&row.credits>identity.sourceCredits+1e-6)gaps.push('receiving-award-exceeds-original');
    const verification=identity.sourceCreditVerification,proofIds=list(verification?.sourceIds),identityIds=list(identity.identitySourceIds);
    const awardUrls=new Set(sources.filter(Boolean).map(source=>source.url));
    const originalSourceKinds=row.creditOrigin==='institutional'?['provider','accreditor','university']:['provider','accreditor'];
    if(identityIds.some(id=>!index.get(id)?.source?.url))gaps.push('identity-source-reference-unresolved');
    const proofSource=id=>index.get(id)?.source;
    const independent=proofIds.filter(id=>identityIds.includes(id)&&!ids.includes(id)).map(proofSource).filter(source=>declaredCapture(source)&&!awardUrls.has(source.url)&&originalSourceKinds.includes(sourceKind(source)));
    if(proofIds.some(id=>!identityIds.includes(id)||!declaredCapture(proofSource(id))||!originalSourceKinds.includes(sourceKind(proofSource(id)))))gaps.push('original-quantity-proof-reference-unresolved');
    if(proofIds.some(id=>ids.includes(id)||awardUrls.has(proofSource(id)?.url)))gaps.push('original-quantity-proof-not-independent');
    if(!verification||verification.credits!==identity.sourceCredits||verification.creditSystem!==identity.sourceCreditSystem||!proofIds.length||!independent.length)gaps.push('independent-original-quantity-evidence-missing');
  }
  return gaps;
}

export function transferOpportunities(kit,program){
  const rows=list(kit.equivalencies?.equivalencies),requirements=list(program.requirements),index=sourceIndex(kit,program),match=requirementMatcher(program);
  const identities=new Map(),usedOrigins=new Map(),applied=new Map(),inlineOrigins=new Map(),idCounts=new Map(),awardCounts=new Map();
  const identityFor=row=>{
    if(identities.has(row))return identities.get(row);
    const original=list(kit.providers.get(row.provider)?.courses).find(course=>course.code===row.code);
    const identity=original?mergeProviderIdentity(original,row):null;identities.set(row,identity);return identity;
  };
  for(const row of rows){
    idCounts.set(row.id,(idCounts.get(row.id)||0)+1);
    if(!inScope(row,program,kit))continue;
    const key=origin(row,identityFor(row))+'|'+courseCodeKey(row.receivingCode);
    awardCounts.set(key,(awardCounts.get(key)||0)+1);
  }
  for(const requirement of requirements){
    const explicit=Array.isArray(requirement.optionRows),placed=new Set(list(requirement.optionRows).map(entry=>parsePlacement(entry).row).filter(Boolean));
    for(const entry of list(requirement.optionRows)){
      const option=parsePlacement(entry).inline;if(!option?.provider||option.provider==='University'||!option.code)continue;
      const key=origin(option,option);if(!inlineOrigins.has(requirement.id))inlineOrigins.set(requirement.id,new Set());inlineOrigins.get(requirement.id).add(key);
      if(!usedOrigins.has(key))usedOrigins.set(key,new Set());usedOrigins.get(key).add(requirement.id);
    }
    for(const row of rows){
      if(requirement.institutionalOnly||rowStatus(row)!=='published'||!inScope(row,program,kit)||!(explicit?placed.has(row.id):match(row)?.id===requirement.id))continue;
      if(!applied.has(row))applied.set(row,new Set());applied.get(row).add(requirement.id);
      const key=origin(row,identityFor(row));if(!usedOrigins.has(key))usedOrigins.set(key,new Set());usedOrigins.get(key).add(requirement.id);
    }
  }
  const omittedRequirementMatches=[],unallocatedReceivingAwards=[],seen=new Set();let excludedOutOfScopeRows=0;
  for(const row of rows){
    if(!inScope(row,program,kit)){excludedOutOfScopeRows++;continue;}
    // Category awards and open-slot placements have a separate, explicit placement-rule workflow.
    const code=courseCodeKey(row.receivingCode);if(!code||!/\d/.test(code))continue;
    const exact=requirements.filter(requirement=>courseCodeKey(requirement.code)===code);
    if(applied.has(row))continue;
    const identity=identityFor(row),gaps=evidenceGaps(kit,program,row,identity,index);
    if(list(kit.providers.get(row.provider)?.courses).filter(course=>course.code===row.code).length>1)gaps.push('provider-identity-ambiguous');
    if(exact.some(requirement=>inlineOrigins.get(requirement.id)?.has(origin(row,identity))))continue;
    const explicitTarget=row.placements?.[program.slug]?.requirementId;
    if(explicitTarget&&!exact.some(requirement=>requirement.id===explicitTarget))gaps.push('explicit-placement-does-not-match-receiving-course');
    if(exact.length>1)gaps.push('ambiguous-receiving-requirement');
    const target=exact.length===1?exact[0]:null;
    if(target?.institutionalOnly)gaps.push('institutional-only-requirement');
    if(target&&row.credits!==target.credits)gaps.push('requirement-quantity-mismatch');
    // A named university course's level does not override an exact receiving
    // award. Only an explicit upper-only restriction excludes lower credit;
    // the existing optimizer still enforces the degree's upper-credit total.
    if(target?.upperOnly===true&&row.extra?.upper!==true)gaps.push('receiving-level-does-not-meet-requirement');
    if((idCounts.get(row.id)||0)>1)gaps.push('duplicate-row-id');
    if((awardCounts.get(origin(row,identity)+'|'+code)||0)>1)gaps.push('duplicate-receiving-award');
    const elsewhere=unique([...(usedOrigins.get(origin(row,identity))||[])].filter(id=>id!==target?.id));
    if(elsewhere.length)gaps.push('source-course-already-available-elsewhere');
    const signature=row.id+'|'+code+'|'+(target?.id||'');if(seen.has(signature))continue;seen.add(signature);
    const candidate={rowId:row.id,provider:row.provider,sourceCourseCode:row.code,receivingCode:row.receivingCode,receivingTitle:row.receivingTitle||null,awardedCredits:row.credits??null,creditSystem:row.creditSystem||row.impliedCreditSystem||null,requirementId:target?.id||null,evidence:row.evidence||null,evidenceEligible:gaps.length===0,heldReasons:unique(gaps),sourceAlreadyAvailableInRequirementIds:elsewhere,sourceIds:unique(list(row.sourceIds)),identitySourceIds:unique(list(identity?.identitySourceIds)),nextAction:target?'Review the omitted exact match, source usage and requirement restrictions before changing optionRows.':'Review degree eligibility, distinct-course allocation, prerequisites and course level before choosing this receiving course for an elective.'};
    (exact.length?omittedRequirementMatches:unallocatedReceivingAwards).push(candidate);
  }
  const sort=(a,b)=>Number(b.evidenceEligible)-Number(a.evidenceEligible)||a.receivingCode.localeCompare(b.receivingCode)||String(a.provider).localeCompare(String(b.provider))||String(a.rowId).localeCompare(String(b.rowId));
  omittedRequirementMatches.sort(sort);unallocatedReceivingAwards.sort(sort);
  const all=[...omittedRequirementMatches,...unallocatedReceivingAwards];
  return {kind:'transfer-opportunity-research-audit',version:1,scope:'research-only',automaticPlacement:false,publicationApproval:false,optimizationMaximumEstablished:false,evidenceEligibilityBasis:'Evidence prerequisites for further review only: declared captured receiving references and independently sourced original-quantity metadata. No freshness or transfer approval is asserted; verifyKit, source-body verification and academic placement review remain required.',omittedRequirementMatches,unallocatedReceivingAwards,excludedOutOfScopeRows,summary:{omittedRequirementMatches:omittedRequirementMatches.length,unallocatedReceivingAwards:unallocatedReceivingAwards.length,evidenceEligible:all.filter(row=>row.evidenceEligible).length,held:all.filter(row=>!row.evidenceEligible).length}};
}
