import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {robotsTxt,AI_CITATION_CRAWLERS,buildTransferCreditBenchmark,renderLlmsTxt,BENCHMARK_PATH} from './citation-assets.mjs';
import {loadPublicPlans} from './public-plan-pages.mjs';
import {renderTransferCreditBenchmark,WGU_TRANSFER_CAVEAT} from './transfer-credit-benchmark.mjs';
import {loadSchoolLandings} from './school-landing.mjs';

test('robots.txt keeps private routes closed and does not block AI citation crawlers',()=>{
  const robots=robotsTxt('https://degreesteps.com');
  assert.match(robots,/User-agent: \*/);
  assert.match(robots,/Allow: \/llms\.txt/);
  assert.match(robots,/Disallow: \/portal\.html/);
  assert.match(robots,/Sitemap: https:\/\/degreesteps.com\/sitemap.xml/);
  assert.doesNotMatch(robots,/Disallow: \/\s*$/m);
  for(const agent of AI_CITATION_CRAWLERS){
    assert.match(robots,new RegExp('User-agent: '+agent));
    const block=robots.split('User-agent: '+agent)[1].split('User-agent:')[0];
    assert.match(block,/Allow: \//);
    assert.doesNotMatch(block,/Disallow: \/\s*$/m);
  }
});

test('the transfer credit benchmark uses published plans, excludes Lone Star and UNH CPS, and keeps the WGU caveat',async()=>{
  const [plans,index,landings]=await Promise.all([
    loadPublicPlans(),
    readFile(new URL('../content/transfer-maps/index.json',import.meta.url),'utf8').then(JSON.parse),
    loadSchoolLandings(new URL('..',import.meta.url).pathname)
  ]);
  const pages=new Set(['/schools/western-governors-university/','/schools/liberty-university/','/schools/purdue-global/']);
  const benchmark=buildTransferCreditBenchmark({publicPlans:plans,transferIndex:index,schoolLandings:landings,schoolPages:pages});
  assert.equal(benchmark.schoolCount,13);
  assert.equal(benchmark.publishedPlanCount,plans.length);
  assert.equal(benchmark.publishedPlanCount,index.totalPublishedPlans);
  assert.ok(benchmark.schools.every(school=>!/lone star|unh cps|college of professional studies/i.test(school.school)));
  const wgu=benchmark.schools.find(school=>school.school==='Western Governors University');
  assert.equal(wgu.publishedPlanCount,plans.filter(plan=>plan.school==='Western Governors University').length);
  const html=renderTransferCreditBenchmark(benchmark).body;
  assert.match(html,/Transfer Credit Benchmark/);
  assert.match(html,new RegExp(WGU_TRANSFER_CAVEAT.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')));
  assert.match(html,/Lone Star College and the University of New Hampshire College of Professional Studies/);
  const llms=renderLlmsTxt({origin:'https://degreesteps.com',benchmark,guides:[]});
  assert.match(llms,/https:\/\/degreesteps.com\/transfer-credit-benchmark\//);
  assert.match(llms,/https:\/\/degreesteps.com\/credit-matcher\//);
  assert.match(llms,new RegExp(String(benchmark.publishedPlanCount)+' published degree plans'));
  assert.match(llms,/Carson Collins/);
  assert.match(llms,/https:\/\/degreesteps.com\/authors\/carson-collins\//);
  assert.doesNotMatch(llms,/Jeremy Collins|jeremy-collins/);
  assert.equal(BENCHMARK_PATH,'/transfer-credit-benchmark/');
});
