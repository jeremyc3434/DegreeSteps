/** Public Transfer Credit Benchmark page. Figures come from published plans and transfer maps. */
import {BENCHMARK_PATH,BENCHMARK_DATA_PATH} from './citation-assets.mjs';
import {compareViewsNav} from './compare-views.mjs';

const esc=value=>String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));

export const WGU_TRANSFER_CAVEAT='WGU’s transfer ceiling is 75%, but some competencies in each degree cannot be transferred, and transfer work must be evaluated before the first term. The Project Management pathway lists 32 nontransferable competency units, so that degree’s limit is lower.';

function outsideLabel(school){
  if(school.outsideMin===school.outsideMax)return school.outsideMin+' '+school.unit;
  return school.outsideMin+'–'+school.outsideMax+' '+school.unit;
}

function topOutsideShare(benchmark){
  let best=null;
  for(const school of benchmark.schools){
    for(const plan of school.plans){
      if(!(plan.total>0)||plan.outside<=0)continue;
      const share=plan.outside/plan.total;
      if(!best||share>best.share||(share===best.share&&plan.outside>best.plan.outside))best={school,plan,share};
    }
  }
  return best;
}

// Keep this editorial example tied to the two reviewed plans. Drop it if the
// plans cease to be comparable, rather than substituting another major.
function wguComparison(benchmark){
  const school=benchmark.schools.find(row=>row.school==='Western Governors University');
  if(!school)return '';
  const plans=[
    '/degree-plans/wgu-cloud-and-network-engineering-b-s-amazon-web-services/',
    '/degree-plans/wgu-marketing/'
  ].map(path=>school.plans.find(plan=>plan.path===path));
  if(!plans.every(plan=>plan && plan.format==='Online' && plan.unit==='competency units' &&
    [plan.total,plan.outside,plan.university].every(Number.isFinite) &&
    plan.total>0 && plan.total===plans[0].total && plan.outside>=0 && plan.university>=0 &&
    plan.outside+plan.university===plan.total))return '';
  const [cloud,marketing]=plans;
  const gap=marketing.outside-cloud.outside;
  if(gap<=0 || !Number.isFinite(gap))return '';
  return '<h2>Two online WGU degrees, '+cloud.total+' competency units each</h2>'
    +'<p>Our Marketing plan uses '+gap+' more '+(gap===1?'unit':'units')+' of outside credit than our cloud engineering plan. Open either plan to see which requirements the courses could fill.</p>'
    +'<ul class="benchmark-takeaways">'+plans.map(plan=>
      '<li><a href="'+esc(plan.path)+'">'+esc(plan.title)+'</a> · <strong>'+plan.outside+' outside</strong> and '+plan.university+' at WGU</li>'
    ).join('')+'</ul>'
    +(school.checkedOn?'<p class="intro-note">Latest check across WGU plans and transfer maps '+esc(school.checkedOn)+'.</p>':'');
}

function providerLabel(school){
  return school.providers.length?school.providers.join(', '):'No verified outside-course matches in the published plans';
}

function schoolLink(school){
  const href=school.schoolPath||school.plansPath;
  return '<a href="'+esc(href)+'">'+esc(school.school)+'</a>';
}

export function benchmarkFaqs(benchmark){
  const zero=benchmark.schools.filter(school=>school.outsideMax===0).map(school=>school.school);
  return [
    ['What does this Transfer Credit Benchmark compare?','It compares DegreeSteps’ '+benchmark.publishedPlanCount+' published degree plans at '+benchmark.schoolCount+' schools: plan counts, the outside-credit range in those plans, published residency minimums, and credit providers with verified transfer-map matches.'],
    ['Does a higher outside-credit number mean my school will accept those credits?','No. The figures describe proposed coursework in published DegreeSteps plans. The receiving school evaluates your records and decides which credits apply.'],
    ['Why do some schools show 0 outside credits?',zero.length?zero.join(' and ')+' currently have published plans whose proposed routes keep the listed work at the university. That is the published plan total, not a claim that the school accepts no transfer credit of any kind.':'Every school in this benchmark currently has at least one published plan with proposed outside credit.'],
    ['Which credit providers are included?','Providers listed here are the ones with verified matches in the school transfer maps built from published plans: '+benchmark.providers.join(', ')+'.']
  ];
}

export function renderTransferCreditBenchmark(benchmark){
  const faqs=benchmarkFaqs(benchmark);
  const rows=benchmark.schools.map(school=>{
    const plans=school.plans.map(plan=>'<li><a href="'+esc(plan.path)+'">'+esc(plan.title)+'</a> · '+plan.outside+' outside + '+plan.university+' at the school = '+plan.total+' '+esc(plan.unit)+'</li>').join('');
    return '<tr>'
      +'<th scope="row">'+schoolLink(school)+'</th>'
      +'<td data-label="Published plans">'+school.publishedPlanCount+'</td>'
      +'<td data-label="Outside credit in plans">'+esc(outsideLabel(school))+'</td>'
      +'<td data-label="Residency minimum">'+esc(school.residencyLabel)+'</td>'
      +'<td data-label="Verified providers">'+esc(providerLabel(school))+'</td>'
      +'<td data-label="Open a plan"><a href="'+esc(school.plans[0]?.path||school.plansPath)+'">Open a plan</a></td>'
      +'</tr>'
      +'<tr class="benchmark-plan-row"><td colspan="6"><details><summary>'+esc(school.shortName)+' published plans ('+school.publishedPlanCount+')</summary><ul>'+plans+'</ul>'
      +(school.school==='Western Governors University'?'<p>'+esc(WGU_TRANSFER_CAVEAT)+'</p>':'')
      +'</details></td></tr>';
  }).join('');

  const top=topOutsideShare(benchmark);
  const plans=benchmark.schools.flatMap(school=>school.plans);
  const leaders=top?plans.filter(plan=>plan.total>0 && plan.outside/plan.total===top.share).length:0;
  const halfway=plans.filter(plan=>plan.total>0 && plan.outside*2>=plan.total).length;
  const body='<article class="benchmark-page">'
    +'<section class="site-container page-intro">'
    +'<p class="page-context">Transfer Credit Benchmark</p>'
    +'<h1>Compare transfer-credit plans at '+benchmark.schoolCount+' schools</h1>'
    +'<p class="page-lede">In <strong>'+halfway+' of '+plans.length+'</strong> published plans, outside courses or exams could cover at least half the degree. How much fits depends on your major.</p>'
    +'<p><a href="#benchmark-table-title">See the full '+benchmark.schoolCount+'-school data table</a></p>'
    +compareViewsNav('benchmark')
    +wguComparison(benchmark)
    +'<p class="intro-note">Your school decides each award. Before paying, ask which requirement the course would fill and how many units would count.</p>'
    +'<p class="intro-note">Latest check across all schools '+esc(benchmark.checkedOn||'unavailable')+'. Individual checks may be older. <a href="'+BENCHMARK_DATA_PATH+'">Download the figures</a>.</p>'
    +'</section>'
    +'<section class="site-container" aria-labelledby="benchmark-table-title">'
    +'<h2 id="benchmark-table-title">School comparison</h2>'
    +'<div class="benchmark-table-wrap" role="region" tabindex="0" aria-label="Transfer credit comparison by school">'
    +'<table class="benchmark-table"><caption>Published DegreeSteps plans, outside-credit ranges, residency minimums, and verified providers</caption>'
    +'<thead><tr><th scope="col">School</th><th scope="col">Published plans</th><th scope="col">Outside credit in plans</th><th scope="col">Residency minimum</th><th scope="col">Verified providers</th><th scope="col">Open a plan</th></tr></thead>'
    +'<tbody>'+rows+'</tbody></table></div>'
    +'</section>'
    +'<section class="site-container benchmark-notes">'
    +'<details><summary>How these figures are counted</summary>'
    +'<p>We count each published plan once, including plans with no outside credit. We check the halfway mark before rounding and use each plan’s own units. Schools with more plans carry more weight.</p>'
    +(top?'<p>'+(leaders>1?leaders+' plans tie for the highest share of outside credit. One example is ':'The highest share of outside credit is ')+'<strong>'+top.plan.outside+' of '+top.plan.total+' '+esc(top.plan.unit)+'</strong> in <a href="'+esc(top.plan.path)+'">'+esc(top.school.shortName+' '+top.plan.title)+'</a>.</p>':'')
    +'<p>Plan counts are the publication-ready DegreeSteps routes at each school. Outside-credit ranges are the proposed outside totals in those plans, in each school’s own credit unit. Residency minimums and transfer ceilings come from the same published curriculum models. Provider names come from verified transfer-map matches tied to those plans.</p>'
    +'<p>Quarter credits, semester credits, and WGU competency units are not converted into one another. A higher outside-credit total is not a ranking and not a promise of savings.</p>'
    +'<p>'+esc(WGU_TRANSFER_CAVEAT)+' WGU currently has '+benchmark.schools.find(school=>school.school==='Western Governors University')?.publishedPlanCount+' published plans in this benchmark.</p>'
    +'<p>Lone Star College and the University of New Hampshire College of Professional Studies are excluded from this published-plan set.</p>'
    +'</details>'
    +'<details><summary>Common questions</summary><div class="faq-list">'+faqs.map(([q,a])=>'<details><summary>'+esc(q)+'</summary><p>'+esc(a)+'</p></details>').join('')+'</div></details>'
    +'</section>'
    +'<section class="site-container final-cta"><div><h2>Open a plan for your school</h2><p>See every requirement, the proposed outside courses, and the work that stays at the university.</p></div><div><a class="site-button" href="/degree-plans/">Browse degree plans</a></div></section>'
    +'</article>';
  return {path:BENCHMARK_PATH,body,faqs};
}

export function benchmarkDatasetSchema(benchmark,origin){
  return {
    '@context':'https://schema.org',
    '@type':'Dataset',
    name:'DegreeSteps Transfer Credit Benchmark',
    description:'Published degree-plan counts, outside-credit ranges, residency minimums, and verified credit providers for '+benchmark.schoolCount+' schools.',
    url:origin+BENCHMARK_PATH,
    creator:{'@type':'Organization',name:'DegreeSteps',url:origin+'/'},
    dateModified:benchmark.checkedOn||undefined,
    license:origin+'/terms/',
    distribution:{'@type':'DataDownload',encodingFormat:'application/json',contentUrl:origin+BENCHMARK_DATA_PATH},
    variableMeasured:[
      {'@type':'PropertyValue',name:'Published plan count'},
      {'@type':'PropertyValue',name:'Outside credit in published plans'},
      {'@type':'PropertyValue',name:'Residency minimum'},
      {'@type':'PropertyValue',name:'Verified credit providers'}
    ]
  };
}
