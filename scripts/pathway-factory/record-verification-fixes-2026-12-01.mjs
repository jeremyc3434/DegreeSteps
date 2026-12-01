#!/usr/bin/env node
/**
 * Verification fixes, 2026-12-01. Records, with exact quotes from captured official pages:
 *  - Excelsior: no separate ACE/NCCRS limit is published for these three bachelor's degrees (limits are listed only for
 *    nursing and technology programs), and the 10-year partner-guide time limit cannot change a plan of newly taken courses.
 *  - Liberty: no separate alternative-credit limit in the current catalog (online or resident); the limit is residency
 *    (25% of degree and major). The three generic catalog cautions become student tasks or a per-course evidence note.
 *  - Liberty residential Sophia guide: re-checked against the November 2026 guide; every row these plans use is unchanged.
 * Progress, evidence and acceptance stay separate: nothing here awards credit or says a school has accepted anything.
 * Idempotent: re-running rewrites the same values.
 */
import {join} from 'node:path';
import {readFile,writeFile} from 'node:fs/promises';
import {root,normalizeText,stringifyKit} from './lib.mjs';
import {stringifyProgram} from './migrate-liberty.mjs';
import {LIBERTY_POLICY_SOURCE} from '../school-student-tasks.mjs';

export const REVIEWED='2026-12-01';
const kits=join(root,'content/pathway-kits');
const list=value=>Array.isArray(value)?value:[];
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);

async function load(path){const text=await readFile(path,'utf8');return {text,value:JSON.parse(text)};}
/** Writes in whichever of the repo's kit layouts the file already uses. */
async function save(path,{text},value){
  const layouts=[v=>stringifyProgram(v),v=>stringifyKit(v,[]),v=>stringifyKit(v,['sources']),v=>stringifyKit(v,['equivalencies'])];
  const original=JSON.parse(text),layout=layouts.find(f=>{try{return f(original)+'\n'===text;}catch{return false;}});
  if(!layout)throw Error('Unknown kit layout: '+path);
  const next=layout(value)+'\n';if(next!==text){await writeFile(path,next);return true;}return false;
}
async function capture(path){return normalizeText(await readFile(join(root,path),'utf8'));}
function assertQuotes(body,quotes,label){for(const q of quotes)if(!body.includes(normalizeText(q)))throw Error(label+': quote not found in capture: '+q);}

// ---------- Excelsior ----------
export const EXCELSIOR={
  programs:['bs-business-no-concentration','bs-liberal-arts-no-concentration','bs-psychology'],
  alternative:{
    sourceId:'excelsior-transfer-credit-sources-policy',capture:'content/source-captures/311c987a81ba94ad.txt',
    quotes:['Excelsior reserves the right to evaluate and accept or deny transfer credit for non-collegiate learning experiences that have been evaluated and recommended for college credit by the National College Credit Recommendation Service (NCCRS), the American Council on Education Learning Evaluations (ACE), and non-collegiate credit that appears on an official transcript from institutionally accredited schools.','Nursing Degree Programs: Credit from these sources will be accepted in a limited amount for students with an academic policy date on or after October 1, 2012.','Technology Degree Programs: Acceptance of credit earned from Advanced Placement (AP) examinations will not be limited. Other ACE and NCCRS evaluated credit will not apply to the following program requirements.']
  },
  // Once the open questions are resolved this plan is audited for transfer maximization. The audit's validated
  // candidate (12 more outside-course placements, +3 outside credits, every choice a published Excelsior guide match)
  // becomes the reviewed starting choice; the student can still change any choice.
  baselineChoices:{'bs-liberal-arts-no-concentration':{reviewId:'excelsior-bs-liberal-arts-transfer-maximization-2026-12-01',sourceIds:['excelsior-sophia-equivalency-2025-03','excelsior-studycom-equivalency-2024-12','excelsior-straighterline-equivalency-2024-12'],optionSelections:{"inl-102": "university-inl-102", "ind-101": "university-ind-101", "eng-101a": "sophia-soph-0015-eng-101a", "eng-102a": "sophia-soph-0030-eng-102a", "ind-203": "straighterline-oosl-0041-ind-203", "comm-125": "sophia-soph-0024-comm-125", "psy-101": "sophia-soph-0048-psy-101", "his-102": "sophia-soph-0025-his-102", "ns-110": "sophia-soph-0056-ns-110", "bio-110": "sophia-soph-0063-bio-110", "mat-101": "sophia-soph-0069-mat-101", "hum-306": "university-hum-306", "hum-307": "university-hum-307", "comm-423": "university-comm-423", "la-498": "university-la-498", "arts-sciences-electives-1": "sophia-soph-0006-arts-sciences-electives", "arts-sciences-electives-2": "sophia-soph-0011-arts-sciences-electives", "arts-sciences-electives-3": "sophia-soph-0012-arts-sciences-electives", "arts-sciences-electives-4": "sophia-soph-0022-arts-sciences-electives", "arts-sciences-electives-5": "sophia-soph-0051-arts-sciences-electives", "arts-sciences-electives-6": "sophia-soph-0076-arts-sciences-electives", "electives-1": "sophia-soph-0005-electives", "electives-2": "sophia-soph-0010-electives", "electives-3": "study-com-sdcm-0151-electives", "electives-4": "sophia-soph-0023-electives", "electives-5": "sophia-soph-0054-electives", "electives-6": "sophia-soph-0078-electives", "electives-7": "sophia-soph-0079-electives", "electives-8": "sophia-soph-0083-electives", "electives-9": "study-com-sdcm-0025-electives", "electives-10": "study-com-sdcm-0026-electives", "electives-11": "study-com-sdcm-0115-electives", "electives-12": "study-com-sdcm-0168-electives", "electives-13": "study-com-sdcm-0187-electives", "electives-remainder-1": "university-bio-111", "electives-remainder-2": "university-bio-111", "upper-level-electives-1": "study-com-sdcm-0050-upper-level-electives", "upper-level-electives-2": "university-his-335", "upper-level-electives-3": "university-his-335", "upper-level-electives-4": "university-his-335", "upper-level-electives-5": "university-his-335", "upper-level-electives-6": "study-com-sdcm-0086-upper-level-electives"}}},
  timeLimit:{
    oldNote:'The 10-year transfer-credit time limit in Excelsior’s partner guides conflicts with the Grade Scale, GPA, and Credit Application policy statement that there is generally no time limit.',
    quote:'Generally, there is no time limit on the use of credit from approved sources of credit to satisfy the requirements of an Excelsior University degree program.',
    sources:[['excelsior-grade-credit-application-policy','content/source-captures/beb298d6782dfcd1.txt'],['excelsior-catalog-2026-11','content/source-captures/8511f551861c60f8.txt']]
  }
};
async function recordExcelsior(){
  const a=EXCELSIOR.alternative,t=EXCELSIOR.timeLimit,changed=[];
  assertQuotes(await capture(a.capture),a.quotes,a.sourceId);
  for(const[id,path]of t.sources)assertQuotes(await capture(path),[t.quote],id);
  const altQuotes=a.quotes.map(text=>({sourceId:a.sourceId,text}));
  const timeNote={id:'excelsior-transfer-time-limit',status:'resolved',resolution:'non-binding-for-plan',field:'transferTimeLimit',sourceIds:t.sources.map(([id])=>id),quotes:t.sources.map(([sourceId])=>({sourceId,text:t.quote})),checkedOn:REVIEWED,
    message:'Excelsior’s current policy says “there is no time limit” on credit from approved sources in general (its stated exception is the Information Literacy requirement). Some older partner guides mention a 10-year limit. Outside courses you take now for this plan are new, so neither reading changes this plan; credit you earned years ago is for Excelsior’s evaluation to decide.'};
  for(const slug of EXCELSIOR.programs){
    const path=join(kits,'excelsior/programs',slug+'.json'),file=await load(path),program=structuredClone(file.value),mf=program.modelFields;
    const limit=program.policies?.transferMaxCredits?.value;
    if(!Number.isFinite(limit))throw Error('Excelsior '+slug+' needs its overall transfer limit before the alternative-credit resolution applies.');
    const review={field:'alternativeMaxCredits',status:'resolved',resolution:'no-separate-limit-published',sourceIds:[a.sourceId],quotes:altQuotes,checkedOn:REVIEWED,
      message:`Excelsior’s transfer-credit sources policy accepts ACE- and NCCRS-recommended credit and lists limits on it only for nursing and technology programs. No separate limit is published for this degree, so the plan applies the program’s overall limit of ${limit} transfer credits.`};
    mf.policyReview=[...list(mf.policyReview).filter(item=>item?.field!=='alternativeMaxCredits'),review];
    mf.unresolved=list(mf.unresolved).filter(note=>note!==t.oldNote&&note?.id!==timeNote.id).concat([timeNote]);
    const baseline=EXCELSIOR.baselineChoices[slug];
    if(baseline){
      // Slots expand and university options are generated downstream, so choices are checked against the registry model (build it first).
      const compiled=JSON.parse(await readFile(join(root,'dist/data/curricula/excelsior.json'),'utf8')).models.find(m=>m.id===program.modelId);
      if(!compiled)throw Error('Build the curriculum registry before recording the Excelsior baseline: '+program.modelId);
      for(const[id,optionId]of Object.entries(baseline.optionSelections))if(!compiled.requirements.some(r=>r.id===id&&list(r.options).some(o=>o.id===optionId)))throw Error('Excelsior '+slug+' baseline choice is not in the compiled model: '+id+' '+optionId);
      mf.reviewedBaselineChoices={version:1,modelId:program.modelId,catalogYear:mf.catalogYear,format:'Online',creditSystem:'semester',totalCredits:program.totalCredits,checkedOn:REVIEWED,reviewId:baseline.reviewId,sourceIds:baseline.sourceIds,optionSelections:baseline.optionSelections};
    }
    if(mf.policyEvidence?.alternativeMaxCredits)mf.policyEvidence.alternativeMaxCredits={value:null,status:'no-separate-limit-published',sourceIds:[a.sourceId],quotes:altQuotes,checkedOn:REVIEWED,scope:`No separate ACE/NCCRS limit is published for this program; limits are listed only for nursing and technology programs. The overall ${limit}-credit transfer limit still applies.`};
    if(await save(path,file,program))changed.push('excelsior/'+slug);
  }
  const schoolPath=join(kits,'excelsior/school.json'),schoolFile=await load(schoolPath),school=structuredClone(schoolFile.value);
  const limitPolicy=school.policies.transferTimeLimit;
  limitPolicy.planImpact='non-binding-for-plan';
  limitPolicy.planImpactBasis='Courses taken for a DegreeSteps plan are newly completed, so a 10-year limit on older credit cannot remove them. The sources still disagree about older credit; Excelsior’s evaluation decides that.';
  limitPolicy.reviewed=REVIEWED;
  if(await save(schoolPath,schoolFile,school))changed.push('excelsior/school');
  return changed;
}

// ---------- Liberty ----------
export const LIBERTY={
  altCapPrograms:['accounting-aa-online','apologetics-aa-online','criminal-justice-aa-online','religion-aa-online','accounting-bs-residential','computer-science-general-residential'],
  quotes:['Residency requirement: 25% of major and 25% of degree must be taken through Liberty University.','LU accepts courses from other online-course providers based on the American Council on Education (ACE) guide and the recommendations of qualified faculty members within the specific academic departments at Liberty University.'],
  generic:{
    evaluation:'Confirm individual catalog eligibility, major-course residency allocation, course prerequisites, and written transfer evaluation.',
    equivalencies:'Outside-course equivalencies must be sourced separately; a university requirement is not evidence that a particular accelerated course transfers.',
    state:'State-specific online general-education requirements may differ; consult the applicable state degree completion plan.'
  },
  sophia:{id:'liberty-business-residential--sophia',capture:'content/source-captures/4b580364a237be19.txt',captureSha256:'4b580364a237be19b4784e94f5db7d197fac4bddce469aa133e7001dcae50173',retrievalReceipt:'content/source-captures/retrievals/4b580364a237be19/77faacadf23f8f262ebff66d38543668a4c054adde51625322c9f114a0e77425.json',
    rows:['SOPH-0022 HIST1001 US History I 3 HIUS 221 Survey of American History I 3','SOPH-0027 PHIL1001 Ancient Greek Philosophers 3 PHIL 201 Philosophy and Contemporary Ideas 3','SOPH-0016 ENVS1001 Environmental Science 3 ENVR 215 Principles of Environmental Science 3','SOPH-0083 BUSI2015 Organizational Behavior 3 BUSI 240 Organizational Behavior and Management 3','SOPH-0025 HIST1002 US History II 3 HIUS 222 Survey of American History II 3','SOPH-0065 PHIL1005 Critical Thinking 3 PHIL 210 Logic 3','SOPH-0021 BUS1200 Developing Effective Teams 1 SCOM 1XX Speech Communication Elec-Lower Level 1','SOPH-0041 CS1003 IT Career Exploration 1 CSIS 1XX Computer Science Info Elec-Lower Level 1','SOPH-0085 BUSI2020 Principles of Marketing 3 BUSI 330 Principles of Marketing 3','SOPH-0086 BUSI2030 Operations Management 3 BUSI 411 Operations Strategy 3']}
};
const LIB=LIBERTY_POLICY_SOURCE.id;
const genericReplacement={
  [LIBERTY.generic.evaluation]:{id:'liberty-written-transfer-evaluation',owner:'student',status:'personal-task',sourceIds:[LIB],
    message:'Send Liberty your official transcripts for its written transfer evaluation. That evaluation confirms your catalog, how outside credit counts toward the rule that 25% of your major must be taken through Liberty, and course prerequisites.'},
  [LIBERTY.generic.equivalencies]:{id:'liberty-per-course-evidence',status:'resolved',resolution:'per-course-evidence',sourceIds:[LIB],
    message:'Each outside course in this plan carries its own published or conditional match. A Liberty degree requirement on its own is never treated as proof that a particular outside course transfers.'},
  [LIBERTY.generic.state]:{id:'liberty-state-degree-completion-plan',owner:'student',status:'personal-task',sourceIds:[LIB],
    message:'If your state has its own general-education rules for online students, check Liberty’s degree completion plan for your state, and compare this plan with your Degree Completion Plan (DCP) audit once you enroll.'}
};
async function recordLiberty(){
  const changed=[],body=await capture(LIBERTY_POLICY_SOURCE.capture);
  assertQuotes(body,[...LIBERTY.quotes,'Prior to registering for any course at another institution, students must submit a Future Course Request to guarantee transferability.','Degree Completion Plan (DCP) Audit'],LIB);
  // Both the online (pages 29-41) and the resident (pages 42-56) sections must state the residency rule and ACE acceptance.
  const raw=await readFile(join(root,LIBERTY_POLICY_SOURCE.capture),'utf8'),split=raw.indexOf('Academic Information and Policies - Resident Program');
  if(split<0)throw Error('Liberty capture lacks the resident program section.');
  for(const part of [raw.slice(0,split),raw.slice(split)])assertQuotes(normalizeText(part),LIBERTY.quotes,LIB+' section');
  const sophiaBody=await capture(LIBERTY.sophia.capture);
  assertQuotes(sophiaBody,['updated on November 2026',...LIBERTY.sophia.rows],LIBERTY.sophia.id);
  const quotes=LIBERTY.quotes.map(text=>({sourceId:LIB,text}));
  const schoolPath=join(kits,'liberty/school.json'),schoolFile=await load(schoolPath),school=structuredClone(schoolFile.value);
  const refreshSophia=source=>source.id===LIBERTY.sophia.id?{...source,title:'Liberty Sophia equivalency guide · November 2026',checked:REVIEWED,capture:LIBERTY.sophia.capture,captureSha256:LIBERTY.sophia.captureSha256,retrievalReceipt:LIBERTY.sophia.retrievalReceipt,reviewedFact:'Re-checked 2026-12-01: every Sophia row these plans use is printed unchanged in the guide updated November 2026.'}:source;
  school.sources=school.sources.filter(source=>source.id!==LIB).map(refreshSophia).concat([structuredClone(LIBERTY_POLICY_SOURCE)]);
  if(await save(schoolPath,schoolFile,school))changed.push('liberty/school');
  const {readdir}=await import('node:fs/promises');
  for(const name of (await readdir(join(kits,'liberty/programs'))).filter(n=>n.endsWith('.json')).sort()){
    const slug=name.replace(/\.json$/,''),path=join(kits,'liberty/programs',name),file=await load(path),program=structuredClone(file.value),mf=program.modelFields||{};
    if(Array.isArray(program.sources))program.sources=program.sources.map(refreshSophia);
    mf.unresolved=list(mf.unresolved).map(note=>typeof note==='string'&&genericReplacement[note]?structuredClone(genericReplacement[note]):note);
    if(LIBERTY.altCapPrograms.includes(slug)){
      if(!(mf.majorInstitutionFraction?.value===0.25||mf.policyEvidence?.majorInstitutionFraction?.value===0.25||program.policies?.majorInstitutionFraction))throw Error('Liberty '+slug+' must apply the 25% major residency rule before the alternative-credit resolution.');
      const review={field:'alternativeMaxCredits',status:'resolved',resolution:'no-separate-limit-published',sourceIds:[LIB],quotes,checkedOn:REVIEWED,
        message:'Liberty’s current catalog publishes no separate limit on ACE-recommended or other alternative credit: it accepts courses from other online-course providers through the ACE guide and faculty review. Its limit is residency — 25% of the degree and 25% of the major must be taken through Liberty — and this plan applies that rule.'};
      mf.policyReview=[...list(mf.policyReview).filter(item=>item?.field!=='alternativeMaxCredits'),review];
    }
    program.modelFields=mf;
    if(!same(program,file.value)&&await save(path,file,program))changed.push('liberty/'+slug);
  }
  return changed;
}

if(import.meta.url===`file://${process.argv[1]}`){
  const changed=[...await recordExcelsior(),...await recordLiberty()];
  console.log(JSON.stringify({reviewed:REVIEWED,changed}));
}
