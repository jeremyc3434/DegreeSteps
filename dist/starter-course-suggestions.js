/* Suggestions use real catalog listings. Subject similarity never establishes university acceptance. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.DegreeStarterCourseSuggestions=api;}(typeof globalThis!=='undefined'?globalThis:this,function(){
 'use strict';
 const list=value=>Array.isArray(value)?value:[],finite=value=>typeof value==='number'&&Number.isFinite(value),key=value=>String(value||'').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim(),codeKey=value=>key(value).replace(/ /g,'');
 const provider=value=>({'sophialearning':'sophia','studycom':'studycom','asuuniversallearner':'asu','christianleaderscollege':'cli','christianleadersinstitute':'cli','christianleadershipinstitute':'cli'}[codeKey(value)]||codeKey(value));
 const https=value=>{try{const url=new URL(value);return url.protocol==='https:'&&!url.username&&!url.password?url.href:null;}catch{return null;}};
 const date=value=>{if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return null;try{return new Date(value+'T00:00:00Z').toISOString().slice(0,10)===value?value:null;}catch{return null;}};
 const topics=[
  ['composition','English composition',/\b(?:composition|college writing|academic writing|written communication)\b/],
  ['public-speaking','Public speaking',/\b(?:public speaking|oral communication|speech communication)\b/],
  ['college-algebra','College algebra',/\bcollege algebra\b/],
  ['calculus','Calculus',/\bcalculus\b/],
  ['statistics','Statistics',/\b(?:statistics|statistical)\b/],
  ['managerial-accounting','Managerial accounting',/\bmanagerial accounting\b/],
  ['financial-accounting','Financial accounting',/\bfinancial accounting\b/],
  ['accounting','Accounting',/\baccounting\b/],
  ['microeconomics','Microeconomics',/\bmicroeconomics\b/],
  ['macroeconomics','Macroeconomics',/\bmacroeconomics\b/],
  ['anatomy','Anatomy and physiology',/\b(?:anatomy|physiology)\b/],
  ['microbiology','Microbiology',/\bmicrobiology\b/],
  ['biology','Biology',/\b(?:biology|biological science)\b/],
  ['chemistry','Chemistry',/\bchemistry\b/],
  ['physics','Physics',/\bphysics\b/],
  ['us-history','U.S. history',/\b(?:u s|us|united states|american) history\b/],
  ['world-history','World history',/\bworld history\b/],
  ['american-government','American government',/\b(?:american|u s|us|united states) government\b/],
  ['art-history','Art history',/\bart history\b/],
  ['business-law','Business law',/\bbusiness law\b/],
  ['business-ethics','Business ethics',/\bbusiness ethics\b/],
  ['organizational-behavior','Organizational behavior',/\borganizational behavio[u]?r\b/],
  ['human-resources','Human resource management',/\bhuman resource(?:s)?\b/],
  ['marketing','Marketing',/\bmarketing\b/],
  ['finance','Finance',/\b(?:business finance|corporate finance|financial management|finance)\b/],
  ['management','Management',/\b(?:principles of management|business management|introduction to management)\b/],
  ['lifespan','Lifespan development',/\b(?:lifespan|human growth|human development|developmental psychology)\b/],
  ['abnormal-psychology','Abnormal psychology',/\babnormal psychology\b/],
  ['psychology','Psychology',/\bpsychology\b/],
  ['sociology','Sociology',/\bsociology\b/],
  ['criminal-justice','Criminal justice',/\bcriminal justice\b/],
  ['information-technology','Information technology',/\b(?:information technology|intro(?:duction)? to computers|computer applications)\b/],
  ['information-systems','Information systems',/\b(?:management information systems|information systems)\b/],
  ['old-testament','Old Testament studies',/\bold testament\b/],
  ['new-testament','New Testament studies',/\bnew testament\b/],
  ['religions','Religious studies',/\b(?:world religions|studying religions|religious studies)\b/]
 ];
 const topic=value=>topics.find(entry=>entry[2].test(key(value)))||null;
 const sequence=value=>{if(/\bhistory\b/.test(key(value))){if(/\b(?:to|before|through) \d{4}\b/.test(key(value)))return 1;if(/\b(?:since|after|from) \d{4}\b/.test(key(value)))return 2;}const match=key(value).match(/\b(?:composition|writing|calculus|accounting|history|biology|physiology|chemistry|physics|spanish|french)\s+(?:(?:principles|fundamentals)\s+)?(i{1,3}|[123])\b/);return match?({i:1,ii:2,iii:3}[match[1]]||Number(match[1])):null;};
 const generic=value=>/^(?:free |general |open |additional |major |program |business |upper level |lower level )*(?:electives?|requirements?|general education|major courses?|course choices?|upper level courses?)$/.test(key(value));
 const alternatives=new Set(['sophia','studycom','clep','dsst','saylor','straighterline','upistudy','cli']);
 const badStatus=value=>/^(?:ineligible|not accepted|not eligible|rejected|denied|discontinued|inactive|retired|withdrawn|expired)$/.test(key(value));
 const identities=course=>new Set([course.id,course.code,course.providerCourseCode,course.mappingCode,...list(course.codeAliases)].map(codeKey).filter(Boolean));
 const contentTitle=value=>String(value||'').replace(/^[A-Za-z][A-Za-z &.'\/-]{1,80}\s+\d{2,4}[A-Za-z]?\s*:\s*/, '');
 const foundational=new Set(['psychology','sociology','criminal-justice','marketing','accounting','statistics','biology','chemistry','physics','information-technology']);
 const nonSpecific=new Set(['principles','principle','introduction','introductory','intro','fundamentals','elementary','basic','general','college','to','of','and','the','for','in','a','an','course','courses','elective','electives','i','ii','iii','1','2','3']);
 const actualCode=course=>course.code||course.providerCourseCode||list(course.codeAliases).find(value=>/^[A-Z]{2,8}[- ]?\d{2,5}[A-Z]?$/.test(String(value)))||(/^[A-Z]{2,8}[- ]?\d{2,5}[A-Z]?$/.test(String(course.mappingCode||''))?course.mappingCode:null);
 function suggest({program={},requirement={},catalog={},capacity={},input={},asOf}={}){
  const courses=Array.isArray(catalog)?catalog:list(catalog.courses),title=String(requirement.title||''),requiredTopic=topic(title);
  if(!requiredTopic||generic(title)||requirement.institutionalOnly===true||requirement.requiredAtUniversity===true)return [];
  if(finite(capacity.remainingCapacity)&&capacity.remainingCapacity<=0||capacity.additionalTransferCurrentlyAllowed===false)return [];
  const units=program.creditSystem||requirement.creditSystem;
  if(!['semester','quarter','competency-unit'].includes(units))return [];
  const existing=list(input.rows||input.plan?.rows),choices=[...list(program.starterSnapshot?.choices),...list(input.choices)];
  const currentChoices=[...new Map([...list(requirement.starterChoices),...choices.filter(choice=>choice.requirementId===requirement.id)].map(choice=>[[provider(choice.provider),choice.code||choice.catalogId||choice.catalogCourseId||choice.id||choice.title,choice.credits,choice.creditSystem].join('|'),choice])).values()];
  // A workspace can supply its already computed remainder for a multi-course block.
  const allocated=currentChoices.reduce((sum,choice)=>sum+(finite(choice.credits)?choice.credits:0),0),remaining=finite(input.remainingCredits)?input.remainingCredits:finite(requirement.remainingCredits)?requirement.remainingCredits:requirement.credits-allocated;
  if(!finite(remaining)||remaining<=0)return [];
  const upperOnly=requirement.upperOnly===true||/\bupper[- ](?:level|division)\b|\b[34]00\s*(?:\+|[- ]level)\b/i.test(title+' '+(requirement.slot?.label||''));
  const requiredSequence=sequence(title),requiredLab=/\blab(?:oratory)?\b/.test(key(title)),combinedLab=/\bwith (?:a )?lab(?:oratory)?\b/.test(key(title));
  const used=[...choices,...list(program.requirements).flatMap(row=>list(row.starterChoices)),...existing.map(row=>row.option).filter(Boolean)].filter(choice=>!choice.requirementId||choice.requirementId!==input.ignoreRequirementId);
  const exclusions=[...list(program.excludedProviders),...list(program.transferPolicy?.excludedProviders),...list(input.excludedProviders)].map(provider),selected=list(input.providers).map(provider);
  const eligibility=program.providerEligibility||program.transferPolicy?.providerEligibility||{};
  if(asOf!==undefined&&!date(asOf))return [];const stamp=date(asOf)||new Date().toISOString().slice(0,10);
  const results=[],seen=new Set();
  for(const course of courses){
   if(['master','masters','doctorate','doctoral','specialist'].includes(key(program.level))&&!['graduate','master','masters','doctorate','doctoral','specialist'].includes(key(course?.academicLevel||course?.level||course?.degreeLevel)))continue;
   const url=https(course?.url),name=provider(course?.provider),quantity=finite(course.sourceCredits)&&course.sourceCredits>0?course.sourceCredits:course.credits,courseUnits=course.sourceCreditSystem||course.creditSystem;
   if(!course||typeof course.id!=='string'||!course.id||typeof course.title!=='string'||!course.title.trim()||typeof course.provider!=='string'||!name||!url||!finite(quantity)||quantity<=0||courseUnits!==units||quantity>remaining+0.001)continue;
   if(exclusions.includes(name)||selected.length&&!selected.includes(name)||badStatus(course.eligibilityStatus)||badStatus(course.recommendationStatus))continue;
   const providerRule=Object.entries(eligibility).find(([label])=>provider(label)===name)?.[1];
   if(providerRule===false||badStatus(providerRule)||providerRule&&typeof providerRule==='object'&&(providerRule.eligibleToStart===false||providerRule.accepted===false||badStatus(providerRule.status)))continue;
   const start=date(course.recommendationStart),end=date(course.recommendationEnd);
   if(stamp&&(end&&end<stamp||start&&start>stamp))continue;
   if(upperOnly&&course.sourceUpper!==true)continue;
   const subjectBlock=/\b(?:electives?|courses?|science)\b/.test(key(title)),content=contentTitle(course.title),courseTopic=topic(subjectBlock?course.title:content),offeredSequence=sequence(content);
   const accountingSequence=requiredTopic[0]==='accounting'&&(requiredSequence===1&&courseTopic?.[0]==='financial-accounting'||requiredSequence===2&&courseTopic?.[0]==='managerial-accounting');
   const related=accountingSequence||subjectBlock&&(requiredTopic[0]==='accounting'&&['financial-accounting','managerial-accounting'].includes(courseTopic?.[0])||requiredTopic[0]==='psychology'&&['lifespan','abnormal-psychology'].includes(courseTopic?.[0])||/biological science/.test(key(title))&&['biology','anatomy','microbiology'].includes(courseTopic?.[0]));
   if(!courseTopic||courseTopic[0]!==requiredTopic[0]&&!related)continue;
   if(!subjectBlock&&foundational.has(requiredTopic[0])){
    const anchors=new Set(key(requiredTopic[1]).split(' ')),specific=key(title).split(' ').filter(word=>!anchors.has(word)&&!nonSpecific.has(word));
    if(specific.some(word=>!key(content).split(' ').includes(word)))continue;
    if(key(title)===key(requiredTopic[1])&&!/\b(?:introductory|introduction|intro|fundamentals|elementary|basic|general|principles|essentials)\b/.test(key(content))&&key(content)!==key(title)&&offeredSequence!==1)continue;
   }
   const introductory=/\b(?:introductory|introduction|intro|fundamentals|principles|elementary|basic|general)\b/.test(key(title));
   if(introductory&&course.sourceUpper===true)continue;
   if(!subjectBlock&&['advanced','intermediate','cost'].some(term=>key(course.title).includes(term)&&!key(title).includes(term)))continue;
   if(introductory&&!accountingSequence&&offeredSequence!==1&&!/\b(?:introductory|introduction|intro|fundamentals|elementary|basic|general|principles|essentials)\b/.test(key(course.title))&&key(course.title)!==key(title).replace(/^(?:introduction to|introductory|intro to|general|elementary|basic|fundamentals of) /,''))continue;
   if(!subjectBlock&&['research methods','juvenile','forensic','corrections','abnormal'].some(term=>key(course.title).includes(term)&&!key(title).includes(term)))continue;
   if(['theology','literature','survey'].some(term=>key(title).includes(term)&&!key(course.title).includes(term)))continue;
   // Business statistics, accounting subfields and course sequences are not interchangeable by code similarity.
   if(/\bbusiness\b/.test(key(title))&&requiredTopic[0]==='statistics'&&!/\bbusiness\b/.test(key(course.title)))continue;
   if(requiredSequence!==null&&offeredSequence!==requiredSequence&&!accountingSequence)continue;
   const offeredLab=/\blab(?:oratory)?\b/.test(key(course.title));if(!combinedLab&&requiredLab!==offeredLab)continue;
   const providerCapacity=Object.entries(capacity.providers||{}).find(([label])=>provider(label)===name)?.[1];
   if(finite(capacity.remainingCapacity)&&quantity>capacity.remainingCapacity+0.001||providerCapacity&&finite(providerCapacity.remaining)&&quantity>providerCapacity.remaining+0.001)continue;
   if(alternatives.has(name)&&finite(capacity.alternative?.remaining)&&quantity>capacity.alternative.remaining+0.001)continue;
   const courseIds=identities(course);
   if(used.some(choice=>provider(choice.provider)===name&&[choice.id,choice.catalogId,choice.catalogCourseId,choice.code,choice.providerCourseCode,choice.mappingCode,...list(choice.codeAliases)].map(codeKey).some(value=>value&&courseIds.has(value))))continue;
   const receiving=codeKey(requirement.code);
   if(receiving&&used.some(choice=>codeKey(choice.receivingCode)===receiving))continue;
   const identity=name+'|'+(course.code||course.providerCourseCode||course.mappingCode||course.title);if(seen.has(identity))continue;seen.add(identity);
   const checks=['Confirm this course with your school before enrolling.'];
   if(!finite(capacity.remainingCapacity))checks.push('Confirm the school’s remaining transfer limit.');
   if(course.eligibilityStatus==='unresolved'||providerRule===undefined)checks.push('Check this provider’s eligibility for your degree.');
   if(course.academicCreditRouteRequired===true)checks.push('Use the academic-credit route; free study alone does not award credit.');
   if(course.recommendationStatus==='requires-review')checks.push('Check the current course version and credit recommendation.');
   if(quantity<remaining-0.001)checks.push('This is one possible part of this requirement, not the entire block.');
   if(combinedLab)checks.push('Confirm the lecture and lab requirements separately.');
   results.push({id:course.id,catalogId:course.id,catalogCourseId:course.id,provider:course.provider,title:course.title,code:actualCode(course),credits:quantity,creditSystem:courseUnits,url,sourceUrl:url,status:'proposed',matchStatus:'possible',universityAcceptanceVerified:false,why:requiredTopic[1]+' course; '+quantity+' '+(courseUnits==='competency-unit'?'competency units':courseUnits+' credits')+(quantity<remaining-0.001?' toward this block':''),checks,sourceUpper:typeof course.sourceUpper==='boolean'?course.sourceUpper:null,creditOrigin:course.creditOrigin||course.sourceType||null,_exact:key(course.title)===key(title),_full:Math.abs(quantity-remaining)<0.001});
  }
  return results.sort((a,b)=>Number(b._exact)-Number(a._exact)||Number(b._full)-Number(a._full)||a.title.localeCompare(b.title)||a.provider.localeCompare(b.provider)||a.id.localeCompare(b.id)).slice(0,6).map(({_exact,_full,...result})=>result);
 }
 return Object.freeze({suggest});
}));
