/** Route and course examples use the actual planner, with no personal credit awards. */
const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
import {schoolMarkHTML} from './public-visuals.mjs';
import {renderSchoolCards,renderScholarshipsTeaser,illustrations} from './home-rise.mjs';
const inlineJSON=value=>JSON.stringify(value).replace(/</g,'\\u003c');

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

export function renderHome({cta,articleCard,guides,costSection='',example,estimate=null,schoolCards=[]}) {
  if(!example)throw Error('A source-backed route example is required.');
  const selected=example.choices.sophia;
  if(!Array.isArray(example.displayRows)||example.displayRows.length!==3)throw Error('The homepage needs its actual three-course worksheet.');
  const courseRows=(interactive=false)=>example.displayRows.map((row,index)=>'<tr><th scope="row"><strong>'+esc(row.code)+'</strong><span>'+esc(row.title)+'</span></th><td'+(interactive&&index===0?' data-home-course-provider':'')+'>'+esc(row.provider)+'</td><td>'+row.credits+'</td></tr>').join('');
  const money=value=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0}).format(value);
  const range=value=>value.min===value.max?String(value.min):value.min+'–'+value.max;
  const shownEstimate=estimate?.choices?.sophia;
  if(estimate&&(estimate.scope!=='plan-estimate'||!shownEstimate||Object.entries(example.choices).some(([id,choice])=>{const value=estimate.choices?.[id];return !value||value.outside!==choice.outside||value.university!==choice.university||![value.min,value.max,value.outsideMonths?.min,value.outsideMonths?.max,value.universityTerms?.min,value.universityTerms?.max].every(Number.isFinite)||value.min>value.max||value.min<=0;})))throw Error('The homepage estimate must match every course-choice scenario.');
  const questions=[
    ['Can I start without college credits?','Yes. Pick a degree, then add courses as you finish them.'],
    ['I already have credits. Where do I start?','<a href="/credit-matcher/">Match the credits you already have</a> to published degree plans, <a href="/import-courses.html">upload a transcript or spreadsheet</a>, or <a href="/credits-worth.html">estimate what your credits could save</a>.'],
    ['Can I earn credits in high school?','Explore <a href="/high-school/dual-enrollment/">college credit options</a> or <a href="/homeschool/">homeschool resources</a>.'],
    ['Can I finish on campus?','Yes. Look for on-campus plans in the degree finder.'],
    ['Who decides what transfers?','Your college makes the final decision. Each researched plan links to the school’s published requirements.'],
    ['What does DegreeSteps cost?','Building and saving a plan is free. You pay for courses, tuition and provider fees separately.']
  ];
  return `
<div class="home-route-hero home-steps-hero home-journey" data-home-steps data-home-route-example>
  <section class="home-step-card home-goal-chapter" id="home-step-1" data-home-step data-step-title="Find your degree" aria-labelledby="home-title"><div class="site-container home-journey-inner home-goal-layout">
    <div class="home-step-copy home-goal-copy">
      <h1 id="home-title" class="home-goal-title">Finish your degree faster for less</h1>
      <p class="home-journey-lede">Find affordable courses that could count toward your degree. Compare costs before you enroll.</p>
      <div id="home-resume" hidden></div>
      <div class="home-journey-start">
        <form class="home-search-form" action="/start.html" method="get" role="search" aria-label="Find a degree">
          <label for="home-search-q">What do you want to study?</label>
          <div class="home-search-field">
            <input id="home-search-q" name="q" type="search" autocomplete="off" enterkeyhint="search" placeholder="School or subject" aria-describedby="home-search-tip">
            <button type="submit" class="site-button home-search-submit">Show my options</button>
          </div>
          <span id="home-search-tip">Free to explore. No transcript needed.</span>
        </form>
        <div class="home-journey-actions">
          <a data-home-match href="/start.html?step=quiz">Help me choose</a>
          <a data-savings-open href="/compare/#estimate-savings">Estimate my savings</a>
          <a href="/import-courses.html">Use my courses</a>
        </div>
      </div>
    </div>
    <div class="home-step-visual home-route-example">
      <header class="home-route-example-heading">${schoolMarkHTML(example.school,'ds-school-mark home-route-school-mark')}<div><h2 id="home-steps-title">${esc(example.school)}</h2><p>${esc(example.degree)}</p><span>${esc(example.format)} · Example degree plan</span></div></header>
      <figure class="home-credit-allocation"><div class="home-outside-focus"><strong data-home-outside>${selected.outside}</strong><span class="home-outside-total">/ ${example.total}</span><span class="home-outside-label">credits through lower-cost courses</span></div><div class="home-allocation-track" data-home-mix-track role="img" aria-label="Proposed course mix: ${selected.outside} credits through outside courses plus ${selected.university} credits at Liberty equals ${example.total} degree credits. This is planned coursework, not completed credit." style="--n:${example.total}">${Array.from({length:example.total},(_,i)=>`<i class="${i<selected.outside?'o':'u'}" data-rise-mark></i>`).join('')}</div><figcaption><span>Sophia, Study.com, CLEP and others</span></figcaption></figure>
      <div class="home-route-finish"><span>Finish at Liberty</span><strong><span data-home-university>${selected.university}</span> credits</strong></div>
      ${shownEstimate?`<div class="home-route-costs" data-home-estimate><div class="home-route-cost-impact"><span>Estimated cost</span><strong data-home-estimate-range>${money(shownEstimate.min)}–${money(shownEstimate.max)}</strong><small>Before aid, books and living costs</small></div><a class="home-example-plan-link" href="${esc(example.previewUrl)}">See the plan</a></div>`:`<a class="home-example-plan-link" href="${esc(example.previewUrl)}">See the plan</a>`}
      <p class="home-example-note">Liberty decides which credits transfer.</p>
      <details class="home-step-research home-course-choice"><summary>Compare course options and timing</summary><label class="home-step-source-choice"><span>Course for ${esc(example.requirementCode)}</span><select data-home-course-choice disabled><option value="sophia">Sophia · ${esc(example.choices.sophia.title)}</option><option value="university">Liberty · ${esc(example.choices.university.title)}</option></select></label><div class="home-choice-description"><img data-home-provider-logo src="/images/brands/sophia.svg" width="106" height="30" loading="lazy" decoding="async" alt=""><strong data-home-choice-source>${esc(selected.provider)}</strong><span data-home-choice-title>${esc(selected.title)}</span><span data-home-self-paced-note>Self-paced course option</span></div><p class="home-build-feedback" data-home-route-feedback role="status" aria-live="polite">${example.total} credits accounted for. This writing choice keeps ${example.requirementCredits} credits outside Liberty.</p>
      ${shownEstimate?(()=>{const M=24,om=shownEstimate.outsideMonths,ut=shownEstimate.universityTerms,tl=shownEstimate.termLabel==='semester'?'semesters':'terms';
        const outside=Array.from({length:M},(_,i)=>i<om.min?'full':i<om.max?'maybe':'');
        const school=Array.from({length:M},(_,i)=>{const q=i%4;return i<ut.min*4?(q===3?'full end':'full'):i<ut.max*4?(q===3?'maybe end':'maybe'):(q===3?'end':'');});
        const ticks=a=>a.map(c=>`<i class="${c}"></i>`).join('');
        return `<div class="rise-ruler" data-rise-ruler><p class="rise-ruler-title">Time to finish <span class="rise-est">Estimate</span></p><div class="rise-ruler-lane"><p class="rise-ruler-label"><span><i class="o" aria-hidden="true"></i>Outside courses</span><span class="rise-ruler-value"><b data-home-estimate-outside>${range(om)}</b> months</span></p><div class="rise-ruler-track" aria-hidden="true">${ticks(outside)}</div></div><div class="rise-ruler-lane"><p class="rise-ruler-label"><span><i class="u" aria-hidden="true"></i>At Liberty</span><span class="rise-ruler-value"><b data-home-estimate-terms>${range(ut)}</b> ${tl}</span></p><div class="rise-ruler-track rise-ruler-school" aria-hidden="true">${ticks(school)}</div></div><div class="rise-ruler-axis" aria-hidden="true"><span>0</span><span>6</span><span>12</span><span>18</span><span>24 mo</span></div><p class="rise-ruler-note">Each tick is one month${shownEstimate.termLabel==='semester'?', counting one semester as 4 months':''}. Hatching shows the slower pace.</p></div>`;})():''}
      ${shownEstimate?`<p class="home-route-cost-note">The <a href="${esc(estimate.planUrl)}">starting plan</a> uses rates checked ${esc(estimate.checkedOn)}. Costs depend on your pace.</p>`:''}<p><a href="${esc(example.sourceUrl)}" target="_blank" rel="noopener">Official degree requirements</a> · Checked ${esc(example.checkedOn)}</p></details>
    </div>
  </div></section>
  <section class="home-step-card home-courses-chapter rise-how" id="home-step-2" data-home-step data-step-title="Choose your courses" aria-labelledby="home-step-title-2"><div class="site-container">
    <header class="rise-section-head"><div><h2 id="home-step-title-2">How it works</h2><p>Start with affordable courses. Finish with a degree from your university.</p></div></header>
    <ol class="rise-how-steps">
      <li class="rise-how-step"><div class="rise-how-art">${illustrations.plan}</div><p class="rise-how-num"><span>1</span></p><h3>Pick a degree</h3><p>Compare online and campus plans.</p></li>
      <li class="rise-how-step"><div class="rise-how-art">${illustrations.sources}</div><p class="rise-how-num"><span>2</span></p><h3>Match your credits</h3><p>Add past courses and see which requirements you still need.</p></li>
      <li class="rise-how-step"><div class="rise-how-art">${illustrations.degree}</div><p class="rise-how-num"><span>3</span></p><h3>Choose your courses</h3><p>See what you can take elsewhere and what stays at your school.</p></li>
    </ol>
    <div class="home-search-chips" role="group" aria-label="Popular subjects">${[['business','Business'],['psychology','Psychology'],['technology','IT'],['health','Healthcare'],['criminal-justice','Criminal justice']].map(([id,label])=>`<a class="home-search-chip" href="/start.html?subject=${id}">${label}</a>`).join('')}</div>
    <details class="rise-worksheet"><summary>See courses inside the Liberty example</summary><div class="home-step-visual home-course-match"><header><strong>Inside your course plan</strong><span>Real rows from this Liberty example</span></header><div class="home-plan-scroll" tabindex="0" role="region" aria-label="Actual courses from the proposed Liberty degree plan"><table class="home-plan-table"><thead><tr><th scope="col">Degree requirement</th><th scope="col">Take it with</th><th scope="col">Credits</th></tr></thead><tbody>${courseRows(true)}</tbody></table></div><a class="home-step-quiet-link" href="${esc(example.previewUrl)}">See the full starting plan</a></div></details>
  </div></section>
${renderSchoolCards(schoolCards)}
${renderScholarshipsTeaser(schoolCards)}
  <script type="application/json" id="home-route-example-data">${inlineJSON({...example,estimate})}</script>
</div>
<section class="home-credit-strip"><div class="site-container"><p>Courses and exams from</p><div><a class="provider-name" href="/credit-sources/sophia/">Sophia</a><a class="provider-name" href="/credit-sources/study-com/">Study.com</a><a class="provider-name" href="/credit-sources/straighterline/">StraighterLine</a><a class="provider-name" href="/credit-sources/clep/">CLEP</a><a class="home-text-link" href="/credit-sources/">More sources</a></div></div></section>
<section class="site-container home-proof-story"><div class="home-story-numbers" aria-label="The founder’s son transferred three years of coursework and finished one year on campus"><div><strong>3</strong><span>years transferred</span></div><div><strong>1</strong><span>year on campus</span></div></div><div class="home-story-copy"><h2>One year on campus</h2><p class="home-story-lede">Our founder’s son transferred three years of coursework to Liberty. He spent his final year on campus.</p><a class="home-text-link" href="/about/">Read our story</a><p class="home-story-source">Your timeline depends on your school and credits.</p></div></section>
<section class="site-container home-plan-tools" aria-label="Explore cost examples">${costSection?'<details class="home-tool-drawer home-cost-drawer"><summary><span><strong>What could transfer courses save you?</strong><small>A tuition calculator with generic examples</small></span></summary><p class="home-cost-example-note">Generic tuition examples at six colleges’ published rates, with editable assumptions. They are separate from the Liberty plan above.</p>'+costSection+'</details>':''}</section>
<section class="site-container home-reading"><header class="home-section-heading"><h2>Before you pay for a course</h2><a class="home-text-link" href="/guides/">Student guides</a></header><details class="home-guide-drawer"><summary>How transfer credit and accreditation work</summary><div class="home-reading-grid">${guides.slice(0,2).map(articleCard).join('')}</div></details><p>Choosing a major? <a class="home-text-link" href="/careers/">Explore careers by degree</a>.</p></section>
<section class="site-container home-questions"><header class="home-section-heading"><h2>Common questions</h2></header><div class="faq-list">${questions.map(([q,a])=>`<details><summary>${q}</summary><p>${a}</p></details>`).join('')}</div><a class="home-text-link" href="/faq/">All questions</a></section>
<section class="home-final"><div class="site-container"><div class="home-final-copy"><p class="home-goal-subtitle">Your degree. Within reach.</p>${cta('Find my fastest path','/start.html')}<small>Free to explore. Sign in to save your plan.</small></div></div></section>
`;
}
