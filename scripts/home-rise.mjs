/** Rise stage 2 homepage sections: school cards, how-it-works illustrations, scholarships teaser, trust lines.
 * Every figure comes from the published school landing files or the reviewed public plan set; nothing is estimated here. */
import {schoolMarkHTML} from './public-visuals.mjs';
import {SOURCE_FRESHNESS_DAYS} from './source-freshness.mjs';
const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const isBachelor=level=>/^bachelor/i.test(String(level||''));
const unitLabel=unit=>unit==='competency units'?'competency units':'credits';
const pct=plan=>Math.round(100*plan.outside/plan.total);

/** Reviewed public bachelor plans, grouped by school: count, best head start (share of the degree proposed through
 * lower-cost outside courses) and the range across that school's reviewed bachelor plans. */
export function reviewedBachelorPlansBySchool(publicPlans=[]){
  const bySchool=new Map();
  for(const plan of publicPlans){
    const level=plan.model?.level||plan.level;
    if(!isBachelor(level)||!(plan.total>0)||!(plan.outside>=0)||plan.outside>plan.total)continue;
    const row={slug:plan.slug,title:plan.shortTitle||plan.degree||plan.title,outside:plan.outside,university:plan.university,total:plan.total,unit:unitLabel(plan.unit),percent:pct(plan)};
    if(!bySchool.has(plan.school))bySchool.set(plan.school,[]);
    bySchool.get(plan.school).push(row);
  }
  const out=new Map();
  for(const [school,rows] of bySchool){
    rows.sort((a,b)=>b.percent-a.percent||b.outside-a.outside||a.slug.localeCompare(b.slug));
    out.set(school,{count:rows.length,best:rows[0],minPercent:Math.min(...rows.map(r=>r.percent)),maxPercent:Math.max(...rows.map(r=>r.percent))});
  }
  return out;
}

export function buildHomeSchoolCards({landings,publicPlans}){
  const reviewed=reviewedBachelorPlansBySchool(publicPlans);
  const cards=[...landings.values()].map(landing=>{
    const facts=Object.fromEntries((landing.facts||[]).map(f=>[f.label,f.value]));
    const items=landing.scholarships?.items||[];
    return {school:landing.school,shortName:landing.shortName||landing.school,slug:landing.slug,href:'/schools/'+landing.slug+'/',
      accreditation:facts.Accreditation||'',format:facts['Study format']||'',
      plans:reviewed.get(landing.school)||null,
      scholarships:(()=>{const offered=items.filter(it=>!/^not offered/i.test(String(it.amount||'')));return offered.length?{href:'/schools/'+landing.slug+'/#sl-scholarships',items:offered.map(it=>({name:it.name,amount:it.amount}))}:null;})()};
  });
  cards.sort((a,b)=>(b.plans?.best.percent??-1)-(a.plans?.best.percent??-1)||(b.plans?.count??0)-(a.plans?.count??0)||(b.scholarships?1:0)-(a.scholarships?1:0)||a.school.localeCompare(b.school));
  return cards;
}
export const scholarshipOrder=(a,b)=>a.school.localeCompare(b.school);

export function creditMarks(outside,total,{className=''}={}){
  const n=Math.max(0,Math.round(total)),o=Math.max(0,Math.min(n,Math.round(outside)));
  return '<div class="rise-marks'+className+'" style="--n:'+n+'" aria-hidden="true">'+Array.from({length:n},(_,i)=>'<i'+(i<o?' class="o"':'')+'></i>').join('')+'</div>';
}

export function renderTrustLines(){
  const items=['Regionally accredited schools only','School sources rechecked every '+SOURCE_FRESHNESS_DAYS+' days','Not affiliated with any school'];
  const check='<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false"><path d="M3 8.5l3.2 3L13 4.8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  return '<ul class="rise-trust" aria-label="Why you can rely on DegreeSteps">'+items.map(t=>'<li>'+check+'<span>'+esc(t)+'</span></li>').join('')+'</ul>';
}

/* Notion-like line illustrations: ink stroke, one orange accent, no filters. Decorative. */
const S='fill="none" stroke="#0b1220" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"';
const A='#EB6600';
const svg=(body,vb='0 0 240 160')=>'<svg class="rise-ill" viewBox="'+vb+'" aria-hidden="true" focusable="false">'+body+'</svg>';
export const illustrations={
  sources:svg('<path d="M88 61 L150 60" stroke="'+A+'" stroke-width="11" stroke-linecap="round"/>'
    +'<g '+S+'><path d="M66 18 L168 16 L171 140 L64 143 Z"/><path d="M78 32 L124 31"/>'
    +'<path d="M88 47 L154 46 M88 61 L150 60 M88 75 L156 74 M88 89 L140 88 M88 103 L148 102"/>'
    +'<path d="M75 46 l3 3 l5 -6 M75 60 l3 3 l5 -6 M75 74 l3 3 l5 -6"/><path d="M76 88 h6 M76 102 h6"/>'
    +'<circle cx="168" cy="114" r="17"/><path d="M180 126 L196 142"/></g>'),
  plan:svg((()=>{let cells='';for(let r=0;r<4;r++)for(let c=0;c<6;c++){const x=72+c*17,y=66+r*15;cells+=(r*6+c)<7?'<rect x="'+x+'" y="'+y+'" width="11" height="9" rx="2" fill="'+A+'"/>':'<path d="M'+x+' '+(y+9)+' L'+(x+11)+' '+(y+8)+'" '+S+'/>';}
    return cells+'<g '+S+'><path d="M58 36 L182 34 L184 134 L56 137 Z"/><path d="M58 54 L183 52"/><path d="M84 26 L85 44 M154 25 L155 43"/>'
    +'<path d="M190 118 C200 108 214 112 216 124 C218 136 204 142 194 136"/><path d="M203 118 L203 126 L209 129"/></g>';})()),
  degree:svg('<path d="M184 34 L208 42 L184 51 Z" fill="'+A+'" stroke="#0b1220" stroke-width="2" stroke-linejoin="round"/>'
    +'<g '+S+'><path d="M12 141 C70 138 170 143 228 139"/>'
    +'<path d="M36 140 L37 117 L101 115 L100 139"/><path d="M44 125 L92 124 M44 132 L80 131"/>'
    +'<path d="M100 115 L101 93 L152 92 L151 115"/><path d="M108 101 L144 100 M108 108 L131 107"/>'
    +'<path d="M151 92 L152 69 L199 68 L198 92"/><path d="M159 78 L190 77 M159 85 L178 84"/>'
    +'<path d="M184 69 L184 33"/><circle cx="124" cy="62" r="7"/>'
    +'<path d="M124 69 C123 75 122 80 122 85 M122 85 L116 92 M122 85 L129 91 M123 74 L113 79 M123 74 L133 66"/>'
    +'<path d="M210 26 L216 21 M214 34 L222 33 M202 20 L203 13"/></g>')
};

export function renderSchoolCards(cards,{featured=cards.filter(c=>c.plans).length||3}={}){
  if(!cards?.length)return '';
  const card=(c,more=false)=>{
    const meta=[c.accreditation?esc(c.accreditation)+' accredited':'',c.format?esc(c.format):''].filter(Boolean).join(' · ');
    const p=c.plans;
    const score=more&&!p?'':p?'<div class="rise-school-score"><span class="rise-school-score-label">Head start<sup><a href="#rise-head-start-note">1</a></sup></span><strong class="rise-school-score-value">'+p.best.percent+'<small>%</small></strong><span class="rise-school-score-of"><b>'+p.best.outside+' of '+p.best.total+'</b> '+esc(p.best.unit)+' via lower-cost courses · best plan: <a href="/degree-plans/'+esc(p.best.slug)+'/">'+esc(p.best.title)+'</a></span>'+creditMarks(p.best.outside,p.best.total)+'</div>'
      :'<div class="rise-school-score rise-school-score-none"><span class="rise-school-score-label">Head start<sup><a href="#rise-head-start-note">1</a></sup></span><strong class="rise-school-score-pending">No reviewed plan yet</strong><span class="rise-school-score-of">Shown when a reviewed bachelor’s plan is published</span></div>';
    const planLine=more||!p?'':'<p class="rise-school-plan"><span>'+p.count+' reviewed bachelor’s '+(p.count===1?'plan':'plans')+(p.count>1&&p.minPercent!==p.maxPercent?' · Head start '+p.minPercent+'–'+p.maxPercent+'% across them':'')+'</span></p>';
    const sch=c.scholarships?'<p class="rise-school-sch"><a href="'+esc(c.scholarships.href)+'">Scholarships and discounts</a></p>':'';
    return '<li class="rise-school-card'+(more?' rise-school-card-compact':'')+'"><div class="rise-school-head">'+schoolMarkHTML(c.school,'ds-school-mark rise-school-mark')+'<div><h3><a href="'+esc(c.href)+'">'+esc(c.school)+'</a></h3>'+(meta?'<p>'+meta+'</p>':'')+'</div></div>'+score+planLine+sch+'</li>';
  };
  return `
<section class="rise-schools" aria-labelledby="rise-schools-title"><div class="site-container">
  <header class="rise-section-head"><div><p class="rise-eyebrow">Schools</p><h2 id="rise-schools-title">Schools, with their head start</h2><p class="rise-section-lede">Each card opens that school’s page: transfer limits, tuition, scholarships and sources.</p></div><a class="rise-text-link" href="/schools/">All school pages</a></header>
  <ul class="rise-school-grid">${cards.slice(0,featured).map(card).join('')}</ul>
  ${cards.length>featured?`<details class="rise-more-schools"><summary>Show ${cards.length-featured} more school pages</summary><ul class="rise-school-grid">${cards.slice(featured).map(c=>card(c,true)).join('')}</ul></details>`:''}
  <p class="rise-footnote" id="rise-head-start-note"><sup>1</sup> Head start is a DegreeSteps measure, not a school rating: the share of a degree that our best reviewed bachelor’s plan proposes through lower-cost outside courses, before any credits you already have. It differs by degree. Your school decides which credits it accepts.</p>
</div></section>`;
}

export function renderScholarshipsTeaser(cards){
  const rows=(cards||[]).filter(c=>c.scholarships).sort(scholarshipOrder);
  if(!rows.length)return '';
  const row=c=>'<li><a class="rise-sch-row" href="'+esc(c.scholarships.href)+'"><span class="rise-sch-school">'+schoolMarkHTML(c.school,'ds-school-mark rise-sch-mark')+'<span>'+esc(c.school)+'</span></span><span class="rise-sch-items">'+c.scholarships.items.slice(0,2).map(it=>'<span><b>'+esc(it.name)+'</b> · '+esc(it.amount)+'</span>').join('')+(c.scholarships.items.length>2?'<span class="rise-sch-more">+'+(c.scholarships.items.length-2)+' more on the school page</span>':'')+'</span><span class="rise-sch-go" aria-hidden="true">→</span></a></li>';
  return `
<section class="rise-scholarships" aria-labelledby="rise-sch-title"><div class="site-container rise-sch-layout">
  <div class="rise-sch-copy"><p class="rise-eyebrow">Scholarships</p><h2 id="rise-sch-title">Scholarships and discounts, school by school</h2><p>Published awards, amounts and who qualifies, with the school’s own sources. Eligibility rules vary, so check each school’s page.</p></div>
  <ul class="rise-sch-list">${rows.map(row).join('')}</ul>
</div></section>`;
}
