/** Detect only proven duplicate correct math choices in bounded practice tasks.
 * Empty results do not certify a quiz, its wording, or its marked answer. */
import {getLearningCalculation,getLearningExpression} from './learning-calculations.mjs';
const MESSAGE='This practice question has more than one mathematically equivalent correct choice. It needs revision before automatic grading.';
const SPECIFIC_FORM=/\b(?:factor(?:ed|ise[ds]?|ize[ds]?|ing)?|expanded|standard form|slope[- ]intercept|decimal|round(?:ed|ing)?|nearest|significant|integer form|fraction(?:al)? form|single fraction|lowest terms|reduced form|scientific notation|ascending|descending|without|do not|only|exactly|select all|choose all|pick two|choose two|not equivalent|incorrect)\b/i;
function unwrap(value,max){
  if(typeof value!=='string'||!value.trim()||value.length>max)return null;
  let result=value.trim().replace(/[−]/g,'-').replace(/×/g,'*').replace(/÷/g,'/').replace(/X/g,'x').replace(/^\*\*([^*]+)\*\*$/,'$1').trim();
  if(result.startsWith('$')&&result.endsWith('$'))result=result.slice(1,-1).trim();
  if(result.startsWith('\\(')&&result.endsWith('\\)'))result=result.slice(2,-2).trim();
  return result;
}
function questionTask(value){
  const question=unwrap(value,1500);if(!question||SPECIFIC_FORM.test(question))return null;
  if(/^\s*(?:please\s+)?solve\b/i.test(question)){
    const calculation=getLearningCalculation({project:{prompt:question}});if(!calculation)return null;return{kind:'solve',target:getLearningExpression(calculation.solution)};
  }
  let kind,match;
  if((match=question.match(/^(?:please\s+)?simplify(?:\s+the expression)?\s*:?\s*(.+)$/i))||(match=question.match(/^(?:what is|which(?: of the following)? (?:is|gives)) the simplified (?:form|expression) of\s*:?\s*(.+)$/i))||(match=question.match(/^what is the correct simplification of\s*:?\s*(.+)$/i))||(match=question.match(/^what is the correct result of distributing in\s*:?\s*(.+)$/i))||(match=question.match(/^what is\s+(.+?)\s+after distributing(?:\s+and combining (?:constants|like terms))?\s*[?.]?$/i)))kind='simplify';
  else if((match=question.match(/^(?:please\s+)?(?:evaluate|calculate)(?:\s+the expression)?\s*:?\s*(.+)$/i))||(match=question.match(/^what is the value of\s*:?\s*(.+)$/i)))kind='evaluate';
  else return null;
  const expression=match[1].trim().replace(/[?.]$/,'').trim(),target=getLearningExpression(expression);if(!target||kind==='evaluate'&&!target.isConstant)return null;
  return{kind,target};
}
function fingerprint(value){return value.coefficient+'|'+value.constant;}
function choiceValue(value,kind){
  let choice=unwrap(value,1000);if(!choice)return null;choice=choice.replace(/^[A-Fa-f][.)]\s+/,'').replace(/[.]$/,'').trim();
  if(kind==='solve')choice=choice.replace(/^x\s*=\s*/i,'');
  // Treat this one explicit explanation as an identity claim, never as prose
  // to discard. Both complete math sides must parse and prove equivalent.
  const simplification=choice.match(/^(.+),\s*which simplifies to\s+(.+)$/i);
  if(simplification)choice=simplification[1]+'='+simplification[2];
  const parts=choice.split('=');if(!parts.length||parts.length>4||parts.some(part=>!part.trim()))return null;
  const expressions=parts.map(part=>getLearningExpression(part.trim()));if(expressions.some(item=>!item))return null;
  if(expressions.some(item=>fingerprint(item)!==fingerprint(expressions[0])))return null;
  const final=expressions.at(-1);
  // A chain ending in the requested simplified result remains a correct choice.
  // Do not infer that an unsimplified/factored expression meets that form.
  if(kind==='simplify'&&!final.simpleForm||kind!=='simplify'&&(final.form!=='constant'||!final.isConstant))return null;
  return final;
}

export function findLearningQuizAmbiguities(input={}){
  const artifact=input&&typeof input==='object'&&!Array.isArray(input)?input.artifact:null;
  if(!artifact||!Array.isArray(artifact.quiz))return[];const affected=[];
  for(let quizIndex=0;quizIndex<Math.min(15,artifact.quiz.length);quizIndex++){
    const quiz=artifact.quiz[quizIndex];if(!quiz||!Array.isArray(quiz.choices)||quiz.choices.length<2||quiz.choices.length>6||!Number.isInteger(quiz.answerIndex)||quiz.answerIndex<0||quiz.answerIndex>=quiz.choices.length)continue;
    const task=questionTask(quiz.question);if(!task?.target)continue;const target=fingerprint(task.target),choiceIndices=[];
    for(let index=0;index<quiz.choices.length;index++){const value=choiceValue(quiz.choices[index],task.kind);if(value&&fingerprint(value)===target)choiceIndices.push(index);}
    if(choiceIndices.length>1)affected.push({quizIndex,choiceIndices,reason:'equivalent-correct-choices',message:MESSAGE});
  }
  return affected;
}
