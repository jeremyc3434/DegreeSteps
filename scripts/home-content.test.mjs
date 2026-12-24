import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {buildHomeExample,buildHomeEstimate,buildHomeFeaturedPlan,resolveHomePopularPlans,renderHome,HOME_FEATURED_PLAN_ID} from './home-content.mjs';
import {loadPublicPlans} from './public-plan-pages.mjs';
import {WGU_TRANSFER_CAVEAT} from './transfer-credit-benchmark.mjs';

const require=createRequire(import.meta.url),Planner=require('../dist/planner.js'),Estimate=require('../dist/plan-estimate-engine.js');
const registry=require('../dist/data/curriculum-registry.json');
const entry=registry.models.find(item=>item.id==='liberty-business-residential');
const pack=require('../dist/'+entry.path),program=(pack.models||[pack]).find(item=>item.id===entry.id);
const baseline=Object.values(require('../dist/data/baseline-index.json').baselines).find(item=>item.modelId===program.id&&item.pathwayId===program.id);
const example=buildHomeExample({program,baseline,Planner});
const rates=require('../dist/data/plan-estimate-rates.json'),index=require('../dist/data/plan-library-index.json');
const indexEntry=index.plans[program.id];
const estimate=buildHomeEstimate({example,program,baseline,Planner,Estimate,rates,indexEntry});
const publicPlans=await loadPublicPlans();
const featured=buildHomeFeaturedPlan({indexEntry:index.plans[HOME_FEATURED_PLAN_ID],plan:publicPlans.find(plan=>plan.path==='/degree-plans/wgu-accounting/')});
const popularPlans=resolveHomePopularPlans(publicPlans);
const savings=require('../dist/data/savings-assessment.json');
const html=renderHome({featured,popularPlans,savingsPlans:savings.plans});
const textOnly=value=>value.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim();

test('homepage rows reproduce actual baseline requirements and source choices, without completed awards',()=>{
 assert.deepEqual([example.choices.sophia.outside,example.choices.sophia.university,example.total],[83,37,120]);
 assert.equal(example.personalCreditsAwarded,0);
 assert.deepEqual(example.displayRows.map(row=>row.requirementId),['engl-101','engl-102','busi-490']);
 for(const row of example.displayRows){
  const requirement=program.requirements.find(item=>item.id===row.requirementId),saved=baseline.rows.find(item=>item.requirementId===row.requirementId),option=requirement.options.find(item=>item.id===saved.optionId);
  assert.equal(row.code,requirement.code);assert.equal(row.title,requirement.title);assert.equal(row.credits,saved.credits);
  assert.equal(row.provider,option.provider==='University'?program.school:option.provider);assert.equal(saved.status,'planned');
 }
});

test('a wrong provider, unsupported baseline option or completed record cannot become the public worksheet',()=>{
 for(const edit of [row=>row.provider='Another college',row=>row.optionId='unreviewed-option',row=>row.status='confirmed']){
  const changed=structuredClone(baseline);edit(changed.rows.find(item=>item.id==='engl-102'||item.requirementId==='engl-102'));
  assert.throws(()=>buildHomeExample({program,baseline:changed,Planner}),/actual, unfinished baseline/);
 }
});

test('the Liberty planning estimate still matches the plan page and finder',()=>{
 assert.equal(estimate.scope,'plan-estimate');assert.equal(estimate.planUrl,'/degree-plans/liberty-business-residential/');
 assert.deepEqual([estimate.choices.sophia.min,estimate.choices.sophia.max],[indexEntry.estimate.min,indexEntry.estimate.max]);
});

test('a different plan, mismatched course mix or estimate cannot become the homepage example',()=>{
 assert.throws(()=>buildHomeEstimate({example:{...example,modelId:'another-degree'},program,baseline,Planner,Estimate,rates,indexEntry}),/same Liberty campus degree/);
 const wrongMix=structuredClone(example);wrongMix.choices.university.university++;
 assert.throws(()=>buildHomeEstimate({example:wrongMix,program,baseline,Planner,Estimate,rates,indexEntry}),/estimate and proposed course mix disagree/);
 assert.throws(()=>buildHomeEstimate({example,program,baseline,Planner,Estimate,rates,indexEntry:{estimate:{min:1,max:2}}}),/equal the plan page and plan finder estimate/);
});

test('the homepage is short, action-first, and uses the published WGU Accounting numbers',()=>{
 const published=index.plans[HOME_FEATURED_PLAN_ID];
 assert.equal(featured.path,'/degree-plans/wgu-accounting/');
 assert.deepEqual([featured.outside,featured.university,featured.total],[published.start.outside,published.start.university,published.start.total]);
 assert.deepEqual([featured.estimateMin,featured.estimateMax],[published.estimate.min,published.estimate.max]);
 assert.deepEqual([featured.termsMin,featured.termsMax],[published.timing.universityTerms.min,published.timing.universityTerms.max]);
 assert.match(html,/<h1 id="home-title" class="home-goal-title">Finish your college degree faster and for less<\/h1>/);
 assert.equal((html.match(/<h1\b/g)||[]).length,1);
 assert.match(html,/href="\/start.html\?step=quiz">Find my plan in 60 seconds/);
 assert.match(html,/href="\/credit-matcher\/">Already have college credits\? Match them/);
 assert.match(html,/credits you can take outside/);
 assert.match(html,/Sophia, Study.com, or CLEP exams/);
 assert.match(html,/WGU Accounting/);
 assert(html.includes(String(featured.outside)+' of '+featured.total));
 assert(html.includes(new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0}).format(featured.estimateMin)));
 assert.match(html,/How it works/);
 assert.match(html,/Pick your degree/);
 assert.match(html,/Take approved classes first/);
 assert.match(html,/Transfer them in/);
 assert.equal((html.match(/home-popular-list[\s\S]*?<\/ul>/)[0].match(/<li\b/g)||[]).length,6);
 assert.match(html,/data-home-stack/);
 assert.match(html,/id="home-stack-plan"/);
 assert.match(html,/<select id="home-stack-plan"/);
 assert.match(html,/WGU Accounting – B.S./);
 assert.match(html,/>0 cr</);
 assert.match(html,/>30 cr</);
 assert.match(html,/>60 cr</);
 assert.match(html,/Published savings/);
 assert.doesNotMatch(html,/home-stack-path/);
 assert.match(html,/liberty-lynchburg\.webp/);
 assert.match(html,/Carson Collins/);
 assert.doesNotMatch(html,/Jeremy Collins|jeremy-collins/);
 for(const plan of popularPlans)assert(html.includes('href="'+plan.path+'"'),plan.slug);
 assert.equal((html.match(/<details\b/g)||[]).length,5);
 assert.match(html,new RegExp(WGU_TRANSFER_CAVEAT.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')));
 assert.match(html,/Lone Star College and the University of New Hampshire College of Professional Studies/);
 assert.doesNotMatch(html,/Keep the goal\. Change the cost\.|Start your path|Get oriented|Learn &amp; compare|One year on campus|Your degree\. Within reach|Find my fastest path/);
 assert.doesNotMatch(html,/\$29,314|\$43,176|liberty-business-residential/);
 const words=textOnly(html).split(' ').length;
 assert(words>=200&&words<=900,'homepage body stays short: '+words);
 assert.throws(()=>renderHome({}),/published featured degree plan/);
 assert.throws(()=>buildHomeFeaturedPlan({indexEntry:{published:true,page:'/degree-plans/other/'},plan:{path:'/degree-plans/other/'}}),/published WGU Accounting/);
});
