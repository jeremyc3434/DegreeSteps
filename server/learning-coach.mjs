/** Assignment stepper coach actions (plan §5.3, §9). Pure request builders and validators:
 * no storage, billing or network here. Every result is a short brief or questions; the coach
 * never writes submittable prose. Results also carry the legacy artifact fields so earlier
 * workspace views and history can still display them. */
import { UNDERSTAND_PROMPT_VERSION, UNDERSTAND_SYSTEM, UNDERSTAND_SCHEMA } from './prompts/understand-v1.mjs';
import { OUTLINE_PROMPT_VERSION, OUTLINE_SYSTEM, OUTLINE_SCHEMA } from './prompts/outline-v1.mjs';

const MESSAGE='The coach returned a result that needs another attempt. Your saved work is intact.';
export const COACH_ACTIONS=Object.freeze(['understand','outline']);
const KINDS=Object.freeze({understand:['writing','discussion','study'],outline:['writing','discussion']});
const SETTINGS=Object.freeze({understand:{maxTokens:6000,reserveMicroUsd:400000,promptVersion:UNDERSTAND_PROMPT_VERSION},outline:{maxTokens:8000,reserveMicroUsd:700000,promptVersion:OUTLINE_PROMPT_VERSION,notesMin:20}});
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

export function coachRequest(action,{model,project,course,brief=null,repair=null}){
  if(action==='outline')return outlineRequest({model,project,course,brief,repair});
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
