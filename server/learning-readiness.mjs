/** Step 4 Ready to submit (plan §9.1): deterministic checks on the student's latest saved version.
 * Length, citations against the reference list, readability. Pure functions; no AI, storage or network.
 * There is no AI-writing estimate here (decision D3: ship the readiness check without one). */
import { buildLearningReview } from './learning-review.mjs';
import { analyzeWritingRevision } from './learning-writing-quality.mjs';
import { resolveAssignmentFormat } from './assignment-format.mjs';

export const READINESS_CHECK_VERSION='readiness-checks-v1-2026-12-02';
const REFS=/^\s*(?:#{1,6}\s*)?(?:(?:\*\*|__)\s*)?(references|works cited|bibliography|reference list)\s*:?\s*(?:\*\*|__)?\s*$/im;
const fold=value=>String(value).normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const show=value=>String(value).replace(/\B(?=(\d{3})+(?!\d))/g,',');

export function splitReferences(text){const marker=REFS.exec(text);return marker?{body:text.slice(0,marker.index),references:text.slice(marker.index+marker[0].length),heading:marker[1]}:{body:text,references:'',heading:null};}

// APA-style author-date citations in the body: (Smith, 2020), (Lee & Park, 2019; Jones et al., 2018, p. 4) and Smith (2020).
export function inTextCitations(body){
  const out=[],seen=new Set();
  const add=(author,year,label,quote)=>{const surname=fold(author.replace(/\s+(?:et al\.?|and|&).*$/i,'').trim().split(/\s+/).at(-1)||'');if(!surname||surname.length<2)return;const key=surname+'|'+year;if(seen.has(key))return;seen.add(key);out.push({surname,year,label,quote});};
  for(const match of body.matchAll(/\(([^()]{2,240})\)/g)){
    for(const part of match[1].split(';')){const m=part.trim().match(/^(?:see\s+|e\.g\.,?\s+)?([\p{Lu}][\p{L}'’\-]+(?:\s+(?:et al\.?|(?:and|&)\s+[\p{Lu}][\p{L}'’\-]+|[\p{Lu}][\p{L}'’\-]+))*)\s*,\s*((?:19|20)\d{2}[a-z]?|n\.d\.)\b/u);if(m)add(m[1],m[2],'('+m[1]+', '+m[2]+')',part.trim());}
  }
  for(const m of body.matchAll(/([\p{Lu}][\p{L}'’\-]+(?:\s+(?:et al\.?|(?:and|&)\s+[\p{Lu}][\p{L}'’\-]+))?)\s+\(((?:19|20)\d{2}[a-z]?|n\.d\.)(?:,\s*p{1,2}\.\s*[\d\-–]+)?\)/gu))add(m[1],m[2],m[1]+' ('+m[2]+')',m[0]);
  return out;
}
// One entry per non-empty line (or paragraph) of the reference list: first author's surname and year.
export function referenceEntries(references){
  return references.split(/\n+/).map(line=>line.trim()).filter(line=>line.length>=8).map(line=>{const surname=fold((line.match(/^[\s\d.\-•*]*([\p{L}'’\-]+(?:\s+[\p{L}'’\-]+)?)\s*,/u)||[])[1]||'').split(/\s+/).at(-1)||'';const year=(line.match(/\(((?:19|20)\d{2}[a-z]?|n\.d\.)\)/)||line.match(/\b((?:19|20)\d{2}[a-z]?)\b/)||[])[1]||'';return{surname,year,line:line.slice(0,160),display:((line.match(/^[\s\d.\-•*]*([\p{L}'’\-]+)/u)||[])[1]||'')+(year?' ('+year+')':'')};}).filter(entry=>entry.surname);
}
function requiredSources(text){const m=String(text).match(/\b(?:at least|minimum of|no fewer than)\s+(\d{1,2}|two|three|four|five|six)\s+(?:[a-z\-]+\s+){0,2}(?:sources|references|articles|citations)\b/i);if(!m)return 0;const words={two:2,three:3,four:4,five:5,six:6};return Number(words[m[1].toLowerCase()]||m[1]);}

export function sentenceStats(body){
  const sentences=(body.replace(/\s+/g,' ').replace(/\b(et al|e\.g|i\.e|pp?|vs|Dr|Mr|Ms|Mrs)\./gi,'$1').match(/[^.!?]+[.!?]+(?=\s|$)|[^.!?]+$/g)||[]).map(s=>s.trim()).filter(s=>s.split(/\s+/).length>=3);
  const lengths=sentences.map(s=>s.split(/\s+/).length),total=lengths.reduce((a,b)=>a+b,0);
  const long=sentences.filter((s,i)=>lengths[i]>40);
  const passive=sentences.filter(s=>/\b(?:is|are|was|were|be|been|being)\s+(?:\w+ly\s+)?\w+(?:ed|en)\b/i.test(s)).length;
  const paragraphs=body.split(/\n\s*\n/).filter(p=>p.trim().split(/\s+/).length>=8).length;
  return{sentences:sentences.length,averageWords:sentences.length?Math.round(total/sentences.length):0,longSentences:long.slice(0,3).map(s=>s.slice(0,240)),longCount:long.length,passiveShare:sentences.length?Math.round(passive/sentences.length*100):0,paragraphs};
}

/** Returns {items, stats}. Each item: {id, kind, severity:'fix'|'consider'|'ok', title, detail, quote?}. */
export function readinessChecks({content,project,course}){
  const text=String(content||'').replaceAll('\r\n','\n'),items=[];
  const review=buildLearningReview({artifact:{action:'draft',content:text},project});
  const {wordCountGoal}=analyzeWritingRevision({artifact:{action:'draft',content:text},review,project});
  const words=review.wordCount;
  if(wordCountGoal){
    const {minimum,maximum}=wordCountGoal,range=(maximum&&minimum?show(minimum)+'–'+show(maximum):minimum?'at least '+show(minimum):'up to '+show(maximum))+' words';
    if(minimum&&words<minimum)items.push({id:'length',kind:'length',severity:'fix',title:'Add about '+show(minimum-words)+' words',detail:'Your paper has '+show(words)+' words. The assignment asks for '+range+' (references not counted).'});
    else if(maximum&&words>maximum)items.push({id:'length',kind:'length',severity:'fix',title:'Cut about '+show(words-maximum)+' words',detail:'Your paper has '+show(words)+' words. The assignment asks for '+range+' (references not counted).'});
    else items.push({id:'length',kind:'length',severity:'ok',title:'Length fits ('+show(words)+' words)',detail:'The assignment asks for '+range+'.'});
  }
  const format=resolveAssignmentFormat({project:{prompt:project?.prompt||'',rubric:project?.rubric||''},course:{syllabus:course?.syllabus||''}});
  const {body,references,heading}=splitReferences(text),cites=inTextCitations(body),entries=referenceEntries(references),needed=requiredSources([project?.prompt,project?.rubric].join('\n'));
  const listName=format.style==='mla'?'Works Cited':'References';
  if(cites.length&&!heading)items.push({id:'refs-missing',kind:'citations',severity:'fix',title:'Add a '+listName+' list',detail:'You cite '+cites.length+' source'+(cites.length===1?'':'s')+' in the text but there is no '+listName+' heading at the end.'});
  if(heading){
    const missing=cites.filter(cite=>!entries.some(entry=>entry.surname===cite.surname&&(cite.year==='n.d.'||entry.year.slice(0,4)===cite.year.slice(0,4))));
    for(const cite of missing.slice(0,3))items.push({id:'cite-'+cite.surname+'-'+cite.year,kind:'citations',severity:'fix',title:'No reference for '+cite.label,detail:'Add it to your '+listName+' list, or check the author and year match.',quote:cite.quote});
    const uncited=entries.filter(entry=>!cites.some(cite=>cite.surname===entry.surname));
    if(cites.length&&uncited.length)items.push({id:'refs-uncited',kind:'citations',severity:'consider',title:uncited.length+' reference'+(uncited.length===1?' is':'s are')+' never cited',detail:'Cite '+(uncited.length===1?'it':'each one')+' in your text, or remove '+(uncited.length===1?'it':'them')+': '+uncited.slice(0,3).map(entry=>entry.display).join('; ')+'.'});
    if(cites.length&&!missing.length&&!uncited.length)items.push({id:'citations',kind:'citations',severity:'ok',title:'Citations match your '+listName,detail:cites.length+' cited source'+(cites.length===1?'':'s')+' found in the list.'});
  }
  if(needed){const count=heading?entries.length:new Set(cites.map(c=>c.surname)).size;if(count<needed)items.push({id:'source-count',kind:'citations',severity:'fix',title:'Use at least '+needed+' sources',detail:'The assignment asks for '+needed+'. Your paper lists '+count+'.'});}
  const stats=sentenceStats(body);
  if(stats.longCount)items.push({id:'long-sentences',kind:'readability',severity:'consider',title:stats.longCount+' very long sentence'+(stats.longCount===1?'':'s'),detail:'Sentences over 40 words are hard to follow. Consider splitting '+(stats.longCount===1?'it':'them')+'.',quote:stats.longSentences[0]});
  if(stats.sentences>=8&&stats.paragraphs<=1&&words>=250)items.push({id:'paragraphs',kind:'structure',severity:'consider',title:'Break your paper into paragraphs',detail:'It reads as one block. Start a new paragraph for each main point.'});
  return{items,stats:{words,...stats,format:format.style}};
}
