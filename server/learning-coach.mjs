/** Assignment stepper coach actions (plan §5.3, §9). Pure request builders and validators:
 * no storage, billing or network here. Every result is a short brief or questions; the coach
 * never writes submittable prose. Results also carry the legacy artifact fields so earlier
 * workspace views and history can still display them. */
import { UNDERSTAND_PROMPT_VERSION, UNDERSTAND_SYSTEM, UNDERSTAND_SCHEMA } from './prompts/understand-v1.mjs';
import { OUTLINE_PROMPT_VERSION, OUTLINE_SYSTEM, OUTLINE_SCHEMA } from './prompts/outline-v1.mjs';
import { READINESS_PROMPT_VERSION, READINESS_SYSTEM, READINESS_SCHEMA } from './prompts/readiness-v1.mjs';
import { readinessChecks, splitReferences, READINESS_CHECK_VERSION } from './learning-readiness.mjs';

const MESSAGE='The coach returned a result that needs another attempt. Your saved work is intact.';
export const COACH_ACTIONS=Object.freeze(['understand','outline','check']);
const KINDS=Object.freeze({understand:['writing','discussion','study'],outline:['writing','discussion'],check:['writing','discussion']});
const SETTINGS=Object.freeze({understand:{maxTokens:6000,reserveMicroUsd:400000,promptVersion:UNDERSTAND_PROMPT_VERSION},outline:{maxTokens:8000,reserveMicroUsd:700000,promptVersion:OUTLINE_PROMPT_VERSION,notesMin:20},check:{maxTokens:8000,reserveMicroUsd:900000,promptVersion:READINESS_PROMPT_VERSION}});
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
