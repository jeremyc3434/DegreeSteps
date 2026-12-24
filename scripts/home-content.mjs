/** Route and course examples use the actual planner, with no personal credit awards. */
const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
import {schoolMarkHTML} from './public-visuals.mjs';
import {WGU_TRANSFER_CAVEAT} from './transfer-credit-benchmark.mjs';
const money=value=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0}).format(value);

export const HOME_FEATURED_PLAN_ID='wgu-catalog-358f1e10651bf3d8';
export const HOME_POPULAR_PLANS=Object.freeze([
  Object.freeze({slug:'wgu-accounting',label:'WGU Accounting',heroLabel:'WGU Accounting – B.S.'}),
  Object.freeze({slug:'wgu-computer-science',label:'WGU Computer Science',heroLabel:'WGU Computer Science'}),
  Object.freeze({slug:'wgu-information-technology',label:'WGU Information Technology',heroLabel:'WGU Information Technology'}),
  Object.freeze({slug:'umpi-ba-business-leadership',label:'UMPI Business Leadership',heroLabel:'UMPI Business Leadership'}),
  Object.freeze({slug:'snhu-ba-psychology',label:'SNHU Psychology',heroLabel:'SNHU Psychology'}),
  Object.freeze({slug:'liberty-business-finance-bs-online',label:'Liberty Business Finance',heroLabel:'Liberty Business Finance'})
]);

export function buildHomeExample({program,baseline,Planner}) {
  if(program?.id!=='liberty-business-residential'||baseline?.modelId!==program.id||baseline.summary?.totalCredits!==program.totalCredits)throw Error('The homepage needs its exact saved Liberty residential degree.');
  const requirement=program.requirements.find(row=>row.id==='engl-101'),sophia=requirement?.options.find(option=>option.provider==='Sophia'),university=requirement?.options.find(option=>option.provider==='University');
  if(!requirement||!sophia||!university)throw Error('The homepage needs both actual writing course options.');
  const scenario=option=>{
    const plan=Planner.generate(program,{providers:['Sophia','Study.com','CLEP'],allowConditional:true,priority:'transfer',completed:[],optionSelections:{[requirement.id]:option.id}});
    if(!plan.validation.academicCountsValid||plan.totals.accounted!==program.totalCredits||plan.totals.confirmed||plan.totals.reported)throw Error('The public example must be a complete proposed plan without personal credit awards.');
    return {optionId:option.id,provider:option.provider==='University'?program.school:option.provider,title:option.title,outside:plan.totals.external,university:plan.totals.institutional};
  };
  const choices={sophia:scenario(sophia),university:scenario(university)};
  if(choices.sophia.outside!==baseline.summary.transferCredits||choices.sophia.university!==baseline.summary.universityCredits)throw Error('The homepage and preloaded degree plan disagree.');
  const savedRows=new Map((baseline.rows||[]).map(row=>[row.requirementId,row]));
  const displayRows=['engl-101','engl-102','busi-490'].map(id=>{
    const row=program.requirements.find(item=>item.id===id),saved=savedRows.get(id),option=row?.options.find(item=>item.id===saved?.optionId);
    if(!row||!saved||!option||saved.status!=='planned'||saved.credits!==option.credits||saved.provider!==option.provider||saved.code!==option.code)throw Error('The homepage worksheet must use actual, unfinished baseline course choices.');
    return {requirementId:row.id,code:row.code,title:row.title,provider:option.provider==='University'?program.school:option.provider,credits:saved.credits};
  });
  if(displayRows[0].provider!==choices.sophia.provider)throw Error('The homepage writing choice must match its baseline course.');
  const source=program.sources.find(item=>item.id==='degree');if(!source?.url)throw Error('The homepage needs its official degree source.');
  return {modelId:program.id,school:program.school,degree:program.title,format:'On campus',total:program.totalCredits,requirementCode:requirement.code,requirementCredits:requirement.credits,choices,displayRows,sourceUrl:source.url,previewUrl:'/degree-plans/liberty-business-residential/',planUrl:'/portal.html?school=Liberty%20University&program=liberty-business-residential&format=campus',checkedOn:baseline.summary.checkedOn,personalCreditsAwarded:0};
}

/** The homepage cost line is this plan's own planning estimate: the plan-estimate engine run on the plan's saved starting
 * route (exactly as the plan page, the plan finder and plan-library-index.json compute it), once per writing choice. */
export function buildHomeEstimate({example,program,baseline,Planner,Estimate,rates,indexEntry}) {
  if(example?.modelId!=='liberty-business-residential'||program?.id!==example.modelId||baseline?.modelId!==program.id)throw Error('The homepage estimate must use the same Liberty campus degree as its example.');
  const requirement=program.requirements.find(row=>row.code===example.requirementCode);
  const providers=[...new Set(program.requirements.flatMap(row=>(row.options||[]).map(option=>option.provider)))].filter(provider=>provider&&provider!=='University');
  const saved=Object.fromEntries(baseline.rows.map(row=>[row.requirementId,row.optionId]));
  const choices=Object.fromEntries(Object.entries(example.choices).map(([id,choice])=>{
    const plan=Planner.generate(program,{providers,allowConditional:true,priority:'transfer',completed:[],optionSelections:{...saved,[requirement.id]:choice.optionId},optimizationNodeBudget:12000});
    if(plan.totals?.external!==choice.outside||plan.totals?.institutional!==choice.university)throw Error('The homepage estimate and proposed course mix disagree.');
    const value=Estimate.calculate({program,plan,rates});
    if(value?.available!==true||value.status!=='planning-range')throw Error('The homepage example needs a complete planning estimate.');
    const range=value.costs.knownRange,timing=value.timing;
    return [id,{min:range.min,max:range.max,outside:choice.outside,university:choice.university,outsideMonths:{...timing.outsideMonths},universityTerms:{...timing.universityTerms},termLabel:timing.termLabel}];
  }));
  const start=choices[Object.keys(choices).find(id=>example.choices[id].outside===baseline.summary.transferCredits)];
  if(!start||start.min!==indexEntry?.estimate?.min||start.max!==indexEntry?.estimate?.max)throw Error('The homepage estimate must equal the plan page and plan finder estimate.');
  return {scope:'plan-estimate',planUrl:example.previewUrl,checkedOn:rates.checkedOn,choices};
}

/** Featured homepage example comes only from a published plan-library row. */
export function buildHomeFeaturedPlan({indexEntry,plan}) {
  if(indexEntry?.published!==true||indexEntry.page!=='/degree-plans/wgu-accounting/')throw Error('The homepage featured example must be the published WGU Accounting plan.');
  if(!plan||plan.path!==indexEntry.page)throw Error('The homepage featured example must match the published WGU Accounting page.');
  const start=indexEntry.start,estimate=indexEntry.estimate,timing=indexEntry.timing;
  if(!start||start.outside+start.university!==start.total)throw Error('The featured plan credit mix must add up.');
  if(!estimate||![estimate.min,estimate.max].every(Number.isFinite)||estimate.min<=0||estimate.max<estimate.min)throw Error('The featured plan needs its published planning estimate.');
  if(!timing?.universityTerms||!Number.isFinite(timing.universityTerms.min)||!Number.isFinite(timing.universityTerms.max))throw Error('The featured plan needs its published term range.');
  return {
    id:HOME_FEATURED_PLAN_ID,
    school:plan.school||'Western Governors University',
    shortSchool:'WGU',
    degree:plan.shortTitle||plan.degree||'Accounting – B.S.',
    format:plan.format||'Online',
    path:indexEntry.page,
    outside:start.outside,
    university:start.university,
    total:start.total,
    unit:plan.unit||'competency units',
    estimateMin:estimate.min,
    estimateMax:estimate.max,
    termsMin:timing.universityTerms.min,
    termsMax:timing.universityTerms.max,
    termLabel:timing.termLabel||'6-month term',
    outsideMonthsMin:timing.outsideMonths?.min,
    outsideMonthsMax:timing.outsideMonths?.max,
    checkedOn:plan.checkedOn||indexEntry.checkedOn||''
  };
}

export function resolveHomePopularPlans(publicPlans=[]) {
  const bySlug=new Map(publicPlans.map(plan=>[plan.slug,plan]));
  return HOME_POPULAR_PLANS.map(item=>{
    const plan=bySlug.get(item.slug);
    if(!plan?.path)throw Error('Popular homepage plan is not published: '+item.slug);
    return {slug:item.slug,label:item.label,heroLabel:item.heroLabel||item.label,path:plan.path,school:plan.school,outside:plan.outside,university:plan.university,total:plan.total,unit:plan.unit,format:plan.format};
  });
}

export const HOME_FAQS=Object.freeze([
  ['Can I start if I have no college credits yet?','Yes. Pick a degree plan, then take approved Sophia, Study.com, or CLEP classes before you enroll. You do not need a transcript to look at a plan.'],
  ['I already have credits. Where do I start?','Use Match my credits to see which published degree plans accept the Sophia, Study.com, CLEP, or other listed courses you already finished.'],
  ['Who decides what transfers?','Your university decides. Each published plan links to the school’s requirements, and the school makes the final award. DegreeSteps does not award credit.'],
  ['What does DegreeSteps cost?','Looking up plans and matching credits is free. CLEP prep membership is $9.99 a month. Course fees, exam fees, and tuition are separate.']
]);

/** Real campus photos already licensed in content/school-landing. Maps are never used here. */
export const HOME_CAMPUS_PHOTOS=Object.freeze({
  'Liberty University':Object.freeze({src:'/images/schools/liberty-lynchburg.webp',alt:'Students on the Commons Lawn at Liberty University in Lynchburg, Virginia, with brick residence halls and the Vines Center behind.',width:1200,height:900}),
  'Thomas Edison State University':Object.freeze({src:'/images/schools/tesu-trenton.webp',alt:'The historic red-brick Kelsey Building of Thomas Edison State University on a street corner in Trenton, New Jersey.',width:1200,height:900})
});

const STEP_ICONS={
  pick:'<svg class="home-step-icon" viewBox="0 0 48 48" width="48" height="48" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="8" y="10" width="32" height="28" rx="4"/><path d="M16 20h16M16 26h10"/><circle cx="34" cy="32" r="6"/><path d="m32.2 32 1.4 1.4 2.6-2.8"/></svg>',
  classes:'<svg class="home-step-icon" viewBox="0 0 48 48" width="48" height="48" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 14h20v24H10z"/><path d="M18 10h20v24"/><path d="M16 22h8M16 28h8"/></svg>',
  transfer:'<svg class="home-step-icon" viewBox="0 0 48 48" width="48" height="48" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 30h18"/><path d="m20 24 8 6-8 6"/><path d="M14 14h20v8"/><path d="M28 10v12"/></svg>'
};

function photoFor(school){return HOME_CAMPUS_PHOTOS[school]||null;}
function fillBar(outside,total){
  const pct=total>0?Math.max(0,Math.min(100,Math.round(outside/total*100))):0;
  return `<span class="home-fill" aria-hidden="true"><span class="home-fill-transfer" style="width:${pct}%"></span></span>`;
}
function outsideLabel(outside,total){
  return `${outside} of ${total} credits you can take outside`;
}
function plainPace(value){
  return String(value||'').replace(/YourPace sessions/gi,'self-paced terms').replace(/competency units/gi,'credits');
}
function schoolMark(label){
  return String(label||'').split(' ')[0];
}
function savingsFor(path,savingsPlans){
  const row=(savingsPlans||[]).find(plan=>plan.page===path);
  if(!row?.fullCost||!row?.estimate)return null;
  return {fullMin:row.fullCost.min,fullMax:row.fullCost.max,estMin:row.estimate.min,estMax:row.estimate.max,saveMin:row.savings?.min,saveMax:row.savings?.max,pace:row.pace||''};
}

export function buildHomeStackModel({featured,popularPlans=[],savingsPlans=[]}={}) {
  const paths=popularPlans.map(plan=>{
    const savings=savingsFor(plan.path,savingsPlans);
    return {id:plan.slug,label:plan.label,heroLabel:plan.heroLabel||plan.label,path:plan.path,school:plan.school,shortSchool:(plan.label||'').split(' ')[0],format:plan.format||'',outside:plan.outside,university:plan.university??Math.max(0,plan.total-plan.outside),total:plan.total,unit:'credits',estimateMin:savings?.estMin??null,estimateMax:savings?.estMax??null,fullMin:savings?.fullMin??null,fullMax:savings?.fullMax??null,saveMin:savings?.saveMin??null,saveMax:savings?.saveMax??null,pace:plainPace(savings?.pace||'')};
  });
  const featuredSavings=savingsFor(featured.path,savingsPlans);
  return {
    featured:{
      id:'wgu-accounting',label:'WGU Accounting',heroLabel:'WGU Accounting – B.S.',path:featured.path,school:featured.school,shortSchool:featured.shortSchool,format:featured.format,outside:featured.outside,university:featured.university,total:featured.total,unit:featured.unit,
      estimateMin:featured.estimateMin,estimateMax:featured.estimateMax,fullMin:featuredSavings?.fullMin??null,fullMax:featuredSavings?.fullMax??null,saveMin:featuredSavings?.saveMin??null,saveMax:featuredSavings?.saveMax??null,
      termsMin:featured.termsMin,termsMax:featured.termsMax,pace:plainPace(featuredSavings?.pace||'')
    },
    paths,
    credits:[
      {id:'zero',label:'0 cr',held:0,total:120},
      {id:'thirty',label:'30 cr',held:30,total:120},
      {id:'sixty',label:'60 cr',held:60,total:120}
    ]
  };
}

export function renderHome({featured,popularPlans=[],savingsPlans=[]}={}) {
  if(!featured)throw Error('A published featured degree plan is required.');
  if(!Array.isArray(popularPlans)||popularPlans.length<4)throw Error('The homepage needs published popular degree plans.');
  const questions=HOME_FAQS;
  const stack=buildHomeStackModel({featured,popularPlans,savingsPlans});
  const featuredSavings=savingsFor(featured.path,savingsPlans);
  const maxCost=Math.max(featured.estimateMax,featuredSavings?.fullMax||featured.estimateMax);
  const transferWidth=Math.max(8,Math.round(featured.estimateMax/maxCost*100));
  const fullWidth=featuredSavings?Math.max(8,Math.round(featuredSavings.fullMax/maxCost*100)):100;
  const schoolCards=[
    {school:'Liberty University',href:'/schools/liberty-university/',plan:'/degree-plans/liberty-business-finance-bs-online/',label:'Liberty University'},
    {school:'Thomas Edison State University',href:'/schools/thomas-edison-state-university/',plan:'/degree-plans/',label:'Thomas Edison State University'}
  ];
  return `
<div class="home-route-hero home-steps-hero home-journey" data-home-steps data-home-route-example>
  <section class="home-step-card home-goal-chapter" id="home-step-1" data-home-step data-step-title="Find your degree" aria-labelledby="home-title"><div class="site-container home-journey-inner home-goal-layout">
    <div class="home-step-copy home-goal-copy">
      <h1 id="home-title" class="home-goal-title">Finish your college degree faster and for less</h1>
      <p class="home-journey-lede">Take low-cost online classes first, transfer them into an accredited online degree, and see your exact plan, cost, and first step.</p>
      <div id="home-resume" hidden></div>
      <div class="home-journey-start">
        <div class="home-primary-actions">
          <a class="site-button" data-home-match href="/start.html?step=quiz">Find my plan in 60 seconds</a>
        </div>
        <p class="home-quiet-help"><a class="home-secondary-link" href="/credit-matcher/">Already have college credits? Match them</a></p>
      </div>
    </div>
    <aside class="home-step-visual home-featured-plan home-stack-card" aria-labelledby="home-featured-title" data-home-stack>
      <header class="home-route-example-heading">${schoolMarkHTML(featured.school,'ds-school-mark home-route-school-mark')}<div><p class="home-featured-kicker">Published plan example</p><h2 id="home-featured-title">${esc(featured.shortSchool)} ${esc(featured.degree)}</h2><p data-stack-school-line>${esc(featured.school)} · ${esc(featured.format)}</p></div></header>
      <div class="home-stack-controls">
        <label class="home-stack-plan-label" for="home-stack-plan">Degree plan</label>
        <select id="home-stack-plan" class="home-stack-plan" data-stack-plan>
          ${stack.paths.map(plan=>`<option value="${esc(plan.id)}"${plan.path===featured.path?' selected':''}>${esc(plan.heroLabel||plan.label)}</option>`).join('')}
        </select>
        <div class="home-stack-credits" role="group" aria-label="Credits already held">
          ${stack.credits.map((preset,i)=>`<button type="button" class="home-stack-preset" data-stack-credits="${preset.held}" aria-pressed="${i===0?'true':'false'}">${esc(preset.label)}</button>`).join('')}
        </div>
      </div>
      ${featuredSavings&&Number.isFinite(featuredSavings.saveMin)?`<p class="home-stack-savings" data-stack-savings><span>Published savings</span><strong data-stack-savings-value>${money(featuredSavings.saveMin)}–${money(featuredSavings.saveMax)}</strong><span>vs finishing all credits at the university</span></p>`:`<p class="home-stack-savings" data-stack-savings hidden></p>`}
      <p class="home-stack-label" data-stack-caption>${esc(outsideLabel(featured.outside,featured.total))}</p>
      <div class="home-stack-track" data-stack-track role="img" aria-label="${featured.outside} transfer credits and ${featured.university} at the university">
        <span class="home-stack-transfer" data-stack-transfer style="width:${Math.round(featured.outside/featured.total*100)}%"></span>
        <span class="home-stack-school" data-stack-school style="width:${Math.round(featured.university/featured.total*100)}%"></span>
      </div>
      <p class="home-stack-legend"><span class="is-transfer">Transfer credits</span><span class="is-school">Finish at the university</span></p>
      <dl class="home-featured-stats">
        <div><dt>Credits you can take outside</dt><dd data-stack-outside>${featured.outside} of ${featured.total}</dd></div>
        <div><dt>Finish at ${esc(featured.shortSchool)}</dt><dd data-stack-university>${featured.university} credits</dd></div>
        <div><dt>Planning estimate</dt><dd data-stack-estimate>${money(featured.estimateMin)}–${money(featured.estimateMax)}</dd></div>
        <div><dt>Time at ${esc(featured.shortSchool)}</dt><dd data-stack-time>${featured.termsMin}–${featured.termsMax} six-month terms</dd></div>
      </dl>
      <div class="home-cost-chart" data-stack-chart>
        <p class="home-cost-chart-title">Estimated cost vs finishing all credits at the university</p>
        <div class="home-cost-row"><span>Transfer path</span><span class="home-cost-bar"><span data-stack-cost-transfer style="width:${transferWidth}%"></span></span><strong data-stack-cost-transfer-label>${money(featured.estimateMin)}–${money(featured.estimateMax)}</strong></div>
        ${featuredSavings?`<div class="home-cost-row"><span>All at the university</span><span class="home-cost-bar is-full"><span data-stack-cost-full style="width:${fullWidth}%"></span></span><strong data-stack-cost-full-label>${money(featuredSavings.fullMin)}–${money(featuredSavings.fullMax)}</strong></div>`:''}
      </div>
      <p class="home-example-note" data-stack-note>These numbers come from the published ${esc(featured.shortSchool)} Accounting plan. ${esc(featured.shortSchool)} decides which credits transfer. Estimate is before aid, books, and living costs.</p>
      <p><a class="home-example-plan-link" href="${esc(featured.path)}" data-stack-plan-link>See the ${esc(featured.shortSchool)} Accounting plan</a></p>
      <details class="home-featured-notes"><summary>Plan notes</summary>
        <p>${esc(WGU_TRANSFER_CAVEAT)}</p>
        <p>Lone Star College and the University of New Hampshire College of Professional Studies are excluded from this published-plan set.</p>
        ${Number.isFinite(featured.outsideMonthsMin)?`<p>Outside courses in this plan are estimated at ${featured.outsideMonthsMin}–${featured.outsideMonthsMax} months, then ${featured.termsMin}–${featured.termsMax} ${esc(featured.termLabel)}s at WGU.</p>`:''}
      </details>
      <script type="application/json" id="home-stack-data">${JSON.stringify(stack).replace(/</g,'\\u003c')}</script>
    </aside>
  </div></section>
  <section class="home-step-card home-courses-chapter" id="home-step-2" data-home-step data-step-title="How it works" aria-labelledby="home-step-title-2"><div class="site-container">
    <header class="rise-section-head"><div><h2 id="home-step-title-2">How it works</h2><p>Three steps most students follow.</p></div></header>
    <ol class="home-plain-steps home-visual-steps">
      <li><span>1</span>${STEP_ICONS.pick}<div><h3>Pick your degree</h3><p>Choose a published plan.</p></div></li>
      <li><span>2</span>${STEP_ICONS.classes}<div><h3>Take approved classes first</h3><p>Take low-cost online courses from approved credit providers like Sophia, Study.com, or CLEP exams.</p></div></li>
      <li><span>3</span>${STEP_ICONS.transfer}<div><h3>Transfer them in</h3><p>Finish remaining classes at the university.</p></div></li>
    </ol>
  </div></section>
</div>
<section class="home-campus-band" aria-labelledby="home-campus-title"><div class="site-container">
  <header class="home-section-heading"><h2 id="home-campus-title">Featured schools</h2><a class="home-text-link" href="/schools/">See schools</a></header>
  <ul class="home-campus-list">${schoolCards.map(card=>{const photo=photoFor(card.school);return `<li><a class="home-campus-card" href="${esc(card.href)}">${photo?`<img src="${esc(photo.src)}" alt="${esc(photo.alt)}" width="${photo.width}" height="${photo.height}" loading="lazy" decoding="async">`:''}<span class="home-campus-scrim"><strong>${esc(card.label)}</strong></span></a></li>`;}).join('')}</ul>
</div></section>
<section class="site-container home-popular" aria-labelledby="home-popular-title">
  <header class="home-section-heading"><h2 id="home-popular-title">Popular degree plans</h2><a class="home-text-link" href="/degree-plans/">See all degree plans</a></header>
  <p>These published plans show how many credits you can take outside before you enroll. Open a plan to see every class.</p>
  <ul class="home-popular-list">${popularPlans.map(plan=>{const savings=savingsFor(plan.path,savingsPlans);return `<li class="home-plan-card"><a href="${esc(plan.path)}"><span class="home-plan-mark">${esc(schoolMark(plan.label))}</span><strong>${esc(plan.label)}</strong>${fillBar(plan.outside,plan.total)}<span>${esc(outsideLabel(plan.outside,plan.total))}</span>${savings&&Number.isFinite(savings.saveMin)?`<span class="home-plan-save">Save ${money(savings.saveMin)}–${money(savings.saveMax)}</span>`:''}</a></li>`;}).join('')}</ul>
</section>
<section class="site-container home-search-later" aria-labelledby="home-search-title">
  <h2 id="home-search-title">Search for a school or subject</h2>
  <form class="home-search-form" action="/start.html" method="get" role="search" aria-label="Find a degree">
    <label for="home-search-q">School or subject</label>
    <div class="home-search-field">
      <input id="home-search-q" name="q" type="search" autocomplete="off" enterkeyhint="search" placeholder="School or subject" aria-describedby="home-search-tip">
      <button type="submit" class="site-button home-search-submit">Search</button>
    </div>
    <span id="home-search-tip">Free to use. No transcript needed to look around.</span>
  </form>
</section>
<aside class="site-container home-founder" aria-labelledby="home-founder-title">
  <p class="home-founder-kicker">DegreeSteps</p>
  <h2 id="home-founder-title">Carson Collins is a Liberty University student</h2>
  <p>He is the face of DegreeSteps and helps students map faster, lower-cost online bachelor’s degrees using accredited transfer credit. <a href="/authors/carson-collins/">Read more about Carson</a>.</p>
</aside>
<section class="site-container home-questions"><header class="home-section-heading"><h2>Common questions</h2></header><div class="faq-list">${questions.map(([q,a])=>`<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}</div></section>
<section class="home-final"><div class="site-container"><div class="home-final-copy"><h2>Ready to map your degree?</h2><p>Answer a few questions and see a plan, cost, and first step.</p><div class="home-primary-actions"><a class="site-button" href="/start.html?step=quiz">Find my plan in 60 seconds</a></div><p class="home-quiet-help"><a class="home-secondary-link" href="/credit-matcher/">Already have college credits? Match them</a></p></div></div></section>
`;
}
