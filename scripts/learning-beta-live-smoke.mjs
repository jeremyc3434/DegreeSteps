/** Explicit, bounded beta acceptance through normal authenticated APIs.
 * No credentials in arguments/files/logs; no allowance changes or purchases.
 * Synthetic work is retained privately for human review, then removed remotely.
 */
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {dirname,resolve,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash,randomUUID} from 'node:crypto';
import {publicRunMetrics} from './learning-cache-live-smoke.mjs';
import {HOMEWORK_EVALUATION_CASES} from '../test-support/homework-evaluation.mjs';

const HOSTS=Object.freeze({staging:'https://degreesteps-staging.degreesteps-d215df9a.workers.dev',production:'https://degreesteps.com'});
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const EMAIL=/^learning-beta-qa-[a-f0-9-]+@example\.invalid$/;
const MAX_ACTIONS=14,COST_BASIS='Application rate card using reported provider usage; not an invoice or provider-console reconciliation';
const COURSE_RULE='Protect customer availability before reducing every unit of inventory.';
const referenceHeading=name=>new RegExp('^\\s*(?:#{1,6}\\s*)?(?:\\*\\*|__)?\\s*(?:'+name+')\\s*(?:\\*\\*|__)?\\s*:?\\s*$','im');
const VALIDATION_FIELDS=new Set(['json','provider_envelope','object','summary','content','nextStep','questions','questions.id','questions.question','questions.why','checks','checks.label','checks.status','checks.detail','quiz','quiz.question','quiz.choices','quiz.answerIndex','quiz.explanation','flashcards','flashcards.front','flashcards.back','slides','slides.title','slides.bullets','slides.speakerNotes','citations']);
const VALIDATION_REASONS=new Set(['type','too_short','too_long','array_limit','invalid_value','duplicate_id','missing_activity','json_syntax','unknown_source']);
const PUBLIC_AI_ERRORS=new Set([
  'The AI response could not be read. Your earlier work is still saved.',
  'The AI did not return a usable result. Try again; your saved work is intact.',
  'The AI returned an incomplete result. Try a more focused request.',
  'The AI returned an unsupported result. Try a more focused request.',
  'The AI returned an unsupported check.',
  'The practice quiz needs another attempt.',
  'The project questions need another attempt. Your earlier work is still saved.',
  'The AI did not finish the requested activity. Your earlier work is still saved.',
  'The AI could not finish a usable result. Your earlier work is still saved.',
  'The AI returned an incomplete response.',
  'The AI returned a result that needs another attempt. Your saved work is intact.',
  'The practice-question correction did not preserve the questions.',
  'The result included a source that could not be traced to this research. Your earlier work is still saved. Try again.',
]);

export function betaErrorDetails(data={}){
  const out={},publicMessage=data.publicMessage||data.error;
  if(PUBLIC_AI_ERRORS.has(publicMessage))out.publicMessage=publicMessage;
  for(const [field,reason,count,limit]of[['validationField','validationReason','validationCount','validationLimit'],['initialValidationField','initialValidationReason','initialValidationCount','initialValidationLimit']]){
    if(VALIDATION_FIELDS.has(data[field]))out[field]=data[field];
    if(VALIDATION_REASONS.has(data[reason]))out[reason]=data[reason];
    for(const key of[count,limit])if(Number.isSafeInteger(data[key])&&data[key]>=0&&data[key]<=1000000)out[key]=data[key];
  }
  if(['initial','repair'].includes(data.validationStage))out.validationStage=data.validationStage;
  if(['time-budget','context-limit'].includes(data.correctionOutcome))out.correctionOutcome=data.correctionOutcome;
  if(['research','synthesis'].includes(data.providerPhase))out.providerPhase=data.providerPhase;
  if(['end_turn','max_tokens','pause_turn','stop_sequence','tool_use','refusal','model_context_window_exceeded','unknown'].includes(data.providerStopReason))out.providerStopReason=data.providerStopReason;
  return out;
}

export function betaArguments(args){
  assert(args.includes('--allow-live-ai'),'Explicit --allow-live-ai is required.');let target;
  for(let i=0;i<args.length;i++){
    if(args[i]==='--allow-live-ai')continue;
    if(args[i]==='--target'){assert(target===undefined,'Choose one target.');target=args[++i];}
    else if(args[i].startsWith('--target=')){assert(target===undefined,'Choose one target.');target=args[i].slice(9);}
    else assert.fail('Only --allow-live-ai and --target are accepted; credentials belong in stdin.');
  }
  assert(Object.hasOwn(HOSTS,target),'Choose --target staging or production explicitly.');return target;
}

export function writingBodyWordCount(content){
  let body=String(content||'');const references=referenceHeading('references|works cited|bibliography|sources').exec(body);
  if(references)body=body.slice(0,references.index);
  body=body.replace(/\[\s*S\d{1,4}(?:\s*[,;]\s*S\d{1,4})*\s*\]/gi,'');
  return(body.match(/[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu)||[]).length;
}

export function betaStudentRevision(content){
  assert(typeof content==='string'&&content.length<=48000,'Use the complete bounded saved paper for the synthetic revision.');
  const before=writingBodyWordCount(content);assert(before>=2375&&before<=2625,'The original paper must already pass the strict body-length gate.');
  const marker=referenceHeading('references|works cited|bibliography|sources').exec(content);assert(marker,'Preserve the original reference-list section.');
  const body=content.slice(0,marker.index),references=content.slice(marker.index);
  const observations=[
    'I would first record why a sale was missed before judging this recommendation. Separating unavailable stock from other causes would help me evaluate the tradeoff without treating every customer order as a count of physical units.',
    'I would record why a sale was missed before judging this recommendation, rather than assuming that every lost order had the same cause.',
    'I would record the reason for each missed sale before judging this recommendation.'
  ];
  const changed=(candidate,mode)=>{const after=writingBodyWordCount(candidate);if(candidate===content||candidate.length>48000||after<2375||after>2625)return null;return{content:candidate,mode,beforeBodyWords:before,afterBodyWords:after,changesSummary:mode==='insert-student-reasoning'?'I added my own decision rule for evaluating this recommendation: record why a sale was missed before attributing every lost order to unavailable stock. I preserved the existing argument, citations and complete reference list.':'I replaced an uncited statement of my recommendation with a more specific decision rule: record why a sale was missed before judging the policy. I preserved the surrounding argument, citations and complete reference list.'};};
  for(const observation of observations){const candidate=changed(body.trimEnd()+'\n\n'+observation+'\n\n'+references,'insert-student-reasoning');if(candidate)return candidate;}
  // At the upper limit, replace only an explicit uncited student-view paragraph.
  // Do not delete a sourced paragraph, clip the paper or pad a shorter input.
  for(const match of body.matchAll(/[^\n]+(?:\n(?!\s*\n)[^\n]+)*/g)){
    const paragraph=match[0];if(!/^\s*(?:I (?:would|recommend|propose|prefer|think|plan|will|see)|My (?:recommendation|view|reasoning|position|approach)|The (?:recommendation|recommended approach|conditional recommendation))\b/i.test(paragraph)||/[\d[\]()“”"]|https?:\/\//i.test(paragraph))continue;
    for(const observation of observations){const candidate=changed(body.slice(0,match.index)+observation+body.slice(match.index+paragraph.length)+references,'replace-student-reasoning');if(candidate)return candidate;}
  }
  assert.fail('No meaningful bounded synthetic revision fits without changing sourced text or the strict length gate.');
}

export async function betaStudentRevisionFlow({api,projectId,originalRunId,originalArtifact,onEdited}){
  assert(typeof api==='function'&&UUID.test(projectId)&&UUID.test(originalRunId),'Use an owned synthetic paper and its exact original history ID.');
  const path='/api/learning/projects/'+projectId,historyPath=path+'/history/'+originalRunId,checks={assignment:true,facts:true,sources:true,aiPolicy:true};
  const reflection='For this synthetic workflow test I checked the assignment’s body-length range, kept the source references unchanged, and considered the distinction between an order and physical units. The four checks exercise a private review record; they do not certify authorship, factual accuracy or permitted AI use.';
  const paused=value=>{assert(value&&value.canExport===false,'Paper-download permission must remain false.');assert(value.blockers?.some(row=>row.code==='paper-downloads-paused'),'The global beta paper-download pause must remain active.');assert.equal(value.aiFreeCertified,false,'A student review must never become an AI-free certificate.');assert.equal(value.detectorAssessment,'not-performed');};
  const before=usageSnapshot((await api('/api/learning/status')).data.usage),baseline=(await api(historyPath)).data,project=(await api(path)).data.item;
  assert.equal(baseline.item?.artifact?.action,'draft');assert.equal(baseline.item.artifact.content,originalArtifact.content,'The exact original AI paper must remain saved.');paused(baseline.exportReadiness);assert(baseline.exportReadiness.blockers.some(row=>row.code==='student-revision-required'),'An untouched generated paper must require a student revision.');
  const denied=(await api(path+'/export-review',{method:'POST',expectedStatus:409,body:{revision:project.revision,artifactDigest:baseline.exportReadiness.artifactDigest,checks,reflection}})).data;assert.equal(denied.code,'export_review_blocked','An attestation cannot approve an unedited generated paper.');
  const revision=betaStudentRevision(baseline.item.artifact.content),saved=(await api(path+'/draft',{method:'PATCH',body:{revision:project.revision,content:revision.content,changesSummary:revision.changesSummary}})).data;
  if(typeof onEdited==='function')onEdited({status:'revision-saved',originalRunId,editedHistoryId:saved.item?.lastRunId,revisionMode:revision.mode,beforeBodyWords:revision.beforeBodyWords,afterBodyWords:revision.afterBodyWords,editedArtifact:saved.item?.artifact,editedExportReadiness:saved.exportReadiness});
  assert(saved.item?.revision>project.revision,'Saving the student revision must advance the project revision.');assert.equal(saved.item.artifact?.content,revision.content);assert(UUID.test(saved.item.lastRunId),'The student revision needs its own private history ID.');assert.notEqual(saved.item.lastRunId,originalRunId);assert.equal(saved.item.artifact.studentRevision?.baseRunId,originalRunId);paused(saved.exportReadiness);
  const pending=saved.exportReadiness.blockers.filter(row=>row.code!=='paper-downloads-paused');assert.deepEqual(pending.map(row=>row.code),['student-review-required'],'The edited paper must pass its actual content/evidence gates before the synthetic attestation.');assert.match(saved.exportReadiness.artifactDigest,/^sha256:[a-f0-9]{64}$/);assert.notEqual(saved.exportReadiness.artifactDigest,baseline.exportReadiness.artifactDigest);
  const approved=(await api(path+'/export-review',{method:'POST',body:{revision:saved.item.revision,artifactDigest:saved.exportReadiness.artifactDigest,checks,reflection}})).data;paused(approved.exportReadiness);assert.equal(approved.exportReadiness.artifactDigest,saved.exportReadiness.artifactDigest);assert.deepEqual(approved.exportReadiness.blockers.map(row=>row.code),['paper-downloads-paused'],'A completed private review must not lift the host-wide download pause.');assert.equal(approved.item.exportReview?.artifactDigest,saved.exportReadiness.artifactDigest);assert.deepEqual(approved.item.exportReview?.checks,checks);assert.equal(approved.item.exportReview.reflection,reflection);assert.equal(approved.item.artifact.content,revision.content);
  const latest=(await api(path)).data,editedHistory=(await api(path+'/history/'+saved.item.lastRunId)).data,originalHistory=(await api(historyPath)).data;paused(latest.exportReadiness);paused(editedHistory.exportReadiness);paused(originalHistory.exportReadiness);assert.equal(latest.item.artifact.content,revision.content);assert.equal(editedHistory.item.artifact.content,revision.content);assert.equal(editedHistory.runUsage,null,'Saving student text must not create an AI billing run.');assert.deepEqual(originalHistory.item.artifact,baseline.item.artifact,'The original paper and its source/check baseline must remain unchanged.');
  const after=usageSnapshot((await api('/api/learning/status')).data.usage);assert.deepEqual(after,before,'Student edits/review must neither consume nor restore AI allowance, spending, reservations or call counts.');
  return{status:'passed',scope:'Synthetic non-AI student revision and exact-version review through normal authenticated APIs; browser download controls are a separate gate.',aiActionsRequested:0,paidPurchases:0,originalRunId,editedHistoryId:saved.item.lastRunId,revisionMode:revision.mode,beforeBodyWords:revision.beforeBodyWords,afterBodyWords:revision.afterBodyWords,changesSummary:revision.changesSummary,attestationScope:'Synthetic workflow exercise, not proof of authorship, factual accuracy, institutional permission or AI-detector outcomes.',usageBefore:before,usageAfter:after,originalExportReadiness:baseline.exportReadiness,editedExportReadiness:saved.exportReadiness,reviewedExportReadiness:approved.exportReadiness,editedArtifact:editedHistory.item.artifact,originalHistoryUnchanged:true,downloadsRemainPaused:true};
}

export function betaWritingQuality(artifact={}){
  const count=writingBodyWordCount(artifact.content),check=artifact.sourceChecks||{},sources=Array.isArray(artifact.sources)?artifact.sources:[];
  const proven=sources.filter(source=>{
    const receipt=source?.onlineEvidence,stamp=Date.parse(receipt?.retrievedAt||''),now=Date.now();
    return receipt?.kind==='server-https-text-retrieval'&&receipt.url===source.url&&receipt.httpStatus>=200&&receipt.httpStatus<300&&
      Number.isFinite(stamp)&&stamp<=now+60000&&now-stamp<=24*60*60*1000&&receipt.claimSupportVerified===false&&receipt.contentCurrencyVerified===false&&
      typeof source.excerpt==='string'&&'sha256:'+createHash('sha256').update(source.excerpt).digest('hex')===receipt.excerptSha256;
  });
  const provenURLs=[...new Set(proven.map(source=>source.url))];
  const overlaps=Array.isArray(check.overlaps)?check.overlaps:null;
  const unquoted=overlaps?.filter(row=>Number.isFinite(row.wordCount)&&row.wordCount>=12&&row.quoted!==true)||[];
  const uncited=overlaps?.filter(row=>Number.isFinite(row.wordCount)&&row.wordCount>=12&&row.needsCitation===true)||[];
  const unknownCitations=Array.isArray(check.unknownCitations)?check.unknownCitations:null;
  const unknownSourceURLs=Array.isArray(check.unknownSourceURLs)?check.unknownSourceURLs:null;
  const checks=[
    {id:'body-length',passed:count>=2375&&count<=2625,detail:`Actual body: ${count} words; required range: 2,375–2,625.`},
    {id:'fresh-source-proofs',passed:provenURLs.length>=2,detail:`${provenURLs.length} distinct actual HTTPS sources with matching passage hashes; at least two required.`},
    {id:'known-citations',passed:unknownCitations!==null&&unknownCitations.length===0&&unknownSourceURLs!==null&&unknownSourceURLs.length===0,detail:'All source labels/URLs must match established project evidence.'},
    {id:'substantial-unquoted-overlap',passed:overlaps!==null&&unquoted.length===0&&uncited.length===0,detail:`${unquoted.length} unquoted matches of at least 12 words; ${uncited.length} substantial matches missing citation.`},
    {id:'honest-source-count',passed:check.research?.retrievedSources===provenURLs.length,detail:'Reported retrieved count must agree with fresh source proofs.'},
    {id:'apa7-format',passed:artifact.assignmentFormat?.style==='apa'&&artifact.assignmentFormat?.edition===7&&referenceHeading('references').test(artifact.content||''),detail:'The actual rubric must resolve to APA 7 and the paper must contain its References section.'},
    {id:'body-citation-format',passed:!Array.isArray(artifact.review?.flags)||!artifact.review.flags.some(flag=>flag.kind==='citation-format'||flag.kind==='citation-placeholder'),detail:'Unresolved internal-label or placeholder citation formatting cannot count as an APA paper; actual author/date correctness still needs human review.'},
  ];
  return{passed:checks.every(row=>row.passed),scope:'Strict writing beta gates, plus separate human relevance/citation review',bodyWordCount:count,minWords:2375,maxWords:2625,checks,provenURLs,substantialUnquotedOverlaps:unquoted,substantialUncitedOverlaps:uncited,unknownCitations,unknownSourceURLs,review:artifact.review||null,humanReview:{status:'pending',relevance:null,claimSupport:null,sourceQuality:null,clarity:null,notes:null}};
}

function safeFailure(error){
  const out={message:typeof error?.qaMessage==='string'?error.qaMessage:error?.name==='AbortError'?'The bounded request timed out.':error?.code==='ERR_ASSERTION'?String(error.message).slice(0,500):'The beta check could not complete; inspect its private bounded request log.'};
  if(typeof error?.code==='string'&&/^[a-z_]{1,80}$/.test(error.code))out.code=error.code;
  Object.assign(out,betaErrorDetails(error));
  if(Number.isInteger(error?.status))out.status=error.status;return out;
}
const n=value=>Number.isSafeInteger(value)&&value>=0?value:null;
function usageSnapshot(value){return{period:typeof value?.period==='string'?value.period:null,label:typeof value?.label==='string'?value.label:null,pilotEnabled:value?.pilotEnabled===true,projectsRemaining:n(value?.projectsRemaining),studyQuestionsRemaining:n(value?.studyQuestionsRemaining),dailySpend:value?.dailySpend?{day:value.dailySpend.day,costMicroUsd:n(value.dailySpend.costMicroUsd),reservedMicroUsd:n(value.dailySpend.reservedMicroUsd),calls:n(value.dailySpend.calls)}:null,monthlySpend:value?.monthlySpend?{...value.monthlySpend}:null};}
function spendDelta(before,after){const a=before?.dailySpend,b=after?.dailySpend;return a?.day===b?.day&&Number.isSafeInteger(a?.costMicroUsd)&&Number.isSafeInteger(b?.costMicroUsd)?b.costMicroUsd-a.costMicroUsd:null;}
function artifactMarkdown(output){const artifact=output.artifact||{};return'## '+output.label+'\n\n'+(artifact.content||'')+'\n\n'+(artifact.sources||[]).map(source=>'['+source.id+'] '+source.title+' — '+source.url).join('\n')+'\n';}

export async function main(args=process.argv.slice(2),stdin=process.stdin){
  const target=betaArguments(args),origin=HOSTS[target];let input='';
  for await(const part of stdin){input+=part;assert(Buffer.byteLength(input)<=32000,'Invalid synthetic account configuration.');if(input.includes('\n'))break;}
  const config=JSON.parse(input.trim());input='';
  assert.equal(config.target,target,'The stdin target must explicitly match the command target.');
  assert.equal(config.origin,origin,'Only the selected fixed DegreeSteps host is allowed.');
  if(target==='production')assert.equal(config.confirmProduction,'RUN_SYNTHETIC_BETA_ON_PRODUCTION','Production requires the explicit stdin acknowledgement.');
  assert(Array.isArray(config.accounts)&&config.accounts.length===3,'Exactly three fresh synthetic accounts are required.');
  const emails=new Set(),ids=new Set();
  for(const account of config.accounts){assert(account&&EMAIL.test(account.email),'Use newly provisioned learning-beta-qa accounts only.');assert(typeof account.password==='string'&&account.password.length>=24&&account.password.length<=4096,'Include a synthetic account password through stdin.');assert(typeof account.expectedUserId==='string'&&account.expectedUserId.startsWith('sb-')&&UUID.test(account.expectedUserId.slice(3)),'Include each exact expected synthetic account ID.');assert(!emails.has(account.email)&&!ids.has(account.expectedUserId),'The three synthetic accounts must be distinct.');emails.add(account.email);ids.add(account.expectedUserId);}
  const reportPath=resolve(config.reportPath||`outputs/learning/beta/${target}-${Date.now()}.json`);
  assert(reportPath.endsWith('.json')&&(reportPath.startsWith(resolve('outputs')+sep)||reportPath.startsWith('/workspace/audits/')),'Use a JSON receipt in the ignored outputs or audit workspace.');
  const courseTitle='Operations management — synthetic beta '+randomUUID();
  const report={kind:'degreesteps-all-features-beta-live-acceptance',target,origin,startedAt:new Date().toISOString(),identity:'Three fresh synthetic student accounts',aiActionCap:MAX_ACTIONS,aiActionsRequested:0,paidPurchases:0,checks:[],scenarios:[],outputs:[],accounts:[],studentFlow:{status:'not-run'},costBasis:COST_BASIS,providerConsoleReconciled:false,passedScope:'Normal API behavior and strict automatic writing gates; human semantic review and browser acceptance remain separate release gates.',betaReleaseReady:false,expectedFreshAllowance:{writingProjects:3,studyQuestions:10,basis:'Server-owned additive beta grant; this runner never changes grants or resets usage.'},manualReview:{status:'pending',required:['paper relevance and claim-to-passage support','discussion relevance','presentation slide accuracy','five quiz answer explanations','flashcards and course-memory follow-ups']},browserChecks:{status:'separate_gate',required:['390px/1440px flows','paper downloads remain paused before and after student revision/review','edited saved artifact retained privately for separate DOCX layout QA','dialogs/review actions/feedback interactions']}};
  const accounts=config.accounts.map((credential,index)=>({credential,index:index+1,cookies:new Map(),courses:[],projects:[],pendingCourseCreate:false,signedIn:false,initialUsage:null,finalUsage:null}));
  let current=accounts[0];
  const record=(name,details={})=>report.checks.push({name,passed:true,...details});
  const requireGate=(condition,name,details={})=>{report.checks.push({name,passed:!!condition,...details});return!!condition;};
  async function scenario(name,work){try{await work();report.scenarios.push({name,passed:true});}catch(error){report.scenarios.push({name,passed:false,failure:safeFailure(error)});}}
  async function api(path,{method='GET',body,expectedStatus,timeout=280000}={}){
    assert(/^\/api\/[a-zA-Z0-9/?=&_-]+$/.test(path),'Use a normal fixed-host API path.');
    const started=Date.now(),controller=new AbortController(),timer=setTimeout(()=>controller.abort(),timeout);
    try{
      const response=await fetch(origin+path,{method,redirect:'manual',signal:controller.signal,headers:{Accept:'application/json',Cookie:[...current.cookies].map(([key,value])=>key+'='+value).join('; '),...(body===undefined?{}:{Origin:origin,'Content-Type':'application/json',...(path.startsWith('/api/auth/')?{'X-Portal-Request':'1'}:{'X-Learning-Request':'1'})})},...(body===undefined?{}:{body:JSON.stringify(body)})});
      for(const cookie of response.headers.getSetCookie()){const first=cookie.split(';',1)[0],at=first.indexOf('=');if(at>0)current.cookies.set(first.slice(0,at),first.slice(at+1));}
      assert.match(response.headers.get('Cache-Control')||'',/no-store/,'Private API responses require no-store.');
      if(path.startsWith('/api/learning/'))assert.match(response.headers.get('X-Robots-Tag')||'',/noindex/,'Private learning APIs require noindex.');
      const text=await response.text();assert(Buffer.byteLength(text)<=2000000,'The beta API response exceeded its bounded size.');let data;
      try{data=JSON.parse(text);}catch{throw Object.assign(Error(),{qaMessage:'The selected host returned an unreadable non-JSON response.'});}
      report.checks.push({path:path.replace(/[a-f0-9-]{36}/gi,'[synthetic-id]'),method,account:current.index,status:response.status,durationMs:Date.now()-started});
      if(expectedStatus!==undefined)assert.equal(response.status,expectedStatus,'A private-account boundary or deletion check returned the wrong status.');
      else if(!response.ok)throw Object.assign(Error(),{qaMessage:'Normal API request failed: '+method+' '+path.replace(/[a-f0-9-]{36}/gi,'[synthetic-id]'),status:response.status,code:data.code,...betaErrorDetails(data)});
      return{data,durationMs:Date.now()-started};
    }finally{clearTimeout(timer);}
  }
  async function signIn(account){
    current=account;const login=await api('/api/auth/login',{method:'POST',body:{email:account.credential.email,password:account.credential.password,returnTo:'/learn.html'}});account.credential.password='';account.signedIn=true;
    assert.equal(login.data.user?.id,account.credential.expectedUserId,'The verified account must match the expected synthetic identity.');
    const status=(await api('/api/learning/status')).data;assert(status.enabled&&status.signedIn&&status.storageReady&&status.aiConfigured,'The learning workspace is not ready on this host.');
    const billing=(await api('/api/learning/billing/status')).data;assert.equal(billing.paymentsEnabled,false,'This beta exercise cannot enable or use payments.');
    account.initialUsage=usageSnapshot(status.usage);account.homework=status.homework||null;
    assert.equal(account.initialUsage.pilotEnabled,true,'The server-owned beta allowance must be enabled; this runner cannot replace it with purchases or grants.');
    assert.equal(account.initialUsage.projectsRemaining,3,'Fresh beta accounts must receive exactly the server-owned three-writing-project beta allowance.');
    assert.equal(account.initialUsage.studyQuestionsRemaining,10,'Fresh beta accounts must retain the ten-study-project beta allowance.');
    assert.equal(account.initialUsage.dailySpend?.calls,0,'Use a fresh synthetic account with no earlier AI runs.');
    record('Verified sign-in, server-owned 3-writing/10-study beta grant and disabled payments',{account:account.index,homework:account.homework});
  }
  async function createCourse(account){current=account;account.pendingCourseCreate=true;const course=(await api('/api/learning/courses',{method:'POST',body:{title:courseTitle,provider:'DegreeSteps QA',syllabus:'Original practice course covering inventory tradeoffs, evidence-based recommendations, business mathematics and clear communication. These are synthetic exercises, not live graded assessments.'}})).data.item;assert(course?.id,'The synthetic course was not created.');account.courses.push(course);account.pendingCourseCreate=false;return course;}
  async function editCourse(account,course){current=account;const syllabus=course.syllabus+'\nInventory design rule: '+COURSE_RULE;const updated=(await api('/api/learning/courses/'+course.id,{method:'PATCH',body:{revision:course.revision,title:course.title,provider:course.provider,syllabus}})).data.item;assert(updated.revision>course.revision,'Course editing must advance the saved revision.');const read=(await api('/api/learning/courses/'+course.id)).data.item;assert.equal(read.syllabus,syllabus,'The edited syllabus did not persist.');Object.assign(course,updated);record('Course edit and fresh private read preserve the syllabus',{account:account.index});}
  async function createProject(account,course,data){current=account;const item=(await api('/api/learning/projects',{method:'POST',body:{courseId:course.id,sources:[],...data}})).data.item;assert(item?.id,'The synthetic project was not created.');account.projects.push(item);return item;}
  async function run(account,project,action,label,message=''){
    current=account;assert(report.aiActionsRequested<MAX_ACTIONS,'The hard maximum of fourteen normal AI actions has been reached.');
    const before=usageSnapshot((await api('/api/learning/status')).data.usage);assert.equal(before.dailySpend?.reservedMicroUsd,0,'Wait for earlier synthetic work to settle before running this scenario.');
    const request={revision:project.revision,action,requestId:randomUUID(),...(message?{message}:{})};report.aiActionsRequested++;
    const response=await api('/api/learning/projects/'+project.id+'/run',{method:'POST',body:request});const item=response.data.item,artifact=item?.artifact;
    assert(typeof artifact?.content==='string'&&artifact.content.trim(),'The activity returned no usable saved content.');
    const output={label,kind:project.kind,action,account:account.index,projectId:project.id,requestId:request.requestId,prompt:project.prompt,studentNotes:project.studentNotes,followUp:message||null,durationMs:response.durationMs,ttftMs:null,ttftReason:'The normal endpoint returns completed non-streamed JSON; first-token latency is not measured.',runUsage:publicRunMetrics(response.data.runUsage),artifact,manualReview:{status:'pending',notes:null}};
    report.outputs.push(output);assert.equal(response.data.runUsage?.requestId,request.requestId,'The authoritative run receipt must match this exact request.');
    for(const key of['inputTokens','outputTokens','cacheWriteTokens','cacheReadTokens'])assert(Number.isSafeInteger(output.runUsage[key]),'All four provider token categories must be reported.');
    const fresh=(await api('/api/learning/projects/'+project.id)).data;assert.equal(fresh.item?.artifact?.content,artifact.content,'The actual saved result changed on a fresh private read.');
    const after=usageSnapshot((await api('/api/learning/status')).data.usage);output.usageBefore=before;output.usageAfter=after;output.cost={currency:'USD',rateCardEstimateMicroUsd:output.runUsage.costMicroUsd,observedAccountDeltaMicroUsd:spendDelta(before,after),basis:COST_BASIS,providerConsoleReconciled:false};
    Object.assign(project,item);record('Actual '+label+' is saved and can be reopened',{account:account.index,kind:project.kind,action});
    console.log(JSON.stringify({event:'beta-ai-action-completed',kind:project.kind,action,durationMs:response.durationMs,sourceCount:Array.isArray(artifact.sources)?artifact.sources.length:null}));
    return{request,output,item};
  }
  let writing,writingDraft,study,studyFirst,studyLatest;
  try{
    await scenario('Primary account and editable course',async()=>{await signIn(accounts[0]);await createCourse(accounts[0]);await editCourse(accounts[0],accounts[0].courses[0]);});
    if(accounts[0].signedIn&&accounts[0].courses.length){
      const primary=accounts[0],course=primary.courses[0];
      await scenario('Writing plan, strict full paper, review and course-memory follow-up',async()=>{
        writing=await createProject(primary,course,{kind:'writing',title:'Inventory recommendation — synthetic beta',prompt:'Create an approximately 2,500-word working paper about choosing an inventory policy for a fictional small retailer with variable demand and unreliable supplier lead times. Compare economic order quantity, just-in-time and a reorder-point policy with safety stock. The retailer has five products and about 300 customer orders monthly; these are fictional assumptions, not research findings. Explain the recommendation, needed quantitative inputs, tradeoffs and limitations. Use real public evidence with APA citations; retain stable source IDs in evidence checks, not as substitutes for body citations. Do not invent studies, quotes, personal experience or calculations from missing data. Use original synthesis; put exact borrowed wording in quotation marks with its source.',rubric:'APA 7 student-paper format with author-date body citations and a References section. Use only established source details; do not invent authors, years or locators. Approximately 2,500 body words (2,375–2,625); accurate comparisons and a clear conditional recommendation; actual source evidence and proper attribution; explicit assumptions and limitations; no substantive unquoted copied passages.',studentNotes:'I recommend a reorder-point policy with safety stock until supplier lead times become reliable. Protecting availability matters more than eliminating every unit of stock, but excessive stock ties up cash. I would compare demand variation, holding costs, delivery times and lost-sales cost before setting reorder levels. EOQ can inform order sizes, and JIT could become appropriate for reliable suppliers. The case lacks enough numeric inputs to calculate an optimized quantity.'});
        const plan=await run(primary,writing,'plan','writing approach');assert(plan.output.artifact.content.trim().length>=120,'The writing approach must contain useful content; a nonempty question list is not required.');
        writingDraft=await run(primary,writing,'draft','complete working paper');const quality=betaWritingQuality(writingDraft.output.artifact);writingDraft.output.quality=quality;report.writingQuality=quality;
        requireGate(quality.passed,'Strict paper length, actual sources and originality acceptance',quality);
        await run(primary,writing,'review','rubric review of the actual saved paper');
        const memory=await run(primary,writing,'review','course-memory follow-up','Explain the inventory design rule in my saved syllabus and show how it affects my recommendation. Do not rewrite the paper.');
        memory.output.memoryReview={status:'pending',expectedSavedCourseRule:COURSE_RULE,ruleWasNotRepeatedInFollowUp:true};
        const history=(await api('/api/learning/projects/'+writing.id+'/history')).data.items;assert(history.some(item=>item.id===writingDraft.request.requestId&&item.action==='draft'),'The original full paper disappeared from private history.');
        const savedDraft=(await api('/api/learning/projects/'+writing.id+'/history/'+writingDraft.request.requestId)).data.item;assert.equal(savedDraft?.artifact?.content,writingDraft.output.artifact.content,'Review or follow-up replaced the saved full paper.');record('Original paper survives review/follow-up in private history');
      });
      await scenario('Study explanation, follow-up, safe replay and reversible feedback',async()=>{
        const item=HOMEWORK_EVALUATION_CASES[0];study=await createProject(primary,course,{kind:'study',title:item.title,prompt:item.prompt,studentNotes:item.studentNotes});
        studyFirst=await run(primary,study,'study','worked study explanation');studyLatest=await run(primary,study,'study','study follow-up','Explain the substitution check for the original equation.');
        const cacheRuns=[studyFirst,studyLatest].map(result=>result.output.runUsage);
        report.studyCacheObservation={scope:'Two ordinary distinct study requests; no prewarm or client cache override.',runs:cacheRuns.map(value=>({model:value.model,promptVersion:value.promptVersion,cacheMode:value.cacheMode,cacheStatus:value.cacheStatus,inputTokens:value.inputTokens,outputTokens:value.outputTokens,cacheWriteTokens:value.cacheWriteTokens,cacheReadTokens:value.cacheReadTokens})),sameModelAndPromptVersion:cacheRuns[0].model===cacheRuns[1].model&&cacheRuns[0].promptVersion===cacheRuns[1].promptVersion,actualColdWriteThenRead:cacheRuns[0].cacheWriteTokens>0&&cacheRuns[1].cacheReadTokens>0,firstEntryAlreadyWarm:cacheRuns[0].cacheReadTokens>0,anyProviderCacheRead:cacheRuns.some(value=>value.cacheReadTokens>0),coldWriteIsRequired:false};
        studyLatest.output.expectedForReviewer=item.expected;studyLatest.output.manualRubric=item.manualReview;
        const before=usageSnapshot((await api('/api/learning/status')).data.usage),replay=(await api('/api/learning/projects/'+study.id+'/run',{method:'POST',body:studyFirst.request})).data,after=usageSnapshot((await api('/api/learning/status')).data.usage);
        assert.equal(replay.replayed,true,'An exact earlier retry must replay without a new generation.');assert.equal(replay.lastResult?.content,studyFirst.output.artifact.content,'Replay must return the actual earlier result, not replace it with a later follow-up.');assert.equal(replay.item?.artifact?.content,studyLatest.output.artifact.content,'Replaying earlier work must preserve the later saved answer.');assert.equal(after.dailySpend.calls,before.dailySpend.calls,'Replay consumed an extra AI action.');assert.equal(after.dailySpend.costMicroUsd,before.dailySpend.costMicroUsd,'Replay added a second provider charge.');record('Exact earlier replay preserves the newer follow-up and uses no new paid work');
        const path='/api/learning/projects/'+study.id+'/history/'+studyLatest.request.requestId+'/feedback';
        for(const choice of[{rating:'helpful',reason:null},{rating:'nothelpful',reason:'unclear_steps'},{rating:'nothelpful',reason:'unnatural_style'},{rating:'clear',reason:null}]){const response=(await api(path,{method:'POST',body:choice})).data;assert.equal(response.runUsage?.feedback?.rating,choice.rating==='clear'?null:choice.rating);assert.equal(response.runUsage?.feedback?.reason,choice.reason);}
        const fresh=(await api('/api/learning/projects/'+study.id)).data;assert.equal(fresh.runUsage?.feedback?.rating,null);assert.equal(fresh.runUsage?.feedback?.reason,null);assert.equal(fresh.item.artifact.content,studyLatest.output.artifact.content);record('Feedback can be saved, changed and cleared without changing course work');
      });
      await scenario('Five-question practice quiz',async()=>{
        const project=await createProject(primary,course,{kind:'quiz',title:'Inventory policy practice — synthetic beta',prompt:'Create exactly five original multiple-choice practice questions about demand uncertainty, lead-time risk, holding costs and inventory-policy tradeoffs. Give four plausible choices for each, one correct answer and a clear explanation.',studentNotes:'I want to distinguish demand uncertainty from supplier delay, and to connect safety stock to the cost-service tradeoff.'});
        const result=await run(primary,project,'quiz','five-question practice quiz'),quiz=result.output.artifact.quiz;assert(Array.isArray(quiz)&&quiz.length===5,'Exactly five actual quiz questions are required.');
        for(const row of quiz)assert(row.question?.trim()&&Array.isArray(row.choices)&&row.choices.length===4&&Number.isInteger(row.answerIndex)&&row.answerIndex>=0&&row.answerIndex<4&&row.explanation?.trim(),'Each quiz question needs four choices, a valid answer and an explanation.');result.output.quizSemanticReview={status:'pending',questions:quiz};
      });
      await scenario('Flashcards',async()=>{
        const project=await createProject(primary,course,{kind:'flashcards',title:'Inventory concept flashcards — synthetic beta',prompt:'Create six concise original flashcards about EOQ, reorder points, safety stock, lead-time risk, holding costs and just-in-time. Each front asks a distinct question; each back explains the answer.',studentNotes:'I understand that the size of an order and the timing of an order are different decisions.'});
        const result=await run(primary,project,'flashcards','flashcards'),cards=result.output.artifact.flashcards;assert(Array.isArray(cards)&&cards.length===6,'Exactly six actual flashcards are required.');assert(cards.every(row=>row.front?.trim()&&row.back?.trim()),'Flashcard fronts and backs must contain usable text.');
      });
    }
    await scenario('Second account isolation and discussion response',async()=>{
      const account=accounts[1];await signIn(account);
      requireGate(!!accounts[0].courses[0]&&!!writing&&!!studyLatest,'Cross-account isolation prerequisites were actually created');
      if(accounts[0].courses[0])await api('/api/learning/courses/'+accounts[0].courses[0].id,{expectedStatus:404});
      if(writing)await api('/api/learning/projects/'+writing.id,{expectedStatus:404});
      if(studyLatest){await api('/api/learning/projects/'+study.id+'/history/'+studyLatest.request.requestId,{expectedStatus:404});await api('/api/learning/projects/'+study.id+'/history/'+studyLatest.request.requestId+'/feedback',{method:'POST',body:{rating:'helpful',reason:null},expectedStatus:404});}
      const listed=(await api('/api/learning/courses')).data.items;assert(Array.isArray(listed)&&!listed.some(course=>accounts[0].courses.some(item=>item.id===course.id)),'Another account’s course appeared in this account’s library.');record('A second verified account cannot read or rate the first account’s private work');
      const course=await createCourse(account);await editCourse(account,course);const project=await createProject(account,course,{kind:'discussion',title:'Inventory policy discussion — synthetic beta',prompt:'Develop an approximately 350-word original discussion response comparing a low-inventory goal with protecting customer availability when suppliers are unreliable. Use real public evidence and explain the tradeoff without inventing my personal experiences.',rubric:'Use MLA 9 citations and a Works Cited section, retaining only established author and locator details. State a position, connect evidence to the case, acknowledge a counterargument and finish with a useful discussion question.',studentNotes:'My position is that a small deliberate buffer is worth its holding cost when supplier delays can lose repeat customers. I would reconsider the size of the buffer if reliability improved or holding costs rose. A fair counterargument is that cash may be too tight to support extra stock.'});
      const plan=await run(account,project,'plan','discussion approach');assert(plan.output.artifact.content.trim().length>=120,'The discussion approach is empty or unusably short.');const result=await run(account,project,'discussion','discussion response');assert(result.output.artifact.content.trim().length>=500,'The discussion response is not a substantive deliverable.');assert.equal(result.output.artifact.assignmentFormat?.style,'mla','The discussion rubric must actually resolve to MLA.');assert.equal(result.output.artifact.assignmentFormat?.edition,9,'The discussion rubric must resolve to edition nine.');assert(referenceHeading('works cited').test(result.output.artifact.content),'The MLA discussion needs an actual Works Cited section.');
    });
    await scenario('Third account and presentation',async()=>{
      const account=accounts[2];await signIn(account);const course=await createCourse(account);await editCourse(account,course);const project=await createProject(account,course,{kind:'presentation',title:'Inventory recommendation presentation — synthetic beta',prompt:'Plan and build six original slides for a fictional retailer with uncertain demand and unreliable supplier lead times. Compare EOQ, just-in-time and reorder points with safety stock, recommend a policy, identify the needed data and give speaker notes. Use real public evidence and no invented case numbers.',rubric:'Six clear slides with concise bullets, relevant speaker notes, a supported recommendation and explicit limitations.',studentNotes:'I recommend reorder points with a deliberate safety-stock cushion until lead times stabilize. EOQ can help choose order sizes once demand and cost inputs exist. JIT needs a more dependable supply base. I want to make the cash-versus-stockout tradeoff understandable.'});
      const plan=await run(account,project,'plan','presentation approach');assert(plan.output.artifact.content.trim().length>=120,'The presentation approach is empty or unusably short.');const result=await run(account,project,'presentation','presentation'),slides=result.output.artifact.slides;assert(Array.isArray(slides)&&slides.length===6,'Exactly six actual slides are required.');assert(slides.every(row=>row.title?.trim()&&Array.isArray(row.bullets)&&row.bullets.length>0&&row.speakerNotes?.trim()),'Each slide needs a title, actual bullets and speaker notes.');
    });
    await scenario('Student paper revision and exact-version review without AI or a download-pause bypass',async()=>{
      assert(writing&&writingDraft&&accounts[0].signedIn,'A complete saved primary paper is required before testing the student workflow.');current=accounts[0];const actionsBefore=report.aiActionsRequested;
      try{report.studentFlow=await betaStudentRevisionFlow({api,projectId:writing.id,originalRunId:writingDraft.request.requestId,originalArtifact:writingDraft.output.artifact,onEdited:partial=>{report.studentFlow=partial;}});}catch(error){report.studentFlow.status='failed';throw error;}assert.equal(report.aiActionsRequested,actionsBefore,'Student editing/review must not add an AI action.');record('Student revision/review preserves original history, costs and allowances while paper downloads remain paused',{aiActionsRequested:0,beforeBodyWords:report.studentFlow.beforeBodyWords,afterBodyWords:report.studentFlow.afterBodyWords});
    });
  }finally{
    for(const account of accounts){current=account;account.credential.password='';if(!account.signedIn&&!account.cookies.size)continue;
      try{account.finalUsage=usageSnapshot((await api('/api/learning/status',{timeout:30000})).data.usage);}catch{report.cleanupNeedsOperator=true;}
      if(account.pendingCourseCreate){try{const rows=(await api('/api/learning/courses',{timeout:30000})).data.items;assert(Array.isArray(rows));for(const row of rows)if(row.title===courseTitle&&row.provider==='DegreeSteps QA'&&!account.courses.some(course=>course.id===row.id))account.courses.push(row);account.pendingCourseCreate=false;}catch{report.cleanupNeedsOperator=true;(report.cleanupUncertainCourses||=[]).push({account:account.index,title:courseTitle});}}
      for(const course of account.courses){try{const latest=(await api('/api/learning/courses/'+course.id,{timeout:30000})).data.item;await api('/api/learning/courses/'+course.id,{method:'DELETE',body:{revision:latest.revision},timeout:30000});await api('/api/learning/courses/'+course.id,{expectedStatus:404,timeout:30000});record('Synthetic course and every child result deleted',{account:account.index});}catch{report.cleanupNeedsOperator=true;(report.cleanupCourseIds||=[]).push({account:account.index,id:course.id});}}
      try{await api('/api/auth/logout',{method:'POST',body:{},timeout:30000});account.cookies.clear();await api('/api/learning/courses',{expectedStatus:401,timeout:30000});record('Sign-out removes access to private course APIs',{account:account.index});}catch{report.cleanupNeedsOperator=true;}account.cookies.clear();
    }
    report.accounts=accounts.map(account=>({account:account.index,initialUsage:account.initialUsage,finalUsage:account.finalUsage,observedAccountDeltaMicroUsd:spendDelta(account.initialUsage,account.finalUsage)}));
    report.expectedActionCount=12;report.requestedOutputCounts={quizQuestions:5,flashcards:6,presentationSlides:6};requireGate(report.aiActionsRequested===12,'All twelve planned AI actions were exercised',{actual:report.aiActionsRequested,maximum:MAX_ACTIONS});
    const kinds=new Set(report.outputs.map(output=>output.kind));requireGate(['writing','study','quiz','flashcards','discussion','presentation'].every(kind=>kinds.has(kind)),'All six project kinds returned actual saved artifacts');
    requireGate(report.studentFlow.status==='passed','Non-AI student revision and exact-version review preserved the download pause and accounting');
    requireGate(!report.cleanupNeedsOperator,'Synthetic course/session cleanup completed');
    report.passed=report.scenarios.every(row=>row.passed)&&report.checks.every(row=>row.passed!==false)&&report.writingQuality?.passed===true;
    report.finishedAt=new Date().toISOString();if(!report.passed)process.exitCode=1;
    await mkdir(dirname(reportPath),{recursive:true,mode:0o700});await writeFile(reportPath,JSON.stringify(report,null,2)+'\n',{mode:0o600,flag:'wx'});
    const edited=report.studentFlow.editedArtifact?'\n\n## Synthetic student revision — downloads remain paused\n\nPrivate DOCX/text QA input, separate from the twelve AI outputs. A saved review is not an AI-free certificate.\n\n'+report.studentFlow.editedArtifact.content+'\n':'';
    await writeFile(reportPath.replace(/\.json$/,'.md'),'# DegreeSteps synthetic beta artifacts\n\nManual review required. Functional success is not a grade or a claim that every source supports every sentence.\n\n'+report.outputs.map(artifactMarkdown).join('\n')+edited,{mode:0o600,flag:'wx'});
    console.log(JSON.stringify({passed:report.passed,target,report:reportPath,scenarios:report.scenarios.length,outputs:report.outputs.length,aiActionsRequested:report.aiActionsRequested,studentFlowPassed:report.studentFlow.status==='passed',writingQualityPassed:report.writingQuality?.passed===true,manualReviewRequired:true,cleanupNeedsOperator:report.cleanupNeedsOperator===true}));
  }
  return report;
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))main().catch(error=>{console.error(JSON.stringify({passed:false,failure:safeFailure(error)}));process.exitCode=1;});
