/**
 * School landing pages (prototype): one public page per school that gathers the facts students ask about.
 * Content lives in content/school-landing/<id>.json and is hand-curated from sourced repo data.
 * Rules: a section with no data is left out; every figure names its sources; plan status stays visible.
 */
import {readFile, readdir, copyFile, mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {schoolMarkHTML} from './public-visuals.mjs';
import {SOURCE_FRESHNESS_DAYS} from './source-freshness.mjs';

const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const day=86400000;
const parseDay=value=>{const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value||''));return m?Date.UTC(+m[1],+m[2]-1,+m[3]):null;};
const addDays=(value,days)=>{const t=parseDay(value);return t===null?'':new Date(t+days*day).toISOString().slice(0,10);};
const formatDay=value=>{const t=parseDay(value);return t===null?'':new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'}).format(new Date(t));};

export async function loadSchoolLandings(root){
  const dir=resolve(root,'content/school-landing');
  const photoDir=resolve(dir,'photos');
  const photoOut=resolve(root,'dist/images/schools');
  await mkdir(photoOut,{recursive:true});
  const photoFiles=(await readdir(photoDir).catch(()=>[])).filter(name=>/\.(webp|avif|jpe?g|png)$/i.test(name));
  await Promise.all(photoFiles.map(file=>copyFile(resolve(photoDir,file),resolve(photoOut,file))));
  const files=(await readdir(dir).catch(()=>[])).filter(name=>name.endsWith('.json')).sort();
  const bySchool=new Map();
  for(const file of files){
    const data=JSON.parse(await readFile(resolve(dir,file),'utf8'));
    assert(data.school&&data.slug&&data.verdict&&data.primaryAction?.href,'School landing '+file+' needs school, slug, verdict and a primary action.');
    if(data.campusPhoto){
      const p=data.campusPhoto;
      assert(p.src&&p.alt&&p.width&&p.height&&p.credit?.author&&p.credit.license&&p.credit.sourceUrl&&p.credit.licenseUrl,'School landing '+file+' campus photo needs src, alt, dimensions and a credit with author, license and source.');
    }
    if(data.cityMap){
      const m=data.cityMap;
      assert(m.src&&m.alt&&m.width&&m.height&&m.caption&&Number.isFinite(m.lat)&&Number.isFinite(m.lon)&&m.zoom,'School landing '+file+' city map needs src, alt, dimensions, caption, lat, lon and zoom.');
      assert(Math.abs(m.lat)<=90&&Math.abs(m.lon)<=180,'School landing '+file+' city map coordinates are out of range.');
      assert(!m.srcset||m.sizes,'School landing '+file+' city map srcset needs sizes.');
    }
    const ids=new Set((data.sources||[]).map(s=>s.id));
    const refs=o=>{if(Array.isArray(o))o.forEach(refs);else if(o&&typeof o==='object'){for(const [k,v] of Object.entries(o)){if(k==='sourceIds')for(const id of v)assert(ids.has(id),'School landing '+file+' cites unknown source '+id);else refs(v);}}};
    refs(data);
    bySchool.set(data.school,data);
  }
  return bySchool;
}

function sourceIndex(data){
  const map=new Map((data.sources||[]).map((s,i)=>[s.id,{...s,n:i+1}]));
  return ids=>{
    const list=[...new Set(ids||[])].map(id=>map.get(id)).filter(Boolean);
    return list.length?'<sup class="sl-refs">'+list.map(s=>'<a href="#sl-source-'+s.n+'" aria-label="Source '+s.n+': '+esc(s.title)+'">['+s.n+']</a>').join('')+'</sup>':'';
  };
}

function section(id,title,inner,lead=''){
  return '<section class="site-container sl-section" id="'+id+'" aria-labelledby="'+id+'-title"><h2 id="'+id+'-title">'+esc(title)+'</h2>'+(lead?'<p class="sl-lead">'+esc(lead)+'</p>':'')+inner+'</section>';
}

function photoCredit(credit){
  if(!credit||!credit.author)return '';
  const author=credit.authorUrl?'<a href="'+esc(credit.authorUrl)+'" rel="noopener" target="_blank">'+esc(credit.author)+'</a>':esc(credit.author);
  const source=credit.sourceUrl?'<a href="'+esc(credit.sourceUrl)+'" rel="noopener" target="_blank">Wikimedia Commons</a>':'Wikimedia Commons';
  const license=credit.licenseUrl?'<a href="'+esc(credit.licenseUrl)+'" rel="noopener" target="_blank">'+esc(credit.license)+'</a>':esc(credit.license||'');
  return '<figcaption class="sl-hero-credit">Photo: '+author+' / '+source+'. '+license+(credit.changes?'. '+esc(credit.changes)+'.':'.')+'</figcaption>';
}
function campusPhoto(photo){
  if(!photo?.src||!photo.alt||!photo.width||!photo.height)return '';
  return '<figure class="sl-hero-photo"><img src="'+esc(photo.src)+'" alt="'+esc(photo.alt)+'" width="'+Number(photo.width)+'" height="'+Number(photo.height)+'" decoding="async">'+photoCredit(photo.credit)+'</figure>';
}
// Fallback header image for schools with no licensed photo: a static city map (OpenStreetMap tiles,
// rendered once and committed under content/school-landing/photos/) with a pin at the headquarters.
// A campusPhoto always wins, so adding a photo later replaces the map without removing cityMap.
function cityMap(map){
  if(!map?.src||!map.alt||!map.width||!map.height)return '';
  const responsive=map.srcset?' srcset="'+esc(map.srcset)+'" sizes="'+esc(map.sizes)+'"':'';
  const caption=map.caption?'<span class="sl-hero-map-place">'+esc(map.caption)+'</span> ':'';
  return '<figure class="sl-hero-photo sl-hero-map"><img src="'+esc(map.src)+'"'+responsive+' alt="'+esc(map.alt)+'" width="'+Number(map.width)+'" height="'+Number(map.height)+'" decoding="async"><figcaption class="sl-hero-credit">'+caption+'<span class="sl-hero-map-credit">'+(caption?'· ':'')+'<a href="https://www.openstreetmap.org/copyright" rel="noopener" target="_blank">© OpenStreetMap contributors</a></span></figcaption></figure>';
}
function hero(data,refs){
  const a=data.primaryAction,photo=campusPhoto(data.campusPhoto)||cityMap(data.cityMap);
  return '<section class="site-container sl-hero'+(photo?' has-photo':'')+'"><div class="sl-hero-copy"><div class="sl-hero-id">'+schoolMarkHTML(data.school,'ds-school-mark sl-mark')+'<h1>'+esc(data.school)+'</h1></div>'
    +'<p class="sl-verdict">'+esc(data.verdict)+'</p>'
    +'<div class="sl-hero-actions"><a class="site-button" href="'+esc(a.href)+'">'+esc(a.label)+'</a>'+(data.actionNote?'<p class="sl-action-note">'+esc(data.actionNote)+'</p>':'')+'</div></div>'+photo+'</section>';
}

function facts(data,refs){
  const items=(data.facts||[]).filter(f=>f.value);
  if(!items.length)return '';
  return '<section class="site-container sl-facts" aria-label="'+esc(data.shortName||data.school)+' key facts"><dl>'+items.map(f=>'<div class="sl-fact"><dt>'+esc(f.label)+'</dt><dd><strong>'+esc(f.value)+'</strong>'+(f.note?'<span>'+esc(f.note)+refs(f.sourceIds)+'</span>':'')+'</dd></div>').join('')+'</dl></section>';
}

function paths(data,refs,plans){
  const p=data.paths;
  if(!p||!(p.sources||[]).length)return '';
  const rows=p.sources.map(s=>'<li class="sl-path"><div class="sl-path-main"><h3>'+(s.href?'<a href="'+esc(s.href)+'">'+esc(s.name)+'</a>':esc(s.name))+'</h3>'+(s.count?'<p class="sl-path-count">'+esc(s.count)+'</p>':'')+'</div><div class="sl-path-cost">'+(s.cost?'<strong>'+esc(s.cost)+'</strong>':'')+(s.condition?'<span>'+esc(s.condition)+'</span>':'')+refs([...(s.sourceIds||[])])+'</div></li>').join('');
  const planLinks=(plans||[]).length?'<div class="sl-plan-links"><p>'+esc(p.plansLabel||('Our degree plans for '+(data.shortName||data.school)+' show which of these courses fit each requirement.'))+'</p><ul>'+plans.map(x=>'<li><a href="'+esc(x.href)+'">'+esc(x.title)+'</a>'+(x.status?' <span class="sl-status">'+esc(x.status)+'</span>':'')+'</li>').join('')+'</ul></div>':'';
  return section('sl-paths','Fastest and cheapest path here','<ul class="sl-paths">'+rows+'</ul>'+(p.notListed?'<p class="sl-note">'+esc(p.notListed)+'</p>':'')+planLinks,p.intro);
}

function table(d,refs){
  return '<div class="sl-table-wrap" role="region" tabindex="0" aria-label="'+esc(d.heading)+'"><table class="sl-table"><caption>'+esc(d.heading)+'</caption><thead><tr>'+d.columns.map((c,i)=>'<th scope="col"'+(i?'':' ')+'>'+esc(c)+'</th>').join('')+'</tr></thead><tbody>'+d.rows.map(r=>'<tr>'+r.map((c,i)=>i?'<td>'+esc(c)+'</td>':'<th scope="row">'+esc(c)+'</th>').join('')+'</tr>').join('')+'</tbody></table></div>'+(d.note?'<p class="sl-note">'+esc(d.note)+refs(d.sourceIds)+'</p>':'');
}

function scholarships(data,refs){
  const s=data.scholarships;
  if(!s||!(s.items||[]).length)return '';
  const cards=s.items.map(i=>'<li class="sl-sch"><h3>'+esc(i.name)+'</h3><p class="sl-sch-amount">'+esc(i.amount)+'</p>'+(i.amountNote?'<p class="sl-sch-sub">'+esc(i.amountNote)+'</p>':'')+'<dl><div><dt>Who qualifies</dt><dd>'+esc(i.who)+'</dd></div><div><dt>How to get it</dt><dd>'+esc(i.how)+refs(i.sourceIds)+'</dd></div></dl></li>').join('');
  const details=(s.details||[]).length?'<details class="sl-details"><summary>Scholarship amounts by GPA and details</summary>'+s.details.map(d=>d.rows?table(d,refs):'<div class="sl-detail-text"><h3>'+esc(d.heading)+'</h3><p>'+esc(d.text)+'</p></div>').join('')+'</details>':'';
  return section('sl-scholarships','Scholarships and discounts','<ul class="sl-sch-list">'+cards+'</ul>'+details,s.intro);
}

function prosCons(data,refs){
  const pros=data.pros||[],cons=data.cons||[];
  if(!pros.length&&!cons.length)return '';
  const col=(title,items,cls)=>items.length?'<div class="sl-pc '+cls+'"><h3>'+title+'</h3><ul>'+items.map(i=>'<li>'+esc(i.text)+refs(i.sourceIds)+'</li>').join('')+'</ul></div>':'';
  return section('sl-pros-cons','Pros and cons','<div class="sl-pc-grid">'+col('Pros',pros,'is-pro')+col('Cons',cons,'is-con')+'</div>');
}

function fit(data){
  const best=data.bestFor||[],not=data.notFor||[];
  if(!best.length&&!not.length)return '';
  const col=(title,items,cls)=>items.length?'<div class="sl-fit '+cls+'"><h3>'+title+'</h3><ul>'+items.map(i=>'<li>'+esc(i)+'</li>').join('')+'</ul></div>':'';
  return section('sl-fit','Who it’s best for','<div class="sl-fit-grid">'+col('Good fit',best,'is-best')+col('Probably not a fit',not,'is-not')+'</div>');
}

function programs(data,list){
  if(!list.length)return '';
  const row=p=>'<li class="sl-program"><span class="sl-program-title">'+esc(p.title)+'</span><span class="sl-program-links">'+p.links.map(l=>'<a href="'+esc(l.href)+'">'+esc(l.label)+'</a>').join('')+'</span>'+(p.status?'<span class="sl-status">'+esc(p.status)+'</span>':'')+'</li>';
  const visible=list.length>8?'<ul class="sl-programs">'+list.slice(0,6).map(row).join('')+'</ul><details class="sl-details"><summary>Show '+ (list.length-6) +' more programs</summary><ul class="sl-programs">'+list.slice(6).map(row).join('')+'</ul></details>'
    :'<ul class="sl-programs">'+list.map(row).join('')+'</ul>';
  return section('sl-programs','Programs',visible,data.programs?.intro);
}

function faq(data){
  const items=data.faq||[];
  if(!items.length)return {html:'',schema:null};
  return {
    html:section('sl-faq','Common questions','<div class="sl-faq">'+items.map(i=>'<details class="sl-details"><summary>'+esc(i.question)+'</summary><p>'+esc(i.answer)+'</p></details>').join('')+'</div>'),
    schema:{'@context':'https://schema.org','@type':'FAQPage',mainEntity:items.map(i=>({'@type':'Question',name:i.question,acceptedAnswer:{'@type':'Answer',text:i.answer}}))}
  };
}

function sources(data,asOf,researchNotes){
  const list=data.sources||[];
  const stale=list.filter(s=>{const t=parseDay(s.checkedOn),now=parseDay(asOf);return t===null||now-t>=SOURCE_FRESHNESS_DAYS*day;});
  const items=list.map(s=>{
    const recheck=addDays(s.checkedOn,SOURCE_FRESHNESS_DAYS);
    const t=parseDay(s.checkedOn),now=parseDay(asOf),due=t===null||now-t>=SOURCE_FRESHNESS_DAYS*day;
    return '<li id="sl-source-'+s.n+'"><a href="'+esc(s.url)+'" rel="noopener" target="_blank">'+esc(s.title)+'</a><span class="sl-source-date">Checked <time datetime="'+esc(s.checkedOn)+'">'+esc(formatDay(s.checkedOn))+'</time>'+(recheck?' · recheck by <time datetime="'+esc(recheck)+'">'+esc(formatDay(recheck))+'</time>':'')+(due?' · <strong class="sl-stale">needs recheck</strong>':'')+'</span></li>';
  }).join('');
  const summary='Sources and checked dates ('+list.length+')'+(stale.length?' · '+stale.length+' need recheck':'');
  const confirm='<aside class="editorial-note sl-confirm"><strong>Ask the school to evaluate your records.</strong><p>Degree plans, and what to confirm with the school before you transfer credit. Credit limits, degree placement, institutional-credit requirements and professional eligibility are separate decisions. Get the school’s written confirmation.</p>'+(data.requestPlanHref?'<p><a href="'+esc(data.requestPlanHref)+'">Request a degree plan at '+esc(data.shortName||data.school)+'</a></p>':'')+'</aside>';
  return '<section class="site-container sl-sources" id="sl-sources"><details class="sl-details"><summary>'+esc(summary)+'</summary><p class="sl-note">We recheck school sources every '+SOURCE_FRESHNESS_DAYS+' days. Amounts and rules can change; confirm with the school before you enroll.</p>'+(list.length?'<h3 class="sl-source-heading">Official &amp; supporting sources</h3>':'')+'<ol class="sl-source-list">'+items+'</ol>'+(researchNotes?'<div class="sl-research-notes">'+researchNotes+'</div>':'')+'</details>'+confirm+'</section>';
}

export function renderSchoolLanding(data,{origin,asOf,programs:programList=[],pathPlans=[],researchNotes='',schoolId='',voteHTML='',creditSignalHTML=''}={}){
  data={...data,sources:(data.sources||[]).map((s,i)=>({...s,n:i+1}))};
  const refs=sourceIndex(data);
  const f=faq(data);
  const dates=data.deadlines;
  const deadlines=dates?.rows?.length?section('sl-deadlines',dates.title,table(dates,refs),dates.intro):'';
  const signals=(voteHTML||creditSignalHTML)?'<section class="site-container sl-community" aria-label="Student votes and credit reports">'+(creditSignalHTML||'')+(voteHTML||'')+'</section>':'';
  const body='<div class="school-landing"'+(schoolId?' data-school-id="'+esc(schoolId)+'"':'')+'>'+hero(data,refs)+signals+facts(data,refs)+deadlines+paths(data,refs,pathPlans)+scholarships(data,refs)+prosCons(data,refs)+fit(data)+programs(data,programList)+f.html+sources(data,asOf,researchNotes)+'</div>';
  const college={'@context':'https://schema.org','@type':'CollegeOrUniversity',name:data.school,url:data.officialUrl,description:data.verdict,sameAs:data.officialUrl};
  return {body,schema:[college,...(f.schema?[f.schema]:[])]};
}
