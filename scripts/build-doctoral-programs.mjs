/**
 * Doctoral programs (2026-12-01): verifies every sourced fact against its retained
 * capture and computes time and cost planning estimates with ranges.
 *
 * Usage: node scripts/build-doctoral-programs.mjs [--check]
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {fileURLToPath} from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
export const INPUT='content/doctorates/doctoral-programs.json',OUTPUT='dist/data/doctoral-programs.json';
export const STATES=Object.freeze(['published','no-separate-limit','does-not-affect-plan','student-choice','conflict','not-found','not-researched']);
export const SOURCE_TYPES=Object.freeze(['catalog','policy-page','school-guide','school-linked-partner','provider-page']);
export const FACT_KEYS=Object.freeze(['credits','transfer','session','concurrentCourses','residency','dissertation','minimumTime','typicalTime','maximumTime','continuationFees','tuition','fees','selfPaced']);
const UNITS=['semester','quarter','competency-unit'];
const list=v=>Array.isArray(v)?v:[],hash=v=>crypto.createHash('sha256').update(v).digest('hex');
export const normalizeQuote=text=>String(text||'').normalize('NFKC').replace(/[\u2018\u2019]/g,"'").replace(/[\u201c\u201d]/g,'"').replace(/[\u2013\u2014]/g,'-').replace(/\s+/g,' ').trim().toLowerCase();
const date=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&!Number.isNaN(Date.parse(v));

/** A planning estimate for one pace. Flat-term programs pay per started term; per-credit programs pay for the credits left. */
export function estimate(program,months,sessions=null){
  const f=program.facts,t=f.tuition,termMonths=f.session?.months;
  if(!Number.isFinite(months)||months<=0)throw new TypeError('A pace needs a positive number of months.');
  if(f.maximumTime?.state==='published'&&months>f.maximumTime.months)throw new TypeError(`${program.id}: a pace cannot exceed the published maximum time.`);
  if(sessions!==null&&(!Number.isInteger(sessions)||sessions<1))throw new TypeError(`${program.id}: a pace's billing-session count must be a whole number.`);
  const terms=sessions!==null?sessions:Number.isFinite(termMonths)&&termMonths>0?Math.ceil(months/termMonths):null;
  const fees=list(f.fees?.items);let tuition=0;
  if(t.model==='flat-term'){if(!terms)throw new TypeError(`${program.id}: flat-term tuition needs a published session length or billing-session count.`);tuition=terms*t.amount;}
  else if(t.model==='per-credit'){const transfer=f.transfer?.state==='published'&&f.transfer.applyToEstimate===true&&Number.isFinite(f.transfer.value)?f.transfer.value:0;tuition=(f.credits.value-transfer)*t.amount;}
  else throw new TypeError(`${program.id}: unsupported tuition model ${t.model}.`);
  const perTerm=fees.filter(x=>x.per==='term').reduce((n,x)=>n+x.amount,0),once=fees.filter(x=>x.per==='once').reduce((n,x)=>n+x.amount,0);
  const cents=n=>Math.round(n*100)/100,termFees=terms?terms*perTerm:0,total=cents(tuition+termFees+once),out={months,terms,tuition,fees:cents(termFees+once),total};
  // A published program tuition cap only applies when the student is eligible, so it is reported beside the uncapped estimate.
  if(Number.isFinite(t.cap)&&tuition>t.cap)out.capped={tuition:t.cap,total:cents(t.cap+termFees+once)};
  return out;
}

/** A school-reported graduate outcome (for example a median time and median tuition-and-fees total) found by its months. */
function graduateOf(program,months){return list(program.facts.graduateOutcome?.items).find(i=>i.months===months&&Number.isFinite(i.total))||null;}

function verify(data){
  const errors=[],captures=new Map(),sources=new Map();
  for(const s of list(data.sources)){
    if(!s.id||sources.has(s.id))errors.push(`Duplicate or missing source id ${s.id}`);sources.set(s.id,s);
    if(!SOURCE_TYPES.includes(s.sourceType))errors.push(`${s.id}: sourceType must be one of ${SOURCE_TYPES.join(', ')}`);
    for(const key of ['url','title','edition','capture','sha256'])if(!s[key])errors.push(`${s.id}: missing ${key}`);
    for(const key of ['accessedOn','recheckBy'])if(!date(s[key]))errors.push(`${s.id}: ${key} must be YYYY-MM-DD`);
    try{const u=new URL(s.url);if(u.protocol!=='https:')errors.push(`${s.id}: source URLs must be https`);}catch{errors.push(`${s.id}: invalid URL`);}
    const file=path.join(root,s.capture||'');if(!s.capture||!fs.existsSync(file)){errors.push(`${s.id}: capture ${s.capture} is missing`);continue;}
    const body=fs.readFileSync(file,'utf8');if(hash(body)!==s.sha256)errors.push(`${s.id}: capture hash does not match`);
    const sidecar=file.replace(/\.txt$/,'.json');if(!fs.existsSync(sidecar)||JSON.parse(fs.readFileSync(sidecar,'utf8')).sha256!==s.sha256)errors.push(`${s.id}: capture sidecar is missing or has another hash`);
    captures.set(s.id,normalizeQuote(body));
  }
  const checkEvidence=(where,evidence,required)=>{if(required&&!list(evidence).length)errors.push(`${where}: a ${'published'} fact needs a quote`);for(const e of list(evidence)){const s=sources.get(e.sourceId);if(!s){errors.push(`${where}: unknown source ${e.sourceId}`);continue;}if(!e.quote||!captures.get(e.sourceId)?.includes(normalizeQuote(e.quote)))errors.push(`${where}: quote not found in ${e.sourceId}: ${e.quote}`);}};
  const ids=new Set();
  for(const p of list(data.programs)){
    if(!p.id||ids.has(p.id))errors.push(`Duplicate program ${p.id}`);ids.add(p.id);
    for(const key of ['school','title','degree','field','programUrl','summary'])if(!p[key])errors.push(`${p.id}: missing ${key}`);
    if(!Number.isInteger(p.unitId))errors.push(`${p.id}: unitId must be the IPEDS UNITID`);
    for(const key of FACT_KEYS){const fact=p.facts?.[key];if(!fact){errors.push(`${p.id}: fact ${key} is missing (use state not-researched)`);continue;}if(!STATES.includes(fact.state))errors.push(`${p.id}.${key}: unknown state ${fact.state}`);if(!fact.label&&key!=='fees')errors.push(`${p.id}.${key}: missing label`);
      const sourced=['published','conflict','no-separate-limit','does-not-affect-plan'].includes(fact.state);checkEvidence(`${p.id}.${key}`,fact.evidence,sourced&&key!=='fees');
      if(fact.state==='conflict'&&list(fact.evidence).length<2)errors.push(`${p.id}.${key}: a conflict keeps both quotes`);
      if(/unverified/i.test(fact.label||'')&&fact.state==='published')errors.push(`${p.id}.${key}: a published fact cannot be labelled unverified`);}
    for(const [key,fact] of Object.entries(p.facts||{}))if(!FACT_KEYS.includes(key))checkEvidence(`${p.id}.${key}`,fact.evidence,fact.state==='published');
    const f=p.facts||{};
    if(f.credits?.state==='published'&&(!Number.isFinite(f.credits.value)||!UNITS.includes(f.credits.unit)))errors.push(`${p.id}: credits need a value and a real unit (${UNITS.join(', ')})`);
    if(f.tuition?.cap!==undefined&&(!Number.isFinite(f.tuition.cap)||!list(f.tuition.capEvidence).length||!f.tuition.capNote))errors.push(`${p.id}: a tuition cap needs an amount, a note and quotes`);
    checkEvidence(`${p.id}.tuition.cap`,f.tuition?.capEvidence,false);
    if(f.tuition?.state==='published'&&(!Number.isFinite(f.tuition.amount)||!['flat-term','per-credit'].includes(f.tuition.model)||!f.tuition.year))errors.push(`${p.id}: tuition needs model, amount and year`);
    for(const item of list(f.fees?.items)){if(!item.label||!Number.isFinite(item.amount)||!['term','once'].includes(item.per))errors.push(`${p.id}: fee ${item.label} needs amount and per (term or once)`);checkEvidence(`${p.id}.fees.${item.label}`,item.evidence,true);}
    for(const item of list(f.graduateOutcome?.items)){if(!Number.isFinite(item.months)||!Number.isFinite(item.total)||!item.label)errors.push(`${p.id}: a graduate outcome needs months, total and a label`);checkEvidence(`${p.id}.graduateOutcome.${item.label}`,item.evidence,true);}
    if(f.transfer?.state==='published'&&(!Number.isFinite(f.transfer.value)||f.transfer.value<0||f.transfer.value>f.credits?.value))errors.push(`${p.id}: transfer must be a credit value within the program`);
    if(!list(p.paceScenarios).length)errors.push(`${p.id}: at least one pace scenario is needed`);
    for(const s of list(p.paceScenarios)){if(!['example-fast-pace','published-minimum','school-pace-fast','school-pace-slow','published-typical-low','published-typical-high','realistic-low','realistic-high','published-maximum'].includes(s.basis))errors.push(`${p.id}: unknown pace basis ${s.basis}`);
      if(s.basis==='published-typical-low'&&s.months!==f.typicalTime?.monthsLow||s.basis==='published-typical-high'&&s.months!==f.typicalTime?.monthsHigh||s.basis==='published-maximum'&&s.months!==f.maximumTime?.months||s.basis==='published-minimum'&&s.months!==f.minimumTime?.months||s.basis==='school-pace-fast'&&s.months!==f.schoolPace?.fastMonths||s.basis==='school-pace-slow'&&s.months!==f.schoolPace?.slowMonths)errors.push(`${p.id}: pace ${s.months} does not match its published ${s.basis}`);
      if(s.graduateTotal&&(f.graduateOutcome?.state!=='published'||!graduateOf(p,s.months)))errors.push(`${p.id}: a graduate-reported scenario at ${s.months} months needs a published graduateOutcome item with that month count and a total`);
      if(/^realistic-/.test(s.basis)&&!p.realisticDefault)errors.push(`${p.id}: realistic pace ${s.months} needs a realisticDefault`);
      if(!s.graduateTotal)try{estimate(p,s.months,s.sessions??null);}catch(e){errors.push(e.message);}}
    // Realistic default (2026-12-01): the headline estimate. It must cite who reported it and, when the school publishes a typical range, sit inside it.
    const r=p.realisticDefault;
    if(r){if(!Number.isFinite(r.monthsLow)||!Number.isFinite(r.monthsHigh)||r.monthsLow>r.monthsHigh||!['graduate-report','published-typical'].includes(r.basis)||!r.note)errors.push(`${p.id}: realisticDefault needs monthsLow<=monthsHigh, basis (graduate-report or published-typical) and a note`);
      if(f.typicalTime?.state==='published'&&(r.monthsLow<f.typicalTime.monthsLow||r.monthsHigh>f.typicalTime.monthsHigh))errors.push(`${p.id}: realisticDefault must sit inside the published typical range`);
      for(const [basis,months] of [['realistic-low',r.monthsLow],['realistic-high',r.monthsHigh]])if(!list(p.paceScenarios).some(s=>s.months===months&&(s.basis===basis||(r.basis==='published-typical'&&(s.basis===basis.replace('realistic','published-typical')||(r.monthsLow===r.monthsHigh&&/^published-typical-(low|high)$/.test(s.basis)))))))errors.push(`${p.id}: realisticDefault ${months} months needs a ${basis} pace scenario`);}
  }
  return errors;
}

export function buildDoctoralPrograms(data=JSON.parse(fs.readFileSync(path.join(root,INPUT),'utf8'))){
  const errors=verify(data);if(errors.length)throw new Error('Doctoral program evidence failed:\n'+errors.join('\n'));
  const usedSources=new Set();
  const programs=data.programs.map(p=>{
    const scenarios=p.paceScenarios.map(s=>{const{sessions,graduateTotal,tuitionOnly,...rest}=s;if(graduateTotal){const g=graduateOf(p,s.months);return{...rest,months:s.months,terms:null,tuition:null,fees:null,total:g.total,graduateReported:true};}const est=estimate(p,s.months,sessions??null);return tuitionOnly?{...rest,...est,fees:null,tuitionOnly:true}:{...rest,...est};});
    const realistic=scenarios.filter(s=>p.realisticDefault&&(s.months===p.realisticDefault.monthsLow||s.months===p.realisticDefault.monthsHigh)),typical=realistic.length?realistic:scenarios.filter(s=>/^published-typical/.test(s.basis)),longest=scenarios.find(s=>s.basis==='published-maximum');
    const termMonths=p.facts.session?.months,termWeeks=p.facts.session?.weeks,perTerm=list(p.facts.fees?.items).filter(x=>x.per==='term').reduce((n,x)=>n+x.amount,0);
    const extraTerm=p.facts.tuition.model==='flat-term'&&(termMonths||termWeeks)?{months:termMonths||null,weeks:termWeeks||null,cost:p.facts.tuition.amount+perTerm}:null;
    for(const fact of Object.values(p.facts))for(const e of [...list(fact.evidence),...list(fact.items).flatMap(i=>list(i.evidence))])usedSources.add(e.sourceId);
    for(const e of list(p.facts.tuition?.capEvidence))usedSources.add(e.sourceId);
    const credits=p.facts.credits,transfer=p.facts.transfer;
    return{...p,estimate:{basis:'Planning estimate from published tuition and fees. Not a quote, a financial-aid figure or a prediction of how fast you will finish.',scenarios,typicalRange:typical.length?{monthsLow:Math.min(...typical.map(s=>s.months)),monthsHigh:Math.max(...typical.map(s=>s.months)),totalLow:Math.min(...typical.map(s=>s.total)),totalHigh:Math.max(...typical.map(s=>s.total)),basis:realistic.length?p.realisticDefault.basis:'published-typical',note:realistic.length?p.realisticDefault.note:null}:null,fastest:scenarios.find(s=>s.basis==='example-fast-pace'||s.basis==='published-minimum'||s.basis==='school-pace-fast')||null,longest:longest||null,extraTerm,continuationRisk:extraTerm?`If the work runs long, each extra ${termMonths?termMonths+'-month term':termWeeks+'-week billing session'} adds about $${extraTerm.cost.toLocaleString('en-US')}.`:p.facts.continuationFees.label},transferShare:transfer?.state==='published'&&credits?.state==='published'?Math.round(transfer.value/credits.value*1000)/10:null};
  });
  const sources=data.sources.filter(s=>usedSources.has(s.id));
  return{schemaVersion:1,reviewedOn:data.reviewedOn,scope:data.scope,states:STATES,sources,programs};
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const built=buildDoctoralPrograms(),rendered=JSON.stringify(built,null,1)+'\n',file=path.join(root,OUTPUT),check=process.argv.includes('--check');
  if(check){if(!fs.existsSync(file)||fs.readFileSync(file,'utf8')!==rendered){console.error(`${OUTPUT} is stale; run node scripts/build-doctoral-programs.mjs`);process.exit(1);}}else fs.writeFileSync(file,rendered);
  console.log(`${check?'Checked':'Built'} ${built.programs.length} doctoral program${built.programs.length===1?'':'s'} from ${built.sources.length} sources.`);
}
