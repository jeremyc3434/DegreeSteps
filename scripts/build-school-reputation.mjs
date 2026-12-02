/* Builds dist/data/school-reputation.json: ownership (IPEDS control), official legal and regulatory records and
 * student discussion themes for each Rankings school. This file is informational only. The ranking engine never
 * reads it, so it cannot change a rating, rank or order. Run with --check in CI. */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const OUTPUT='dist/data/school-reputation.json';
const CONTROL=new Set(['public','private-nonprofit','private-for-profit']);
const LEGAL_FILE='content/rankings/reputation/legal-actions.json';
const STATUSES=new Set(['open','settled','resolved','closed']);
const KINDS=new Set(['accreditor','hcm','court','regulator','state','federal-aid']);
const ISO=/^\d{4}-\d{2}-\d{2}$/;
const HEX=/^[0-9a-f]{64}$/;
const httpsURL=value=>{try{const url=new URL(value);return url.protocol==='https:'&&!url.username&&!url.password;}catch{return false;}};
/** Validates the reviewed legal and regulatory record and returns it in the compact shape the pages use. */
export function legalRecord(rankings){
 const legal=readJSON(LEGAL_FILE,true);
 if(!legal)return null;
 const fail=message=>{throw new Error(`${LEGAL_FILE}: ${message}`);};
 if(legal.affectsRatings!==false)fail('affectsRatings must be false.');
 if(!ISO.test(legal.checkedOn))fail('checkedOn must be an ISO date.');
 const sourceIds=new Set(Object.keys(legal.sources||{}));
 const ids=new Set(rankings.schools.map(school=>school.id));
 const seen=new Set();
 const schools=new Map();
 for(const school of legal.schools||[]){
  // A college can leave Rankings after its record was checked; its record is kept in content but not published.
  if(!ids.has(school.id))continue;
  if(seen.has(school.id))fail(`${school.id} appears twice.`);seen.add(school.id);
  if(!Array.isArray(school.sourcesChecked)||!school.sourcesChecked.length||school.sourcesChecked.some(id=>!sourceIds.has(id)))fail(`${school.id} must list the sources checked.`);
  const entries=(school.entries||[]).map(entry=>{
   const where=`${school.id} ${entry.id||''}`;
   for(const key of ['id','date','agency','title','summary','status','statusDetail','url','sourceTitle','quote','accessed','sha256','recheckBy'])if(!entry[key])fail(`${where} is missing ${key}.`);
   if(!KINDS.has(entry.kind))fail(`${where} has an unknown kind.`);
   if(!STATUSES.has(entry.status))fail(`${where} has an unknown status.`);
   for(const key of ['date','accessed','recheckBy'])if(!ISO.test(entry[key]))fail(`${where} ${key} must be an ISO date.`);
   if(entry.recheckBy<=legal.checkedOn)fail(`${where} recheckBy must be after checkedOn.`);
   if(!httpsURL(entry.url)||(entry.statusUrl&&!httpsURL(entry.statusUrl))||(entry.relatedUrl&&!httpsURL(entry.relatedUrl)))fail(`${where} needs https source links.`);
   if(!HEX.test(entry.sha256)||(entry.statusSha256&&!HEX.test(entry.statusSha256)))fail(`${where} needs a sha256 hash.`);
   if(entry.quote.length>400)fail(`${where} quote is too long; keep quotes short.`);
   if(entry.noAdmission===true&&!entry.admission)fail(`${where} says no admission but has no admission note.`);
   if(entry.admissionQuote&&(!entry.admissionUrl||!httpsURL(entry.admissionUrl)||!entry.admissionSource||entry.admissionQuote.length>400))fail(`${where} admission quote needs a short quote, an https link and a source title.`);
   const out={id:entry.id,kind:entry.kind,date:entry.date,agency:entry.agency,title:entry.title,summary:entry.summary,status:entry.status,statusDetail:entry.statusDetail,amount:entry.amount||null,url:entry.url,sourceTitle:entry.sourceTitle,quote:entry.quote,accessed:entry.accessed,sha256:entry.sha256,recheckBy:entry.recheckBy,older:entry.older===true,noAdmission:entry.noAdmission===true};
   for(const key of ['statusUrl','statusSha256','relatedUrl','reasonDescription','context','resolvedOn','lastListed','admission','admissionQuote','admissionUrl','admissionSource'])if(entry[key])out[key]=entry[key];
   return out;
  }).sort((a,b)=>(a.status==='open'?0:1)-(b.status==='open'?0:1)||b.date.localeCompare(a.date)||a.id.localeCompare(b.id));
  const openCount=entries.filter(entry=>entry.status==='open').length;
  const state=entries.length?(openCount?'open':'records'):'none-found';
  if(school.state&&school.state!==state)fail(`${school.id} state should be ${state}.`);
  schools.set(school.id,{state,openCount,checkedOn:legal.checkedOn,sourcesChecked:school.sourcesChecked,entries});
 }
 const sources=Object.entries(legal.sources).map(([id,source])=>({id,title:source.title,publisher:source.publisher,url:source.url&&httpsURL(source.url)?source.url:null,accessed:source.accessed,note:source.note||null}));
 return{checkedOn:legal.checkedOn,window:legal.window,olderBefore:legal.olderBefore,sources,exclusions:legal.exclusions||[],schools};
}
const SENTIMENT_FILE='content/rankings/reputation/student-sentiment.json';
const TONES=new Set(['praise','concern','mixed']);
const FORUM_HOSTS=/^(?:www\.|old\.)?(?:reddit\.com|degreeforum\.net)$/;
const USERNAME=/(?:^|[\s(])\/?u\/[A-Za-z0-9_-]{3,}|@[A-Za-z0-9_]{3,}/;
const SCORE=/\b\d+(?:\.\d+)?\s*(?:\/\s*(?:5|10|100)|stars?|out of)\b/i;
/** Validates the reviewed student-discussion themes. Themes are context only: no scores, no usernames, 2+ linked threads each. */
export function sentimentRecord(rankings){
 const doc=readJSON(SENTIMENT_FILE,true);
 if(!doc)return null;
 const fail=message=>{throw new Error(`${SENTIMENT_FILE}: ${message}`);};
 if(doc.affectsRatings!==false)fail('affectsRatings must be false.');
 if(!ISO.test(doc.checkedOn))fail('checkedOn must be an ISO date.');
 if(!doc.caveat||!/self-selected/i.test(doc.caveat))fail('the caveat must say the sample is self-selected.');
 const ids=new Set(rankings.schools.map(school=>school.id)),seen=new Set(),schools=new Map();
 for(const school of doc.schools||[]){
  if(!ids.has(school.id))continue;
  if(seen.has(school.id))fail(`${school.id} appears twice.`);seen.add(school.id);
  if(!['themes','thin'].includes(school.state))fail(`${school.id} has an unknown state.`);
  if(school.checkedOn!==undefined&&!ISO.test(school.checkedOn))fail(`${school.id} checkedOn must be an ISO date.`);
  if(!Array.isArray(school.searched)||!school.searched.length)fail(`${school.id} must list where we looked.`);
  if(!Number.isInteger(school.threadsReviewed)||school.threadsReviewed<0)fail(`${school.id} needs a thread count.`);
  const themes=(school.themes||[]).map((theme,i)=>{
   const where=`${school.id} theme ${i+1}`;
   if(!theme.label||!theme.summary||!TONES.has(theme.tone))fail(`${where} needs a label, summary and tone.`);
   const threads=(theme.threads||[]);
   if(new Set(threads.map(thread=>thread.url)).size<2)fail(`${where} needs at least two different linked threads.`);
   for(const thread of threads){
    let host='';try{host=new URL(thread.url).hostname;}catch{}
    if(!httpsURL(thread.url)||!FORUM_HOSTS.test(host))fail(`${where} links must be https Reddit or DegreeForum threads.`);
    if(!thread.title||!thread.quote||thread.quote.length>220)fail(`${where} needs a thread title and a short quote.`);
    if(thread.date&&!ISO.test(thread.date))fail(`${where} thread date must be ISO.`);
   }
   for(const text of [theme.label,theme.summary,...threads.flatMap(thread=>[thread.title,thread.quote])]){if(USERNAME.test(text))fail(`${where} must not include usernames.`);if(SCORE.test(text))fail(`${where} must not include star or numeric scores.`);}
   return {label:theme.label,tone:theme.tone,summary:theme.summary,threads:threads.map(thread=>({url:thread.url,site:/reddit/.test(new URL(thread.url).hostname)?'Reddit':'DegreeForum',title:thread.title,date:thread.date||null,quote:thread.quote}))};
  });
  if(school.state==='themes'&&(themes.length<2||themes.length>5))fail(`${school.id} needs 2 to 5 themes.`);
  if(school.state==='thin'&&themes.length)fail(`${school.id} is thin but lists themes.`);
  const dates=themes.flatMap(theme=>theme.threads.map(thread=>thread.date)).filter(Boolean).sort();
  schools.set(school.id,{state:school.state,checkedOn:school.checkedOn||doc.checkedOn,threadsReviewed:school.threadsReviewed,dateRange:dates.length?{from:dates[0],to:dates[dates.length-1]}:null,searched:school.searched,themes});
 }
 return {checkedOn:doc.checkedOn,caveat:doc.caveat,method:doc.method||null,schools};
}
const readJSON=(file,optional=false)=>{const p=path.join(root,file);if(optional&&!fs.existsSync(p))return null;return JSON.parse(fs.readFileSync(p,'utf8'));};
export function buildSchoolReputation(){
 const rankings=readJSON('dist/data/college-rankings.json');
 const hd=(rankings.sources||[]).find(source=>source.id==='nces-hd2025');
 if(!hd)throw new Error('The IPEDS HD2025 directory source is missing from the ranking data.');
 const legal=legalRecord(rankings);
 const sentiment=sentimentRecord(rankings);
 const schools=rankings.schools.map(school=>{
  const value=CONTROL.has(school.control)?school.control:'unknown';
  const entry={id:school.id,unitid:school.unitid??null,name:school.name,aliases:school.aliases||[],control:{value,field:'CONTROL',dataYear:hd.academicYear||'2025',sourceIds:value==='unknown'?[]:['nces-hd2025']}};
  if(legal)entry.legal=legal.schools.get(school.id)||{state:'not-checked',openCount:0,checkedOn:null,sourcesChecked:[],entries:[]};
  if(sentiment)entry.sentiment=sentiment.schools.get(school.id)||{state:'not-checked',checkedOn:null,threadsReviewed:0,dateRange:null,searched:[],themes:[]};
  return entry;
 }).sort((a,b)=>a.name.localeCompare(b.name)||a.id.localeCompare(b.id));
 const counts={};for(const school of schools)counts[school.control.value]=(counts[school.control.value]||0)+1;
 const legalCounts={};if(legal)for(const school of schools)legalCounts[school.legal.state]=(legalCounts[school.legal.state]||0)+1;
 const doc={schemaVersion:1,asOf:rankings.asOf,purpose:'Informational school signals. Never used in ratings, rank numbers or ordering.',affectsRatings:false,sources:[{id:hd.id,url:hd.url,title:hd.title,kind:hd.kind,checkedOn:hd.checkedOn,academicYear:hd.academicYear,sha256:hd.sha256}],summary:{schools:schools.length,control:counts},schools};
 if(legal){doc.summary.legal=legalCounts;doc.legal={checkedOn:legal.checkedOn,window:legal.window,olderBefore:legal.olderBefore,sources:legal.sources,exclusions:legal.exclusions};}
 if(sentiment){const c={};for(const school of schools)c[school.sentiment.state]=(c[school.sentiment.state]||0)+1;doc.summary.sentiment=c;doc.sentiment={checkedOn:sentiment.checkedOn,caveat:sentiment.caveat,method:sentiment.method};}
 return doc;
}
function writeOrCheck(data,check){const rendered=JSON.stringify(data)+'\n',p=path.join(root,OUTPUT);if(check){if(!fs.existsSync(p)||fs.readFileSync(p,'utf8')!==rendered)throw new Error(`${OUTPUT} is stale; run node scripts/build-school-reputation.mjs`);}else fs.writeFileSync(p,rendered);}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){const data=buildSchoolReputation(),check=process.argv.includes('--check');writeOrCheck(data,check);console.log(`${check?'Checked':'Built'} reputation signals for ${data.summary.schools} colleges.`);}
