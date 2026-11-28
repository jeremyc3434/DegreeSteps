/** Bounded writing-revision signals from deterministic checks only.
 * This is neither a plagiarism detector nor a certificate of draft quality. */
const MAX_FLAGS=8,MAX_OVERLAP_ROWS=24,MAX_OVERLAPS=8,MAX_ISSUES=16;
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const text=(value,max)=>typeof value==='string'?value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g,'').trim().slice(0,max):'';
const identifier=(value,fallback)=>text(value,80)||fallback;
const count=value=>Number.isSafeInteger(value)&&value>=0&&value<=1000000?value:null;
const sourceId=value=>typeof value==='string'&&/^S[1-9]\d{0,3}$/i.test(value)?value.toUpperCase():null;
const words=value=>(value.match(/[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu)||[]).length;
function expectedCount(value){
  if(!object(value))return null;const min=count(value.min),max=value.max===null?null:count(value.max);
  if(min===null||value.max!==null&&max===null||max!==null&&max<min)return null;
  return{min,max,...(['prompt','rubric'].includes(value.source)?{source:value.source}:{})};
}

export function analyzeWritingRevision(input={}){
  const {artifact={},review,sourceChecks}=object(input)?input:{};
  const draft=object(artifact)?artifact:{},checks=object(sourceChecks)?sourceChecks:object(draft.sourceChecks)?draft.sourceChecks:{},checkedReview=object(review)?review:object(draft.review)?draft.review:{};
  const issues=[],overlaps=[],seenIssues=new Set(),seenOverlaps=new Set();
  const add=issue=>{const key=issue.kind+'|'+issue.id+'|'+issue.message;if(issues.length<MAX_ISSUES&&!seenIssues.has(key)){seenIssues.add(key);issues.push(issue);}};
  for(const flag of(Array.isArray(checkedReview.flags)?checkedReview.flags:[]).slice(0,MAX_FLAGS)){
    if(!object(flag)||flag.kind!=='word-count')continue;
    add({kind:'word-count',id:identifier(flag.id,'word-count'),message:text(flag.message,400)||'The draft does not meet the assignment’s reviewed word-count requirement.',nextAction:text(flag.nextAction,240)||'Revise the main body to the reviewed length by developing reasoning and evidence, rather than adding padding.'});
  }
  for(const row of(Array.isArray(checks.overlaps)?checks.overlaps:[]).slice(0,MAX_OVERLAP_ROWS)){
    if(!object(row)||row.quoted!==false||!Number.isSafeInteger(row.wordCount)||row.wordCount<12||row.wordCount>1000000)continue;
    const id=sourceId(row.sourceId),passage=text(row.text,1000);if(!id||words(passage)<12)continue;
    const key=id+'|'+passage.normalize('NFKC').replace(/\s+/g,' ').toLowerCase();if(seenOverlaps.has(key))continue;seenOverlaps.add(key);
    const overlapId=identifier(row.id,'source-overlap-'+id.toLowerCase()+'-'+(overlaps.length+1));
    overlaps.push({id:overlapId,sourceId:id,text:passage,wordCount:row.wordCount,quoted:false,...(typeof row.cited==='boolean'?{cited:row.cited}:{})});
    add({kind:'unquoted-source-overlap',id:overlapId,sourceId:id,message:'A passage matches '+row.wordCount+' compared words from '+id+' without quotation marks'+(row.cited===true?', even though a citation is present.':'.'),nextAction:'Use a properly attributed quotation where appropriate, or write a substantive paraphrase that preserves the source’s meaning and citation. Do not merely swap words.'});
    if(overlaps.length>=MAX_OVERLAPS)break;
  }
  const wordCount=count(checkedReview.wordCount),expectedWordCount=expectedCount(checkedReview.expectedWordCount);
  return{required:issues.length>0,...(wordCount!==null?{wordCount}:{}),...(expectedWordCount?{expectedWordCount}:{}),issues,overlaps};
}
