import test from 'node:test';
import assert from 'node:assert/strict';
import {analyzeWritingRevision} from './learning-writing-quality.mjs';
import {checkLearningSources} from './learning-sources.mjs';
import {buildLearningReview} from './learning-review.mjs';
const passage='Students compare original evidence before developing a careful argument about institutional decisions';
const sources=[{id:'S1',url:'https://www.openstax.org/example',excerpt:passage}];

test('the 11/12-word boundary uses actual source-check results rather than generic short matches',async()=>{
  assert.equal(passage.split(/\s+/).length,12);
  for(const length of[8,11,12]){
    const content=passage.split(/\s+/).slice(0,length).join(' '),sourceChecks=await checkLearningSources({content,sources});
    assert.equal(sourceChecks.overlaps[0].wordCount,length);
    const result=analyzeWritingRevision({artifact:{content},sourceChecks});assert.equal(result.required,length>=12);assert.equal(result.overlaps.length,length>=12?1:0);
  }
});
test('a citation does not make substantial unquoted wording a paraphrase',async()=>{
  const content=passage+' [S1]',sourceChecks=await checkLearningSources({content,sources}),result=analyzeWritingRevision({artifact:{content},sourceChecks});
  assert.equal(result.required,true);assert.equal(result.overlaps[0].quoted,false);assert.equal(result.overlaps[0].cited,true);assert.match(result.issues[0].message,/citation is present/);assert.match(result.issues[0].nextAction,/substantive paraphrase/);
});
test('properly quoted substantial matches do not trigger this automatic revision signal',async()=>{
  for(const content of['“'+passage+'” [S1]','"'+passage+'"','> '+passage+' [S1]']){
    const sourceChecks=await checkLearningSources({content,sources});assert.equal(sourceChecks.overlaps[0].quoted,true);
    assert.equal(analyzeWritingRevision({artifact:{content},sourceChecks}).required,false);
  }
});
test('only deterministic word-count review flags trigger targeted length revision',()=>{
  const artifact={action:'draft',content:'A brief recommendation identifies the problem but still needs developed reasoning and evidence.'},project={kind:'writing',prompt:'Write at least 1,000 words.'};
  const review=buildLearningReview({artifact,project}),result=analyzeWritingRevision({artifact,review});
  assert.equal(result.required,true);assert.equal(result.issues[0].kind,'word-count');assert.equal(result.issues[0].id,review.flags.find(f=>f.kind==='word-count').id);assert.equal(result.wordCount,review.wordCount);assert.equal(result.expectedWordCount.min,1000);assert.equal(result.expectedWordCount.max,null);assert.match(result.issues[0].nextAction,/Expand/);
  const other={...review,flags:[{kind:'human-judgment',message:'The paper is short.'},{kind:'citation-format',message:'Use APA.'},{kind:'research-evidence',message:'Needs more research.'}]};
  assert.equal(analyzeWritingRevision({artifact,review:other}).required,false);
  assert.equal(analyzeWritingRevision({artifact:{...artifact,checks:[{label:'Word count',status:'missing',detail:'The model says it is short.'}]}}).required,false);
});
test('valid artifact-attached check results are supported without inferring requirements from prose',()=>{
  const artifact={content:'This is a short draft.',review:{wordCount:5,expectedWordCount:{min:500,max:600,source:'rubric'},flags:[{id:'length-short',kind:'word-count',message:'The draft has five words.',nextAction:'Develop the argument to reach the rubric range.'}]}};
  const result=analyzeWritingRevision({artifact});assert.equal(result.required,true);assert.deepEqual(result.expectedWordCount,{min:500,max:600,source:'rubric'});assert.equal(result.issues[0].id,'length-short');
  assert.equal(analyzeWritingRevision({artifact:{content:'Write exactly 3,000 words.'}}).required,false);
});
test('overlap identities are preserved, duplicates removed and matched text is bounded',()=>{
  const row={id:'reported-overlap-1',sourceId:'s2',text:passage,wordCount:12,quoted:false,cited:true};
  const result=analyzeWritingRevision({sourceChecks:{overlaps:[row,{...row,text:' '+passage+' '},...Array.from({length:20},(_,index)=>({...row,id:'match-'+index,sourceId:'S'+(index+3),text:(passage+' ').repeat(150)}))]}});
  assert.equal(result.required,true);assert.equal(result.overlaps.length,8);assert.equal(result.overlaps[0].id,'reported-overlap-1');assert.equal(result.overlaps[0].sourceId,'S2');assert.equal(result.overlaps[0].text,passage);assert(result.overlaps.every(o=>o.text.length<=1000));assert(result.issues.length<=16);
});
test('malformed and unknown reports cannot manufacture a substantial unquoted-match signal',()=>{
  for(const value of[null,[],0,'invalid'])assert.equal(analyzeWritingRevision(value).required,false);
  for(const value of[null,[],0,'invalid'])assert.equal(analyzeWritingRevision({artifact:value,review:value,sourceChecks:value}).required,false);
  const invalid=[{sourceId:'S1',wordCount:'12',quoted:false,text:passage},{sourceId:'S1',wordCount:12,quoted:undefined,text:passage},{sourceId:'S1',wordCount:NaN,quoted:false,text:passage},{sourceId:'bad',wordCount:12,quoted:false,text:passage},{sourceId:'S1',wordCount:12,quoted:false,text:'Only eight ordinary words appear in this sentence.'},{sourceId:'S1',wordCount:12,quoted:false,text:{}},{sourceId:'S1',wordCount:Infinity,quoted:false,text:passage}];
  assert.equal(analyzeWritingRevision({sourceChecks:{overlaps:invalid}}).required,false);
  const counts=analyzeWritingRevision({review:{wordCount:NaN,expectedWordCount:{min:1000,max:500},flags:[]}});assert(!Object.hasOwn(counts,'wordCount'));assert(!Object.hasOwn(counts,'expectedWordCount'));
});
test('analysis is pure and does not promise originality or source support',()=>{
  const row=Object.freeze({sourceId:'S1',text:passage,wordCount:12,quoted:false,cited:true}),sourceChecks=Object.freeze({overlaps:Object.freeze([row])}),artifact=Object.freeze({content:passage,sourceChecks}),before=JSON.stringify(artifact);
  const result=analyzeWritingRevision({artifact});assert.equal(JSON.stringify(artifact),before);assert.equal(result.required,true);assert(!Object.hasOwn(result,'plagiarismFree'));assert(!Object.hasOwn(result,'claimSupportVerified'));assert(!Object.hasOwn(result,'originalityScore'));
});
