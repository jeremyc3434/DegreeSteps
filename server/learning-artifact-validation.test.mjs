import test from 'node:test';
import assert from 'node:assert/strict';
import {validateLearningArtifact,LEARNING_RESPONSE_LIMITS} from './learning-artifact-validation.mjs';
const question=()=>({id:'q1',question:'Which evidence supports the recommendation?',why:'Explain the reasoning.'});
const check=()=>({label:'Evidence',status:'pass',detail:'The supplied passage supports this claim.'});
const quiz=()=>({question:'Which quantity includes variable costs?',choices:['First option','Second option'],answerIndex:1,explanation:'Compare the two quantities.'});
const card=()=>({front:'Contribution margin',back:'Selling price minus variable cost per unit.'});
const slide=()=>({title:'Recommendation',bullets:['Support the recommendation.'],speakerNotes:'Explain the evidence and limitation.'});
const base=()=>({summary:'A useful result.',content:'A complete working artifact.',nextStep:'Review the evidence.',questions:[question()],checks:[check()],quiz:[quiz()],flashcards:[card()],slides:[slide()]});
const errorFor=run=>{try{run();assert.fail('Expected a validation error.');}catch(error){assert.equal(error.status,502);assert.equal(error.code,'invalid_ai_response');assert.equal(error.message,'The AI returned a result that needs another attempt. Your saved work is intact.');return error;}};

test('model guidance limits are deeply frozen, serializable and are the validator’s actual limits',()=>{
  assert(Object.isFrozen(LEARNING_RESPONSE_LIMITS));assert(Object.isFrozen(LEARNING_RESPONSE_LIMITS['quiz.choices'].items));assert(Object.isFrozen(LEARNING_RESPONSE_LIMITS['checks.status'].values));
  assert.equal(JSON.parse(JSON.stringify(LEARNING_RESPONSE_LIMITS)).content.maxLength,48000);
  assert.throws(()=>{LEARNING_RESPONSE_LIMITS.content.maxLength=1;});
  const raw=base();raw.questions=Array.from({length:LEARNING_RESPONSE_LIMITS.questions.maxItems+1},(_,i)=>({...question(),id:'q'+i}));assert.equal(errorFor(()=>validateLearningArtifact(raw,'draft')).extra.validationLimit,LEARNING_RESPONSE_LIMITS.questions.maxItems);
});

test('validated artifacts keep only the allowed fields and preserve substantive text and quotations',()=>{
  const raw=base();raw.content='\r\nExact quotation: “A — B.”\r\nEquation: 4(2x+1)-3=5x+16.\r\nURL: https://www.openstax.org/details/books/statistics\r\n';raw.providerMetadata={secret:'private-token'};raw.action='untrusted';raw.questions[0].email='private@example.invalid';raw.quiz[0].confidence=0.99;
  const snapshot=JSON.stringify(raw),artifact=validateLearningArtifact(raw,'draft');
  assert.equal(artifact.content,'Exact quotation: “A — B.”\nEquation: 4(2x+1)-3=5x+16.\nURL: https://www.openstax.org/details/books/statistics');assert.equal(artifact.action,'draft');assert.equal(JSON.stringify(raw),snapshot);assert(!Object.hasOwn(artifact,'providerMetadata'));assert(!Object.hasOwn(artifact.questions[0],'email'));assert(!Object.hasOwn(artifact.quiz[0],'confidence'));
});

test('every existing string bound accepts its exact limit and rejects oversize work without truncation',()=>{
  const fields=[['summary',1200,(r,v)=>r.summary=v,r=>r.summary],['content',48000,(r,v)=>r.content=v,r=>r.content],['nextStep',700,(r,v)=>r.nextStep=v,r=>r.nextStep],['questions.id',30,(r,v)=>r.questions[0].id=v,r=>r.questions[0].id],['questions.question',600,(r,v)=>r.questions[0].question=v,r=>r.questions[0].question],['questions.why',400,(r,v)=>r.questions[0].why=v,r=>r.questions[0].why],['checks.label',160,(r,v)=>r.checks[0].label=v,r=>r.checks[0].label],['checks.detail',1000,(r,v)=>r.checks[0].detail=v,r=>r.checks[0].detail],['quiz.question',1500,(r,v)=>r.quiz[0].question=v,r=>r.quiz[0].question],['quiz.choices',1000,(r,v)=>r.quiz[0].choices[0]=v,r=>r.quiz[0].choices[0]],['quiz.explanation',2000,(r,v)=>r.quiz[0].explanation=v,r=>r.quiz[0].explanation],['flashcards.front',1000,(r,v)=>r.flashcards[0].front=v,r=>r.flashcards[0].front],['flashcards.back',2000,(r,v)=>r.flashcards[0].back=v,r=>r.flashcards[0].back],['slides.title',200,(r,v)=>r.slides[0].title=v,r=>r.slides[0].title],['slides.bullets',700,(r,v)=>r.slides[0].bullets[0]=v,r=>r.slides[0].bullets[0]],['slides.speakerNotes',3000,(r,v)=>r.slides[0].speakerNotes=v,r=>r.slides[0].speakerNotes]];
  for(const [field,limit,set,get]of fields){const exact=base();set(exact,'x'.repeat(limit));assert.equal(get(validateLearningArtifact(exact,'draft')).length,limit,field);const oversized=base();set(oversized,'x'.repeat(limit+1));const error=errorFor(()=>validateLearningArtifact(oversized,'draft'));assert.deepEqual(error.extra,{validationField:field,validationReason:'too_long',validationCount:limit+1,validationLimit:limit});assert.equal(get(oversized).length,limit+1,'The input is never shortened.');}
});

test('all existing array and nested activity limits remain enforced',()=>{
  const fields=[['questions',5,(r,n)=>r.questions=Array.from({length:n},(_,i)=>({...question(),id:'q'+i}))],['checks',12,(r,n)=>r.checks=Array.from({length:n},check)],['quiz',15,(r,n)=>r.quiz=Array.from({length:n},quiz)],['quiz.choices',6,(r,n)=>r.quiz[0].choices=Array.from({length:n},(_,i)=>'Choice '+i)],['flashcards',30,(r,n)=>r.flashcards=Array.from({length:n},card)],['slides',20,(r,n)=>r.slides=Array.from({length:n},slide)],['slides.bullets',10,(r,n)=>r.slides[0].bullets=Array.from({length:n},()=> 'A useful point.')]];
  for(const [field,limit,set]of fields){const exact=base();set(exact,limit);assert(validateLearningArtifact(exact,'draft'));const raw=base();set(raw,limit+1);assert.deepEqual(errorFor(()=>validateLearningArtifact(raw,'draft')).extra,{validationField:field,validationReason:'array_limit',validationCount:limit+1,validationLimit:limit});}
});

test('required text and nested types fail with fixed schema paths, never raw values',()=>{
  for(const value of[null,[],false,1,'{"private":"payload"}'])assert.deepEqual(errorFor(()=>validateLearningArtifact(value,'draft')).extra,{validationField:'object',validationReason:'type'});
  for(const [field,set]of[['summary',(r,v)=>r.summary=v],['content',(r,v)=>r.content=v],['questions.question',(r,v)=>r.questions[0].question=v],['checks.detail',(r,v)=>r.checks[0].detail=v],['flashcards.back',(r,v)=>r.flashcards[0].back=v]]){const raw=base();set(raw,{privateName:'A private name',privateToken:'secret'});const e=errorFor(()=>validateLearningArtifact(raw,'draft'));assert.equal(e.extra.validationField,field);assert.equal(e.extra.validationReason,'type');assert(!JSON.stringify(e).includes('privateName'));assert(!JSON.stringify(e).includes('A private name'));}
  const empty=base();empty.content=' \r\n ';assert.deepEqual(errorFor(()=>validateLearningArtifact(empty,'draft')).extra,{validationField:'content',validationReason:'too_short',validationCount:0,validationLimit:1});
  const control=base();control.summary='Private\u0000student';assert.deepEqual(errorFor(()=>validateLearningArtifact(control,'draft')).extra,{validationField:'summary',validationReason:'invalid_value'});
});

test('only known status capitalization is normalized, without changing meanings or accepting new values',()=>{
  for(const [input,expected]of[['Pass','pass'],['REVIEW','review'],['Missing','missing'],['pass','pass']]){const raw=base();raw.checks[0].status=input;assert.equal(validateLearningArtifact(raw,'draft').checks[0].status,expected);}
  for(const value of['Reviewed','private-answer-secret',false,null,{},'PASS ']){const raw=base();raw.checks[0].status=value;const e=errorFor(()=>validateLearningArtifact(raw,'draft'));assert.equal(e.extra.validationField,'checks.status');assert(['type','invalid_value'].includes(e.extra.validationReason));assert(!JSON.stringify(e).includes('private-answer-secret'));}
});

test('question IDs retain their stable alphabet and unique identity constraints',()=>{
  const valid=base();valid.questions=[{...question(),id:'Q_1-a'},{...question(),id:'q_1-a'}];assert.equal(validateLearningArtifact(valid,'draft').questions.length,2);
  const duplicate=base();duplicate.questions=[question(),question()];assert.equal(errorFor(()=>validateLearningArtifact(duplicate,'draft')).extra.validationReason,'duplicate_id');
  const invalid=base();invalid.questions[0].id='private.name@example.invalid';const error=errorFor(()=>validateLearningArtifact(invalid,'draft'));assert.equal(error.extra.validationField,'questions.id');assert.equal(error.extra.validationReason,'invalid_value');assert(!JSON.stringify(error).includes('private.name'));
});

test('quiz cardinality and answer indexes cannot select a missing answer',()=>{
  const one=base();one.quiz[0].choices=['Only one'];assert.deepEqual(errorFor(()=>validateLearningArtifact(one,'quiz')).extra,{validationField:'quiz.choices',validationReason:'too_short',validationCount:1,validationLimit:2});
  for(const answer of[-1,2,0.5,NaN,Infinity,'1']){const raw=base();raw.quiz[0].answerIndex=answer;assert.equal(errorFor(()=>validateLearningArtifact(raw,'quiz')).extra.validationField,'quiz.answerIndex');}
});

test('required activity outputs are present while existing optional defaults stay compatible',()=>{
  const raw=base();delete raw.quiz;raw.flashcards=null;raw.slides=false;raw.questions[0].why=null;raw.slides=undefined;
  const artifact=validateLearningArtifact(raw,'study');assert.deepEqual(artifact.quiz,[]);assert.deepEqual(artifact.flashcards,[]);assert.deepEqual(artifact.slides,[]);assert.equal(artifact.questions[0].why,'');
  for(const [action,field]of[['quiz','quiz'],['flashcards','flashcards'],['presentation','slides']]){const missing=base();missing[field]=[];assert.deepEqual(errorFor(()=>validateLearningArtifact(missing,action)).extra,{validationField:field,validationReason:'missing_activity',validationCount:0,validationLimit:1});}
  for(const field of['questions','checks']){const missing=base();delete missing[field];assert.equal(errorFor(()=>validateLearningArtifact(missing,'study')).extra.validationReason,'type');}
});

test('diagnostic numbers are bounded and provider metadata or arbitrary keys never escape in errors',()=>{
  const raw=base();raw.content='x'.repeat(1000001);raw['private-person@example.invalid']='raw uploaded assignment';raw.provider={apiKey:'private-key'};const error=errorFor(()=>validateLearningArtifact(raw,'draft'));
  assert.deepEqual(error.extra,{validationField:'content',validationReason:'too_long',validationCount:1000000,validationLimit:48000});assert.deepEqual(Object.keys(error.extra).sort(),['validationCount','validationField','validationLimit','validationReason']);assert.doesNotMatch(JSON.stringify({message:error.message,...error.extra}),/private|uploaded assignment|apiKey/);
});
