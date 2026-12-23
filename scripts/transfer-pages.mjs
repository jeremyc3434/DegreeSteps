/* Public "where does this course count?" pages, generated from the same source-backed plans the planner uses.
 * Only published receiving-school equivalencies in plans a student can open are listed; nothing is inferred from titles. */
import {readFileSync} from 'node:fs';
import {readFile,readdir,unlink,rmdir} from 'node:fs/promises';
import {pickTitle,pickDescription} from './seo-copy.mjs';
import {resolve} from 'node:path';
import {icon} from './public-visuals.mjs';
import {createRequire} from 'node:module';
// Rendering only: the course's provider link goes through the shared outbound helper, loaded on first use.
let OutboundHelper;const outbound=()=>OutboundHelper??=createRequire(import.meta.url)('../dist/outbound.js');
// The same public-plan rule as every "Build this plan" action and the portal (program-catalog.js canOpenPublicPlan).
const Catalog=createRequire(import.meta.url)('../dist/program-catalog.js');

const list=value=>Array.isArray(value)?value:[];
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const https=value=>{try{const url=new URL(value);return url.protocol==='https:'&&!url.username&&!url.password?url.href:'';}catch{return '';}};
export const slug=value=>String(value||'').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,80);
export const creditPostCourseKey=(provider,code)=>{
 const key=slug(provider)+':'+String(code||'').toLowerCase().replace(/[^a-z0-9]/g,'').slice(0,40);
 return /^[a-z0-9][a-z0-9-]{0,79}:[a-z0-9]{1,40}$/.test(key)?key:'';
};
const creditPostCell=(schoolId,courseKey,routeId)=>schoolId&&courseKey?'<div class="credit-post" id="credit-post-'+esc(schoolId)+'-'+esc(String(routeId||'plan').toLowerCase().replace(/[^a-z0-9-]+/g,'-').slice(0,80))+'" data-credit-post data-school-id="'+esc(schoolId)+'" data-course-key="'+esc(courseKey)+'" data-route-id="'+esc(routeId||'')+'"><p class="credit-post-kicker">Student reports</p><p class="credit-post-summary">Be the first to say if this posted.</p><p class="credit-post-note">The school decides transfer credit.</p><button type="button" class="credit-post-open" data-credit-post-open>Did this credit post?</button><div class="credit-post-form" data-credit-post-form hidden></div></div>':'';
// Published URLs belong to the provider/course identity, even when a newly reviewed
// source spells its title differently. Keep exact academic titles outside this map.
const publishedTransferSlugs=Object.freeze({
 'sophia|soph0022':'soph-0022-u-s-history-i',
 'sophia|soph0025':'soph-0025-u-s-history-ii',
 'study-com|sdcm0067':'sdcm-0067-intro-to-criminal-justice',
 'study-com|sdcm0177':'sdcm-0177-research-methods-in-criminal-justice',
 'study-com|sdcm0057':'sdcm-0057-college-composition-i',
 'study-com|sdcm0089':'sdcm-0089-college-composition-ii',
 'study-com|sdcm0048':'sdcm-0048-sociology-101-intro-to-sociology'
});
/** The page path for an outside course (shared with plan pages so they can link to it). */
export const transferPath=(provider,code,title)=>{
 const providerSlug=slug(provider),identity=providerSlug+'|'+String(code||'').toLowerCase().replace(/[^a-z0-9]/g,'');
 return '/transfer/'+providerSlug+'/'+(publishedTransferSlugs[identity]||slug(code+'-'+title))+'/';
};
const unitLabel=(n,system)=>system==='competency-unit'?n+' CU'+(n===1?'':'s'):n+' '+(system==='quarter'?'quarter credit':'credit')+(n===1?'':'s');
// Audit buckets (content/transfer-audit-buckets.json) still decide which live course
// pages stay reachable. Every remaining /transfer/<provider>/<course>/ page is noindex,follow.
const transferBuckets=Object.freeze(JSON.parse(readFileSync(new URL('../content/transfer-audit-buckets.json',import.meta.url),'utf8')));
export const TRANSFER_HUBS=Object.freeze([
 {provider:'Study.com',slug:'study-com'},
 {provider:'Sophia',slug:'sophia'},
 {provider:'StraighterLine',slug:'straighterline'},
 {provider:'Saylor',slug:'saylor'},
 {provider:'CLEP',slug:'clep'},
 {provider:'DSST',slug:'dsst'},
 {provider:'ASU Universal Learner',slug:'asu-universal-learner'},
 {provider:'UPI Study',slug:'upi-study'}
]);
// Consolidated pages from these providers have no hub. Their rows live on /transfer/.
export const TRANSFER_DIRECTORY_FOLDS=Object.freeze(['brightpoint-community-college','christian-leaders-institute','community-christian-college','wytheville-community-college']);
// Study.com slugs removed in earlier publishes. They 301 to the current course or the Study.com hub.
export const REMOVED_STUDY_COM_SLUGS=Object.freeze([
 'sdcm-0016-math-104-calculus','sdcm-0017-intro-to-psychology','sdcm-0024-business-100-intro-to-business',
 'sdcm-0042-american-government','sdcm-0047-humanities-101-intro-to-the-humanities','sdcm-0048-intro-to-sociology',
 'sdcm-0055-public-speaking','sdcm-0057-english-104-college-composition-i','sdcm-0059-finance-102-personal-finance',
 'sdcm-0060-macroeconomics','sdcm-0068-principles-of-statistics','sdcm-0089-english-105-college-composition-ii',
 'sdcm-0161-ethics-theory-practice','sdcm-0169-human-resource-management-in-healthcare','sdcm-0225-business-212-business-statistics'
]);
const EDITORIAL_HREF='/authors/degreesteps-editorial/';
const isoDate=value=>/^\d{4}-\d{2}-\d{2}$/.test(value||'')?value:'';
export function transferBucket(path){return transferBuckets[path]||'';}
export function transferAnchor(path){return String(path||'').split('/').filter(Boolean).at(-1)||'';}
export function transferHubPath(provider){const providerSlug=slug(provider);return TRANSFER_HUBS.some(hub=>hub.slug===providerSlug)?'/transfer/'+providerSlug+'/':'';}
/** Where a student-facing link should go: the course page, or the hub/directory row that replaced it. */
export function transferPublicHref(course){
 const bucket=course.bucket||transferBucket(course.path);
 if(bucket!=='consolidate')return course.path;
 const providerSlug=course.path.split('/')[2],anchor=transferAnchor(course.path);
 return (TRANSFER_DIRECTORY_FOLDS.includes(providerSlug)?'/transfer/':'/transfer/'+providerSlug+'/')+'#'+anchor;
}
export function editorialByline(){return '<p class="transfer-byline">Reviewed by <a href="'+EDITORIAL_HREF+'">DegreeSteps Editorial</a>.</p>';}
// Elective slots split into numbered allocations ("… · allocation 3") are one requirement for a reader.
const baseTitle=title=>String(title||'').replace(/\s*[·-]\s*allocation\s+\d+\s*$/i,'');
// Official when typed as a receiving-school equivalency, or (older records without a type) when every cited source is the
// school's own transfer/equivalency guide rather than a provider page.
const providerHost=/(sophia\.org|study\.com|straighterline\.com|saylor\.org|collegeboard\.org|getcollegecredit\.com|acenet\.edu|nccrs\.org)$/i;
const schoolGuide=source=>{let host='';try{host=new URL(source.url).hostname;}catch{return false;}return !providerHost.test(host)&&/equivalenc|transfer guide|receiving/i.test(source.title||'');};
const officialEvidence=(option,sources)=>option.evidence==='published'&&(/receiving-school|official/i.test(option.evidenceType||'')||!option.evidenceType&&list(option.sourceIds).length>0&&list(option.sourceIds).every(id=>sources.get(id)&&schoolGuide(sources.get(id))));

/** Collects every published receiving-school match per outside course across the plans in the finder index. */
export async function loadTransferCourses(dist,{publicPlans=[]}={}){
  const read=async path=>JSON.parse(await readFile(resolve(dist,path),'utf8'));
  const index=await read('data/plan-library-index.json'),registry=await read('data/curriculum-registry.json');
  const catalog=Catalog.attachPublicationIndex(Catalog.attachRegistry(Catalog.merge(await read('data/pathways.json'),await read('data/program-catalog.json')),registry),await read('data/publication-index.json'),registry);
  const rankings=await read('data/college-rankings.json').catch(()=>({schools:[]}));
  const schoolIdsByName=new Map((rankings.schools||[]).map(school=>[school.name,school.id]));
  for(const route of registry.routes||[])if(route.schoolId&&route.school)schoolIdsByName.set(route.school,route.schoolId);
  const openable=Catalog.openablePlanIds(catalog),routes=new Map(list(catalog.pathways).map(route=>[route.id,route]));
  const entries=new Map(registry.models.map(entry=>[entry.id,entry])),docs=new Map(),publicByRoute=new Map(publicPlans.map(plan=>[plan.id,plan])),schoolIds=new Map((registry.routes||[]).filter(route=>route.schoolId).map(route=>[route.id,route.schoolId]));
  const courses=new Map();
  for(const [routeId,info] of Object.entries(index.plans)){
    const entry=entries.get(info.modelId);if(!entry)continue;
    if(!docs.has(entry.path))docs.set(entry.path,await read(entry.path));
    const doc=docs.get(entry.path),model=(doc.models||[doc]).find(item=>item.id===info.modelId);if(!model)continue;
    const sources=new Map(list(model.sources).concat(list(doc.sources)).map(source=>[source.id,source]));
    // A plan the portal won't open yet links to its research request instead of a "not available" page.
    const canOpen=openable.has(routeId),planHref=canOpen?publicByRoute.get(routeId)?.path||'/portal.html?usePlan='+encodeURIComponent(routeId):Catalog.planRequestHref(routes.get(routeId)||{},{absolute:true});
    for(const req of list(model.requirements))for(const option of list(req.options)){
      if(!option.provider||option.provider==='University'||!option.code||!officialEvidence(option,sources))continue;
      const key=option.provider+'|'+option.code;
      if(!courses.has(key))courses.set(key,{provider:option.provider,code:option.code,title:option.title,url:https(option.url),sourceCredits:option.sourceCredits,sourceCreditSystem:option.sourceCreditSystem,matches:[]});
      // The table describes a receiving-school award. Prefer its exact mapping
      // proof over the provider/ACE identity sources that can precede it.
      const cited=list(option.sourceIds).map(id=>sources.get(id));
      const evidence=[...list(option.mappingEvidence?.sourceIds).map(id=>sources.get(id)),...cited.filter(source=>source&&schoolGuide(source)),...cited].find(source=>https(source?.url));
      const course=courses.get(key);
      const conditions=list(option.conditions).map(item=>String(item||'').replace(/\s+/g,' ').trim()).filter(Boolean);
      const match={school:model.school,schoolId:schoolIds.get(routeId)||schoolIdsByName.get(model.school)||slug(model.school),program:model.title,routeId,planHref,canOpen,tier:info.tier,receivingCode:req.code||option.receivingCode||'',receivingTitle:baseTitle(req.title||option.receivingTitle||''),credits:option.credits,creditSystem:option.creditSystem||model.creditSystem,evidenceUrl:evidence?https(evidence.url):'',evidenceTitle:evidence?.title||'',evidenceChecked:isoDate(evidence?.checked),condition:conditions[0]||'',conditions};
      // One row per plan and requirement: alternative placements of the same course stay separate requirements.
      if(!course.matches.some(m=>m.routeId===routeId&&m.receivingCode===match.receivingCode&&m.receivingTitle===match.receivingTitle))course.matches.push(match);
    }
  }
  const out=[...courses.values()].filter(course=>course.matches.length).map(course=>({...course,path:transferPath(course.provider,course.code,course.title),schools:[...new Set(course.matches.map(m=>m.school))].sort(),plans:new Set(course.matches.map(m=>m.routeId)).size}));
  for(const course of out)course.matches.sort((a,b)=>Number(a.tier==='confirmation')-Number(b.tier==='confirmation')||a.school.localeCompare(b.school)||a.program.localeCompare(b.program));
  return assignTransferBuckets(out.sort((a,b)=>a.provider.localeCompare(b.provider)||a.title.localeCompare(b.title)));
}
/** Applies the approved audit bucket to every live course. A URL outside the audit fails the build. */
export function assignTransferBuckets(courses){
  const live=new Set();
  for(const course of courses){
    const bucket=transferBucket(course.path);
    if(bucket!=='keep'&&bucket!=='prune'&&bucket!=='consolidate')throw new Error('Transfer URL missing from the audit: '+course.path);
    course.bucket=bucket;live.add(course.path);
  }
  for(const [path,bucket] of Object.entries(transferBuckets)){
    if(path==='/transfer/'){if(bucket!=='keep')throw new Error('The transfer directory must stay indexable.');continue;}
    if(!live.has(path))throw new Error('Audit URL is not a live transfer course: '+path);
  }
  return courses;
}

const plural=(n,word)=>n+' '+word+(n===1?'':'s');
const andList=items=>items.length<3?items.join(' and '):items.slice(0,-1).join(', ')+' and '+items[items.length-1];
export function transferSeoTitle(course,taken){
  const full=course.provider+' '+course.title;
  return pickTitle([full+': where it counts',full+' transfer credit',course.title+' transfer credit ('+course.provider+')',course.title+': where it counts',course.title+' transfer credit',full,course.title,course.provider+' '+course.code+': where it counts',course.provider+' '+course.code],taken);
}
export function transferSeoDescription(course,taken){
  const first='Which degree plans list '+course.provider+' '+course.title+' ('+course.code+')? ';
  const schools=course.schools.length>2?plural(course.schools.length,'school'):andList(course.schools);
  const tail='the requirement it fills and the source.';
  const plans=plural(course.plans,'researched plan');
  return pickDescription([
    first+'See '+plans+' at '+andList(course.schools)+', '+tail,
    first+'See '+plans+' at '+schools+', '+tail,
    'See where '+course.provider+' '+course.title+' counts: '+plans+' at '+schools+', with '+tail,
    course.provider+' '+course.title+' is listed in '+plans+' at '+schools+', with '+tail,
    course.provider+' '+course.title+' is listed in '+plans+', with '+tail
  ],taken);
}
export function transferDescription(course){return 'See where '+course.provider+' '+course.title+' ('+course.code+') is listed in a school’s published transfer guidance: '+plural(course.plans,'researched degree plan')+' at '+andList(course.schools)+', with the requirement it fills and the source.';}

/** The shared course list on a transfer page: without JavaScript a link to save the course in My courses;
 * with it (my-courses.js), whether the course is already there. Nothing is written from this public page. */
function myCourseBlock(course){
  const href='/courses.html?provider='+encodeURIComponent(course.provider)+'&code='+encodeURIComponent(course.code);
  return '<div class="transfer-my-course" data-my-course-add data-provider="'+esc(course.provider)+'" data-code="'+esc(course.code)+'"><p data-my-course-default><a class="site-button" href="'+esc(href)+'">Add it to My courses</a><span>Taken it? Save it to match it to plans.</span></p></div>';
}

// Rise stage 5: real counts only (plans and schools listed on this page, the provider's own credit recommendation).
function transferStats(course,sourceCredits){
  const stat=(label,value)=>'<li><span>'+esc(label)+'</span><strong>'+esc(value)+'</strong></li>';
  return '<ul class="transfer-facts transfer-stats">'+stat('Degree plans',String(course.plans))+stat(course.schools.length===1?'School':'Schools',String(course.schools.length))+(sourceCredits?stat('Provider recommends',sourceCredits.replace(/ recommended by the provider$/,'')):'')+'</ul>';
}
const limitPattern=/(\b(maximum|limit|cap|ceiling)\b|up to \d+|\$\d+|before you are admitted|cannot take|residency|\d+\s+credits?\b)/i;
const firstSentence=text=>{const clean=String(text||'').replace(/\s+/g,' ').trim();const cut=clean.split(/(?<=\.)\s/)[0]||clean;return cut.length<=220?cut:'';};
function unique(values){return [...new Set(values.filter(Boolean))];}
function evidenceEntries(matches){
  const map=new Map();
  for(const match of matches){
    if(!match.evidenceUrl)continue;
    const prev=map.get(match.evidenceUrl);
    if(!prev)map.set(match.evidenceUrl,{title:match.evidenceTitle||'School transfer guidance',date:match.evidenceChecked||''});
    else if(match.evidenceChecked&&(!prev.date||match.evidenceChecked>prev.date))prev.date=match.evidenceChecked;
  }
  return [...map];
}
function sourceLink(url,title,date){return '<a href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">'+esc(title||'School transfer guidance')+'</a>'+(date?'<small>Reviewed '+esc(date)+'</small>':'');}
// Sources stay one tap away on every row instead of filling the table.
function sourceFold(evidence){
  const links=[...evidence].map(([url,value])=>sourceLink(url,Array.isArray(value)?value[0]:value,Array.isArray(value)?value[1]:''));
  if(!links.length)return '<span>School transfer guidance</span>';
  return '<details class="transfer-source"><summary>'+(links.length>1?'Sources ('+links.length+')':'Source')+'</summary><span>'+links.join('<br>')+'</span></details>';
}
function reviewSpan(matches){
  const dates=unique(matches.map(match=>match.evidenceChecked)).sort();
  if(!dates.length)return '';
  return '<p class="transfer-source-date">Official source reviewed '+esc(dates.length===1?dates[0]:dates[0]+' to '+dates[dates.length-1])+'.</p>';
}
function conditionNotes(matches){
  const notes=unique(matches.flatMap(match=>match.conditions||(match.condition?[match.condition]:[])));
  const visible=notes.map(firstSentence).filter(sentence=>sentence&&limitPattern.test(sentence));
  return {notes,visible:unique(visible).slice(0,4)};
}
function conditionMarkup(matches){
  const {notes,visible}=conditionNotes(matches);
  if(!notes.length)return '';
  const shown=visible.length?visible:notes.map(firstSentence).filter(Boolean).slice(0,2);
  const list=shown.length?'<ul class="transfer-conditions">'+shown.map(note=>'<li>'+esc(note)+'</li>').join('')+'</ul>':'';
  const hidden=notes.filter(note=>!shown.includes(note)&&!shown.includes(firstSentence(note)));
  const more=hidden.length?'<details class="transfer-limit"><summary>Published conditions ('+hidden.length+')</summary>'+hidden.map(note=>'<p>'+esc(note)+'</p>').join('')+'</details>':'';
  return list+more;
}
function requirementSummary(matches){
  const items=unique(matches.map(match=>(match.receivingCode?match.receivingCode+' ':'')+match.receivingTitle));
  const shown=items.slice(0,3).map(esc);
  return shown.join('; ')+(items.length>shown.length?' +'+(items.length-shown.length)+' more':'');
}
function creditSummary(matches){
  const labels=unique(matches.map(match=>unitLabel(match.credits,match.creditSystem)));
  return labels.length<=3?labels.join(' · '):labels.slice(0,2).join(' · ')+' · +'+(labels.length-2)+' more';
}
function schoolSummary(matches){
  const schools=unique(matches.map(match=>match.school));
  return schools.length<=3?schools.join(', '):schools.slice(0,2).join(', ')+' +'+(schools.length-2)+' more';
}
function planLink(match){
  const portal=String(match.planHref||'').startsWith('/portal.html');
  const label=match.canOpen===false?'Request this plan':portal?'Open in the planner':'See the plan';
  return '<a href="'+esc(match.planHref)+'"'+(match.canOpen===false?' data-request-plan':'')+'>'+label+icon('arrow','ds-link-arrow')+'</a>'+(portal?'<small class="transfer-portal-note">Private planner</small>':'');
}
function bySchoolTable(course){
  const schools=new Map();
  for(const match of course.matches){
    if(!schools.has(match.school))schools.set(match.school,{school:match.school,matches:[]});
    schools.get(match.school).matches.push(match);
  }
  const rows=[...schools.values()].map(row=>{
    const notes=conditionNotes(row.matches);
    const visible=notes.visible[0]?'<p class="transfer-limit-note">'+esc(notes.visible[0])+'</p>':'';
    return '<tr><th scope="row">'+esc(row.school)+'</th><td data-label="Requirement(s) filled"><span>'+requirementSummary(row.matches)+'</span>'+visible+'</td><td data-label="Credits">'+esc(creditSummary(row.matches))+'</td></tr>';
  }).join('');
  return '<h3>By school</h3><div class="public-plan-table transfer-table transfer-summary-table" tabindex="0" role="region" aria-label="Schools where this course is listed"><table><thead><tr><th scope="col">School</th><th scope="col">Requirement(s) filled</th><th scope="col">Credits</th></tr></thead><tbody>'+rows+'</tbody></table></div>';
}
export function renderTransferCourse(course){
  const deepen=course.bucket!=='prune';
  const sourceCredits=Number.isFinite(course.sourceCredits)&&course.sourceCreditSystem?unitLabel(course.sourceCredits,course.sourceCreditSystem)+' recommended by the provider':'';
  // One row per plan: a course listed for several requirements can fill only one of them.
  const byPlan=new Map();for(const m of course.matches){if(!byPlan.has(m.routeId))byPlan.set(m.routeId,{...m,requirements:[],evidence:new Map()});const row=byPlan.get(m.routeId);row.requirements.push((m.receivingCode?'<strong>'+esc(m.receivingCode)+'</strong> ':'')+esc(m.receivingTitle));if(m.evidenceUrl&&!row.evidence.has(m.evidenceUrl))row.evidence.set(m.evidenceUrl,[m.evidenceTitle,m.evidenceChecked||'']);}
  const courseKey=creditPostCourseKey(course.provider,course.code);
  const rows=[...byPlan.values()].map(m=>'<tr><th scope="row">'+esc(m.school)+'<small>'+esc(m.program)+'</small></th><td data-label="Requirement it fills"><span>'+(m.requirements.length>1?'Can fill one of: '+m.requirements.join('; '):m.requirements[0])+'</span></td><td data-label="Credit in the school’s guide">'+esc(unitLabel(m.credits,m.creditSystem))+'</td><td data-label="Plan status">'+(m.tier==='confirmation'?'<span class="transfer-status transfer-status-confirm">Needs school confirmation</span>':m.canOpen===false?'<span class="transfer-status transfer-status-confirm">Not published yet</span>':'<span class="transfer-status transfer-status-reviewed">Reviewed plan</span>')+'</td><td data-label="Evidence">'+sourceFold(m.evidence)+'</td><td data-label="Student reports">'+creditPostCell(m.schoolId,courseKey,m.routeId)+'</td><td data-label="Plan">'+planLink(m)+'</td></tr>').join('');
  const hub=transferHubPath(course.provider);
  const clepPrep=course.provider==='CLEP'?'<details class="clep-prep-link"><summary>Prep</summary><p>Use the published school rows below for the receiving course. Show a qualifying score only when that school’s published guide lists one. The official College Board exam fee is $97 and is separate from DegreeSteps membership.</p><details><summary>Exam fee, registration and vouchers</summary><p>Register and pay in the My CLEP portal, then schedule with a test center. Remote proctoring adds $30 where eligible. Modern States offers free CLEP preparation and, for eligible learners, exam vouchers.</p><p><a href="https://clep.collegeboard.org/register-for-an-exam">College Board registration steps</a> · <a href="https://modernstates.org/">Modern States</a></p></details><p><a href="/clep-prep/">Open CLEP prep</a></p></details>':'';
  return '<section class="site-container page-intro ds-rail-intro transfer-intro" data-transfer-course="'+esc(course.provider+'|'+course.code)+'"><div class="ds-rail-copy"><p class="ds-step-kicker">'+esc(course.provider)+' · '+esc(course.code)+'</p><h1>Where '+esc(course.provider)+' '+esc(course.title)+' counts</h1><p class="page-lede">Check the requirement it fills in each plan, then open the plan.</p><p class="transfer-schools">Listed by '+esc(andList(course.schools))+' in '+esc(plural(course.plans,'researched degree plan'))+'.</p>'+transferStats(course,sourceCredits)+(deepen?editorialByline()+reviewSpan(course.matches):'')+(course.url?'<p class="transfer-course-link">'+outbound().link({href:course.url,html:'Course page at '+esc(course.provider),provider:course.provider,rel:'noopener noreferrer'})+'</p>':'')+(hub?'<p class="transfer-course-link"><a href="'+esc(hub)+'">All '+esc(course.provider)+' courses</a></p>':'')+clepPrep+myCourseBlock(course)+'</div></section>'+
    '<section class="site-container transfer-matches"><h2>Where it counts</h2><p class="transfer-qualifier" data-transfer-qualifier><strong>Published school guidance, not credit awarded to you.</strong> The school reviews your transcript before it gives credit.</p>'+(deepen?bySchoolTable(course)+conditionMarkup(course.matches):'')+'<h3>By degree plan</h3><div class="public-plan-table transfer-table" tabindex="0" role="region" aria-label="Schools and degree plans that list this course"><table><thead><tr><th scope="col">School and degree</th><th scope="col">Requirement it fills</th><th scope="col">Credit in the school’s guide</th><th scope="col">Plan status</th><th scope="col">Evidence</th><th scope="col">Student reports</th><th scope="col"><span class="sr-only">Plan link</span></th></tr></thead><tbody>'+rows+'</tbody></table></div>'+
    (!deepen?conditionMarkup(course.matches):'')+
    (course.matches.some(m=>m.creditSystem==='competency-unit')?'<p class="transfer-note">CU = competency unit, WGU’s measure of credit.</p>':'')+
    '<details class="transfer-more"><summary>What a listing means</summary><p class="transfer-note">A listing here means the school’s published guidance lists this course for that requirement in that plan. Your school still evaluates your official records, completion dates and eligibility. It does not mean the course counts at other schools or in other programs, and a provider’s credit recommendation is not itself a school award.</p></details></section>'+
    '<section class="site-container final-cta"><div><h2>See the whole degree.</h2><p>Open a plan to see every requirement and the courses that fit.</p></div><div><a class="site-button" href="/degree-plans/">Browse degree plans</a><a class="text-link" href="'+(hub||'/transfer/')+'">'+(hub?'More '+esc(course.provider)+' courses':'More transfer courses')+'</a></div></section>';
}
function courseCard(course){
  const text=[course.provider,course.code,course.title,...course.schools,...course.matches.map(match=>match.program+' '+match.receivingCode+' '+match.receivingTitle)].join(' ').toLowerCase();
  return '<li data-resource-card data-resource-text="'+esc(text)+'"><a href="'+esc(transferPublicHref(course))+'"><strong>'+esc(course.title)+'</strong><span>'+esc(course.code)+'</span></a><small>'+esc(plural(course.plans,'plan'))+' · '+esc(course.schools.join(', '))+'</small></li>';
}
function hubCourseRow(course){
  const anchor=transferAnchor(course.path),kept=course.bucket==='keep',evidence=evidenceEntries(course.matches);
  const title=kept?'<a href="'+esc(course.path)+'">'+esc(course.title)+'</a>':esc(course.title);
  const source=evidence.length?sourceFold(new Map(evidence.map(([url,item])=>[url,[item.title,item.date]]))):'<span>School transfer guidance</span>';
  const courseLink=course.url?'<small>'+outbound().link({href:course.url,html:'Provider course',provider:course.provider,rel:'noopener noreferrer'})+'</small>':'';
  const {visible,notes}=conditionNotes(course.matches);
  const note=visible[0]?'<p class="transfer-limit-note">'+esc(visible[0])+'</p>':notes[0]?'<details class="transfer-limit"><summary>Condition</summary><p>'+esc(notes[0])+'</p></details>':'';
  return '<tr id="'+esc(anchor)+'" data-resource-card data-resource-text="'+esc([course.provider,course.code,course.title,...course.schools,...course.matches.map(match=>match.receivingTitle+' '+match.receivingCode)].join(' ').toLowerCase())+'"><th scope="row">'+title+'<small>'+esc(course.code)+'</small>'+courseLink+'</th><td data-label="Schools">'+esc(schoolSummary(course.matches))+'</td><td data-label="Requirements filled"><span>'+requirementSummary(course.matches)+'</span>'+note+'</td><td data-label="Credits">'+esc(creditSummary(course.matches))+'</td><td data-label="Official source">'+source+'</td></tr>';
}
export function renderTransferHub(provider,courses){
  const dates=unique(courses.flatMap(course=>course.matches.map(match=>match.evidenceChecked))).sort();
  const reviewed=dates.length?'<p class="transfer-source-date">Official sources reviewed '+esc(dates.length===1?dates[0]:dates[0]+' to '+dates[dates.length-1])+'.</p>':'';
  const schools=unique(courses.flatMap(course=>course.schools));
  const rows=courses.map(hubCourseRow).join('');
  return '<section class="site-container page-intro ds-rail-intro"><div class="ds-rail-copy"><p class="ds-step-kicker">'+esc(provider)+'</p><h1>Where '+esc(provider)+' courses count</h1><p class="page-lede">'+esc(plural(courses.length,'course'))+' listed in researched degree plans. Each row shows the school, the requirement and the source.</p>'+editorialByline()+reviewed+'<ul class="plan-hub-stats"><li><strong>'+courses.length+'</strong> courses</li><li><strong>'+schools.length+'</strong> schools</li></ul><label class="resource-search"><span>Find a '+esc(provider)+' course</span><input type="search" data-resource-search placeholder="Course or code" autocomplete="off"></label><p data-resource-count class="search-count" role="status" aria-live="polite"></p></div></section><section class="site-container transfer-matches" data-resource-group><h2>Courses</h2><div class="public-plan-table transfer-table transfer-hub-table" tabindex="0" role="region" aria-label="'+esc(provider)+' courses and where they are listed"><table><thead><tr><th scope="col">Course</th><th scope="col">Schools</th><th scope="col">Requirements filled</th><th scope="col">Credits</th><th scope="col">Official source</th></tr></thead><tbody>'+rows+'</tbody></table></div><p class="transfer-note">A row is a published school listing. Your school still evaluates your records.</p></section><section class="site-container final-cta"><div><h2>See a whole degree.</h2><p>Open a plan to see every requirement this course can fill.</p></div><div><a class="site-button" href="/degree-plans/">Browse degree plans</a><a class="text-link" href="/transfer/">All transfer courses</a></div></section>';
}
function renderFoldedCourses(courses){
  const folded=courses.filter(course=>course.bucket==='consolidate'&&TRANSFER_DIRECTORY_FOLDS.includes(slug(course.provider)));
  if(!folded.length)return '';
  const providers=[...new Set(folded.map(course=>course.provider))];
  return '<div class="site-container transfer-folds"><h2>Other colleges</h2><p class="transfer-schools">These courses stay on this page. Each row is the published school listing.</p>'+providers.map(provider=>{const items=folded.filter(course=>course.provider===provider);return '<section class="transfer-group" data-resource-group><h3>'+esc(provider)+'</h3><div class="public-plan-table transfer-table transfer-hub-table" tabindex="0" role="region" aria-label="'+esc(provider)+' courses"><table><thead><tr><th scope="col">Course</th><th scope="col">Schools</th><th scope="col">Requirements filled</th><th scope="col">Credits</th><th scope="col">Official source</th></tr></thead><tbody>'+items.map(hubCourseRow).join('')+'</tbody></table></div></section>';}).join('')+'</div>';
}
export function renderTransferIndex(courses){
  const listed=courses.filter(course=>!(course.bucket==='consolidate'&&TRANSFER_DIRECTORY_FOLDS.includes(slug(course.provider))));
  const providers=[...new Set(listed.map(course=>course.provider))];
  const hubNav=TRANSFER_HUBS.filter(hub=>courses.some(course=>slug(course.provider)===hub.slug)).map(hub=>'<a href="/transfer/'+hub.slug+'/">'+esc(hub.provider)+'</a>').join('');
  const groups=providers.map(provider=>{const items=listed.filter(course=>course.provider===provider);const hub=transferHubPath(provider);const heading=hub?'<a href="'+esc(hub)+'">'+esc(provider)+'</a>':esc(provider);return '<section class="transfer-group" data-resource-group><h2>'+heading+' <span>'+items.length+'</span></h2><ul class="transfer-list">'+items.map(courseCard).join('')+'</ul></section>';}).join('');
  const schools=[...new Set(courses.flatMap(course=>course.schools))];
  const allProviders=[...new Set(courses.map(course=>course.provider))];
  return '<section class="site-container page-intro ds-rail-intro"><div class="ds-rail-copy"><p class="ds-step-kicker">Transfer course directory</p><h1>Where do outside courses count?</h1><p class="page-lede">Search a course to see which degree plans list it and the requirement it fills.</p><p class="transfer-schools">Courses from '+esc(allProviders.length>1?allProviders.slice(0,-1).join(', ')+' or '+allProviders[allProviders.length-1]:allProviders[0]||'a provider')+'.</p><ul class="plan-hub-stats"><li><strong>'+courses.length+'</strong> courses</li><li><strong>'+schools.length+'</strong> schools</li><li><strong>'+allProviders.length+'</strong> providers</li></ul>'+editorialByline()+(hubNav?'<nav class="transfer-hub-nav" aria-label="Course providers">'+hubNav+'</nav>':'')+'<label class="resource-search"><span>Find a course</span><input type="search" data-resource-search placeholder="Course, provider or code" autocomplete="off"></label><p data-resource-count class="search-count" role="status" aria-live="polite"></p></div></section><div class="site-container transfer-groups">'+groups+'</div>'+renderFoldedCourses(courses)+'<section class="site-container final-cta"><div><h2>Ready to see a whole degree?</h2><p>A course helps only when it fills a degree requirement. Open a plan to check.</p></div><div><a class="site-button" href="/degree-plans/">Browse degree plans</a></div></section>';
}
export function transferHubSeo(provider,courses){
  const count=plural(courses.length,'course');
  return {
    title:provider+' courses: where they count',
    description:'See where '+count+' from '+provider+' '+(courses.length===1?'is':'are')+' listed in researched degree plans, with the requirement filled, the credits and the school source.'
  };
}
/** Worker redirect index: consolidated slugs plus retired Study.com paths. */
export function buildTransferRedirectIndex(courses){
  const slugs={};
  for(const course of courses){
    if(course.bucket!=='consolidate')continue;
    const parts=course.path.split('/').filter(Boolean);
    const provider=parts[1],courseSlug=parts[2];
    slugs[provider]=(slugs[provider]||'|')+courseSlug+'|';
  }
  const legacy={};
  for(const old of REMOVED_STUDY_COM_SLUGS){
    const code=old.match(/^(sdcm-\d+)/)?.[1];
    const current=courses.find(course=>course.provider==='Study.com'&&transferAnchor(course.path).startsWith(code+'-'));
    const destination=current?transferPublicHref(current):'/transfer/study-com/';
    if(current&&transferAnchor(current.path)===old)continue;
    legacy['study-com/'+old]=destination;
  }
  return {slugs,fold:[...TRANSFER_DIRECTORY_FOLDS],legacy};
}

/** Removes generated course pages that are no longer current. Only files carrying the generator's marker are touched. */
export async function removeObsoleteTransferPages(dist,courses){
  const keep=new Set(courses.map(course=>course.path)),root=resolve(dist,'transfer'),removed=[];
  let providers;try{providers=await readdir(root,{withFileTypes:true});}catch(error){if(error.code==='ENOENT')return removed;throw error;}
  for(const provider of providers.filter(entry=>entry.isDirectory())){
    for(const entry of await readdir(resolve(root,provider.name),{withFileTypes:true})){
      const path='/transfer/'+provider.name+'/'+entry.name+'/';if(!entry.isDirectory()||keep.has(path))continue;
      const file=resolve(root,provider.name,entry.name,'index.html');let html;
      try{html=await readFile(file,'utf8');}catch(error){if(error.code==='ENOENT')continue;throw error;}
      if(!html.includes('data-transfer-course='))continue;
      await unlink(file);removed.push(path);
      try{await rmdir(resolve(root,provider.name,entry.name));}catch(error){if(error.code!=='ENOTEMPTY'&&error.code!=='ENOENT')throw error;}
    }
    const left=await readdir(resolve(root,provider.name));
    if(!left.length){try{await rmdir(resolve(root,provider.name));}catch(error){if(error.code!=='ENOTEMPTY'&&error.code!=='ENOENT')throw error;}}
  }
  return removed.sort();
}
