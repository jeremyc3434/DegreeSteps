/** Review copy only. Reads the same public snapshot as the benchmark page,
 * never registers a public route, calls a publishing API or writes a file. */
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';

const origin = 'https://degreesteps.com';
const labels = value => typeof value === 'string' && value.trim() && !/[\x00-\x1f]/.test(value);
const validDay = value => value === null || (typeof value === 'string' &&
  /^\d{4}-\d\d-\d\d$/.test(value) && Number.isFinite(Date.parse(value)) &&
  new Date(value).toISOString().slice(0,10) === value);
const count = plans => plans.filter(plan => plan.outside * 2 >= plan.total).length;
const compare = (a,b) => a < b ? -1 : a > b ? 1 : 0;
const pct = (n,d) => (100 * (n / d)).toFixed(1) + '%';
function summarize(plans) {
  const qualifying = count(plans);
  return {qualifying, total:plans.length, percent:pct(qualifying, plans.length)};
}

// Pick the widest observed span across the threshold within a matched set.
// Never subtract raw units between schools, formats, units or plan sizes.
function matchedExample(plans) {
  const groups = new Map();
  for (const plan of plans) {
    const key = JSON.stringify([plan.school, plan.unit, plan.format, plan.total]);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(plan);
  }
  const pairs = [];
  for (const group of groups.values()) {
    group.sort((a,b) => a.outside - b.outside || compare(a.url,b.url));
    const low = group[0], high = group.at(-1);
    if (low.outside * 2 < low.total && high.outside * 2 >= high.total) {
      pairs.push({low, high, difference:high.outside - low.outside});
    }
  }
  return pairs.sort((a,b) => b.difference/b.low.total - a.difference/a.low.total ||
    compare(a.low.url,b.low.url))[0] ?? null;
}

export function buildResearchBrief(data) {
  assert(data?.kind === 'degreesteps-transfer-credit-benchmark' && data.version === 1,
    'Unsupported transfer benchmark.');
  assert(data.path === '/transfer-credit-benchmark/' && data.dataPath === '/data/transfer-credit-benchmark.json',
    'Expected public benchmark and dataset URLs.');
  assert(Array.isArray(data.schools) && data.schools.length && data.schoolCount === data.schools.length,
    'School denominator mismatch.');
  assert(Array.isArray(data.excludedSchools) && data.excludedSchools.every(labels), 'Invalid exclusions.');
  const schoolNames = new Set(), planUrls = new Set(), plans = [];
  const schools = data.schools.map(school => {
    assert(labels(school.school) && !schoolNames.has(school.school) && !data.excludedSchools.includes(school.school),
      'Invalid, duplicate or excluded school.');
    schoolNames.add(school.school);
    assert(Array.isArray(school.plans) && school.plans.length && school.publishedPlanCount === school.plans.length,
      'School plan denominator mismatch.');
    assert(validDay(school.checkedOn), 'Invalid school date.');
    const rows = school.plans.map(plan => {
      const {title, path, unit, format, outside, university, total} = plan;
      assert([title, unit, format].every(labels) && /^\/degree-plans\/[a-z0-9-]+\/$/.test(path) &&
        !planUrls.has(path), 'Invalid or duplicate public degree plan.');
      planUrls.add(path);
      assert([outside, university, total].every(n => Number.isFinite(n) && n >= 0) &&
        total > 0 && outside <= total && university <= total && Math.abs(outside + university - total) < 1e-8,
        'Outside and university amounts must add up to a positive plan total.');
      return {school:school.school, title, url:origin+path, unit, format, outside, university, total};
    });
    plans.push(...rows);
    return {school:school.school, latestCheck:school.checkedOn, ...summarize(rows)};
  });
  assert(data.publishedPlanCount === plans.length, 'Snapshot plan denominator mismatch.');
  const latestCheck = schools.map(row => row.latestCheck).filter(Boolean).sort().at(-1) ?? null;
  assert(data.checkedOn === latestCheck, 'Snapshot date does not match the latest school check.');
  const byFormat = [...new Set(plans.map(row => row.format))].sort().map(format =>
    ({format, ...summarize(plans.filter(row => row.format === format))}));
  const overall = summarize(plans);
  const mixed = schools.filter(row => row.qualifying > 0 && row.qualifying < row.total).length;
  return {
    schemaVersion:1, publicationAllowed:false, status:'editorial-review-only',
    title:'How often do outside courses cover at least half of a degree plan?',
    lead:overall.qualifying + ' of ' + overall.total + ' published DegreeSteps plans (' + overall.percent +
      ') model at least half of their required units as outside credit. At ' + mixed + ' of ' + schools.length +
      ' schools, published plans fall on both sides of that threshold.',
    benchmarkUrl:origin+data.path, dataUrl:origin+data.dataPath, latestCheck, excludedSchools:data.excludedSchools,
    overall, byFormat, schoolCount:schools.length, mixedSchoolCount:mixed, schools, example:matchedExample(plans),
    decision:'Open the plan for your exact program and catalog year. Before paying for an outside course, confirm which requirement it fills, how many units the school will award and which courses you must complete there.',
    method:'Count every published plan once, including plans with zero outside units. Compare twice the outside units with the plan total before rounding. Each plan uses its own units. Percentages count plans, so schools with more plans carry more weight.',
    limitations:[
      'These are modeled allocations. They do not establish a transfer maximum, ACE acceptance, a guaranteed award, or a student’s cost or completion time.',
      'The sample covers this DegreeSteps snapshot only. It can mix degree levels, delivery formats and credit systems. A format label alone does not establish self-paced study or proctoring rules.',
      'The latest check is the most recent contributing date. Individual plans and source policies can be older.'
    ]
  };
}

const md = text => text.replace(/[&<>]/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;'}[c]))
  .replace(/[\\*_\[\]|`]/g, '\\$&');
export function renderResearchBrief(brief) {
  const lines = ['**Editorial draft for review only**', '', '# '+brief.title, '', brief.lead, ''];
  if (brief.example) {
    const {low, high} = brief.example;
    lines.push('## Why the specific degree matters', '',
      'These plans at '+md(low.school)+' share the same format ('+md(low.format)+') and require '+
      low.total+' '+md(low.unit)+' each.', '');
    for (const plan of [low,high]) lines.push('- ['+md(plan.title)+']('+plan.url+') models '+plan.outside+
      ' outside '+md(plan.unit)+' ('+pct(plan.outside,plan.total)+') and '+plan.university+' at the university.');
    lines.push('', 'This example shows the widest percentage gap among pairs that cross the halfway mark and match on school, format, total and unit. It illustrates variation within a school and is not a typical outcome.', '');
  }
  lines.push(brief.decision, '', '## How the plans break down', '',
    '| Format | Plans with at least half outside | All plans | Share |', '| --- | ---: | ---: | ---: |');
  for (const row of brief.byFormat) lines.push('| '+md(row.format)+' | '+row.qualifying+' | '+row.total+' | '+row.percent+' |');
  lines.push('', '## Sources and limits', '', brief.method, '', ...brief.limitations.map(value => '- '+value));
  if (brief.excludedSchools.length) lines.push('- The benchmark excludes '+brief.excludedSchools.map(md).join(', ')+'.');
  lines.push('', 'Latest contributing check '+(brief.latestCheck ?? 'unavailable')+'. '+
    '[Read the benchmark]('+brief.benchmarkUrl+') or [inspect the source data]('+brief.dataUrl+').', '');
  return lines.join('\n');
}

async function main(args) {
  assert(!args.length || (args.length === 1 && args[0] === '--json'), 'Usage: node scripts/research-brief.mjs [--json]');
  const path = new URL('../dist/data/transfer-credit-benchmark.json', import.meta.url);
  const brief = buildResearchBrief(JSON.parse(await readFile(path,'utf8')));
  console.log(args.length ? JSON.stringify(brief,null,2) : renderResearchBrief(brief));
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch(error => { console.error(error.message); process.exitCode = 1; });
}
