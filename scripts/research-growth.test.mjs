import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { InputError, parseCsv, parseSearchConsoleCsv, parseGrowthSummary, buildGrowthReport, renderMarkdown, parseArgs, runCli } from './research-growth.mjs';

// All fixtures are synthetic and in memory. No production data or network calls.
const dates = { start: '2026-11-25', end: '2026-11-26', exportedOn: '2026-11-27', asOf: '2026-11-27' };
const pages = 'Top pages,Clicks,Impressions,CTR,Position\nhttps://degreesteps.com/guides/transfer/,10,1000,1%,8\nhttps://degreesteps.com/schools/example/,20,500,4%,30';
const queries = 'Top queries,Clicks,Impressions,CTR,Position\nself paced degree,5,500,1%,9';
const dateCsv = 'Date,Clicks,Impressions,CTR,Position\n2026-11-25,1,100,99%,1\n2026-11-26,9,900,99%,9';
const parse = text => parseSearchConsoleCsv(text, dates);
const build = (options = {}) => buildGrowthReport({ ...dates, filters: 'none', exports: [parse(pages), parse(queries), parse(dateCsv)], ...options });
const eventRow = (extra = {}) => ({ day: '2026-11-25', event: 'landing_view', context: 'article', planId: '', detail: '', count: 17, ...extra });
const activityJson = (rows = [eventRow()], extra = {}) => JSON.stringify({ period: { start: dates.start, end: dates.end, days: 2 }, rows, events: [{ event: 'landing_view', count: 999999 }], methodology: { unit: 'aggregate events', uniquePeopleMeasured: false, conversionRateMeasured: false, visitorIdentifiersStored: false, privateRecordsIncluded: false }, ...extra });
const args = ['--gsc', '/private/Pages.csv', '--start', dates.start, '--end', dates.end, '--exported-on', dates.exportedOn, '--as-of', dates.asOf];

test('parses BOM, CRLF, commas, escaped quotes and multiline quoted cells', () => {
  const result = parse('\uFEFFTop queries,Clicks,Impressions,CTR,Position\r\n"degree, \"\"fast\"\"\npath",10,"1,000",1%,8.5\r\n');
  assert.equal(result.dimension, 'query');
  assert.equal(result.rows[0].value, 'degree, "fast"\npath');
  assert.equal(result.rows[0].impressions, 1000);
  assert.equal(result.rows[0].reportedCtr, 0.01);
});

test('preserves unknown values instead of converting them to zero', () => {
  const result = parse('Query,Clicks,Impressions,CTR,Position\nunknown,-,~,N/A,0');
  assert.deepEqual(result.rows[0], { value: 'unknown', clicks: null, impressions: null, reportedCtr: null, position: null });
  const report = build({ exports: [result] });
  assert.equal(report.rankings.queries.length, 0);
  assert.equal(report.sourceReports[0].insufficientMetricRows, 1);
});

test('accepts reordered headers and recomputes CTR from counts', () => {
  const result = parse('Impressions,Average position,Queries,Clicks,Average CTR\n1000,5,test degree,20,99%');
  const report = build({ exports: [result] });
  assert.equal(report.rankings.queries[0].ctr, 0.02);
});

test('rejects broken quoting, mismatched columns, archives and ambiguous headers', () => {
  for (const value of [
    'Query,Clicks,Impressions\n"open,1,100',
    'Query,Clicks,Impressions\n"closed"oops,1,100',
    'Query,Clicks,Impressions\nstray"quote,1,100',
    'Query,Clicks,Impressions\nshort,1',
    'Query,Page,Clicks,Impressions\nq,p,1,100',
    'Query,Clicks,Clicks,Impressions\nq,1,1,100',
    'Query,Private notes,Clicks,Impressions\nq,private,1,100',
    'PK\u0003\u0004zipped',
  ]) assert.throws(() => parse(value), InputError);
});

test('rejects malformed, unsafe, impossible and locale-ambiguous metrics', () => {
  for (const value of ['-1', '1.5', '1e2', 'NaN', '9007199254740992', 'Infinity', '1 000']) {
    assert.throws(() => parse(`Query,Clicks,Impressions\nq,${value},100`), InputError);
  }
  assert.throws(() => parse('Query,Clicks,Impressions\nq,101,100'), /more clicks/);
  assert.throws(() => parse('Query,Clicks,Impressions,CTR\nq,1,100,25'), /percent sign/);
  assert.throws(() => parse('Query,Clicks,Impressions,Position\nq,1,100,-2'), InputError);
});

test('validates real dates, duplicate dimensions and site property', () => {
  assert.throws(() => parseSearchConsoleCsv(dateCsv, { start: '2026-02-30', end: dates.end }), InputError);
  assert.throws(() => parse('Date,Clicks,Impressions\n2026-11-24,1,100'), /outside/);
  assert.throws(() => parse('Query,Clicks,Impressions\nq,1,100\nq,2,100'), /repeats/);
  for (const url of ['https://example.com/guides/x/', 'https://degreesteps.com.evil.example/guides/x/', 'https://person:secret@degreesteps.com/guides/x/', 'https://degreesteps.com:8443/guides/x/', 'file:///guides/x/']) {
    assert.throws(() => parse(`Page,Clicks,Impressions\n${url},1,100`), InputError);
  }
});

test('enforces CSV byte and row limits before report generation', () => {
  assert.throws(() => parseCsv('x'.repeat(2 * 1024 * 1024 + 1)), /2 MiB/);
  const value = 'Query,Clicks,Impressions\n' + Array.from({ length: 5001 }, (_, i) => `q${i},1,100`).join('\n');
  assert.throws(() => parseCsv(value), /5,000/);
});

test('only Date rows supply headline metrics; weighted position and CTR use counts', () => {
  const report = build();
  assert.equal(report.headline.clicks, 10);
  assert.equal(report.headline.impressions, 1000);
  assert.equal(report.headline.ctr, 0.01);
  assert.equal(report.headline.approximatePosition, 8.2);
  assert.equal(report.headline.completePeriod, true);
  assert.equal(build({ exports: [parse(pages)] }).headline, null);
});

test('missing Date metrics and partial periods remain explicitly incomplete', () => {
  const report = build({ exports: [parse('Date,Clicks,Impressions,Position\n2026-11-25,-,100,-')] });
  assert.equal(report.headline.clicks, null);
  assert.equal(report.headline.ctr, null);
  assert.equal(report.headline.approximatePosition, null);
  assert.equal(report.headline.completePeriod, false);
  assert.ok(report.warnings.some(value => value.includes('does not cover every')));
});

test('refuses to sum overlapping exports of the same dimension', () => {
  assert.throws(() => build({ exports: [parse(pages), parse(pages)] }), /More than one page/);
});

test('rankings are deterministic, thresholded and limited independently', () => {
  const rows = [
    'https://degreesteps.com/guides/b/,0,100,0%,8',
    'https://degreesteps.com/guides/a/,0,100,0%,8',
    'https://degreesteps.com/guides/too-small/,0,19,0%,8',
  ];
  const header = 'Page,Clicks,Impressions,CTR,Position\n';
  const first = build({ exports: [parse(header + rows.join('\n'))], limit: 1 });
  const second = build({ exports: [parse(header + rows.toReversed().join('\n'))], limit: 1 });
  assert.deepEqual(first.rankings, second.rankings);
  assert.equal(first.rankings.pages[0].target, 'https://degreesteps.com/guides/a/');
  assert.equal(first.sourceReports[0].eligibleRows, 2);
  assert.equal(first.sourceReports[0].belowThresholdRows, 1);
});

test('withholds parameterized/private URLs and likely query identifiers without echoing them', () => {
  const report = build({ exports: [
    parse('Page,Clicks,Impressions\nhttps://degreesteps.com/guides/safe/,1,100\nhttps://degreesteps.com/guides/safe/?email=private%40example.test,1,100\nhttps://degreesteps.com/guides/safe/#private-token,1,100\nhttps://degreesteps.com/owner.html,1,100\nhttps://staging.degreesteps.com/guides/draft/,1,100\nhttps://degreesteps.com/guides/person%40example.test/,1,100'),
    parse('Query,Clicks,Impressions\nprivate@example.test,1,100\nstudent id:123456789,1,100\n+1 212 555 0199,1,100\n120 credits online degree,1,100'),
  ] });
  assert.equal(report.rankings.pages.length, 1);
  assert.equal(report.rankings.queries.length, 1);
  assert.equal(report.sourceReports[0].withheldRows, 5);
  assert.equal(report.sourceReports[1].withheldRows, 3);
  for (const text of [JSON.stringify(report), renderMarkdown(report)]) {
    for (const secret of ['private@example.test', 'private%40', 'private-token', 'owner.html', '0199', 'person%40']) assert.ok(!text.includes(secret));
  }
});

test('Markdown escapes hostile query text instead of rendering HTML, images or extra rows', () => {
  const report = build({ exports: [parse('Query,Clicks,Impressions\n"<script>alert(1)</script> | ![x](https://example.test)",1,100')] });
  const output = renderMarkdown(report);
  assert.ok(output.includes('&lt;script&gt;'));
  assert.ok(!output.includes('<script>'));
  assert.ok(!output.includes('![x]('));
  assert.ok(output.includes('\\|'));
});

test('aggregate endpoint rows are used once, ignoring its redundant event totals', () => {
  const activity = parseGrowthSummary(activityJson([
    eventRow({ count: 17, planId: 'synthetic-public-plan-a' }),
    eventRow({ count: 5, planId: 'synthetic-public-plan-b' }),
  ]));
  const report = build({ activity });
  assert.deepEqual(report.activity.contexts, [{ context: 'article', counts: { landing_view: 22 } }]);
  assert.ok(!JSON.stringify(report).includes('synthetic-public-plan'));
  assert.ok(!JSON.stringify(report).includes('999999'));
  assert.ok(!JSON.stringify(activity).includes('planId'));
});

test('aggregate input rejects identity fields, raw rows, duplicates and unknown contract values', () => {
  for (const row of [
    eventRow({ email: 'private@example.test' }), eventRow({ userId: 'private' }),
    eventRow({ sessionId: 'private' }), eventRow({ url: '/private' }),
    eventRow({ event: 'private free text' }), eventRow({ context: 'student-name' }),
    eventRow({ count: '3' }), eventRow({ count: -1 }), eventRow({ count: 1000001 }),
    eventRow({ count: 1.5 }), eventRow({ day: '2026-11-24' }),
    eventRow({ detail: 'private' }), eventRow({ planId: 'bad@example.test' }),
    eventRow({ plan_id: 'duplicate-alias' }),
    eventRow({ event: 'save_failed', context: 'article' }),
    eventRow({ event: 'assessment_results', planId: 'unpermitted' }),
    eventRow({ context: 'homeschool', planId: 'unpermitted' }),
  ]) assert.throws(() => parseGrowthSummary(activityJson([row])), InputError);
  assert.throws(() => parseGrowthSummary(activityJson([eventRow(), eventRow()])), /repeats/);
  assert.throws(() => parseGrowthSummary(activityJson([], { users: [] })), /unsupported fields/);
  assert.throws(() => parseGrowthSummary(activityJson([], { methodology: { privateRecordsIncluded: true } })), /Private records/);
  assert.throws(() => parseGrowthSummary('[]'), InputError);
  assert.throws(() => parseGrowthSummary('{'), InputError);
});

test('activity range validates dates and its 90-day contract', () => {
  assert.throws(() => parseGrowthSummary(activityJson([], { period: { start: dates.start, end: dates.end, days: 3 } })), /1–90/);
  assert.throws(() => parseGrowthSummary(activityJson([], { period: { start: '2026-01-01', end: dates.end } })), /1–90/);
  assert.throws(() => parseGrowthSummary('x'.repeat(8 * 1024 * 1024 + 1)), /8 MiB/);
});

test('replaying a saved growth report cannot add events from the download day', () => {
  const activity = parseGrowthSummary(activityJson([eventRow(), eventRow({ day: dates.end, count: 51 })]));
  const original = build({ activity, exportedOn: dates.end, asOf: dates.end });
  const replay = build({ activity, exportedOn: dates.end, asOf: '2026-12-28' });
  assert.deepEqual(replay.activity, original.activity);
  assert.equal(replay.activity.contexts[0].counts.landing_view, 17);
  assert.equal(replay.activity.completeRequestedPeriod, false);
  assert.equal(replay.headline.completePeriod, false);
  assert.match(renderMarkdown(replay), /includes the export date/);
  const oneDay = parseGrowthSummary(activityJson([], {period: { start: dates.end, end: dates.end, days: 1 }}));
  assert.equal(build({ activity: oneDay }).activity.status, 'no-complete-overlap');
  const earlier = build({ activity, exports: [parse(pages)], end: dates.start });
  assert.equal(earlier.activity.completeRequestedPeriod, true);
});

test('all dates present does not make missing search metrics complete', () => {
  const report = build({ exports: [parse('Date,Clicks,Impressions,Position\n2026-11-25,-,100,-\n2026-11-26,3,90,8')] });
  assert.equal(report.headline.missingDays, 0);
  assert.equal(report.headline.metricsComplete, false);
  assert.equal(report.headline.completePeriod, false);
  assert.equal(report.sourceReports[0].insufficientMetricRows, 1);
  assert.equal(report.headline.clicks, null);
  assert.equal(report.headline.impressions, 190);
  assert.match(renderMarkdown(report), /lack clicks or impressions/);
  assert.doesNotMatch(renderMarkdown(report), /does not cover every/);
});

test('nested and mixed encodings are withheld from filters, pages and queries', () => {
  const report = build({ filters: 'session%253DsecretValue', exports: [
    parse('Top queries,Clicks,Impressions\nuser%2540example.test,2,30\nuser%40example.test%,2,30\n50% tuition,3,90'),
    parse('Top pages,Clicks,Impressions\nhttps://degreesteps.com/guides/user%2540example.test/,2,30')
  ] });
  assert.deepEqual(report.sourceReports.map(row => row.withheldRows), [2,1]);
  assert.equal(report.rankings.queries[0].target, '50% tuition');
  for (const output of [JSON.stringify(report), renderMarkdown(report)]) assert.doesNotMatch(output, /example\.test|secretValue/);
});

test('complete UTC activity days are bounded by both periods and exclude as-of date', () => {
  const activity = parseGrowthSummary(activityJson([
    eventRow({ day: '2026-11-24', count: 100 }),
    eventRow({ day: '2026-11-25', count: 2 }),
    eventRow({ day: '2026-11-26', count: 3 }),
    eventRow({ day: '2026-11-27', count: 100 }),
  ], { period: { start: '2026-11-24', end: '2026-11-27', days: 4 } }));
  const report = build({ activity, end: '2026-11-27' });
  assert.deepEqual(report.activity.includedPeriod, { start: '2026-11-25', end: '2026-11-26' });
  assert.equal(report.activity.contexts[0].counts.landing_view, 5);
  assert.equal(report.activity.completeRequestedPeriod, false);
  assert.ok(report.activity.warnings.some(value => value.includes('UTC days')));
});

test('unavailable, non-overlapping and empty activity are distinguishable from conversions', () => {
  assert.equal(build().activity.status, 'unavailable');
  const outside = parseGrowthSummary(activityJson([], { period: { start: '2026-11-20', end: '2026-11-21', days: 2 } }));
  assert.equal(build({ activity: outside }).activity.status, 'no-complete-overlap');
  const empty = build({ activity: parseGrowthSummary(activityJson([])) });
  assert.equal(empty.activity.status, 'available');
  assert.deepEqual(empty.activity.contexts, []);
  assert.ok(renderMarkdown(empty).includes('does not establish that no student activity'));
});

test('student activity cannot change ranking or create organic conversion attribution', () => {
  const without = build();
  const withActivity = build({ activity: parseGrowthSummary(activityJson([
    eventRow({ count: 1000000 }),
    eventRow({ event: 'save_failed', context: 'workspace', count: 2 }),
    eventRow({ event: 'account_plan_saved', context: 'workspace', count: 7 }),
  ])) });
  assert.deepEqual(withActivity.rankings, without.rankings);
  assert.equal(withActivity.rankings.pages[0].contextHint, 'article');
  assert.equal(withActivity.rankings.queries[0].contextHint, undefined);
  assert.ok(withActivity.methodology.attribution.includes('No query/page join'));
  assert.ok(renderMarkdown(withActivity).includes('must not be divided by Search Console clicks'));
  assert.ok(renderMarkdown(withActivity).includes('separate reproduction check'));
});

test('CLI validates chronology, unknown flags, duplicates, numeric bounds and local paths', () => {
  for (const argv of [
    [], [...args, '--typo', 'x'], [...args, '--limit'], [...args, '--limit', '1e2'],
    [...args, '--limit', '0'], [...args, '--limit', '101'], [...args, '--min-impressions', '0'],
    [...args, '--format', 'csv'], [...args, '--gsc', '/private/Pages.csv'],
    [...args, '--out', '/private/Pages.csv'], [...args, '--events', 'https://example.test/data'],
    [...args, '--start', dates.start], [...args, '--search-type', 'unknown'],
  ]) assert.throws(() => parseArgs(argv), InputError);
  assert.throws(() => parseArgs(['--gsc', 'x.csv', '--start', dates.end, '--end', dates.start, '--exported-on', dates.exportedOn]), /start <=/);
});

test('help performs no I/O and includes provenance and privacy constraints', async () => {
  let calls = 0;
  const result = await runCli(['--help'], { read: () => { calls++; }, write: () => { calls++; } });
  assert.equal(calls, 0);
  assert.ok(result.text.includes('--exported-on'));
  assert.ok(result.text.includes('never a database or student export'));
  assert.ok(result.text.includes('0600'));
});

test('end-to-end CLI accepts existing formats, bounds reads and writes one final report', async () => {
  const inputs = new Map([['/private/Pages.csv', pages], ['/private/Queries.csv', queries], ['/private/Dates.csv', dateCsv], ['/private/growth.json', activityJson()]]);
  const reads = [], writes = [];
  const io = { read: async (path, cap) => { reads.push({ path, cap }); assert.ok(inputs.has(path)); return inputs.get(path); }, write: async (path, text) => { writes.push({ path, text }); } };
  const result = await runCli([...args, '--gsc', '/private/Queries.csv', '--gsc', '/private/Dates.csv', '--events', '/private/growth.json', '--format', 'json', '--filters', 'none', '--out', '/private/report.json'], io);
  assert.equal(reads.length, 4);
  assert.equal(reads[0].cap, 2 * 1024 * 1024);
  assert.equal(reads[3].cap, 8 * 1024 * 1024);
  assert.equal(writes.length, 1);
  const report = JSON.parse(writes[0].text);
  assert.equal(report.headline.clicks, 10);
  assert.equal(report.activity.contexts[0].counts.landing_view, 17);
  assert.equal(report.rankings.pages.length, 2);
  assert.equal(result.outputPath, '/private/report.json');
  assert.ok(!writes[0].text.includes('/private/'));
});

test('invalid inputs never write a partial report', async () => {
  let writes = 0;
  await assert.rejects(runCli([...args, '--out', '/private/report.md'], { read: async () => 'invalid', write: async () => { writes++; } }), InputError);
  assert.equal(writes, 0);
});

test('actual executable reports usage and exits nonzero for invalid arguments', () => {
  const script = fileURLToPath(new URL('./research-growth.mjs', import.meta.url));
  const help = spawnSync(process.execPath, [script, '--help'], { encoding: 'utf8', timeout: 5000 });
  assert.equal(help.status, 0);
  assert.match(help.stdout, /DegreeSteps offline content opportunity report/);
  const invalid = spawnSync(process.execPath, [script, '--unknown'], { encoding: 'utf8', timeout: 5000 });
  assert.equal(invalid.status, 1);
  assert.match(invalid.stderr, /research-growth: Unknown option/);
  assert.equal(invalid.stdout, '');
});

test('editorial clicks are anonymous aggregate events separate from plan starts and saves', () => {
  const rows = ['editorial_planner_clicked', 'editorial_courses_clicked'].map(event => eventRow({ event }));
  const result = parseGrowthSummary(activityJson(rows));
  assert.deepEqual(result.rows.map(r => r.event), rows.map(r => r.event));
  assert.deepEqual(result.rows.map(r => r.count), [17,17]);
  for (const extra of [{context:'workspace'}, {planId:'fake-plan'}, {detail:'saved'}]) {
    assert.throws(() => parseGrowthSummary(activityJson([{...rows[0],...extra}])), /anonymous article/);
  }
});
