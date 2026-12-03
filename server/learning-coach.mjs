/** Assignment stepper coach actions (plan §5.3, §9). Pure request builders and validators:
 * no storage, billing or network here. Every result is a short brief or questions; the coach
 * never writes submittable prose. Results also carry the legacy artifact fields so earlier
 * workspace views and history can still display them. */
import { UNDERSTAND_PROMPT_VERSION, UNDERSTAND_SYSTEM, UNDERSTAND_SCHEMA } from './prompts/understand-v1.mjs';

const MESSAGE='The coach returned a result that needs another attempt. Your saved work is intact.';
export const COACH_ACTIONS=Object.freeze(['understand']);
const KINDS=Object.freeze({understand:['writing','discussion','study']});
const SETTINGS=Object.freeze({understand:{maxTokens:6000,reserveMicroUsd:400000,promptVersion:UNDERSTAND_PROMPT_VERSION}});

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

export function coachRequest(action,{model,project,course}){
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
