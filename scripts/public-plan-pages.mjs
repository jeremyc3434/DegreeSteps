/** Public, zero-record previews of the same reviewed plans used by the planner. */
import {readFile,readdir,unlink,rmdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {icon,schoolMarkHTML,creditSplit} from './public-visuals.mjs';
import {planEmailMarkup} from './plan-email-markup.mjs';
import {subjectAreas,subjectsFor} from './subject-areas.mjs';
import {transferPath} from './transfer-pages.mjs';
import {buildProgramFit} from './program-fit-metadata.mjs';
import {browserSourceUrl} from './browser-source-url.mjs';
import {loadProgramRequirementReviews} from './program-requirements-metadata.mjs';
import {buildPlanProgressModel,planProgressMarkup,planProgressCourseControl,firstPlanCourse} from './plan-progress-model.mjs';
import {creditPostSignalMarkup,planCourseKeys} from './community-signals.mjs';
import {publishedClepMatch} from './clep-frequency.mjs';
import {membershipPrepDetails} from './membership-pages.mjs';
import {uniquePlanSummary} from './seo-recovery.mjs';

const require=createRequire(import.meta.url);
const Planner=require('../dist/planner.js');
const View=require('../dist/course-plan-view.js');
const Estimate=require('../dist/plan-estimate-engine.js');
const EstimateView=require('../dist/plan-estimate-view.js');
const ProgramFacts=require('../dist/program-opportunities.js');
const Assessment=require('../dist/course-assessment.js');
const AssessmentView=require('../dist/course-assessment-view.js');
// Rendering only: provider links go through the shared outbound helper, loaded on first use. Plan building
// (buildPublicPlan, loadPublicPlans) never loads it or reads partner settings.
let OutboundHelper;const outbound=()=>OutboundHelper??=require('../dist/outbound.js');
const list=value=>Array.isArray(value)?value:[];
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const https=value=>{try{const url=new URL(value);return url.protocol==='https:'&&!url.username&&!url.password?url.href:'';}catch{return '';}};

export const publicPlanDefinitions=Object.freeze([
 {id:'wgu-catalog-ecceaa488637ac83',modelId:'curriculum-wgu-catalog-ecceaa488637ac83',slug:'wgu-business-management',title:'WGU Business Management transfer plan',shortTitle:'Business Management',format:'Online',outside:69,university:41,total:110,unit:'competency units',description:'Explore the current 110-unit WGU Business Management degree with a proposed 69-unit transfer route, actual Sophia and Study.com course choices, and 41 units at WGU.'},
 {id:'liberty-business-residential',modelId:'liberty-business-residential',slug:'liberty-business-residential',title:'Liberty residential business transfer plan',shortTitle:'Business Administration & Data Analysis',format:'On campus',outside:83,university:37,total:120,unit:'semester credits',description:'See a Liberty residential business degree plan with 83 proposed outside credits, 37 university credits, and course-by-course Sophia, Study.com and other selected options.'},
 {id:'liberty-criminal-justice-online',modelId:'liberty-criminal-justice-online',slug:'liberty-criminal-justice-online',title:'Liberty Criminal Justice online transfer plan',shortTitle:'Criminal Justice — online',format:'Online',outside:72,university:48,total:120,unit:'semester credits',description:'Review an online Liberty Criminal Justice degree plan with 72 proposed transfer credits, 48 university credits, exact degree requirements, and selected outside course options.'},
 {id:'liberty-criminal-justice-residential',modelId:'liberty-criminal-justice-residential',slug:'liberty-criminal-justice-residential',title:'Liberty Criminal Justice residential transfer plan',shortTitle:'Criminal Justice — on campus',format:'On campus',outside:74,university:46,total:120,unit:'semester credits',description:'Explore Liberty Criminal Justice on campus with a proposed 74-credit transfer route, 46 credits at Liberty, and a complete source-linked course plan for the residential catalog.'}
]);

/**
 * Source freshness flags (dist/data/plan-freshness.json, written by scripts/pathway-factory/freshness.mjs):
 * plan route id -> {status:"rechecking", since} when a weekly check found a changed school page, or
 * {status:"due", lastChecked, dueOn} when a cited source is due for the documented recheck window (SOURCE_FRESHNESS_DAYS, 90 days).
 * Optional: a missing, empty or malformed file changes nothing. Rechecking notes never invent a page change.
 */
export async function loadPlanFreshness(dist){
 try{const value=JSON.parse(await readFile(resolve(dist,'data/plan-freshness.json'),'utf8'));return value?.plans&&typeof value.plans==='object'&&!Array.isArray(value.plans)?value.plans:{};}catch{return {};}
}
export function freshnessFor(plans,id){
 const entry=plans?.[id];
 if(entry?.status==='rechecking'&&/^\d{4}-\d{2}-\d{2}$/.test(entry.since||''))return {status:'rechecking',since:entry.since};
 if(entry?.status==='due'&&/^\d{4}-\d{2}-\d{2}$/.test(entry.lastChecked||'')&&/^\d{4}-\d{2}-\d{2}$/.test(entry.dueOn||''))return {status:'due',lastChecked:entry.lastChecked,dueOn:entry.dueOn};
 return null;
}
const longDate=value=>new Intl.DateTimeFormat('en-US',{month:'long',day:'numeric',year:'numeric',timeZone:'UTC'}).format(new Date(value+'T00:00:00Z'));
/** The neutral note shown beside a plan's research date when a cited source changed or is due for a scheduled recheck. */
export function freshnessNoteHTML(freshness){
 if(!freshness)return '';
 if(freshness.status==='rechecking')return '<p class="public-plan-freshness" role="note">Rechecking: the school updated a source page on '+esc(longDate(freshness.since))+'.</p>';
 if(freshness.status==='due')return '<p class="public-plan-freshness" role="note">A cited source was last checked '+esc(longDate(freshness.lastChecked))+' and is due for a scheduled recheck.</p>';
 return '';
}

export function publicPlanPath(plan){return '/degree-plans/'+plan.slug+'/';}
/** Transfer-directory pages that exist, set by the site build so plan rows can link to them. */
let transferHrefs=new Map();
export function setTransferPaths(paths){transferHrefs=paths instanceof Map?new Map(paths):new Map([...paths].map(path=>[path,path]));}
/** Search title: the student's phrase first, 60 characters or fewer with the brand, never cut mid-word, and unique per page.
 * A degree's own qualifier, such as "(Microsoft Azure)", is kept before "transfer plan" is given up. Pass one shared
 * Set so two plans never end with the same title. */
export function planSeoTitle(plan,taken=new Set()){
 const full=String(plan.title||'').replace(/\s+transfer plan$/i,'').replace(/\s+/g,' ').trim(),brand=' | DegreeSteps';
 const short=full.replace(/^Southern New Hampshire University /,'SNHU ')
   .replace(/^University of Maryland Global Campus /,'UMGC ')
   .replace(/^Western Governors University /,'WGU ')
   .replace(/^University of Phoenix /,'Phoenix ').replace(/^American Public University /,'APU ').replace(/\bAssociate of Arts in /,'A.A. in ').replace(/\bAssociate of Science in /,'A.S. in ').replace(/\bMaster of Science in /,'M.S. in ').replace(/\bMaster of Arts in /,'M.A. in ').replace(/\bBachelor of Science in /,'B.S. in ').replace(/\bBachelor of Arts in /,'B.A. in ');
 const schoolShort=String(plan.school||'').replace(/^Western Governors University$/,'WGU').replace(/^Southern New Hampshire University$/,'SNHU').replace(/^University of Maryland Global Campus$/,'UMGC').replace(/^University of Phoenix$/,'Phoenix').replace(/^American Public University$/,'APU');
 const degreeShort=String(plan.shortTitle||plan.degree||short).replace(/\s+/g,' ').trim();
 const searchTitle=(schoolShort&&degreeShort&&!degreeShort.toLowerCase().startsWith(schoolShort.toLowerCase())?schoolShort+' ':'')+degreeShort+' Transfer Plan';
 const bareDegree=degreeShort.replace(/\s*[–-]\s*(B\.S\.|B\.A\.|M\.S\.|M\.A\.|A\.A\.|A\.S\.).*$/,'').replace(/\s*\([^)]*\)/g,'').trim();
 const shortSearch=(schoolShort?schoolShort+' ':'')+bareDegree+' Transfer Plan';
 const bare=short.replace(/\s*\([^)]*\)/g,'').trim(),tiers=[' Transfer Plan'+brand,' transfer plan'+brand,': transfer plan and cost'+brand,' transfer plan',brand,''];
 const candidates=[searchTitle+brand,shortSearch+brand,searchTitle,shortSearch];
 for(const base of [...new Set([full,short])])for(const suffix of tiers)candidates.push(base+suffix);
 for(const suffix of tiers)candidates.push(bare+suffix);
 const cut=bare.slice(0,59),space=cut.lastIndexOf(' ');candidates.push((space>20?cut.slice(0,space):cut)+'…');
 const pick=candidates.find(value=>value.length<=60&&!taken.has(value))||candidates.find(value=>value.length<=60)||candidates.at(-1);
 taken.add(pick);return pick;
}
/** Search description: what the page answers plus real numbers, 155 characters or fewer, unique per degree. */
export function planSeoDescription(plan,taken=new Set()){
 const degree=String(plan.degree||plan.shortTitle||'').replace(/\s+/g,' ').trim(),unit=plan.unit,mix=plan.outside+' of '+plan.total+' '+unit+' are proposed outside courses';
 const candidates=[
  degree+' at '+plan.school+': '+mix+'. See every course, the estimated cost and time.',
  degree+': '+mix+'. See every course, the estimated cost and time.',
  degree+'. Review all '+plan.total+' '+unit+' and the estimated cost.',
  mix+'; '+plan.university+' are taken at '+plan.school+'. See every course, the estimated cost and time.',
  mix+'. See every course, the estimated cost and time.',
  'See every course, the estimated cost and time for this plan.'
 ];
 const pick=candidates.find(value=>value.length<=155&&!taken.has(value))||candidates.find(value=>value.length<=155);
 taken.add(pick);return pick;
}
export function usePublicPlanHref(plan){return '/portal.html?usePlan='+encodeURIComponent(plan.id);}
function catalogLabel(value){const raw=String(value||''),match=raw.match(/^(20\d{2})(0[1-9]|1[0-2])$/);return match?new Intl.DateTimeFormat('en-US',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(Date.UTC(Number(match[1]),Number(match[2])-1,1))):raw;}

export function buildPublicPlan(definition,{model,entry,baseline,quality,courseCatalog={},rates,route={},reviews={},requirementReviews=[],generate=Planner.generate}){
 assert.equal(model?.id,definition.modelId,'Public plan model identity changed.');
 assert(entry?.routeIds?.includes(definition.id),'Public route is not bound to its exact curriculum.');
 assert.equal(quality?.publication?.ready,true,'Only publication-ready research can become a public plan page.');
 assert.equal(baseline?.researchStatus,'research-ready','The saved baseline must have completed research.');
 assert.equal(baseline?.pathwayId,definition.id,'Public plan must use its exact saved route.');
 assert.equal(model.totalCredits,definition.total,'Published degree size changed.');
 const selected=new Map(list(baseline.rows).map(row=>[row.requirementId,row]));
 assert.equal(selected.size,list(model.requirements).length,'Every public requirement needs one saved selection.');
 for(const req of model.requirements){const saved=selected.get(req.id),option=list(req.options).find(option=>option.id===saved?.optionId);assert(option&&option.provider===saved.provider&&option.credits===saved.credits,'Saved course selection no longer matches its requirement.');}
 const providers=[...new Set(model.requirements.flatMap(row=>list(row.options).map(option=>option.provider)))].filter(provider=>provider&&provider!=='University');
 const plan=generate(model,{providers,allowConditional:true,priority:'transfer',completed:[],optionSelections:Object.fromEntries([...selected].map(([id,row])=>[id,row.optionId])),optimizationNodeBudget:12000});
 assert.equal(plan.validation?.academicCountsValid,true,'The public plan must pass the academic solver.');
 assert.equal(plan.totals.accounted,definition.total);
 assert.equal(plan.totals.external,baseline.summary.transferCredits,'The preview must reproduce its current reviewed outside-course total.');
 assert.equal(plan.totals.institutional,baseline.summary.universityCredits,'The preview must reproduce its current reviewed university-course total.');
 assert.equal(plan.totals.reported,0);assert.equal(plan.totals.confirmed,0);
 assert.equal(plan.rows.length,model.requirements.length);
 for(const row of plan.rows)assert.equal(row.option?.id,selected.get(row.requirementId)?.optionId,'The preview must preserve the saved baseline selection.');
 const view=View.build({program:model,plan,state:{learning:[]},match:{completed:[]}},courseCatalog);
 assert.equal(view.totals.accounted,definition.total);assert.equal(view.progress.completedCredits,0);assert.equal(view.curriculumIssues.length,0,'Public degree sections must be unambiguous.');
 const estimate=rates?Estimate.calculate({program:model,plan,rates,asOf:new Date().toISOString().slice(0,10)}):null;
 const fit=buildProgramFit({model,route,estimate,rates,reviews,requirementReviews});
 const description='Explore '+model.school+'’s '+model.title+' with '+plan.totals.external+' proposed outside '+definition.unit+', '+plan.totals.institutional+' university '+definition.unit+', and a complete researched course plan.';
 const built={...definition,outside:plan.totals.external,university:plan.totals.institutional,description,path:publicPlanPath(definition),useHref:usePublicPlanHref(definition),school:model.school,schoolId:route.schoolId||'',degree:model.title,catalog:catalogLabel(model.catalog),checkedOn:baseline.summary.checkedOn||entry.checkedOn||'',model,plan,view,baseline,quality,estimate,fit};
 built.progress=buildPlanProgressModel(built,rates);
 return built;
}

export async function loadPublicPlans(dist=resolve(import.meta.dirname,'../dist')){
 const read=async path=>JSON.parse(await readFile(resolve(dist,path),'utf8'));
 const [registry,quality,index,courseCatalog,rates]=await Promise.all(['data/curriculum-registry.json','data/pathway-quality-report.json','data/baseline-index.json','data/course-catalog.json','data/plan-estimate-rates.json'].map(read));
 const [pathways,reviews]=await Promise.all([read('data/pathways.json'),readFile(resolve(import.meta.dirname,'../content/discovery/program-fit-reviews.json'),'utf8').then(JSON.parse)]);
 const requirementReviews=await loadProgramRequirementReviews(resolve(import.meta.dirname,'..'));
 const routes=[...list(registry.routes),...list(pathways.pathways)];
 const freshness=await loadPlanFreshness(dist);
 assert.equal(index.privateRecordsIncluded,false,'Public baselines must not include private student records.');
 assert.equal(index.registryRevision,quality.registryRevision,'The public plan evidence revisions must match.');
 const packs=new Map(),plans=[],definitions=publicPlanDefinitions.filter(definition=>quality.programs.some(program=>program.modelId===definition.modelId&&program.publication.ready));
 // Additional completed research becomes a real crawlable preview through the
 // same strict renderer. A directory listing or complete ledger cannot enter.
 for(const reviewed of quality.programs.filter(program=>program.publication.ready&&!definitions.some(definition=>definition.modelId===program.modelId))){
  const entry=registry.models.find(entry=>entry.id===reviewed.modelId);assert(entry,'Reviewed public curriculum is missing.');
  if(!packs.has(entry.path))packs.set(entry.path,await read(entry.path));
  const pack=packs.get(entry.path),model=pack.id===entry.id?pack:list(pack.models).find(model=>model.id===entry.id);
  const baseline=Object.values(index.baselines).find(baseline=>baseline.modelId===entry.id&&baseline.researchStatus==='research-ready');
  assert(model&&baseline,'A publication-ready plan needs its complete saved course choices.');
  const unit=model.creditSystem==='competency-unit'?'competency units':model.creditSystem==='quarter'?'quarter credits':'semester credits';
  const slug=model.school==='Western Governors University'?'wgu-'+model.title.replace(/\s*[–—-]\s*B\.S\.\s*$/i,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,''):entry.id.replace(/^curriculum-/,'');assert(/^[a-z0-9-]+$/.test(slug),'Public degree URLs need stable safe identifiers.');
  const schoolLabel=({'Western Governors University':'WGU','Liberty University':'Liberty','Thomas Edison State University':'TESU','University of Maine at Presque Isle':'UMPI'})[model.school]||model.school;
  definitions.push({id:baseline.pathwayId,modelId:entry.id,slug,title:schoolLabel+' '+model.title+' transfer plan',shortTitle:model.title,format:baseline.modality==='campus'?'On campus':'Online',outside:baseline.summary.transferCredits,university:baseline.summary.universityCredits,total:model.totalCredits,unit,description:'Explore '+model.school+'’s '+model.title+' with '+baseline.summary.transferCredits+' proposed outside '+unit+', '+baseline.summary.universityCredits+' university '+unit+', and a complete researched course plan.'});
 }
 assert.equal(new Set(definitions.map(definition=>definition.slug)).size,definitions.length,'Public degree URLs must not collide.');
 for(const definition of definitions){
  const entry=registry.models.find(entry=>entry.id===definition.modelId);assert(entry,'Public curriculum is missing.');
  if(!packs.has(entry.path))packs.set(entry.path,await read(entry.path));
  const pack=packs.get(entry.path),model=pack.id===entry.id?pack:list(pack.models).find(model=>model.id===entry.id);
  plans.push(buildPublicPlan(definition,{model,entry,baseline:Object.values(index.baselines).find(baseline=>baseline.modelId===entry.id&&baseline.pathwayId===definition.id),quality:quality.programs.find(program=>program.modelId===entry.id),courseCatalog,rates,route:routes.find(route=>route.id===definition.id)||{},reviews,requirementReviews}));
  const fresh=freshnessFor(freshness,definition.id);if(fresh)plans.at(-1).freshness=fresh;
 }
 return plans;
}

/** Withdraw only obsolete generated previews, retaining unrelated content and assets. */
export async function removeObsoletePreviews(dist,plans){
 const folder=resolve(dist,'degree-plans'),allowed=new Set(plans.map(plan=>plan.slug)),removed=[];
 let entries;try{entries=await readdir(folder,{withFileTypes:true});}catch(error){if(error.code==='ENOENT')return removed;throw error;}
 for(const entry of entries){
  if(!entry.isDirectory()||allowed.has(entry.name))continue;
  const file=resolve(folder,entry.name,'index.html');let html;
  try{html=await readFile(file,'utf8');}catch(error){if(error.code==='ENOENT')continue;throw error;}
  if(!html.includes('data-public-plan-id=')||!html.includes('public-plan-hero'))continue;
  await unlink(file);removed.push('/degree-plans/'+entry.name+'/');
  try{await rmdir(resolve(folder,entry.name));}catch(error){if(error.code!=='ENOTEMPTY'&&error.code!=='ENOENT')throw error;}
 }
 return removed.sort();
}

const schoolShort=school=>({'Western Governors University':'WGU','Liberty University':'Liberty','Thomas Edison State University':'TESU','University of Maine at Presque Isle':'UMPI','Grand Canyon University':'GCU'})[school]||school;
const share=plan=>Math.round(plan.outside/plan.total*100);
function formatChip(plan){return '<span class="ds-chip ds-chip-format">'+icon(plan.format==='Online'?'online':'campus','ds-chip-icon')+esc(plan.format)+'</span>';}
const levelOf=plan=>{const v=String(plan.model?.level||'').toLowerCase();return /associate/.test(v)?'associate':/master/.test(v)?'master':/doctor/.test(v)?'doctorate':/bachelor/.test(v)?'bachelor':'';};
const levelLabel={associate:'Associate',bachelor:'Bachelor’s',master:'Master’s',doctorate:'Doctoral'};
const fitFor=plan=>plan.fit||ProgramFacts.fitFacts(plan.model||{});
const paceOf=plan=>fitFor(plan).selfPaced===true?'self-paced':fitFor(plan).selfPaced===false?'scheduled':'';
const costRange=plan=>{const r=plan.estimate?.costs?.knownRange;return r&&Number.isFinite(r.min)&&Number.isFinite(r.max)&&r.min>0?r:null;};
const money=value=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0}).format(value);
/** Facts the plan library filters and sorts on, kept on each card as data attributes. */
export function planFacets(plan){
 const range=costRange(plan);
 const fit=fitFor(plan);
 return {format:plan.format==='Online'?'online':'campus',subjects:subjectsFor(plan.degree||plan.shortTitle),level:levelOf(plan),pace:paceOf(plan),cbe:fit.competencyBased===true?'1':fit.competencyBased===false?'0':'',billing:['per-credit','subscription','flat-term','annual'].includes(fit.billing)?fit.billing:'',school:plan.school,share:share(plan),cost:range?range.min:null,costMax:range?range.max:null,costStatus:['planning-range','partial-range'].includes(plan.estimate?.status)?plan.estimate.status:'',title:plan.shortTitle};
}
const attendanceFacts=fit=>list(fit.requirements).filter(requirement=>requirement.type==='live-seminars'&&requirement.label&&https(requirement.url));
function fitBadges(plan){
 const fit=fitFor(plan),labels=[...new Set([fit.competencyBased===true?'Competency-based (CBE)':'',fit.selfPaced===true?'Self-paced':fit.selfPaced===false?'Term-based':'',fit.billing?fit.billingLabel:'',...attendanceFacts(fit).map(requirement=>requirement.label),...ProgramFacts.requirementBadges(fit)].filter(Boolean))];
 return labels.length?'<ul class="public-plan-fit-badges" aria-label="Program features">'+labels.map(label=>'<li>'+esc(label)+'</li>').join('')+'</ul>':'';
}
function studyFacts(plan,{includeTuition=true}={}){
 const fit=fitFor(plan),badges=fitBadges(plan),tuition=includeTuition&&fit.billing&&fit.tuitionLabel?'<p class="public-plan-fit-tuition">University tuition: <strong>'+esc(fit.tuitionLabel)+'</strong></p>':'';
 const attendance=attendanceFacts(fit),sources=[['University study format',fit.sources?.learning?.url],['Published tuition',fit.sources?.billing?.url],...attendance.map(requirement=>[[requirement.courseCode,requirement.label].filter(Boolean).join(': '),requirement.url])].filter(([,url])=>https(url));
 if(!badges&&!tuition)return '';
 return '<div class="public-plan-fit" aria-label="University study and billing">'+badges+tuition+(sources.length?'<details><summary>'+ (attendance.length?'Study, billing, and attendance sources':'Study and billing sources')+'</summary><ul>'+sources.map(([label,url])=>'<li><a href="'+esc(browserSourceUrl(https(url)))+'" target="_blank" rel="noopener noreferrer">'+esc(label)+'</a></li>').join('')+'</ul></details>':'')+'<p><a href="'+(plan.schoolPath||'/schools/')+'">'+esc(plan.school)+' admission, assessment, and transfer rules</a></p></div>';
}
const timeLabel=plan=>{
 const months=plan.estimate?.timing?.totalMonths;
 if(months&&Number.isFinite(months.min)&&Number.isFinite(months.max))return months.min===months.max?'About '+months.min+' months':'About '+months.min+'–'+months.max+' months';
 const outside=plan.estimate?.timing?.outsideMonths,terms=plan.estimate?.timing?.universityTerms;
 if(outside&&terms)return 'About '+outside.min+'–'+outside.max+' months outside + university terms';
 return '';
};
const shortSubjectLabels={business:'Business', 'accounting-finance':'Accounting', technology:'IT & Tech', health:'Healthcare', psychology:'Psychology', 'criminal-justice':'Criminal justice', education:'Education', humanities:'Liberal Studies', faith:'Religion'};
/** One reviewed route as a card: a credit-split bar with its visible numbers as the text equivalent. */
export function renderPlanCard(plan,{heading='h2',showSchool=true}={}){
 const f=planFacets(plan),range=costRange(plan);
 const partial=plan.estimate?.status==='partial-range';
 const costLabel=partial?'Known charges so far':'Planning estimate';
 const costNote=partial?'before aid · Some course prices not included':'before aid';
 const acronym=schoolShort(plan.school),time=timeLabel(plan);
 const data=' data-plan-format="'+f.format+'" data-plan-subjects="'+esc(f.subjects.join(' '))+'" data-plan-level="'+f.level+'" data-plan-pace="'+f.pace+'" data-plan-cbe="'+f.cbe+'" data-plan-billing="'+f.billing+'" data-plan-school="'+esc(f.school)+'" data-plan-share="'+f.share+'"'+(f.cost!==null?' data-plan-cost="'+f.cost+'"':'')+(f.costMax!==null?' data-plan-cost-max="'+f.costMax+'"':'')+' data-plan-cost-status="'+f.costStatus+'" data-plan-title="'+esc(f.title)+'"';
 return '<article class="public-plan-card"'+data+'><div class="public-plan-card-top">'+(showSchool?schoolMarkHTML(plan.school,'ds-school-mark ds-school-mark-sm')+'<p class="public-plan-card-school"><span>'+esc(plan.school)+'</span>'+(acronym!==plan.school?'<small>'+esc(acronym)+'</small>':'')+'</p>':'')+formatChip(plan)+'</div><'+heading+'><a href="'+esc(plan.path)+'">'+esc(plan.degree||plan.shortTitle)+'</a></'+heading+'>'+fitBadges(plan)+'<div class="public-plan-card-meter" aria-hidden="true"><span style="width:'+share(plan)+'%"></span></div><p class="public-plan-card-share"><strong>'+share(plan)+'%</strong> you can take outside <span>· '+plan.outside+' of '+plan.total+' '+esc(plan.unit)+'</span></p>'+(range?'<p class="public-plan-card-cost">'+costLabel+' <strong>'+money(range.min)+'–'+money(range.max)+'</strong> <span>'+costNote+'</span></p>':'')+(time?'<p class="public-plan-card-time">'+esc(time)+'</p>':'')+'<a class="public-plan-card-link" href="'+esc(plan.path)+'">See the course plan'+icon('arrow','ds-link-arrow')+'</a></article>';
}

const stop=new Set(['introduction','intro','principles','fundamentals','foundations','general','and','the','for','with','of','to','in','i','ii','iii','course','courses','applied','studies','study','survey','basic','elementary']);
const titleWords=text=>new Set(String(text||'').toLowerCase().replace(/[^a-z0-9]+/g,' ').split(' ').filter(word=>word.length>2&&!stop.has(word)).map(word=>word.replace(/(ies|es|s)$/,'')));
/** True when an outside course and its receiving requirement share no meaningful word (e.g. Macroeconomics for a World History slot). */
// Compares three-letter stems so related wording (Speaking/Speech, Biology/Biological) is not flagged.
const stems=words=>new Set([...words].map(word=>word.slice(0,3)));
function looksUnrelated(entry){
 // Elective slots accept many subjects, so an unrelated-looking title there is expected.
 if(entry.requirements.some(req=>/elective/i.test([req.title,req.category].join(' '))))return false;
 const courseWords=[...titleWords(entry.title)],course=stems(courseWords);
 const related=words=>[...words].some(word=>course.has(word.slice(0,3))||courseWords.some(other=>other.includes(word)||word.includes(other)));
 return course.size>0&&entry.requirements.length>0&&entry.requirements.every(req=>!related(titleWords(req.title)));
}
function entryRow(entry,plan){
 const atSchool=entry.provider==='University',requirement=entry.requirements.map(req=>'<span><strong>'+esc(req.code||'Degree requirement')+'</strong> '+esc(req.title)+'</span>').join('');
 const courseUrl=https(entry.courseUrl),catalogUrl=atSchool?null:https(entry.providerUrl);
 const link=courseUrl||catalogUrl,label=atSchool?plan.school:entry.provider;
 const courseLink=link?outbound().link({href:link,html:esc(courseUrl?entry.title:entry.providerLinkLabel),provider:atSchool?'University':entry.provider,rel:'noopener noreferrer'}):'';
 const courseTitle=courseUrl?courseLink:esc(entry.title)+(courseLink?'<small>'+courseLink+'</small>':'');
 const searchText=[entry.requirements.map(req=>[req.code,req.title].join(' ')).join(' '),entry.title,entry.code,label].join(' ').toLowerCase().replace(/\s+/g,' ');
 const done=planProgressCourseControl(entry);
 const rowId='course-'+esc(entry.requirementIds[0]||entry.id||'');
 // An open slot planned at the school: the student picks the course (owner-approved 2026-11-23).
 const slot=atSchool&&entry.requirements.length===1&&entry.requirements[0].allocationSlot===true&&entry.requirements[0].slot?.label?entry.requirements[0].slot:null;
 if(slot){
  const context='program:'+plan.model.id,credits=entry.credits;
  const ask='community.html?'+new URLSearchParams({tab:'feed',context,compose:'1',title:(()=>{const short=String(slot.label).replace(/\s*\([^)]*\)\s*$/,'')||String(slot.label),full='Which course should I take for '+short+' in '+plan.school+' '+plan.model.title+'?',brief='Which course should I take for '+short+' in '+plan.model.title+'?';return full.length<=160?full:brief.length<=160?brief:brief.slice(0,158)+'…?';})(),body:'I need a course for "'+slot.label+'" ('+credits+' '+plan.unit+') in the '+plan.school+' '+plan.model.title+'. Which course did you take, and did the school accept it?'}).toString();
  return '<tr id="'+rowId+'" data-preview-provider="university" data-preview-source="university" data-preview-text="'+esc(searchText)+'" data-requirement-ids="'+esc(entry.requirementIds.join(' '))+'" data-open-slot="'+esc(slot.kind)+'">'+done+'<th scope="row">'+requirement+'</th><td data-label="Proposed course"><strong class="public-plan-slot">Choose any approved '+esc(slot.label)+' course — '+esc(String(credits))+' '+esc(plan.unit)+'</strong><small>You pick the course'+(slot.of>1?' (choice '+slot.choice+' of '+slot.of+')':'')+' · <a class="public-plan-slot-ask" href="'+esc(ask)+'">Ask the community</a> · <a href="community.html?'+esc(new URLSearchParams({tab:'feed',context}).toString())+'">See what others chose</a></small></td><td data-label="Source">'+esc(plan.school)+'<small>Open course choice</small></td><td data-label="'+(plan.unit==='competency units'?'Degree units':'Degree credits')+'" data-degree-credits="'+entry.credits+'">'+entry.credits+'</td><td data-label="Evidence">'+(https(entry.evidenceUrl)?'<a href="'+esc(entry.evidenceUrl)+'" target="_blank" rel="noopener noreferrer">'+esc(entry.evidenceLabel||'Degree requirement')+'</a>':esc(entry.evidenceLabel||'Degree requirement'))+'</td></tr>';
 }
 const clep=publishedClepMatch(plan,entry)||(()=>{for(const req of list(plan.model?.requirements)){if(!list(entry.requirementIds).includes(req.id)&&entry.requirementId!==req.id)continue;const option=list(req.options).find(item=>item.provider==='CLEP'&&item.evidence==='published');if(option)return{requirement:req,option};}return null;})();
 const prep=clep?membershipPrepDetails({school:plan.school,option:clep.option,requirement:clep.requirement}):'';
 return '<tr id="'+rowId+'" data-preview-provider="'+esc(atSchool?'university':'outside')+'" data-preview-source="'+esc(atSchool?'university':entry.provider)+'" data-preview-text="'+esc(searchText)+'" data-requirement-ids="'+esc(entry.requirementIds.join(' '))+'">'+done+'<th scope="row">'+requirement+'</th><td data-label="Proposed course">'+courseTitle+(entry.code?'<small>'+esc(entry.code)+'</small>':'')+(!atSchool&&entry.code&&transferHrefs.get(transferPath(entry.provider,entry.code,entry.title))?'<small><a class="public-plan-elsewhere" href="'+esc(transferHrefs.get(transferPath(entry.provider,entry.code,entry.title)))+'">Where else this course counts<span class="ds-visually-hidden">: '+esc(entry.provider+' '+entry.title)+'</span></a></small>':'')+prep+(!atSchool&&looksUnrelated(entry)?'<small class="public-plan-map-note">'+esc(schoolShort(plan.school))+'’s published transfer guidance accepts this course for this requirement.</small>':'')+'</td><td data-label="Source">'+esc(label)+(atSchool?'<small>'+(entry.kind==='universityRequired'?'University requirement':'Selected university coursework')+'</small>':'')+'</td><td data-label="'+(plan.unit==='competency units'?'Degree units':'Degree credits')+'" data-degree-credits="'+entry.credits+'">'+entry.credits+'</td><td data-label="Evidence">'+(https(entry.evidenceUrl)?'<a href="'+esc(entry.evidenceUrl)+'" target="_blank" rel="noopener noreferrer">'+esc(entry.evidenceLabel||'Course evidence')+'</a>':esc(entry.evidenceLabel||'Degree requirement'))+'</td></tr>';
}
function sectionHTML(section,plan,depth=0,parentTitle=''){
 const heading=depth?'h3':'h2',shared=list(section.sharedEntries).map(entry=>'<p class="public-plan-shared">'+esc(entry.requirements.map(req=>[req.code,req.title].filter(Boolean).join(' ')).join('; '))+' also fulfills this section. Its credits are counted in its primary section.</p>').join('');
 if(section.children?.length)return '<section class="public-plan-section" aria-labelledby="public-section-'+esc(section.id)+'"><'+heading+' id="public-section-'+esc(section.id)+'">'+esc(section.title)+' <span>'+section.credits+' '+esc(plan.unit)+'</span></'+heading+'>'+section.children.map(child=>sectionHTML(child,plan,depth+1,section.title)).join('')+shared+'</section>';
 const table=section.entries.length?'<div class="public-plan-table" tabindex="0" role="region" aria-label="'+esc((parentTitle&&parentTitle!==section.title?parentTitle+': ':'')+section.title)+' course choices"><table><thead><tr><th scope="col">Done</th><th scope="col">Degree requirement</th><th scope="col">Proposed course</th><th scope="col">Source</th><th scope="col">Degree '+(plan.unit==='competency units'?'units':'credits')+'</th><th scope="col">Evidence</th></tr></thead><tbody>'+section.entries.map(entry=>entryRow(entry,plan)).join('')+'</tbody></table></div>':'';
 return '<details class="public-plan-section public-plan-leaf" data-preview-section><summary><span>'+esc(section.title)+'</span><strong>'+section.credits+' '+esc(plan.unit)+'</strong></summary>'+table+shared+'</details>';
}
function publishedRate(model,estimate){
 const pricing=model.pricing,sources=new Map(list(model.sources).map(source=>[source.id,source]));
 if(!pricing||pricing.currency!=='USD'||!list(pricing.sourceIds).length||!pricing.sourceIds.every(id=>https(sources.get(id)?.url))||!https(pricing.sourceUrl)||!pricing.sourceIds.some(id=>sources.get(id)?.url===pricing.sourceUrl))return '';
 const money=value=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0}).format(value);
 const schedule=estimate?.rateSchedule,shown=schedule?.applied&&Number.isFinite(schedule.laterTermRate)?schedule.laterTermRate:pricing.amount;
 if(pricing.model==='subscription'&&Number.isFinite(shown))return '<p class="public-plan-rate">Published university rate: <strong>'+money(shown)+' per '+esc(pricing.period)+'</strong>.'+(schedule?.callout?' '+esc(schedule.callout):'')+' The number of paid terms depends on the work you finish. Outside courses and separate charges are additional. <a href="'+esc(pricing.sourceUrl)+'" target="_blank" rel="noopener noreferrer">See the rate source</a>.</p>';
 if(pricing.model==='banded-term'&&Number.isFinite(pricing.termRate))return '<p class="public-plan-rate">Published full-time university tuition: <strong>'+money(pricing.termRate)+' per '+esc(pricing.period)+'</strong> for '+pricing.bandMin+'–'+pricing.bandMax+' credits in the reviewed band. Fees, housing, meals and other charges are separate. <a href="'+esc(pricing.sourceUrl)+'" target="_blank" rel="noopener noreferrer">See the rate source</a>.</p>';
 return '';
}

function transferLimitNote(plan){
 const {externalMaxCredits,policyEvidence,creditSystem}=plan.model;
 const policy=policyEvidence?.externalMaxCredits;
 if(!Number.isFinite(externalMaxCredits)||externalMaxCredits<=0||externalMaxCredits<plan.outside||policy?.value!==externalMaxCredits)return '';
 if(policy.creditSystem&&policy.creditSystem!==creditSystem)return '';
 const source=list(plan.model.sources).find(item=>list(policy.sourceIds).includes(item.id)&&https(item.url));
 if(!source)return '';
 const limit=esc(externalMaxCredits)+' '+esc(plan.unit);
 const summary=plan.outside===externalMaxCredits?'This schedule reaches the overall transfer limit of <strong>'+limit+'</strong>.':'The overall transfer limit is <strong>'+limit+'</strong>. Outside courses have to fit the remaining degree requirements and residency rules.';
 return '<p class="public-plan-note public-plan-transfer-limit">'+summary+' <a href="'+esc(browserSourceUrl(source.url))+'" target="_blank" rel="noopener noreferrer">See the transfer policy</a>.</p>';
}

/** Source ids this plan actually cites (requirements, options, policies, pricing) — not every source in its shared school document. */
export function referencedSourceIds(model){
 const ids=new Set();
 const walk=(value,key='')=>{if(Array.isArray(value)){if(/sourceIds?$/i.test(key))value.forEach(id=>typeof id==='string'&&ids.add(id));else value.forEach(item=>walk(item));return;}if(!value||typeof value!=='object')return;for(const [name,item] of Object.entries(value)){if(name==='sources')continue;if(/sourceId$/i.test(name)&&typeof item==='string')ids.add(item);walk(item,name);}};
 walk(model);return ids;
}
const providerHosts=/(^|\.)(sophia\.org|study\.com|straighterline\.com|saylor\.org|collegeboard\.org|getcollegecredit\.com|ace\.org|nccrs\.org)$/i;
function sourceKind(source){let host='';try{host=new URL(source.url).hostname;}catch{}const text=[...(source.roles||[]),source.title,source.kind].join(' ');if(/receiving|partnership|transfer|agreement|equivalenc|articulation|course map/i.test(text)&&!/^(ACE|NCCRS)\b/.test(source.title||'')&&!/catalog: transfer ceiling/i.test(source.title||''))return 1;if(/^(ACE|NCCRS)\b/.test(source.title||'')||providerHosts.test(host))return 2;return 0;}
export function renderPublicPlan(plan,allPlans=[],careers=[]){
 const collect=section=>[...list(section.entries),...list(section.children).flatMap(collect)],providers=[...new Set(plan.view.sections.flatMap(collect).filter(entry=>entry.provider&&entry.provider!=='University').map(entry=>entry.provider))].sort((a,b)=>a.localeCompare(b));
 const unit=esc(plan.unit),related=allPlans.filter(other=>other.id!==plan.id&&other.school===plan.school).slice(0,4).map(other=>'<li><a href="'+esc(other.path)+'">'+esc(other.shortTitle)+' · '+esc(other.format)+'</a></li>').join('');
 const schoolHref=plan.schoolPath||'/schools/',start=firstPlanCourse(plan),summary=uniquePlanSummary(plan,start?.title||'');
 const creditSignal=creditPostSignalMarkup(plan.schoolId||'',planCourseKeys(plan));
 const graduation=list(plan.model.graduationRequirements).map(item=>'<li><strong>'+esc(item.title||item.id)+'</strong> '+esc(item.description||item.detail||'')+'</li>').join('');
 const graduationMinimum=plan.model.minimumDegreeCredits;
 const extendedSchedule=Number.isFinite(graduationMinimum)&&graduationMinimum>0&&graduationMinimum<plan.total;
 const scheduleNote=extendedSchedule?' '+esc(plan.model.coverageLabel||('The published graduation minimum is '+graduationMinimum+' '+plan.unit+'.')):'';
 const referenced=referencedSourceIds(plan.model),cited=list(plan.model.sources).filter(source=>https(source.url)&&referenced.has(source.id));
 const sourceGroups=[['University catalog and policies',[]],['Transfer agreements and course maps',[]],['Outside courses and credit recommendations',[]]];
 for(const source of cited)sourceGroups[sourceKind(source)][1].push(source);
 const sources=sourceGroups.filter(([,items])=>items.length).map(([title,items])=>'<li class="public-plan-source-group"><h3>'+esc(title)+' <span>('+items.length+')</span></h3><ul>'+items.map(source=>'<li><a href="'+esc(browserSourceUrl(source.url))+'" target="_blank" rel="noopener noreferrer">'+esc(source.title||source.id)+'</a></li>').join('')+'</ul></li>').join('');
 const range=costRange(plan),time=timeLabel(plan);
 const progress=plan.progress||buildPlanProgressModel(plan);
 const startTitle=start?start.title:'the first remaining course';
 const startDetail=start?(start.outside?start.provider:plan.school):'Open the course list';
 const stepOne=progress.calendarHref
  ? '<h2 id="plan-step-one-title">Check your deadline before paying</h2><p>New to UMPI? <a class="text-link" href="'+esc(progress.calendarHref)+'">Find your first session</a> and check when your credits must arrive. Already enrolled? Check your transfer evaluation before taking another course.</p>'
  : '<h2 id="plan-step-one-title">Start '+esc(startTitle)+'</h2><p>'+esc(startDetail)+' · See how this course fits your degree.</p>';
 const degreeTitle=plan.degree||plan.shortTitle;
 return '<article data-public-plan-id="'+esc(plan.id)+'" data-growth-plan="'+esc(plan.id)+'" data-plan-start-course="'+esc(startTitle)+'"><section class="site-container public-plan-hero"><p class="public-plan-school">'+esc(plan.school)+' · '+esc(plan.format)+'</p><h1>'+esc(degreeTitle)+'</h1><p class="page-lede">'+esc(summary)+'</p>'+
  '<section class="plan-step-one" aria-labelledby="plan-step-one-title"><p class="plan-step-one-kicker">Step 1: Do this today</p>'+stepOne+'<div class="public-plan-actions"><a class="site-button" href="'+esc(plan.useHref)+'">Use this plan</a><a class="text-link" href="#course-plan">See every course</a><a class="text-link" href="#email-this-plan">Email me this plan</a></div></section>'+
  creditSignal+
  '<dl class="plan-summary-strip"><div><dt>Estimated cost</dt><dd>'+(range?money(range.min)+'–'+money(range.max):'See details')+'</dd></div><div><dt>Estimated time</dt><dd>'+esc(time||'See details')+'</dd></div><div><dt>You can take outside</dt><dd>'+share(plan)+'%</dd></div></dl>'+
  '<div class="public-plan-mix-card"><div class="ds-split-track public-plan-mix-bar" aria-hidden="true"><span class="ds-split-outside" style="flex-grow:'+plan.outside+'"></span><span class="ds-split-school" style="flex-grow:'+plan.university+'"></span></div><dl class="public-plan-mix"><div class="is-outside"><dt>Outside courses</dt><dd>'+plan.outside+' <small>'+unit+'</small></dd></div><div class="is-school"><dt>At the university</dt><dd>'+plan.university+' <small>'+unit+'</small></dd></div><div class="is-total"><dt>'+(extendedSchedule?'Scheduled coursework':'Complete degree')+'</dt><dd>'+plan.total+' <small>'+unit+'</small></dd></div></dl></div>'+
  '<p class="public-plan-note">This plan starts from zero completed classes. Checked '+esc(plan.checkedOn)+'.'+scheduleNote+' These are degree '+(plan.unit==='competency units'?'competency units awarded by WGU':unit)+'.</p>'+transferLimitNote(plan)+'<p class="public-plan-note"><a href="'+esc(schoolHref)+'">'+esc(plan.school)+' transfer rules</a> · <a href="/how-it-works/">How we count these numbers</a></p>'+freshnessNoteHTML(plan.freshness)+'</section>'+
  planProgressMarkup(progress,plan.estimate)+
  (plan.estimate?.rateSchedule?.callout?'<p class="site-container public-plan-note">'+esc(plan.estimate.rateSchedule.callout)+'</p>':'')+
  (EstimateView.available(plan.estimate)?'<section class="site-container public-plan-estimates" aria-label="Planning costs and study pace"><details class="public-plan-fold"><summary>Estimated cost and time</summary><p>'+esc(plan.shortTitle||plan.degree)+' planning range: '+(range?money(range.min)+'–'+money(range.max):'see the school rate')+'. Before aid. Estimated time: '+esc(time||'see the course list')+'. Outside courses in this plan: '+plan.outside+' of '+plan.total+' '+esc(plan.unit)+'.</p><details class="plan-estimate-details"><summary>Rates, pace assumptions &amp; exclusions</summary><p>This range uses published tuition and the outside courses listed on this '+esc(plan.shortTitle||plan.degree)+' plan. It is not a complete cost of attendance. Pace, start dates, and course availability can change the total. <a href="/how-it-works/">How we count these numbers</a>.</p></details></details></section>':'')+
  '<section class="site-container" id="course-plan"><div class="public-plan-heading"><div><h2>Every course in '+esc(plan.shortTitle||plan.degree)+'</h2><p>Check off what you already finished in this '+esc(plan.school)+' plan.</p></div></div><div class="public-plan-tools" data-preview-tools><label class="public-plan-find"><span>Find a course</span><input type="search" data-preview-search placeholder="Course, code or provider" autocomplete="off" disabled></label><label><span>Show courses</span><select data-preview-filter disabled><option value="all">All courses</option><option value="outside">Outside courses</option><option value="university">At the university</option></select></label>'+(providers.length>1?'<label><span>Provider</span><select data-preview-source disabled><option value="">All providers</option>'+providers.map(name=>'<option value="'+esc(name)+'">'+esc(name)+'</option>').join('')+'</select></label>':'')+'<div class="public-plan-tool-actions"><button type="button" class="public-plan-tool-button" data-preview-toggle-all disabled>Expand all sections</button><button type="button" class="public-plan-tool-clear" data-preview-clear hidden>Clear filters</button></div></div><p data-preview-count role="status" aria-live="polite"></p>'+plan.view.sections.map(section=>sectionHTML(section,plan)).join('')+'<p class="public-plan-note">'+esc(plan.school)+' decides admission and credit for this plan.</p></section>'+
  '<section class="site-container public-plan-email-section" id="email-this-plan"><details class="public-plan-email-fold"><summary>Email me this plan</summary>'+planEmailMarkup({id:'plan-email-plan',source:publicPlanPath(plan),planId:plan.id,className:'public-plan-email'})+'</details></section>'+
  (graduation?'<section class="site-container public-plan-additional"><details class="public-plan-fold"><summary>Beyond the course list</summary><ul>'+graduation+'</ul></details></section>':'')+
  '<section class="site-container public-plan-sources"><details class="public-plan-fold"><summary>Catalog &amp; verification details</summary><p>'+esc(plan.school)+' · Catalog '+esc(plan.catalog)+' · Checked '+esc(plan.checkedOn)+'</p>'+studyFacts(plan,{includeTuition:!publishedRate(plan.model,plan.estimate)})+publishedRate(plan.model,plan.estimate)+'<details><summary>Sources for this plan ('+cited.length+')</summary><ul class="public-plan-source-groups">'+sources+'</ul></details></details></section>'+
  (careers.length?'<section class="site-container public-plan-related public-plan-careers"><h2>Jobs for this degree</h2><ul>'+careers.map(link=>'<li><a href="'+esc(link.href)+'">'+esc(link.label)+'</a></li>').join('')+'</ul></section>':'')+
  (related?'<section class="site-container public-plan-related"><h2>Other degrees at '+esc(plan.school)+'</h2><ul>'+related+'</ul><p><a href="'+esc(schoolHref)+'">See every published plan at '+esc(plan.school)+'</a></p></section>':'')+
  '<section class="site-container final-cta"><div><h2>Start '+esc(plan.shortTitle||plan.degree)+'</h2><p>Add the classes you already have.</p></div><div><a class="site-button" href="'+esc(plan.useHref)+'">Start this plan in my workspace</a></div></section></article>';
}

export function renderPublicPlanHub(plans,scope=null){
 const groups=new Map();for(const plan of plans){if(!groups.has(plan.school))groups.set(plan.school,[]);groups.get(plan.school).push(plan);}
 const ordered=[...groups].sort(([a,x],[b,y])=>y.length-x.length||a.localeCompare(b));
 const top=plans.reduce((best,plan)=>share(plan)>share(best)?plan:best,plans[0]);
 const facets=plans.map(planFacets);
 const key=top?'<details class="plan-hub-key" aria-label="How to read each plan"><summary class="plan-hub-key-label">How plans work</summary>'+creditSplit({outside:top.outside,university:top.university,total:top.total,schoolLabel:top.school,unit:top.unit,className:'ds-split-large'})+'<p class="plan-hub-key-note"><span class="ds-swatch ds-swatch-outside" aria-hidden="true"></span>Outside courses: Sophia, Study.com and other proposed sources. <span class="ds-swatch ds-swatch-school" aria-hidden="true"></span>Coursework at the university.</p><p class="plan-hub-key-example">Example: '+esc(top.school)+' '+esc(top.shortTitle)+' · '+esc(top.format)+'</p></details>':'';
 const count=(field,value)=>facets.filter(f=>Array.isArray(f[field])?f[field].includes(value):f[field]===value).length;
 const chip=(name,value,label,n)=>'<label class="plan-chip"><input type="checkbox" name="'+name+'" value="'+esc(value)+'"><span>'+esc(label)+'</span><small data-facet-count>'+n+'</small></label>';
 const group=(legend,name,options)=>options.length<2&&name!=='subject'?'':'<fieldset class="plan-facet" data-facet="'+name+'"><legend>'+legend+'</legend><div class="plan-chips">'+options.map(([value,label])=>chip(name,value,label,count(name==='subject'?'subjects':name,value))).join('')+'</div></fieldset>';
 const subjects=subjectAreas.filter(subject=>count('subjects',subject.id)).map(subject=>[subject.id,subject.label]);
 const levels=['associate','bachelor','master','doctorate'].filter(level=>count('level',level)).map(level=>[level,levelLabel[level]]);
 const schools=ordered.map(([school])=>[school,school]);
 const formatsOpt=[['online','Online'],['campus','On campus']].filter(([value])=>count('format',value));
 const paceOptions=[['self-paced','Self-paced'],['scheduled','Term-based']].filter(([value])=>count('pace',value));
 const pace=paceOptions.length?'<fieldset class="plan-facet" data-facet="pace"><legend>University study pace</legend><div class="plan-chips">'+paceOptions.map(([value,label])=>chip('pace',value,label,count('pace',value))).join('')+'</div></fieldset>':'';
 const cbe=count('cbe','1')?'<fieldset class="plan-facet" data-facet="cbe"><legend>Learning model</legend><div class="plan-chips">'+chip('cbe','1','Competency-based (CBE)',count('cbe','1'))+'</div></fieldset>':'';
 const billingOptions=[['per-credit','Per credit'],['subscription','Subscription'],['flat-term','Flat price per term'],['annual','Annual tuition']].filter(([value])=>count('billing',value));
 const shareOpt=[[0,'Any'],[50,'50%+'],[60,'60%+'],[70,'70%+']];
 const shareGroup='<fieldset class="plan-facet" data-facet="share"><legend>Outside credit</legend><div class="plan-segment">'+shareOpt.map(([value,label],i)=>'<label><input type="radio" name="share" value="'+value+'"'+(i===0?' checked':'')+'><span>'+label+'</span></label>').join('')+'</div></fieldset>';
 const budgetGroup='<fieldset class="plan-facet" data-facet="budget"><legend>Planning range up to</legend><div class="plan-chips">'+[[0,'Any budget'],[15000,'$15,000'],[25000,'$25,000'],[40000,'$40,000']].map(([value,label],i)=>'<label class="plan-chip"><input type="radio" name="budget" value="'+value+'"'+(i===0?' checked':'')+'><span>'+label+'</span></label>').join('')+'</div><p class="plan-facet-note">Before aid; living costs excluded. Study pace affects the range.</p></fieldset>';
 const subjectPills='<div class="plan-subject-pills" data-plan-subject-pills role="group" aria-label="Browse by subject">'+subjects.map(([value,label])=>'<button type="button" class="plan-subject-pill" data-plan-subject-pill="'+esc(value)+'">'+esc(shortSubjectLabels[value]||label)+'</button>').join('')+'</div>';
 const cards=[...plans].sort((a,b)=>share(b)-share(a)||(a.degree||a.shortTitle).localeCompare(b.degree||b.shortTitle));
 const library='<section class="site-container plan-library" data-plan-library data-no-step-trail aria-label="Degree plan library">'+
  '<div class="plan-library-bar" data-plan-toolbar><div class="plan-library-bar-inner">'+
   '<label class="plan-library-search">'+icon('search','plan-library-search-icon')+'<span class="sr-only">Search plans</span><input type="search" data-plan-search placeholder="Search by degree, school, or subject" autocomplete="off"></label>'+
   '<label class="plan-library-quick"><span>School</span><select data-plan-school-filter aria-label="Filter by school"><option value="">All schools</option>'+schools.map(([value,label])=>'<option value="'+esc(value)+'">'+esc(label)+'</option>').join('')+'</select></label>'+
   '<label class="plan-library-quick"><span>Degree area</span><select data-plan-subject-filter aria-label="Filter by degree area"><option value="">All degree areas</option>'+subjects.map(([value,label])=>'<option value="'+esc(value)+'">'+esc(label)+'</option>').join('')+'</select></label>'+
   '<label class="plan-library-sort"><span>Sort</span><select data-plan-sort aria-label="Sort plans"><option value="outside" selected>Most outside credit</option><option value="school">By school</option><option value="cost">Lowest estimate</option><option value="az">Degree A–Z</option></select></label>'+
   '<button type="button" class="plan-library-toggle" data-plan-filter-toggle aria-expanded="false" aria-controls="plan-filters">Filters<span data-plan-filter-count hidden></span></button>'+
  '</div>'+
  '<p class="plan-library-match" data-plan-count role="status" aria-live="polite">'+plans.length+' matching plans</p></div>'+
  '<div class="plan-library-body">'+
   '<form id="plan-filters" class="plan-library-filters" data-plan-filters hidden aria-label="Filter degree plans"><div class="plan-library-filters-head"><p>Filters</p><button type="button" class="plan-library-close" data-plan-filter-close aria-label="Close filters">×</button></div>'+
    group('Subject','subject',subjects)+shareGroup+group('Format','format',formatsOpt)+group('Degree level','level',levels)+pace+cbe+group('Tuition billing','billing',billingOptions)+budgetGroup+group('School','school',schools)+
    '<div class="plan-library-filters-foot"><button type="button" class="plan-library-clear" data-plan-clear>Clear all</button><button type="button" class="site-button plan-library-apply" data-plan-filter-close>Show plans</button></div></form>'+
   '<div class="plan-library-results"><div class="plan-library-summary"><ul class="plan-library-active" data-plan-active></ul><button type="button" class="plan-library-copy" data-plan-copy hidden>Copy link to this list</button></div>'+
    '<div class="plan-hub-groups" data-plan-results><div class="public-plan-cards">'+cards.map(plan=>renderPlanCard(plan,{heading:'h2'})).join('')+'</div></div>'+
    '<div class="plan-library-empty" data-plan-empty hidden><h2>No plans match these filters yet.</h2><p>Try a different school or degree area, or ask for the degree you have in mind.</p><div><button type="button" class="site-button secondary" data-plan-clear>Clear all filters</button><a class="text-link" href="/request-plan.html">Request a degree plan</a></div></div>'+
    '<button type="button" class="plan-library-more" data-plan-more hidden>Show more plans</button>'+
   '</div></div></section>';
 return '<section class="site-container page-intro plan-hub-intro"><div class="ds-rail-copy"><h1>Free transfer degree plans</h1><p class="page-lede">Pick a subject, then a school and degree, to see which Sophia, Study.com, and CLEP classes transfer before you enroll.</p>'+subjectPills+'</div></section>'+library+'<section class="site-container plan-hub-scope"><p>'+(scope?scope.total+' free plans at '+scope.schools+' schools. Each plan lists the degree requirements, university classes, and documented outside-course options.':'These plans have complete, source-backed course selections. More templates are inside the planner.')+'</p><ul class="plan-hub-stats"><li><strong>'+plans.length+'</strong> plans</li><li><strong>'+groups.size+'</strong> schools</li>'+(top?'<li><strong>Up to '+share(top)+'%</strong> through outside courses</li>':'')+'</ul><p class="plan-hub-more"><a href="/programs.html">'+(scope?'See all '+scope.total+' plans in the plan finder':'Browse available degree plans in the planner')+icon('arrow','ds-link-arrow')+'</a></p>'+key+'</section><section class="site-container final-cta"><div><h2>Looking for another degree?</h2><p>Browse all available templates, bring your own courses, or research a specific university degree.</p></div><div><a class="site-button" href="/programs.html">Browse available plans</a><a class="text-link" href="/import-courses.html">Use my courses</a></div></section>';
}
