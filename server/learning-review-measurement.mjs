/** Narrow server-measured review evidence, never a general semantic grade. */
import {buildLearningReview} from './learning-review.mjs';
import {analyzeWritingRevision} from './learning-writing-quality.mjs';

export const REVIEW_MEASUREMENT_VERSION='writing-review-length-v1';
const NUM='(?:\\d{1,3}(?:,\\d{3})+|\\d{1,6})';
const numeric=value=>Number(String(value).replaceAll(',',''));
const shown=value=>String(value).replace(/\B(?=(\d{3})+(?!\d))/g,',');
const bounded=value=>typeof value==='string'?value.slice(0,50000):'';
const unquoted=value=>bounded(value).replace(/```[^\n]*\n[\s\S]*?```/g,' ').replace(/`[^`\n]*`/g,' ').replace(/“[^”\n]*”|"[^"\n]*"/g,' ').replace(/\*\*|__/g,'');

export function measureWritingReview({draft,project={}}={}){
  if(draft?.action!=='draft'||typeof draft.content!=='string'||!draft.content.trim())return null;
  const review=buildLearningReview({artifact:{action:'draft',content:draft.content},project});
  if(!Number.isSafeInteger(review.wordCount))return null;
  const {wordCountGoal}=analyzeWritingRevision({artifact:draft,review,project});
  return{version:REVIEW_MEASUREMENT_VERSION,scope:'saved-draft-main-body-excluding-references',bodyWordCount:review.wordCount,...(review.expectedWordCount?{declaredWordCount:review.expectedWordCount}:{}),...(wordCountGoal?{wordCountGoal}:{}),...(Number.isSafeInteger(draft.createdAt)?{draftCreatedAt:draft.createdAt}:{}),completeVerification:false};
}

function isRequirementOrDenial(text,index,end){
  const before=text.slice(Math.max(0,index-100),index),after=text.slice(end??index).split(/[.!?\n]/,1)[0];
  const sentenceBefore=text.slice(0,index).split(/[.!?\n]/).at(-1)||'';
  return /^\s*(?:[-*]\s*)?(?:if|when|assuming|suppose)\b/i.test(sentenceBefore)||/\b(?:abstract|introduction|conclusion|references?|bibliography|section(?:\s+\d+)?|paragraph(?:\s+\d+)?)\s*$/i.test(before)||/\b(?:previous|earlier|prior|old|original|first|initial)\s*(?:version\s+(?:of\s+the\s+)?)?$/i.test(before)||/\b(?:do not|don't|never|avoid|no need to|rather than|instead of)(?:\s+(?:immediately|necessarily|automatically|simply|just))?\s*$/i.test(before)||/\b(?:required|requested|assigned|target|expected)\s*$/i.test(before)||/^\s*(?:(?:is|was|would be)|(?:which|that)\s+(?:is|was))\s+(?:incorrect|wrong|mistaken|rejected)\b/i.test(after)||/\b(?:according to|from) (?:the )?(?:old|previous|prior|earlier|incorrect) (?:estimate|count|tally)\b.{0,35}\b(?:wrong|incorrect|mistaken)\b/i.test(after)||/\b(?:earlier|old|prior|previous|incorrect|rejected)\s+(?:(?:review|reviewer|estimate|count|advice|claim)\s*){1,3}(?:said|says|claimed|suggested|recommended|was|is|of|that)?\s*$/i.test(before);
}

function hasOtherCountScope(text,end){return /^\s*(?:,?\s*including\s+(?:(?:its|the|a)\s+)?(?:bibliography|reference list|references)|with\s+(?:(?:its|the|a)\s+)?(?:bibliography|reference list|references)\s+included)\b/i.test(text.slice(end));}

export function findReviewMeasurementConflicts({artifact={},measurement}={}){
  const actual=measurement?.bodyWordCount;if(!Number.isSafeInteger(actual)||actual<0)return[];
  const issues=[],seen=new Set(),minimum=measurement.wordCountGoal?.minimum;
  const fields=[['summary',artifact.summary],['content',artifact.content],['nextStep',artifact.nextStep],...(Array.isArray(artifact.checks)?artifact.checks.slice(0,12).map(check=>['checks',String(check?.label||'')+' '+String(check?.detail||'')]):[])];
  const add=(kind,location,min,max)=>{const key=[kind,location,min,max].join('|');if(seen.has(key)||issues.length>=6)return;seen.add(key);issues.push({kind,location,claimedMin:min,claimedMax:max,measuredWords:actual,message:kind==='incorrect-body-count'?'The review’s stated body count conflicts with the saved draft’s server-measured '+shown(actual)+' words.':'The proposed reduction would take the measured body below the assignment’s '+shown(minimum)+'-word lower boundary.'});};
  const subject='(?:main\\s+body|body|paper|draft|essay|word[- ]count|(?:rough\\s+)?(?:word\\s+)?tally)';
  const modifiers='(?:\\s+(?:word|count|length|is|has|contains|runs|totals|appears|seems|looks|sits|comes|near|at|of|to|be|about|roughly|approximately|around|closer|between|currently|approximately)){0,8}';
  const actualCount=new RegExp('\\b'+subject+modifiers+'[\\s:=]*('+NUM+')(?:\\s*(?:[-–—]|to|and)\\s*('+NUM+'))?\\s*(?:[-–—]\\s*)?words?\\b','gi');
  const reverseCount=new RegExp('\\b((?:(?:about|roughly|approximately|around)\\s+)?)('+NUM+')(?:\\s*(?:[-–—]|to)\\s*('+NUM+'))?\\s+words?\\s+in\\s+(?:the\\s+)?(?:main\\s+)?(?:body|draft|paper|essay)\\b','gi');
  const reduction=new RegExp('\\b(?:cut|trim|remove|delete|reduce|shorten)(?:\\s+(?:by|about|around|approximately|roughly|at|least|between)){0,3}\\s+('+NUM+')(?:\\s*(?:[-–—]|to|and)\\s*('+NUM+'))?\\s+words?\\b','gi');
  for(const[location,value]of fields){
    const text=unquoted(value);if(!text)continue;
    for(const match of text.matchAll(actualCount)){
      if(isRequirementOrDenial(text,match.index,match.index+match[0].length)||hasOtherCountScope(text,match.index+match[0].length))continue;
      const min=numeric(match[1]),max=numeric(match[2]||match[1]);if(min>max)continue;
      const approximate=/\b(?:about|roughly|approximately|around|near|tally|appears|seems|looks)\b/i.test(match[0]);
      if(match[2]?actual<min||actual>max:Math.abs(actual-min)>(approximate?Math.max(10,Math.ceil(actual*.05)):0))add('incorrect-body-count',location,min,max);
    }
    for(const match of text.matchAll(reverseCount)){
      if(isRequirementOrDenial(text,match.index,match.index+match[0].length)||hasOtherCountScope(text,match.index+match[0].length))continue;
      const min=numeric(match[2]),max=numeric(match[3]||match[2]);if(min>max)continue;
      if(match[3]?actual<min||actual>max:Math.abs(actual-min)>(match[1]?Math.max(10,Math.ceil(actual*.05)):0))add('incorrect-body-count',location,min,max);
    }
    if(!Number.isSafeInteger(minimum)||minimum<=0)continue;
    for(const match of text.matchAll(reduction)){
      const after=text.slice(match.index+match[0].length),before=text.slice(0,match.index).split(/[.!?\n]/).at(-1)||'',sentence=before+match[0]+after.split(/[.!?\n]/,1)[0];
      // A reported action in another document is not an instruction to shorten
      // this paper. Abstain unless the clause is plainly directive-like.
      if(!/^(?:\s*[-*]\s*)?\s*(?:please\s*)?$/i.test(before)&&!/[,:;]\s*(?:please\s*)?$/i.test(before)&&!/\b(?:you\s+(?:should|must|can|could|need to)|word[- ]count|body length|editing)\s*$/i.test(before))continue;
      if(isRequirementOrDenial(text,match.index,match.index+match[0].length)||/^\s+(?:from|in|of)\s+(?:the\s+)?(?:bibliography|references?|title page|quotation)\b/i.test(after)||/\b(?:add|replace|replacement|reallocate|redistribute|retain(?:ing)?\s+(?:the\s+)?(?:current\s+|same\s+)?(?:total|length)|net[- ]zero)\b/i.test(sentence))continue;
      const min=numeric(match[1]),max=numeric(match[2]||match[1]);if(min>max)continue;
      if(actual-min<minimum)add('unsafe-length-reduction',location,min,max);
    }
  }
  return issues;
}

export function createLengthOnlyReview(measurement){
  if(!Number.isSafeInteger(measurement?.bodyWordCount))return null;
  const count=shown(measurement.bodyWordCount),goal=measurement.wordCountGoal,within=goal?.currentWithinBounds===true;
  const boundary=goal?goal.maximum===null?'The assignment requires at least '+shown(goal.minimum)+' body words.':goal.minimum===goal.maximum?'The assignment requires exactly '+shown(goal.minimum)+' body words.':goal.bounds==='target-guidance'?'Its requested target guidance is '+shown(goal.minimum)+'–'+shown(goal.maximum)+' body words.':'Its required body range is '+shown(goal.minimum)+'–'+shown(goal.maximum)+' words.':'';
  return{action:'review',summary:'Verified length only: the saved paper’s main body has '+count+' words.',content:'## Verified length only\n\nThe saved paper’s main body has **'+count+' words**, excluding its reference list. '+boundary+(within?' The measured body is within these length boundaries; no cut is needed to meet the word count.':goal?' Review the body against these measured length boundaries.':'')+'\n\nThe broader AI review could not be completed reliably. This result verifies length only; it does not verify the argument, source support, references or the rest of the rubric. Your complete paper is still saved in Earlier drafts & results and can be downloaded from that saved version.',questions:[],checks:[{label:'Measured body word count',status:goal&&!within?'review':'pass',detail:'The saved draft’s main body contains '+count+' words; its reference list is excluded.'}],nextStep:'Open the saved paper in Earlier drafts & results. Keep this measured count when checking the remaining rubric and source details.',quiz:[],flashcards:[],slides:[]};
}
