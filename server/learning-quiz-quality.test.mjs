import test from 'node:test';
import assert from 'node:assert/strict';
import {findLearningQuizAmbiguities} from './learning-quiz-quality.mjs';
import {getLearningExpression} from './learning-calculations.mjs';
const inspect=(question,choices,answerIndex=0)=>findLearningQuizAmbiguities({artifact:{quiz:[{question,choices,answerIndex,explanation:'An explanation.'}]}});

test('the actual simplify failure identifies both equivalent correct choices, including a valid worked identity',()=>{
  for(const question of['Simplify 5(3x−2)+4.','What is the simplified form of 5(3x − 2) + 4?']){
    const issues=inspect(question,['15x−6','15x−10+4=15x−6','15x−14','5x−6'],1);assert.equal(issues.length,1);assert.deepEqual(issues[0].choiceIndices,[0,1]);assert.equal(issues[0].quizIndex,0);assert.equal(issues[0].reason,'equivalent-correct-choices');assert.match(issues[0].message,/before automatic grading/);
  }
  const actual=inspect('What is 5(3x - 2) + 4 after distributing and combining constants?',['15x + 2','15x - 6','15x - 10 + 4 = 15x - 6','15x + 14'],2);assert.deepEqual(actual[0].choiceIndices,[1,2]);
});
test('distinct correct values and duplicate wrong distractors are not declared ambiguous',()=>{
  assert.deepEqual(inspect('Simplify 5(3x-2)+4.',['15x-6','15x-5','15x-14','5x-6']),[]);
  assert.deepEqual(inspect('Simplify 5(3x-2)+4.',['15x-6','15x-5','15x-5']),[]);
  assert.deepEqual(inspect('Evaluate 2+2.',['4','5','6']),[]);
});
test('exact rational evaluation and unique-variable solution choices use the same bounded arithmetic',()=>{
  assert.deepEqual(inspect('Evaluate 1/2 + 1/4.',['3/4','0.75','1/2'])[0].choiceIndices,[0,1]);
  assert.deepEqual(inspect('Solve 2x+1=11.',['x = 5','5','x = 6'])[0].choiceIndices,[0,1]);
  assert.deepEqual(inspect('Solve 3x=2.',['x = 2/3','x=4/6','x=1'])[0].choiceIndices,[0,1]);
  assert.deepEqual(inspect('Evaluate 2+2.',['4','2+2=4','5'])[0].choiceIndices,[0,1]);
});
test('verified identity chains must be true and end in an acceptable final form',()=>{
  assert.deepEqual(inspect('Simplify 5(3x-2)+4.',['15x-6','15x-5=15x-6','15x-10+4']),[]);
  assert.deepEqual(inspect('Evaluate 2+2.',['4','5=4','2+2']),[]);
  assert.deepEqual(inspect('Solve 2x=10.',['x=5','2x=10','x=6']),[]);
  for(const [question,choices]of[['Simplify x+x.',['2x','2/1x']],['Simplify x.',['x','1x']],['Simplify 1/2.',['1/2','1/2/1']],['Simplify 0x+3.',['3','0x+3']]])assert.deepEqual(inspect(question,choices),[],question);
});
test('explicit form requirements prevent a mathematical-equivalence claim from overriding the question',()=>{
  for(const question of['Give the factored form of 2x+2.','Simplify x/2 as a decimal.','Evaluate 1/2. Answer as a decimal.','Simplify 2(x+1) in expanded form.','Evaluate 1/3 rounded to two decimal places.','Simplify x+1 without parentheses.','Evaluate 1/2 as a single fraction.'])assert.deepEqual(inspect(question,['1/2','0.5','2(x+1)','2x+2']),[],question);
});
test('unsupported variables, nonlinear functions, mixed tasks and narrative choices are not certified',()=>{
  for(const question of['Simplify y+y.','Simplify x*x.','Simplify sin(x).','Simplify 2^x.','Simplify |x|.','Solve x/x=1.','Simplify x+1 and explain GDP.','Which expression is the best next step?','Select all equivalent choices for x+1.'])assert.deepEqual(inspect(question,['2x','2*x','x+x']),[],question);
  assert.deepEqual(inspect('Evaluate 2+2.',['4','The result is 4 dollars per year.','Five']),[]);
});
test('case, math wrappers and Unicode signs do not hide a proven duplicate',()=>{
  const issues=inspect('SIMPLIFY 5(3X−2)+4.',['A. 15X−6','$15x-6$','15x−14']);assert.deepEqual(issues[0].choiceIndices,[0,1]);
  assert.deepEqual(inspect('Evaluate -2+1.',['−1','\\(-1\\)','1'])[0].choiceIndices,[0,1]);
});
test('malformed and oversized data stays bounded, preserves quiz content and leaks no private text in notes',()=>{
  for(const input of[null,[],{},'bad',{artifact:{quiz:null}}])assert.deepEqual(findLearningQuizAmbiguities(input),[]);
  const quiz={question:'Simplify 5(3x-2)+4.',choices:['15x-6','15x-10+4=15x-6'],answerIndex:0},artifact={quiz:Array.from({length:30},()=>({...quiz}))},before=JSON.stringify(artifact);assert.equal(findLearningQuizAmbiguities({artifact}).length,15);assert.equal(JSON.stringify(artifact),before);
  assert.deepEqual(inspect('Simplify '+'('.repeat(1000)+'x'+')'.repeat(1000),['x','1x']),[]);
  const flagged=inspect('Simplify x+x.',['2x','2*x','private uploaded content'])[0];assert(!JSON.stringify(flagged).includes('private uploaded content'));
  assert.deepEqual(inspect('Evaluate 2+2.',['4','4'],-1),[]);
});
test('expression fingerprints prove linear equality without executing or broadly interpreting notation',()=>{
  assert.deepEqual(getLearningExpression('15x-10+4'),{version:'exact-linear-expression-v1',coefficient:'15',constant:'-6',canonical:'15x - 6',form:'other-linear',simpleForm:false,isConstant:false});
  assert.equal(getLearningExpression('15x-6').form,'expanded-linear');assert.equal(getLearningExpression('3(5x-2)').form,'other-linear');assert.equal(getLearningExpression('3/4').constant,'3/4');
  for(const value of['x*x','sin(x)','x/x','y+x','2^x','globalThis.secret','9'.repeat(1000)])assert.equal(getLearningExpression(value),null,value);
});
