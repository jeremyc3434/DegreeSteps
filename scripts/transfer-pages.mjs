/* Public "where does this course count?" pages, generated from the same source-backed plans the planner uses.
 * Only published receiving-school equivalencies in plans a student can open are listed; nothing is inferred from titles. */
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
// Published URLs belong to the provider/course identity, even when a newly reviewed
// source spells its title differently. Keep exact academic titles outside this map.
const publishedTransferSlugs=Object.freeze({
 'sophia|soph0022':'soph-0022-u-s-history-i',
 'sophia|soph0025':'soph-0025-u-s-history-ii',
 'study-com|sdcm0067':'sdcm-0067-intro-to-criminal-justice',
 'study-com|sdcm0177':'sdcm-0177-research-methods-in-criminal-justice'
});
/** The page path for an outside course (shared with plan pages so they can link to it). */
export const transferPath=(provider,code,title)=>{
 const providerSlug=slug(provider),identity=providerSlug+'|'+String(code||'').toLowerCase().replace(/[^a-z0-9]/g,'');
 return '/transfer/'+providerSlug+'/'+(publishedTransferSlugs[identity]||slug(code+'-'+title))+'/';
};
const unitLabel=(n,system)=>system==='competency-unit'?n+' CU'+(n===1?'':'s'):n+' '+(system==='quarter'?'quarter credit':'credit')+(n===1?'':'s');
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
  const openable=Catalog.openablePlanIds(catalog),routes=new Map(list(catalog.pathways).map(route=>[route.id,route]));
  const entries=new Map(registry.models.map(entry=>[entry.id,entry])),docs=new Map(),publicByRoute=new Map(publicPlans.map(plan=>[plan.id,plan]));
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
      const match={school:model.school,program:model.title,routeId,planHref,canOpen,tier:info.tier,receivingCode:req.code||option.receivingCode||'',receivingTitle:baseTitle(req.title||option.receivingTitle||''),credits:option.credits,creditSystem:option.creditSystem||model.creditSystem,evidenceUrl:evidence?https(evidence.url):'',evidenceTitle:evidence?.title||'',condition:list(option.conditions)[0]||''};
      // One row per plan and requirement: alternative placements of the same course stay separate requirements.
      if(!course.matches.some(m=>m.routeId===routeId&&m.receivingCode===match.receivingCode&&m.receivingTitle===match.receivingTitle))course.matches.push(match);
    }
  }
  const out=[...courses.values()].filter(course=>course.matches.length).map(course=>({...course,path:transferPath(course.provider,course.code,course.title),schools:[...new Set(course.matches.map(m=>m.school))].sort(),plans:new Set(course.matches.map(m=>m.routeId)).size}));
  for(const course of out)course.matches.sort((a,b)=>Number(a.tier==='confirmation')-Number(b.tier==='confirmation')||a.school.localeCompare(b.school)||a.program.localeCompare(b.program));
  return out.sort((a,b)=>a.provider.localeCompare(b.provider)||a.title.localeCompare(b.title));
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
// Sources stay one tap away on every row instead of filling the table.
function sourceFold(evidence){
  const links=[...evidence].map(([url,title])=>'<a href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">'+esc(title||'School transfer guidance')+'</a>');
  if(!links.length)return '<span>School transfer guidance</span>';
  return '<details class="transfer-source"><summary>'+(links.length>1?'Sources ('+links.length+')':'Source')+'</summary><span>'+links.join('<br>')+'</span></details>';
}
export function renderTransferCourse(course){
  const sourceCredits=Number.isFinite(course.sourceCredits)&&course.sourceCreditSystem?unitLabel(course.sourceCredits,course.sourceCreditSystem)+' recommended by the provider':'';
  // One row per plan: a course listed for several requirements can fill only one of them.
  const byPlan=new Map();for(const m of course.matches){if(!byPlan.has(m.routeId))byPlan.set(m.routeId,{...m,requirements:[],evidence:new Map()});const row=byPlan.get(m.routeId);row.requirements.push((m.receivingCode?'<strong>'+esc(m.receivingCode)+'</strong> ':'')+esc(m.receivingTitle));if(m.evidenceUrl&&!row.evidence.has(m.evidenceUrl))row.evidence.set(m.evidenceUrl,m.evidenceTitle);}
  const rows=[...byPlan.values()].map(m=>'<tr><th scope="row">'+esc(m.school)+'<small>'+esc(m.program)+'</small></th><td data-label="Requirement it fills"><span>'+(m.requirements.length>1?'Can fill one of: '+m.requirements.join('; '):m.requirements[0])+'</span></td><td data-label="Credit in the school’s guide">'+esc(unitLabel(m.credits,m.creditSystem))+'</td><td data-label="Plan status">'+(m.tier==='confirmation'?'<span class="transfer-status transfer-status-confirm">Needs school confirmation</span>':m.canOpen===false?'<span class="transfer-status transfer-status-confirm">Not published yet</span>':'<span class="transfer-status transfer-status-reviewed">Reviewed plan</span>')+'</td><td data-label="Evidence">'+sourceFold(m.evidence)+'</td><td data-label="Plan"><a href="'+esc(m.planHref)+'"'+(m.canOpen===false?' data-request-plan':'')+'>'+(m.canOpen===false?'Request this plan':'See the plan')+icon('arrow','ds-link-arrow')+'</a></td></tr>').join('');
  const conditions=[...new Set(course.matches.map(m=>m.condition).filter(Boolean))].slice(0,3);
  return '<section class="site-container page-intro ds-rail-intro transfer-intro" data-transfer-course="'+esc(course.provider+'|'+course.code)+'"><div class="ds-rail-copy"><p class="ds-step-kicker">'+esc(course.provider)+' · '+esc(course.code)+'</p><h1>Where '+esc(course.provider)+' '+esc(course.title)+' counts</h1><p class="page-lede">Check the requirement it fills in each plan, then open the plan.</p><p class="transfer-schools">Listed by '+esc(andList(course.schools))+' in '+esc(plural(course.plans,'researched degree plan'))+'.</p>'+transferStats(course,sourceCredits)+(course.url?'<p class="transfer-course-link">'+outbound().link({href:course.url,html:'Course page at '+esc(course.provider),provider:course.provider,rel:'noopener noreferrer'})+'</p>':'')+myCourseBlock(course)+'</div></section>'+
    '<section class="site-container transfer-matches"><h2>Where it counts</h2><p class="transfer-qualifier" data-transfer-qualifier><strong>Published school guidance, not credit awarded to you.</strong> The school reviews your transcript before it gives credit.</p><div class="public-plan-table transfer-table" tabindex="0" role="region" aria-label="Schools and degree plans that list this course"><table><thead><tr><th scope="col">School and degree</th><th scope="col">Requirement it fills</th><th scope="col">Credit in the school’s guide</th><th scope="col">Plan status</th><th scope="col">Evidence</th><th scope="col"><span class="sr-only">Plan link</span></th></tr></thead><tbody>'+rows+'</tbody></table></div>'+
    (conditions.length?'<h2>Conditions the schools list</h2><ul class="transfer-conditions">'+conditions.map(c=>'<li>'+esc(c)+'</li>').join('')+'</ul>':'')+
    (course.matches.some(m=>m.creditSystem==='competency-unit')?'<p class="transfer-note">CU = competency unit, WGU’s measure of credit.</p>':'')+
    '<details class="transfer-more"><summary>What a listing means</summary><p class="transfer-note">A listing here means the school’s published guidance lists this course for that requirement in that plan. Your school still evaluates your official records, completion dates and eligibility. It does not mean the course counts at other schools or in other programs, and a provider’s credit recommendation is not itself a school award.</p></details></section>'+
    '<section class="site-container final-cta"><div><h2>See the whole degree.</h2><p>Open a plan to see every requirement and the courses that fit.</p></div><div><a class="site-button" href="/degree-plans/">Browse degree plans</a><a class="text-link" href="/transfer/">More transfer courses</a></div></section>';
}

export function renderTransferIndex(courses){
  const providers=[...new Set(courses.map(c=>c.provider))];
  const groups=providers.map(provider=>{const items=courses.filter(c=>c.provider===provider);return '<section class="transfer-group" data-resource-group><h2>'+esc(provider)+' <span>'+items.length+'</span></h2><ul class="transfer-list">'+items.map(c=>'<li data-resource-card data-resource-text="'+esc([c.provider,c.code,c.title,...c.schools,...c.matches.map(m=>m.program+' '+m.receivingCode+' '+m.receivingTitle)].join(' ').toLowerCase())+'"><a href="'+esc(c.path)+'"><strong>'+esc(c.title)+'</strong><span>'+esc(c.code)+'</span></a><small>'+esc(plural(c.plans,'plan'))+' · '+esc(c.schools.join(', '))+'</small></li>').join('')+'</ul></section>';}).join('');
  const schools=[...new Set(courses.flatMap(c=>c.schools))];
  return '<section class="site-container page-intro ds-rail-intro"><div class="ds-rail-copy"><p class="ds-step-kicker">Transfer course directory</p><h1>Where do outside courses count?</h1><p class="page-lede">Search a course to see which degree plans list it and the requirement it fills.</p><p class="transfer-schools">Courses from '+esc(providers.length>1?providers.slice(0,-1).join(', ')+' or '+providers[providers.length-1]:providers[0]||'a provider')+'.</p><ul class="plan-hub-stats"><li><strong>'+courses.length+'</strong> courses</li><li><strong>'+schools.length+'</strong> schools</li><li><strong>'+providers.length+'</strong> providers</li></ul><label class="resource-search"><span>Find a course</span><input type="search" data-resource-search placeholder="Course, provider or code" autocomplete="off"></label><p data-resource-count class="search-count" role="status" aria-live="polite"></p></div></section><div class="site-container transfer-groups">'+groups+'</div><section class="site-container final-cta"><div><h2>Ready to see a whole degree?</h2><p>A course helps only when it fills a degree requirement. Open a plan to check.</p></div><div><a class="site-button" href="/degree-plans/">Browse degree plans</a></div></section>';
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
  }
  return removed.sort();
}
