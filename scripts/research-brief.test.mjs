import test from 'node:test';
import assert from 'node:assert/strict';
import {buildResearchBrief, renderResearchBrief} from './research-brief.mjs';

function plan(slug, outside, total, unit='quarter credits', format='Online') {
  return {title:slug, path:'/degree-plans/'+slug+'/', outside, university:total-outside, total, unit, format};
}
const school = (name, ...plans) => ({school:name, checkedOn:'2026-11-12', publishedPlanCount:plans.length, plans});
const benchmark = (...schools) => ({
  kind:'degreesteps-transfer-credit-benchmark', version:1, checkedOn:'2026-11-12',
  path:'/transfer-credit-benchmark/', dataPath:'/data/transfer-credit-benchmark.json',
  excludedSchools:['Excluded University'], schoolCount:schools.length, schools,
  publishedPlanCount:schools.reduce((sum,row) => sum + row.plans.length, 0)
});

test('counts plans before rounding, including zero, and keeps mixed units and format denominators separate', () => {
  const data = benchmark(school('A',plan('below',49.99,100),plan('half',50,100),plan('none',0,90)),
    school('B',plan('other',12,18,'competency units','On campus')));
  const before = structuredClone(data);
  const brief = buildResearchBrief(data);
  assert.deepEqual(data,before);
  assert.deepEqual(brief.overall,{qualifying:2,total:4,percent:'50.0%'});
  assert.deepEqual(brief.byFormat.map(row => [row.format,row.qualifying,row.total]),
    [['On campus',1,1],['Online',1,3]]);
  assert.equal(brief.mixedSchoolCount,1);
  assert.equal(brief.publicationAllowed,false);
  assert.match(renderResearchBrief(brief), /guaranteed award/);
});

test('selects a reproducible pair within one school, format, plan size and unit, with exact source links', () => {
  const rows = [plan('high',75,100),plan('low',40,100),plan('middle',44,100),plan('other',5,100,'semester credits'),
    plan('campus',1,100,'quarter credits','On campus'),plan('small',2,50)];
  const brief = buildResearchBrief(benchmark(school('A',...rows),school('B',plan('different',0,100))));
  assert.equal(brief.example.low.title,'low');
  assert.equal(brief.example.high.title,'high');
  assert.equal(brief.example.difference,35);
  assert.deepEqual(buildResearchBrief(benchmark(school('A',...rows.reverse()))).example,brief.example);
  const text = renderResearchBrief(brief);
  for (const link of [brief.benchmarkUrl, brief.dataUrl, brief.example.low.url, brief.example.high.url]) {
    assert(text.includes('('+link+')'));
  }
});

test('omits comparison when no matching pair exists and allows absent check dates', () => {
  const data = benchmark(school('A',plan('one',0,40),plan('two',70,100)));
  data.checkedOn = data.schools[0].checkedOn = null;
  const brief = buildResearchBrief(data);
  assert.equal(brief.example,null);
  assert.doesNotMatch(renderResearchBrief(brief), /widest percentage gap/);
  assert.match(renderResearchBrief(brief), /check unavailable/);
});

test('rejects inconsistent denominators, foreign links, duplicate plans, bad dates and nonconserving units', () => {
  const original = benchmark(school('A',plan('a',5,10),plan('b',6,10)));
  for (const mutate of [
    d => d.schoolCount++, d => d.publishedPlanCount++, d => d.schools[0].publishedPlanCount++,
    d => d.schools[0].plans[0].path = '//other.example/degree-plans/a/',
    d => d.schools[0].plans[1].path = d.schools[0].plans[0].path,
    d => d.schools[0].plans[0].outside = null, d => d.schools[0].plans[0].university++,
    d => d.schools[0].plans[0] = plan('bad',0,0), d => d.checkedOn = '2026-11-15',
    d => d.checkedOn = d.schools[0].checkedOn = '2026-02-30'
  ]) {
    const input = structuredClone(original);
    mutate(input);
    assert.throws(() => buildResearchBrief(input));
  }
});
