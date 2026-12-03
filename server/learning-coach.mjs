/** Assignment stepper coach actions (plan §5.3, §9). Pure request builders and validators:
 * no storage, billing or network here. Every result is a short brief or questions; the coach
 * never writes submittable prose. Results also carry the legacy artifact fields so earlier
 * workspace views and history can still display them. */
import { UNDERSTAND_PROMPT_VERSION, UNDERSTAND_SYSTEM, UNDERSTAND_SCHEMA } from './prompts/understand-v1.mjs';
import { OUTLINE_PROMPT_VERSION, OUTLINE_SYSTEM, OUTLINE_SCHEMA } from './prompts/outline-v1.mjs';
import { READINESS_PROMPT_VERSION, READINESS_SYSTEM, READINESS_SCHEMA } from './prompts/readiness-v1.mjs';
import { readinessChecks, splitReferences, READINESS_CHECK_VERSION } from './learning-readiness.mjs';
import { UNSTUCK_PROMPT_VERSION, UNSTUCK_SYSTEM, UNSTUCK_SCHEMA } from './prompts/unstuck-v1.mjs';

const MESSAGE='The coach returned a result that needs another attempt. Your saved work is intact.';
export const COACH_ACTIONS=Object.freeze(['understand','outline','check','hint','answer_check']);
const KINDS=Object.freeze({understand:['writing','discussion','study'],outline:['writing','discussion'],check:['writing','discussion'],hint:['study'],answer_check:['study']});
const SETTINGS=Object.freeze({understand:{maxTokens:6000,reserveMicroUsd:400000,promptVersion:UNDERSTAND_PROMPT_VERSION},outline:{maxTokens:8000,reserveMicroUsd:700000,promptVersion:OUTLINE_PROMPT_VERSION,notesMin:20},check:{maxTokens:8000,reserveMicroUsd:900000,promptVersion:READINESS_PROMPT_VERSION},hint:{maxTokens:4000,reserveMicroUsd:400000,promptVersion:UNSTUCK_PROMPT_VERSION},answer_check:{maxTokens:4000,reserveMicroUsd:400000,promptVersion:UNSTUCK_PROMPT_VERSION}});
// Plan §9.2 hard limits: each outline bullet at most 25 words, no paragraphs, no run of prose over 120 words.
export const OUTLINE_LIMITS=Object.freeze({bulletWords:25,proseWords:120,sections:7,discussionSections:3,points:5});

function invalid(reason){const error=Error(MESSAGE);error.status=502;error.code='invalid_ai_response';error.extra={validationField:'coach',validationReason:reason};throw error;}
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const words=value=>value.trim()?value.trim().split(/\s+/).length:0;
// One clean line: collapse whitespace, drop control characters and Markdown emphasis or heading markers.
function line(value,maxWords,maxChars){
  if(typeof value!=='string')return'';
  const out=value.replace(/[\u0000-\u001f\u007f]+/g,' ').replace(/\s+/g,' ').replace(/^(?:[#>*•-]+|\d+[.)])\s+/,'').replace(/\*\*|__/g,'').trim();
  if(!out||out.length>maxChars||words(out)>maxWords)return'';
  return out;
}
const list=(value,max)=>Array.isArray(value)?value.slice(0,max*2):[];
const unique=items=>{const seen=new Set();return items.filter(item=>{const key=(typeof item==='string'?item:JSON.stringify(item)).toLowerCase();if(seen.has(key))return false;seen.add(key);return true;});};
const numbers=value=>(String(value).match(/\d[\d,]*(?:\.\d+)?/g)||[]).map(n=>n.replace(/,/g,''));

export function coachActionAllowed(action,kind){return COACH_ACTIONS.includes(action)&&(KINDS[action]||[]).includes(kind);}
export function coachSettings(action){return SETTINGS[action]||null;}

export function coachRequest(action,{model,project,course,brief=null,repair=null,content=''}){
  if(action==='outline')return outlineRequest({model,project,course,brief,repair});
  if(action==='check')return readinessRequest({model,project,course,brief,content});
  if(action!=='understand')throw Error('Unsupported coach action');
  const input={course:{title:course?.title||'',provider:course?.provider||'',syllabus:String(course?.syllabus||'').slice(0,12000)},assignment:{type:project.kind==='study'?'problem set or homework':project.kind==='discussion'?'discussion post':'paper',title:project.title,prompt:project.prompt,rubric:project.rubric}};
  return{model,max_tokens:SETTINGS.understand.maxTokens,thinking:{type:'adaptive'},system:UNDERSTAND_SYSTEM,messages:[{role:'user',content:JSON.stringify(input)}],output_config:{effort:'low',format:{type:'json_schema',schema:UNDERSTAND_SCHEMA}}};
}

// A requirement survives only if each number it states appears in the student's own materials.
function grounded(value,materials){const available=new Set(numbers(materials));return numbers(value).every(n=>available.has(n));}

export function validateUnderstand(raw,{project,course}={}){
  if(!object(raw))invalid('type');
  const task=line(raw.task,30,240);if(!task)invalid('missing_activity');
  const wants=unique(list(raw.wants,5).map(value=>line(value,24,200)).filter(Boolean)).slice(0,5);
  if(!wants.length)invalid('missing_activity');
  const materials=[project?.prompt,project?.rubric,course?.syllabus].filter(Boolean).join('\n');
  const requirements=unique(list(raw.requirements,6).filter(object).map(item=>({label:line(item.label,4,40),value:line(item.value,20,160)})).filter(item=>item.label&&item.value&&!/\b(?:due|deadline)\b/i.test(item.label)&&grounded(item.value,materials))).slice(0,6);
  const rubric=project?.rubric?.trim()?unique(list(raw.rubric,10).filter(object).map(item=>({criterion:line(item.criterion,12,120),lookFor:line(item.lookFor,30,240)})).filter(item=>item.criterion&&item.lookFor)).slice(0,10):[];
  const questions=unique(list(raw.questions,3).map(value=>line(value,35,260)).filter(Boolean)).slice(0,3);
  const unclear=unique(list(raw.unclear,3).map(value=>line(value,30,220)).filter(Boolean)).slice(0,3);
  return{task,wants,requirements,rubric,questions,unclear};
}

// Shapes the brief into the stored artifact. Legacy fields mirror the brief for older views.
export function understandArtifact(brief,{kind}){
  const problemSet=kind==='study';
  const nextStep=problemSet?'Work the first problem. Ask for a hint if you get stuck.':'Start your outline from your own notes.';
  const content=['**What to produce:** '+brief.task,'','**What your instructor wants**',...brief.wants.map(item=>'- '+item),
    ...(brief.requirements.length?['','**Requirements**',...brief.requirements.map(item=>'- '+item.label+': '+item.value)]:[]),
    ...(brief.rubric.length?['','**Rubric checklist**',...brief.rubric.map(item=>'- '+item.criterion+': '+item.lookFor)]:[]),
    ...(brief.unclear.length?['','**Ask your instructor**',...brief.unclear.map(item=>'- '+item)]:[])].join('\n');
  return{action:'understand',summary:brief.task,content,nextStep,
    questions:brief.questions.map((question,index)=>({id:'think-'+(index+1),question,why:''})),
    checks:brief.rubric.slice(0,12).map(item=>({label:item.criterion,status:'review',detail:item.lookFor})),
    quiz:[],flashcards:[],slides:[],sources:[],
    coach:{version:1,step:'understand',promptVersion:UNDERSTAND_PROMPT_VERSION,...brief}};
}

export function coachArtifact(action,raw,context){
  if(action==='understand')return understandArtifact(validateUnderstand(raw,context),{kind:context.project.kind});
  throw Error('Unsupported coach action');
}

// Step 2 Outline -----------------------------------------------------------------------------
const STOP=new Set('about above after again also because been before being between both could does doing down during each from further have having here into itself just more most other over same should some such than that their them then there these they this those through under until very were what when where which while will with would your yours you'.split(' '));
const contentWords=value=>String(value).toLowerCase().normalize('NFKD').replace(/[^a-z0-9\s'-]/g,' ').split(/\s+/).map(word=>word.replace(/^['-]+|['-]+$/g,'')).filter(word=>word.length>=4&&!STOP.has(word));
const stem=word=>word.replace(/(?:ing|ed|es|s)$/,'');
// Share of a bullet's content words that appear in the student's notes (after light stemming).
export function notesOverlap(point,notes){const words=contentWords(point);if(!words.length)return 1;const source=new Set(contentWords(notes).map(stem));return words.filter(word=>source.has(stem(word))).length/words.length;}
const sentences=value=>(value.match(/[^.!?]+[.!?]+(?=\s|$)/g)||[]).filter(part=>words(part)>=4).length;

function outlineRequest({model,project,course,brief,repair}){
  const input={course:{title:course?.title||'',syllabus:String(course?.syllabus||'').slice(0,6000)},assignment:{type:project.kind==='discussion'?'discussion post':'paper',title:project.title,prompt:project.prompt,rubric:project.rubric},studentNotes:project.studentNotes,...(brief?{assignmentBrief:{task:brief.task,wants:brief.wants,rubric:brief.rubric}}:{}),...(repair?{repair:{problem:repair,instructions:'Your earlier outline broke the limits. Return the same JSON with every bullet a fragment of at most 20 words taken from the student notes, and no sentences written for the paper.'}}:{})};
  return{model,max_tokens:SETTINGS.outline.maxTokens,thinking:{type:'adaptive'},system:OUTLINE_SYSTEM,messages:[{role:'user',content:JSON.stringify(input)}],output_config:{effort:'low',format:{type:'json_schema',schema:OUTLINE_SCHEMA}}};
}

// Returns {outline, problem}. problem names the first limit the raw result broke (null when clean).
export function validateOutline(raw,{project}={}){
  if(!object(raw)||!Array.isArray(raw.sections))invalid('type');
  const max=project?.kind==='discussion'?OUTLINE_LIMITS.discussionSections:OUTLINE_LIMITS.sections,notes=project?.studentNotes||'';
  let problem=null,dropped=0;
  const flag=reason=>{problem=problem||reason;};
  const sections=raw.sections.slice(0,max+3).filter(object).map(section=>{
    const heading=line(section.heading,10,90);
    const points=[];
    for(const value of Array.isArray(section.points)?section.points:[]){
      if(typeof value!=='string')continue;
      const text=value.replace(/\s+/g,' ').trim();if(!text)continue;
      if(words(text)>OUTLINE_LIMITS.proseWords){flag('prose');continue;}
      if(words(text)>OUTLINE_LIMITS.bulletWords){flag('bullet_length');continue;}
      if(sentences(text)>=2){flag('paragraph');continue;}
      const clean=line(text,OUTLINE_LIMITS.bulletWords,220);if(!clean)continue;
      // The coach organizes the student's notes. A bullet with little in common with them is dropped.
      if(notesOverlap(clean,notes)<0.34){dropped++;continue;}
      if(points.length<OUTLINE_LIMITS.points)points.push(clean);
    }
    const gapText=typeof section.gap==='string'?section.gap.trim():'';
    const gap=gapText?line(gapText,30,240):'';if(gapText&&!gap)flag('gap_length');
    return{heading,points,gap};
  }).filter(section=>section.heading&&(section.points.length||section.gap)).slice(0,max);
  if(!sections.length)invalid('missing_activity');
  const rubricMissing=unique((Array.isArray(raw.rubricMissing)?raw.rubricMissing:[]).map(value=>line(value,12,120)).filter(Boolean)).slice(0,5);
  const nextStep=line(raw.nextStep,20,160)||'Start writing the section you know best.';
  return{outline:{sections,rubricMissing,nextStep,droppedPoints:dropped},problem};
}
// After one failed repair, keep only the structure and the coach's questions.
export function questionsOnly(outline){return{...outline,sections:outline.sections.map(section=>({heading:section.heading,points:[],gap:section.gap})).filter(section=>section.gap||section.heading),mode:'questions-only'};}

export function outlineArtifact(outline,{notesDigest}){
  const mode=outline.mode||'outline';
  const content=outline.sections.map((section,index)=>[(index+1)+'. **'+section.heading+'**',...section.points.map(point=>'   - '+point),...(section.gap?['   - ⚑ '+section.gap]:[])].join('\n')).join('\n')+(outline.rubricMissing.length?'\n\n**Rubric items your notes don\'t cover yet**\n'+outline.rubricMissing.map(item=>'- '+item).join('\n'):'');
  const gaps=outline.sections.filter(section=>section.gap);
  return{action:'outline',summary:mode==='questions-only'?'Questions to fill in your outline':'Outline from your notes',content,nextStep:outline.nextStep,
    questions:gaps.slice(0,5).map((section,index)=>({id:'gap-'+(index+1),question:section.gap,why:section.heading})),
    checks:outline.rubricMissing.map(item=>({label:item,status:'missing',detail:'Your notes don\'t cover this yet.'})),
    quiz:[],flashcards:[],slides:[],sources:[],
    coach:{version:1,step:'outline',promptVersion:OUTLINE_PROMPT_VERSION,mode,sections:outline.sections,rubricMissing:outline.rubricMissing,nextStep:outline.nextStep,droppedPoints:outline.droppedPoints||0,notesDigest}};
}

// Step 4 Ready to submit ----------------------------------------------------------------------
export const READINESS_LLM_CHARS=60000;
function readinessRequest({model,project,course,brief,content}){
  const {body}=splitReferences(String(content||''));
  const input={course:{title:course?.title||''},assignment:{type:project.kind==='discussion'?'discussion post':'paper',title:project.title,prompt:project.prompt,rubric:project.rubric},...(brief?{assignmentBrief:{task:brief.task,wants:brief.wants}}:{}),draft:body.slice(0,READINESS_LLM_CHARS),...(body.length>READINESS_LLM_CHARS?{draftTruncated:true}:{})};
  return{model,max_tokens:SETTINGS.check.maxTokens,thinking:{type:'adaptive'},system:READINESS_SYSTEM,messages:[{role:'user',content:JSON.stringify(input)}],output_config:{effort:'low',format:{type:'json_schema',schema:READINESS_SCHEMA}}};
}
const squash=value=>String(value).replace(/[‘’]/g,"'").replace(/[“”]/g,'"').replace(/\s+/g,' ').trim().toLowerCase();
// The exact passage in the draft for a quote, or '' when the coach's quote isn't really there.
export function findQuote(quote,content){
  const wanted=squash(quote||'');if(words(wanted)<2||wanted.length>400)return'';
  const source=String(content||''),map=[];let flat='',space=false;
  for(let i=0;i<source.length;i++){let ch=source[i].replace(/[‘’]/,"'").replace(/[“”]/,'"');if(/\s/.test(ch)){if(space||!flat)continue;ch=' ';space=true;}else space=false;flat+=ch.toLowerCase();map.push(i);}
  const at=flat.indexOf(wanted);if(at<0)return'';
  return source.slice(map[at],map[at+wanted.length-1]+1);
}
// A tip is an instruction to the student. Anything that hands over wording for the paper is dropped.
function tip(value,content){
  const out=line(value,30,260);if(!out)return'';
  for(const m of out.matchAll(/["“]([^"”]{12,})["”]/g))if(words(m[1])>=6&&!findQuote(m[1],content))return'';
  if(/^(?:rewrite|replace|change|reword)\b[^.]*\b(?:to|with|as)\s*:?\s*["“]/i.test(out))return'';
  return out;
}
export function validateReadiness(raw,{content}={}){
  if(!object(raw)||!Array.isArray(raw.rubric)||!object(raw.thesis)||!Array.isArray(raw.issues))invalid('type');
  const rubric=unique(raw.rubric.slice(0,12).filter(object).map(item=>{const criterion=line(item.criterion,12,120),status=['met','partly','missing'].includes(item.status)?item.status:'';const quote=status==='missing'?'':findQuote(item.quote,content);return{criterion,status:status==='met'&&!quote?'partly':status,quote,tip:status==='met'?'':tip(item.tip,content)};}).filter(item=>item.criterion&&item.status)).slice(0,8);
  const thesisQuote=raw.thesis.present===true?findQuote(raw.thesis.quote,content):'';
  const issues=raw.issues.slice(0,8).filter(object).map(item=>({kind:['structure','argument','evidence','clarity'].includes(item.kind)?item.kind:'clarity',quote:findQuote(item.quote,content),tip:tip(item.tip,content)})).filter(item=>item.tip).slice(0,5);
  return{rubric,thesis:{present:Boolean(thesisQuote),quote:thesisQuote},issues};
}
const weight=criterion=>Number((criterion.match(/(\d{1,3})\s*%/)||[])[1]||0);
export function readinessArtifact({checks,review,version}){
  const fix=[],consider=[],passed=[];
  const missing=review.rubric.filter(item=>item.status==='missing').sort((a,b)=>weight(b.criterion)-weight(a.criterion));
  const partly=review.rubric.filter(item=>item.status==='partly').sort((a,b)=>weight(b.criterion)-weight(a.criterion));
  for(const item of missing)fix.push({id:'rubric-'+fix.length,kind:'rubric',severity:'fix',title:'Not found: '+item.criterion,detail:item.tip||'Your draft doesn’t cover this rubric item yet.'});
  for(const item of checks.items.filter(item=>item.severity==='fix'))fix.push(item);
  for(const item of partly)fix.push({id:'rubric-'+fix.length,kind:'rubric',severity:'fix',title:'Needs more: '+item.criterion,detail:item.tip||'Develop this part further.',...(item.quote?{quote:item.quote}:{})});
  if(!review.thesis.present)fix.push({id:'thesis',kind:'structure',severity:'fix',title:'State your main point',detail:'We couldn’t find a clear main point. Say it in your first paragraph.'});
  for(const item of review.issues)consider.push({id:'issue-'+consider.length,kind:item.kind,severity:'consider',title:item.tip,detail:'',...(item.quote?{quote:item.quote}:{})});
  for(const item of checks.items.filter(item=>item.severity==='consider'))consider.push(item);
  for(const item of review.rubric.filter(item=>item.status==='met'))passed.push({id:'rubric-met-'+passed.length,kind:'rubric',severity:'ok',title:item.criterion,detail:'',quote:item.quote});
  if(review.thesis.present)passed.push({id:'thesis',kind:'structure',severity:'ok',title:'Main point stated',detail:'',quote:review.thesis.quote});
  for(const item of checks.items.filter(item=>item.severity==='ok'))passed.push(item);
  const summary=fix.length?fix.length+' to fix before you submit':'Looks ready to submit';
  const content=['**'+summary+'**',...fix.map(item=>'- '+item.title+(item.detail?': '+item.detail:'')),...(consider.length?['','**Worth a look**',...consider.map(item=>'- '+item.title+(item.detail?': '+item.detail:''))]:[])].join('\n');
  return{action:'check',summary,content,nextStep:fix.length?fix[0].title:'Follow your school’s submission steps.',
    questions:[],checks:[...fix,...consider].slice(0,12).map(item=>({label:item.title,status:item.severity==='fix'?'missing':'review',detail:item.detail})),
    quiz:[],flashcards:[],slides:[],sources:[],
    coach:{version:1,step:'check',promptVersion:READINESS_PROMPT_VERSION,checksVersion:READINESS_CHECK_VERSION,versionId:version.id,contentHash:version.contentHash,fix:fix.slice(0,12),consider:consider.slice(0,8),passed:passed.slice(0,12),stats:checks.stats}};
}

// Get unstuck --------------------------------------------------------------------------------
export const UNSTUCK_LIMITS=Object.freeze({problem:4000,answer:4000,image:160000,hints:3});
const IMAGE_TYPES=['image/jpeg','image/png','image/webp'];
function badInput(message){const error=Error(message);error.status=400;error.code='invalid_request';throw error;}
/** Validates body.unstuck for a hint or answer_check run. */
export function unstuckInput(action,raw){
  if(!object(raw))badInput('Add the problem you are working on.');
  const keys=action==='hint'?['problem','image','graded','mode']:['problem','graded','answer'];
  if(Object.keys(raw).some(key=>!keys.includes(key)))badInput('The request contains unsupported fields.');
  const problem=typeof raw.problem==='string'?raw.problem.replaceAll('\r\n','\n').trim():'';
  if(problem.length>UNSTUCK_LIMITS.problem)badInput('Shorten the problem to 4,000 characters.');
  if(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(problem))badInput('The problem contains characters that can’t be read. Paste it as plain text.');
  if(typeof raw.graded!=='boolean')badInput('Say whether this problem is graded or practice.');
  let image=null;
  if(raw.image!=null){
    if(!object(raw.image)||!IMAGE_TYPES.includes(raw.image.mediaType)||typeof raw.image.data!=='string'||!/^[A-Za-z0-9+/]+={0,2}$/.test(raw.image.data)||raw.image.data.length>UNSTUCK_LIMITS.image)badInput('Use a JPEG or PNG photo under about 120 KB.');
    image={mediaType:raw.image.mediaType,data:raw.image.data};
  }
  if(!problem&&!image)badInput('Paste the problem or add a photo of it.');
  if(action==='hint'){const mode=raw.mode;if(!['hint','example','solution'].includes(mode))badInput('Choose a hint, an example or a solution.');if(image&&mode!=='hint')badInput('Start with a hint for a photo.');return{problem,image,graded:raw.graded,mode};}
  const answer=typeof raw.answer==='string'?raw.answer.replaceAll('\r\n','\n').trim():'';
  if(!answer)badInput('Add your answer and work first.');if(answer.length>UNSTUCK_LIMITS.answer)badInput('Shorten your answer to 4,000 characters.');
  if(image)badInput('Paste the problem text to check an answer.');
  return{problem,graded:raw.graded,answer};
}
export const problemKey=text=>squash(text).replace(/[^a-z0-9+\-*/^=().,%]/g,'');
export function unstuckRequest({model,project,mode,level,input}){
  const text={mode,level,graded:input.graded,assignment:{title:project.title,prompt:project.prompt.slice(0,6000)},problem:input.problem,...(input.answer?{studentAnswerAndWork:input.answer}:{})};
  const content=[...(input.image?[{type:'image',source:{type:'base64',media_type:input.image.mediaType,data:input.image.data}}]:[]),{type:'text',text:JSON.stringify(text)}];
  return{model,max_tokens:SETTINGS.hint.maxTokens,thinking:{type:'adaptive'},system:UNSTUCK_SYSTEM,messages:[{role:'user',content}],output_config:{effort:'low',format:{type:'json_schema',schema:UNSTUCK_SCHEMA}}};
}
// True when text gives away the answer: the whole answer appears as its own token (case and spacing ignored).
export function revealsAnswer(text,finalAnswer){
  const whole=squash(finalAnswer).replace(/\s+/g,'').replace(/\.$/,'');if(/^[a-z]=.+/.test(whole)&&squash(text).replace(/\s+/g,'').includes(whole))return true;
  const answer=squash(finalAnswer).replace(/^[a-z]\s*=\s*/,'').replace(/\.$/,'');if(answer.length<2&&!/^\d{2,}$/.test(answer))return false;
  const hay=squash(text).replace(/,(?=\d{3})/g,'');const needle=answer.replace(/,(?=\d{3})/g,'').replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  return new RegExp('(?:^|[^a-z0-9.])'+needle+'(?![a-z0-9]|\\.\\d)').test(hay);
}
const SAFE_HINTS=['Re-read the problem. What exactly is it asking you to find, and which idea from this unit fits?','Write down what you know and what you need. Which formula or rule connects them?','Do just the next step from where you are, then check it before going on.'];
/** Validates a model result for a hint run. Graded hints that reveal the answer are replaced with a safe hint. */
export function validateUnstuck(raw,{mode,level,input}){
  if(!object(raw))invalid('type');
  const problemText=(typeof raw.problemText==='string'?raw.problemText.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g,'').trim().slice(0,1500):'')||input.problem.slice(0,1500);
  if(!problemText)invalid('missing_activity');
  const finalAnswer=typeof raw.finalAnswer==='string'?raw.finalAnswer.trim().slice(0,200):'';
  const steps=list(raw.steps,10).map(value=>line(value,45,400)).filter(Boolean).slice(0,10);
  const answer=line(raw.answer,40,300);
  if(mode==='hint'){
    let hint=line(raw.hint,70,600),replaced=false;if(!hint)invalid('missing_activity');
    if(input.graded&&revealsAnswer(hint,finalAnswer)){hint=SAFE_HINTS[Math.min(level,3)-1];replaced=true;}
    return{problemText,mode,level,hint,replaced};
  }
  if(mode==='example'){
    const exampleProblem=line(raw.exampleProblem,120,900);if(!exampleProblem||steps.length<2)invalid('missing_activity');
    // The example must be a different problem: not the student's text and not the same numbers.
    if(problemKey(exampleProblem)===problemKey(problemText)||(numbers(problemText).length&&numbers(exampleProblem).join()===numbers(problemText).join()))invalid('example_not_different');
    if(input.graded&&finalAnswer&&steps.concat(answer).some(step=>revealsAnswer(step,finalAnswer)))invalid('example_reveals_answer');
    return{problemText,mode,exampleProblem,steps:steps.slice(0,8),answer};
  }
  if(steps.length<1||!answer)invalid('missing_activity');
  return{problemText,mode:'solution',steps,answer};
}
export function validateAnswerCheck(raw,{input}){
  if(!object(raw))invalid('type');
  const verdict=['correct','partly','incorrect','unclear'].includes(raw.verdict)?raw.verdict:'';if(!verdict)invalid('missing_activity');
  const finalAnswer=typeof raw.finalAnswer==='string'?raw.finalAnswer.trim().slice(0,200):'';
  let where=verdict==='correct'?'':line(raw.where,50,400),nextStep=line(raw.nextStep,40,300),withheld=false;
  if(input.graded&&verdict!=='correct'&&!revealsAnswer(input.answer,finalAnswer)){
    if(revealsAnswer(where,finalAnswer)){where='Your work goes off track before the final answer. Recheck each step from the start.';withheld=true;}
    if(revealsAnswer(nextStep,finalAnswer)){nextStep='Find the first step where your result changes, and redo it.';withheld=true;}
  }
  const problemText=(typeof raw.problemText==='string'?raw.problemText.trim().slice(0,1500):'')||input.problem.slice(0,1500);
  return{problemText,mode:'check',verdict,where,nextStep,withheld};
}
export function unstuckArtifact(result,{graded,problemHash}){
  const lines=result.mode==='hint'?['**Hint '+result.level+' of 3**',result.hint]:result.mode==='check'?['**'+({correct:'Correct',partly:'Partly right',incorrect:'Not yet',unclear:'Can’t tell yet'}[result.verdict])+'**',...(result.where?[result.where]:[]),...(result.nextStep?['Next: '+result.nextStep]:[])]:[...(result.exampleProblem?['**Similar example:** '+result.exampleProblem]:['**Worked solution**']),...result.steps.map((step,index)=>(index+1)+'. '+step),'**Answer:** '+result.answer];
  return{action:result.mode==='check'?'answer_check':'hint',summary:lines[0].replace(/\*\*/g,''),content:lines.join('\n'),nextStep:result.mode==='check'?result.nextStep:'',questions:[],checks:[],quiz:[],flashcards:[],slides:[],sources:[],
    coach:{version:1,step:'unstuck',promptVersion:UNSTUCK_PROMPT_VERSION,graded,problemHash,...result}};
}
