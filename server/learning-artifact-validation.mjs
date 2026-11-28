/** Validate provider artifacts without reflecting private content into errors.
 * Limits reject oversized work; they never shorten papers or uploaded material. */
const MESSAGE='The AI returned a result that needs another attempt. Your saved work is intact.';
const FIELDS=new Set(['object','json','summary','content','nextStep','questions','questions.id','questions.question','questions.why','checks','checks.label','checks.status','checks.detail','quiz','quiz.question','quiz.choices','quiz.answerIndex','quiz.explanation','flashcards','flashcards.front','flashcards.back','slides','slides.title','slides.bullets','slides.speakerNotes']);
const REASONS=new Set(['type','too_short','too_long','array_limit','invalid_value','duplicate_id','missing_activity']);
const freeze=value=>{for(const item of Object.values(value))if(item&&typeof item==='object')freeze(item);return Object.freeze(value);};
const string=(maxLength,minLength=0)=>({type:'string',minLength,maxLength});
export const LEARNING_RESPONSE_LIMITS=freeze({
  summary:string(1200,1),content:string(48000,1),nextStep:string(700,1),
  questions:{type:'array',maxItems:5},'questions.id':{...string(30,1),pattern:'^[a-zA-Z0-9_-]+$',uniqueWithin:'questions'},'questions.question':string(600,1),'questions.why':string(400),
  checks:{type:'array',maxItems:12},'checks.label':string(160,1),'checks.status':{type:'string',values:['pass','review','missing'],knownValuesCaseInsensitive:true},'checks.detail':string(1000),
  quiz:{type:'array',maxItems:15,requiredForAction:'quiz',requiredActivityMinItems:1},'quiz.question':string(1500,1),'quiz.choices':{type:'array',minItems:2,maxItems:6,items:string(1000,1)},'quiz.answerIndex':{type:'integer',minimum:0,exclusiveMaximumFrom:'quiz.choices.length'},'quiz.explanation':string(2000,1),
  flashcards:{type:'array',maxItems:30,requiredForAction:'flashcards',requiredActivityMinItems:1},'flashcards.front':string(1000,1),'flashcards.back':string(2000,1),
  slides:{type:'array',maxItems:20,requiredForAction:'presentation',requiredActivityMinItems:1},'slides.title':string(200,1),'slides.bullets':{type:'array',maxItems:10,items:string(700,1)},'slides.speakerNotes':string(3000)
});
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const bounded=value=>Number.isFinite(value)&&value>=0?Math.min(1000000,Math.floor(value)):undefined;
function invalid(field,reason,count,limit){
  const error=Error(MESSAGE);error.status=502;error.code='invalid_ai_response';
  error.extra={validationField:FIELDS.has(field)?field:'object',validationReason:REASONS.has(reason)?reason:'invalid_value'};
  const n=bounded(count),max=bounded(limit);if(n!==undefined)error.extra.validationCount=n;if(max!==undefined)error.extra.validationLimit=max;throw error;
}
function take(value,field){
  const rule=LEARNING_RESPONSE_LIMITS[field].items||LEARNING_RESPONSE_LIMITS[field],min=rule.minLength,max=rule.maxLength;
  if(typeof value!=='string')invalid(field,'type');
  const result=value.replaceAll('\r\n','\n').trim();
  if(result.length<min)invalid(field,'too_short',result.length,min);
  if(result.length>max)invalid(field,'too_long',result.length,max);
  if(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(result))invalid(field,'invalid_value');
  return result;
}
function array(value,field){
  const max=LEARNING_RESPONSE_LIMITS[field].maxItems;
  if(!Array.isArray(value))invalid(field,'type');if(value.length>max)invalid(field,'array_limit',value.length,max);return value;
}
function record(value,field){if(!object(value))invalid(field,'type');return value;}

export function validateLearningArtifact(raw,action){
  record(raw,'object');
  const artifact={
    action,
    summary:take(raw.summary,'summary'),
    content:take(raw.content,'content'),
    nextStep:take(raw.nextStep,'nextStep'),
    questions:array(raw.questions,'questions').map(value=>{
      const q=record(value,'questions');return{id:take(q.id,'questions.id'),question:take(q.question,'questions.question'),why:take(q.why??'','questions.why')};
    }),
    checks:array(raw.checks,'checks').map(value=>{
      const q=record(value,'checks');
      // Some valid provider responses capitalize a known enum. Only those
      // existing meanings are canonicalized; unknown values remain errors.
      const status=typeof q.status==='string'?q.status.toLowerCase():null;
      if(!LEARNING_RESPONSE_LIMITS['checks.status'].values.includes(status))invalid('checks.status',typeof q.status==='string'?'invalid_value':'type');
      return{label:take(q.label,'checks.label'),status,detail:take(q.detail,'checks.detail')};
    }),
    quiz:array(raw.quiz||[],'quiz').map(value=>{
      const q=record(value,'quiz'),choices=array(q.choices,'quiz.choices').map(choice=>take(choice,'quiz.choices'));
      if(choices.length<LEARNING_RESPONSE_LIMITS['quiz.choices'].minItems)invalid('quiz.choices','too_short',choices.length,LEARNING_RESPONSE_LIMITS['quiz.choices'].minItems);
      if(!Number.isInteger(q.answerIndex)||q.answerIndex<0||q.answerIndex>=choices.length)invalid('quiz.answerIndex',typeof q.answerIndex==='number'?'invalid_value':'type');
      return{question:take(q.question,'quiz.question'),choices,answerIndex:q.answerIndex,explanation:take(q.explanation,'quiz.explanation')};
    }),
    flashcards:array(raw.flashcards||[],'flashcards').map(value=>{
      const q=record(value,'flashcards');return{front:take(q.front,'flashcards.front'),back:take(q.back,'flashcards.back')};
    }),
    slides:array(raw.slides||[],'slides').map(value=>{
      const q=record(value,'slides');return{title:take(q.title,'slides.title'),bullets:array(q.bullets,'slides.bullets').map(bullet=>take(bullet,'slides.bullets')),speakerNotes:take(q.speakerNotes??'','slides.speakerNotes')};
    })
  };
  const ids=new Set(),idPattern=new RegExp(LEARNING_RESPONSE_LIMITS['questions.id'].pattern);for(const q of artifact.questions){if(!idPattern.test(q.id))invalid('questions.id','invalid_value',q.id.length,LEARNING_RESPONSE_LIMITS['questions.id'].maxLength);if(ids.has(q.id))invalid('questions.id','duplicate_id',artifact.questions.length,LEARNING_RESPONSE_LIMITS.questions.maxItems);ids.add(q.id);}
  for(const field of['quiz','flashcards','slides'])if(action===LEARNING_RESPONSE_LIMITS[field].requiredForAction&&!artifact[field].length)invalid(field,'missing_activity',0,LEARNING_RESPONSE_LIMITS[field].requiredActivityMinItems);
  return artifact;
}
