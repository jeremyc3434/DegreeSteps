/* Native Chromium QA against the checked-out static build.
 * UI assets use the offline route harness; declared exports use an ephemeral
 * loopback HTTP server so Chromium can complete actual download transfers.
 * The sole accepted write is the existing anonymous growth counter, mocked as 202.
 * All other APIs, writes and remote requests are blocked and fail the suite.
 * --fixtures-only checks real built exports/schema without loading Playwright. */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const http = require('node:http');
const path = require('node:path');
const {mountOfflineSite} = require('./test-support/offline-site.cjs');
const {HUMAN_VISITOR_UA, emulateHumanVisitor} = require('./test-support/human-visitor.cjs');
const {researchConcurrency, runDevicePool} = require('./test-support/browser-device-pool.cjs');
const Cost = require('./dist/cost-engine.js');
const costData = require('./dist/data/cost-comparisons.json');

const ROOT = __dirname;
let ORIGIN = 'http://127.0.0.1:8133';
const PUBLIC = 'https://degreesteps.com';
const OUTPUT = path.join(ROOT, 'outputs/research/browser');
const KEYBOARD_PAGES = new WeakSet();
const normalized = value => String(value).replace(/\s+/g, ' ').trim();
const reportPath = report => `/research/${report.slug}/`;
const dataPath = (report, format) => `/research/data/${report.dataset.id}.${format}`;
const number = value => typeof value === 'number' ? new Intl.NumberFormat('en-US', {maximumFractionDigits: 6}).format(value) : String(value);
const paragraph = value => typeof value === 'string' ? value : value.text;
const hasType = (schema, type) => [].concat(schema['@type'] || []).includes(type);

function measuredValue(text, value, unit) {
  const displayed = normalized(text), amount = displayed.match(/^\$?([\d,]+(?:\.\d+)?)/);
  assert(amount, 'A chart value is readable as a number.');
  assert.equal(Number(amount[1].replaceAll(',', '')), Number(value.toFixed(6)), 'The visible chart value matches its declared data.');
  if (unit === 'USD') assert(displayed.startsWith('$'), 'Money is explicitly marked as currency.');
  else if (unit === '%' || unit === 'percent') assert(displayed.includes('%'), 'Percentage values retain their unit.');
  else if (unit) assert(displayed.includes(unit), 'The value retains its declared unit.');
}

// Parse the delivered CSV independently of the publisher's CSV serializer.
// Quoted commas, escaped quotes, CRLF and embedded line breaks retain their value.
function parseCSV(input) {
  const rows = [], row = [];
  let cell = '', quoted = false, endedQuote = false;
  const source = input.replace(/^\uFEFF/, '');
  for (let index = 0; index < source.length; index++) {
    const character = source[index];
    if (quoted) {
      if (character === '"' && source[index + 1] === '"') { cell += '"'; index++; }
      else if (character === '"') { quoted = false; endedQuote = true; }
      else cell += character;
    } else if (character === ',' || character === '\r' || character === '\n') {
      row.push(cell); cell = ''; endedQuote = false;
      if (character !== ',') {
        rows.push(row.splice(0));
        if (character === '\r' && source[index + 1] === '\n') index++;
      }
    } else if (character === '"') {
      assert.equal(cell, '', 'A CSV quote must begin a field.');
      assert.equal(endedQuote, false, 'Unexpected quote after a quoted field.');
      quoted = true;
    } else {
      assert.equal(endedQuote, false, 'Unexpected text after a quoted field.');
      cell += character;
    }
  }
  assert.equal(quoted, false, 'CSV cannot end inside a quoted field.');
  if (cell || row.length || endedQuote) { row.push(cell); rows.push(row); }
  return rows;
}

function checkExport(report, format, body) {
  const {dataset} = report;
  if (format === 'csv') {
    const rows = parseCSV(body), keys = [...dataset.columns.map(column => column.key), 'sourceIds'];
    assert.deepEqual(rows.shift(), keys, 'CSV has the declared column order and row citations.');
    assert.equal(rows.length, dataset.rows.length, 'CSV has every row, without blank or duplicate rows.');
    rows.forEach((cells, index) => {
      assert.equal(cells.length, keys.length, 'Every CSV row has the declared width.');
      dataset.columns.forEach((column, cell) => assert.equal(cells[cell], String(dataset.rows[index][column.key] ?? ''), `CSV preserves ${column.key}, row ${index + 1}.`));
      assert.deepEqual(cells.at(-1).split(';'), dataset.rows[index].sourceIds, 'CSV retains each row\'s source IDs.');
    });
  } else {
    const delivered = JSON.parse(body);
    assert.equal(delivered.report.path, reportPath(report));
    for (const key of ['id', 'title', 'publishedOn', 'updatedOn', 'dataPeriod']) assert.equal(delivered.report[key], report[key], `JSON keeps report ${key}.`);
    assert.deepEqual(delivered.dataset, dataset, 'JSON preserves typed values, column metadata and chart configuration.');
    assert.deepEqual(delivered.sources, report.sources, 'JSON retains the cited original sources.');
  }
}

function schemasFromHTML(html) {
  return [...html.matchAll(/<script\b[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].flatMap(match => {
    const value = JSON.parse(match[1]);
    return value['@graph'] || [].concat(value);
  });
}

function checkReportSchemas(report, schemas) {
  const articles = schemas.filter(schema => hasType(schema, 'Article'));
  const datasets = schemas.filter(schema => hasType(schema, 'Dataset'));
  assert.equal(articles.length, 1, 'A report has one Article schema.');
  assert.equal(datasets.length, 1, 'A report has one Dataset schema.');
  const article = articles[0], dataset = datasets[0], canonical = PUBLIC + reportPath(report);
  assert(hasType(article, 'Report'), 'Research is also identified as a Report.');
  assert.equal(article.headline, report.title);
  assert.equal(article.url, canonical);
  assert.equal(article.datePublished, report.publishedOn);
  assert.equal(article.dateModified, report.updatedOn);
  assert(article.author?.name && article.publisher?.name === 'DegreeSteps', 'The byline and publisher are explicit.');
  assert.deepEqual(new Set(article.citation), new Set(report.sources.map(source => source.url)));
  assert.equal(article.hasPart['@id'], dataset['@id'], 'The Article identifies its actual Dataset.');
  assert.equal(dataset.name, report.dataset.title);
  assert.equal(dataset.url, canonical + '#data');
  if (report.dataset.temporalCoverage) assert.equal(dataset.temporalCoverage, report.dataset.temporalCoverage, 'Historical data years stay separate from publication dates.');
  assert(dataset.measurementTechnique.length > 40, 'Dataset schema explains the method.');
  assert.deepEqual(dataset.variableMeasured.map(item => item.name), report.dataset.columns.map(column => column.label));
  assert.deepEqual(new Set(dataset.isBasedOn.map(source => source.url)), new Set(report.sources.map(source => source.url)));
  assert.deepEqual(dataset.distribution.map(item => [item.encodingFormat, item.contentUrl]).sort(), [
    ['text/csv', PUBLIC + dataPath(report, 'csv')], ['application/json', PUBLIC + dataPath(report, 'json')]
  ].sort(), 'Dataset distributions point at both real downloads.');
}

async function fixtures(reports) {
  assert(reports.length >= 3, 'Publish at least the three reviewed launch reports.');
  assert.deepEqual(parseCSV('name,note\r\n"A, B","Say ""yes""\nthen go"\r\n'), [['name', 'note'], ['A, B', 'Say "yes"\nthen go']]);
  assert.throws(() => parseCSV('name\r\n"unfinished'), /quoted field/);
  const sitemap = await fs.readFile(path.join(ROOT, 'dist/sitemap.xml'), 'utf8');
  for (const pathname of ['/research/', '/research/methodology/', ...reports.map(reportPath)]) {
    const html = await fs.readFile(path.join(ROOT, 'dist', pathname, 'index.html'), 'utf8');
    assert(html.includes(`rel="canonical" href="${PUBLIC + pathname}"`), pathname + ' has its own canonical URL.');
    assert(sitemap.includes(`<loc>${PUBLIC + pathname}</loc>`), pathname + ' is discoverable in the sitemap.');
    if (reports.some(report => reportPath(report) === pathname)) checkReportSchemas(reports.find(report => reportPath(report) === pathname), schemasFromHTML(html));
  }
  for (const report of reports) {
    for (const format of ['csv', 'json']) checkExport(report, format, await fs.readFile(path.join(ROOT, 'dist', dataPath(report, format)), 'utf8'));
  }
  console.log('PASS built research pages, canonical URLs, sitemap, Article/Dataset schema and independently parsed CSV/JSON exports');
}

async function startDownloadServer(reports, events) {
  // Only declared exports and the exact built icon files are exposed. Chromium's
  // automatic favicon request can reach this server outside page interception.
  // A real response avoids canceled synthetic route.fulfill download bodies.
  const files = new Map(await Promise.all(reports.flatMap(report => ['csv', 'json'].map(async format => {
    const pathname = dataPath(report, format);
    return [pathname, {body: await fs.readFile(path.join(ROOT, 'dist', pathname)), contentType: format === 'csv' ? 'text/csv' : 'application/json'}];
  }))));
  // Pages declare several icons (ico, png, svg, apple-touch); Chromium may fetch any of them, so serve each exact built file.
  const iconTypes = {'/favicon.ico': 'image/vnd.microsoft.icon', '/favicon-96x96.png': 'image/png', '/favicon.svg': 'image/svg+xml', '/apple-touch-icon.png': 'image/png'};
  const staticAssets = new Map(await Promise.all(Object.entries(iconTypes).map(async ([pathname, contentType]) => [pathname, {body: await fs.readFile(path.join(ROOT, 'dist', pathname)), contentType}])));
  const server = http.createServer((request, response) => {
    const method = request.method, pathname = new URL(request.url, 'http://127.0.0.1').pathname;
    if (!['GET', 'HEAD'].includes(method)) {
      events.writes.push({device: 'download-server', method, path: pathname});
      response.writeHead(405, {'Content-Type': 'text/plain'});
      return response.end('Only read requests are allowed.');
    }
    const file = files.get(pathname) || staticAssets.get(pathname);
    if (!file) {
      events.serverErrors.push({method, path: pathname, status: 404});
      response.writeHead(404, {'Content-Type': 'text/plain'});
      return response.end('Not found');
    }
    if (files.has(pathname)) events.downloadRequests.push({method, path: pathname, bytes: file.body.length});
    response.writeHead(200, {'Content-Type': file.contentType + '; charset=utf-8', 'Content-Length': file.body.length, 'Cache-Control': 'no-store'});
    response.end(method === 'HEAD' ? undefined : file.body);
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => { server.off('error', reject); resolve(); });
  });
  return {
    origin: 'http://127.0.0.1:' + server.address().port,
    paths: new Set(files.keys()),
    close: () => new Promise((resolve, reject) => {
      server.closeAllConnections();
      server.close(error => error ? reject(error) : resolve());
    })
  };
}

async function mount(context, device, events, downloadPaths) {
  await mountOfflineSite(context, {origin: ORIGIN});
  // Playwright evaluates the last registered route first. Reject writes before
  // the shared static handler can ever read a file for an unexpected method.
  await context.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url()), method = request.method();
    if (url.origin === ORIGIN && url.pathname === '/api/growth/events' && method === 'POST') {
      const body = request.postDataJSON();
      events.growth.push({device, body});
      return route.fulfill({status: 202, json: {accepted: true}});
    }
    if (!['GET', 'HEAD'].includes(method)) {
      events.writes.push({device, method, url: request.url()});
      return route.fulfill({status: 405, json: {error: 'Unexpected writes are blocked in public research QA.'}});
    }
    if (url.origin !== ORIGIN) {
      events.remote.push({device, method, url: request.url()});
      return route.abort('blockedbyclient');
    }
    if (url.pathname.startsWith('/api/')) {
      events.api.push({device, method, path: url.pathname});
      return route.fulfill({status: 503, json: {error: 'No remote APIs are connected.'}});
    }
    // A download can continue its transfer outside Playwright interception.
    // Its bytes must therefore come from the actual read-only loopback server.
    if (downloadPaths.has(url.pathname)) return route.continue();
    return route.fallback();
  });
}

async function navigate(page, pathname) {
  const response = await page.goto(ORIGIN + pathname, {waitUntil: 'networkidle'});
  assert.equal(response?.status(), 200, pathname + ' loads a real local page.');
  assert.equal(await page.locator('h1:visible').count(), 1, 'Each page has one visible title.');
  assert.doesNotMatch(normalized(await page.locator('main').innerText()), /^Not found$/);
  await responsive(page, pathname);
}

async function activate(page, control) {
  assert(await control.isVisible(), 'The navigation or disclosure control must be visible before activation.');
  if (KEYBOARD_PAGES.has(page)) {
    // Native keyboard activation remains available when page JavaScript and
    // the rAF callbacks used by mouse actionability checks are disabled.
    await control.focus();
    assert(await control.evaluate(element => element.ownerDocument.activeElement === element), 'The native control receives keyboard focus.');
    await control.press('Enter');
  } else {
    await control.click();
  }
}

async function responsive(page, pathname) {
  const sizes = await page.evaluate(() => ({viewport: innerWidth, body: document.body.scrollWidth, document: document.documentElement.scrollWidth}));
  assert(sizes.document <= sizes.viewport + 1 && sizes.body <= sizes.viewport + 1, `${pathname} must fit the viewport: ${JSON.stringify(sizes)}`);
}

async function hub(page, reports) {
  await navigate(page, '/research/');
  assert.equal(await page.locator('link[rel="canonical"]').getAttribute('href'), PUBLIC + '/research/');
  assert.equal(await page.locator('main .research-report-card').count(), reports.length);
  assert.equal(await page.locator('.step-trail').count(), 0, 'The editorial hub does not introduce a progress step bar.');
  assert(await page.locator('main [data-no-step-trail]').count());
  for (const report of reports) {
    const card = page.locator('.research-report-card').filter({has: page.getByRole('heading', {name: report.title, exact: true})});
    assert.equal(await card.count(), 1, 'Every report is discoverable once on the hub.');
    assert((await card.innerText()).includes(report.payoff || report.description), 'The card explains what the reader will get from the story.');
    assert.equal(await card.locator('.research-card-number,.research-card-period,.research-findings').count(), 0, 'Story cards do not repeat the former metric and data-period panels.');
    assert(await card.getByRole('link', {name: report.title, exact: true}).isVisible());
  }
  const feature = page.locator('.research-feature-story'), first = reports[0], chart = first.dataset.chart;
  assert.equal(await feature.count(), 1, 'One story leads the hub.');
  assert.equal(await feature.getByRole('link', {name: first.title, exact: true}).getAttribute('href'), reportPath(first));
  assert.equal(normalized(await feature.locator('.research-feature-proof figcaption').innerText()), normalized(first.previewTitle || 'From this analysis'), 'The preview caption describes the two rows it actually shows.');
  const series = chart.series || [{key: chart.valueKey, label: ''}], rows = feature.locator('.research-preview-row');
  assert.equal(await rows.count(), 2 * series.length, 'The feature preview shows only two real rows.');
  for (let rowIndex = 0; rowIndex < 2; rowIndex++) {
    for (let seriesIndex = 0; seriesIndex < series.length; seriesIndex++) {
      const row = first.dataset.rows[rowIndex], item = series[seriesIndex], preview = rows.nth(rowIndex * series.length + seriesIndex);
      assert((await preview.locator('.research-preview-label').innerText()).includes(row[chart.labelKey]));
      const unit = chart.unit || first.dataset.columns.find(column => column.key === item.key).unit || '';
      measuredValue(await preview.locator('strong').innerText(), row[item.key], unit);
      const overlap = await preview.evaluate(element => {
        const bounds = selector => {
          const range = document.createRange(); range.selectNodeContents(element.querySelector(selector));
          return range.getBoundingClientRect();
        };
        const label = bounds('.research-preview-label'), value = bounds('strong');
        return {width: Math.min(label.right, value.right) - Math.max(label.left, value.left), height: Math.min(label.bottom, value.bottom) - Math.max(label.top, value.top)};
      });
      assert(overlap.width <= 1 || overlap.height <= 1, 'The feature\'s label and value text must not overlap.');
    }
  }
  assert.equal(await feature.locator(`a[href="${reportPath(first)}#sources"]`).count(), 1, 'The preview links its story\'s sources.');
  assert.equal(await page.locator('.research-report-card:not(.research-feature-story) .research-feature-proof').count(), 0);
  assert.equal(await page.locator('main a[href^="#source-"]').count(), 0, 'Hub citations do not point to missing source anchors.');
  await responsive(page, '/research/');
}

async function methodology(page) {
  await navigate(page, '/research/methodology/');
  const text = await page.locator('main').innerText();
  for (const term of [/population|group/i, /data period/i, /calculation/i, /limitation/i, /correction/i]) assert.match(text, term, 'Publication standards explain their scope.');
  const reportsLink = page.getByRole('link', {name: 'Back to the stories', exact: true});
  assert(await reportsLink.isVisible(), 'Publication standards return readers to the reports.');
  assert.equal(await reportsLink.getAttribute('href'), '/research/');
  assert.equal(await page.locator('.step-trail').count(), 0);
  await responsive(page, '/research/methodology/');
}

async function reportTools(page, report, {interactive = false, device} = {}) {
  if (!report.toolLinks?.length) return;
  const tools = page.locator('#tools');
  assert(await tools.getByRole('heading', {name: 'Try the numbers for yourself', exact: true}).isVisible());
  const scope = normalized(await tools.locator(':scope > p').innerText());
  assert.match(scope, /outside-course budget.*tuition comparison/i);
  assert.match(scope, /excludes most fees/i, 'The tuition tool must not appear to reproduce the report\'s fee-inclusive totals.');
  assert.match(scope, /program and rate assumptions before comparing it with this story/i, 'The story and tool retain their own program and rate assumptions.');
  assert.equal(await tools.locator('li').count(), report.toolLinks.length);
  for (const link of report.toolLinks) {
    const action = tools.getByRole('link', {name: link.label, exact: true});
    assert(await action.isVisible(), 'The contextual tool label is visible.');
    assert.equal(await action.getAttribute('href'), link.href);
    const description = tools.locator('li').filter({has: page.getByRole('link', {name: link.label, exact: true})}).locator('p');
    assert(await description.isVisible(), 'The contextual tool description is visible.');
    assert.equal(normalized(await description.innerText()), normalized(link.description));
    const target = new URL(link.href, ORIGIN), schoolId = target.searchParams.get('school');
    assert.equal(target.origin, ORIGIN);
    assert.equal(target.pathname, '/compare/');
    assert.equal(target.hash, '#compare-costs');
    const entry = costData.entries.find(item => item.id === schoolId);
    assert(entry, 'The report links an existing published comparison entry: ' + schoolId);
    if (!interactive) continue;

    const privateDraft = await page.evaluate(() => localStorage.getItem('degreepath-guide-v3'));
    await activate(page, action);
    await page.waitForURL(target.href);
    await page.waitForLoadState('networkidle');
    const widget = page.locator('#compare-costs[data-cost-comparison]'), school = widget.locator('[data-cost-school]');
    assert(await school.isVisible());
    assert(await school.isEnabled(), 'The existing comparison loads its editable controls.');
    assert.equal(await school.inputValue(), schoolId, 'The report\'s link selects its named school instead of the default college.');
    const embedded = JSON.parse(await page.locator('#degree-cost-data').textContent());
    assert.deepEqual(embedded.entries.find(item => item.id === schoolId), entry, 'The tool uses the published comparison entry.');
    const toolScope = normalized(await widget.locator('.cost-scope').first().innerText());
    assert.match(toolScope, /tuition examples/i);
    assert.match(toolScope, /fees, books and living costs are extra/i);
    const details = widget.locator('details.cost-details');
    if (!await details.evaluate(element => element.open)) await activate(page, details.locator('summary'));
    assert.equal(await details.evaluate(element => element.open), true);
    assert.equal(normalized(await widget.locator('[data-cost-program]').innerText()), normalized(entry.programReference));
    assert.equal(normalized(await widget.locator('[data-cost-fees]').innerText()), normalized(entry.feesNote), 'The selected entry discloses its actual fee exclusions.');
    assert.match(await widget.locator('[data-cost-fees]').innerText(), /exclud/i);

    const initial = Cost.calculate(entry, {outsideBudget: costData.defaultOutsideBudget});
    for (const [field, amount] of [['before', initial.beforeTotal], ['after', initial.afterTotal], ['savings', Math.abs(initial.savings)]]) {
      assert.equal(normalized(await widget.locator(`[data-cost-${field}]`).innerText()), Cost.money(amount), 'The selected school starts with its own published example.');
    }
    const budget = widget.locator('[data-cost-budget]');
    await budget.fill('0');
    await budget.press('Tab');
    const input = {transferUnits: Number(await widget.locator('[data-cost-transfer]').inputValue()), outsideBudget: 0};
    if (entry.model.type === 'paid-term') {
      input.beforeTerms = Number(await widget.locator('[data-cost-before-terms]').inputValue());
      input.afterTerms = Number(await widget.locator('[data-cost-after-terms]').inputValue());
    } else input.unitsPerTerm = Number(await widget.locator('[data-cost-pace]').inputValue());
    const expected = Cost.calculate(entry, input);
    assert.equal(await budget.inputValue(), '0');
    for (const [field, amount] of [['before', expected.beforeTotal], ['after', expected.afterTotal], ['savings', Math.abs(expected.savings)]]) {
      assert.equal(normalized(await widget.locator(`[data-cost-${field}]`).innerText()), Cost.money(amount), 'The existing calculator updates from the entered outside budget.');
    }
    assert.equal(await widget.locator('[data-cost-error]').isVisible(), false);
    await responsive(page, target.pathname + target.search);
    await page.goBack({waitUntil: 'networkidle'});
    await page.waitForURL(ORIGIN + reportPath(report));
    assert.equal(normalized(await page.locator('main h1').innerText()), normalized(report.title), 'Browser Back returns to the originating report.');
    assert.equal(await page.evaluate(() => localStorage.getItem('degreepath-guide-v3')), privateDraft, 'Exploring a public tuition scenario does not write the private degree draft.');
    console.log(`CHECK ${device} ${reportPath(report)} links ${schoolId} with explicit fee scope and editable published costs`);
  }
}

async function reportContent(page, report, {downloads = false, device = 'no-js'} = {}) {
  const pathname = reportPath(report), {dataset} = report;
  await navigate(page, pathname);
  assert.equal(normalized(await page.locator('main h1').innerText()), normalized(report.title));
  assert.equal(await page.locator('link[rel="canonical"]').getAttribute('href'), PUBLIC + pathname);
  const meta = page.locator('.research-header-copy');
  assert((await meta.innerText()).includes(report.displayDataPeriod || report.dataPeriod), 'Data period is visible next to the publication metadata.');
  assert(await meta.locator(`time[datetime="${report.publishedOn}"]`).first().isVisible());
  assert(await meta.locator('a[href^="/authors/"]').isVisible(), 'A real byline is available.');
  await reportTools(page, report, {interactive: downloads, device});
  assert.equal(await page.locator('.research-report[data-no-step-trail]').count(), 1);
  assert.equal(await page.locator('.step-trail').count(), 0, 'A story reads without the global step bar.');
  assert.equal(await page.locator('.research-header .research-actions,.research-header .research-findings').count(), 0, 'The story opens with its introduction instead of action and metric panels.');
  const story = page.locator('.research-story'), evidence = page.locator('#behind-the-numbers');
  assert.equal(await story.count(), 1);
  assert.equal(await story.locator('.research-story-section').count(), report.sections.length);
  assert.equal(await story.locator('.research-pullfact').count(), 1, 'One relevant finding interrupts the prose.');
  assert.equal(await story.locator('.research-pullfact').evaluate(element => element.previousElementSibling.id), report.sections[0].id, 'The first section establishes the story before its pull fact.');
  assert((await story.locator('.research-pullfact').innerText()).includes(report.findings[0].label));
  assert(await evidence.evaluate(element => Boolean(element.previousElementSibling?.classList.contains('research-story'))), 'Supporting evidence follows the complete story.');
  for (const section of report.sections) {
    const body = page.locator(`main #${section.id}`);
    assert(await body.getByRole('heading', {name: section.title, exact: true}).isVisible(), 'The report interpretation has a readable section heading.');
    const text = normalized(await body.innerText());
    for (const item of section.paragraphs) assert(text.includes(normalized(paragraph(item))), 'Every reviewed interpretation paragraph remains readable.');
  }

  await activate(page, page.getByRole('navigation', {name: 'In this story', exact: true}).getByRole('link', {name: 'Behind the numbers', exact: true}));
  await page.waitForURL(ORIGIN + pathname + '#behind-the-numbers');
  const chart = evidence.locator('#chart figure'), disclosure = evidence.locator('details#data'), table = disclosure.locator('table');
  assert.equal(await disclosure.count(), 1, 'The complete data table lives in a native disclosure.');
  assert.equal(await disclosure.evaluate(element => element.open), false, 'The table starts closed so it does not interrupt the story.');
  assert.equal(await table.isVisible(), false);
  assert(await chart.isVisible());
  assert.equal(normalized(await chart.locator('figcaption h3').innerText()), normalized(dataset.chart.title));
  assert((await chart.innerText()).includes(dataset.period), 'The chart retains its measurement period.');
  const series = dataset.chart.series || [{key: dataset.chart.valueKey, label: ''}];
  const bars = chart.locator('.research-bar-row');
  assert.equal(await bars.count(), dataset.rows.length * series.length);
  for (let rowIndex = 0; rowIndex < dataset.rows.length; rowIndex++) {
    for (let seriesIndex = 0; seriesIndex < series.length; seriesIndex++) {
      const row = dataset.rows[rowIndex], item = series[seriesIndex], bar = bars.nth(rowIndex * series.length + seriesIndex);
      assert((await bar.locator('.research-bar-label').innerText()).includes(row[dataset.chart.labelKey]), 'Each bar has a readable category.');
      const unit = dataset.chart.unit || dataset.columns.find(column => column.key === item.key).unit || '';
      measuredValue(await bar.locator('.research-bar-value').innerText(), row[item.key], unit);
      assert.equal(await bar.locator('.research-bar-track').getAttribute('aria-hidden'), 'true', 'Decorative bars do not replace the readable value.');
      const bounds = await bar.evaluate(element => {
        const textBounds = selector => {
          const range = document.createRange();
          range.selectNodeContents(element.querySelector(selector));
          const {left, right, top, bottom} = range.getBoundingClientRect();
          return {left, right, top, bottom};
        };
        return {label: textBounds('.research-bar-label'), value: textBounds('.research-bar-value')};
      });
      // Text ranges also expose words that overflow their assigned grid cell.
      const horizontalOverlap = Math.min(bounds.label.right, bounds.value.right) - Math.max(bounds.label.left, bounds.value.left);
      const verticalOverlap = Math.min(bounds.label.bottom, bounds.value.bottom) - Math.max(bounds.label.top, bounds.value.top);
      assert(horizontalOverlap <= 1 || verticalOverlap <= 1, 'Chart label and value text must not overlap: ' + row[dataset.chart.labelKey]);
    }
  }
  await activate(page, chart.getByRole('link', {name: 'See the data table', exact: true}));
  await page.waitForURL(ORIGIN + pathname + '#data');
  if (!await disclosure.evaluate(element => element.open)) await activate(page, disclosure.locator('summary'));
  assert.equal(await disclosure.evaluate(element => element.open), true, 'Readers can open the table natively, including without JavaScript.');
  assert(await table.isVisible(), 'The semantic data table is readable without a script.');
  assert((await table.locator('caption').innerText()).includes(dataset.title));
  assert.equal(await table.locator('thead th[scope="col"]').count(), dataset.columns.length + 1);
  assert.equal(await table.locator('tbody tr').count(), dataset.rows.length);
  assert.equal(await table.locator('tbody th[scope="row"]').count(), dataset.rows.length, 'Each row has a semantic row heading.');
  for (let index = 0; index < dataset.rows.length; index++) {
    const row = table.locator('tbody tr').nth(index), cells = await row.locator('th,td').allTextContents();
    dataset.columns.forEach((column, cell) => assert.equal(normalized(cells[cell]), normalized(dataset.rows[index][column.key] === null ? (column.missingLabel || 'Not reported') : number(dataset.rows[index][column.key])), `The table preserves ${column.key}, row ${index + 1}.`));
    const citations = await row.locator('a[href^="#source-"]').evaluateAll(links => links.map(link => link.getAttribute('href').slice('#source-'.length)));
    assert.deepEqual(citations, dataset.rows[index].sourceIds, 'Table values retain their cited provenance.');
  }
  const tableRegion = page.locator('.research-table-wrap');
  assert.equal(await tableRegion.getAttribute('role'), 'region');
  assert.equal(await tableRegion.getAttribute('tabindex'), '0', 'A narrow-screen table can be scrolled by keyboard.');
  if (await tableRegion.evaluate(element => element.scrollWidth > element.clientWidth + 1)) {
    await tableRegion.evaluate(element => { element.scrollLeft = 0; });
    await tableRegion.focus();
    await tableRegion.press('ArrowRight');
    // A no-JavaScript context does not run page-side requestAnimationFrame
    // polling. Read the native scroll position directly from a Node-side loop.
    const scrollDeadline = Date.now() + 2000;
    let keyboardScrollLeft = 0;
    do {
      keyboardScrollLeft = await tableRegion.evaluate(element => element.scrollLeft);
      if (keyboardScrollLeft > 0) break;
      await new Promise(resolve => setTimeout(resolve, 25));
    } while (Date.now() < scrollDeadline);
    assert(keyboardScrollLeft > 0, 'ArrowRight must actually scroll the focused data table, including without JavaScript.');
    await tableRegion.evaluate(element => { element.scrollLeft = element.scrollWidth; });
    const region = await tableRegion.boundingBox(), lastColumn = await table.locator('thead th').last().boundingBox();
    assert(lastColumn.x >= region.x - 1 && lastColumn.x + lastColumn.width <= region.x + region.width + 1, 'Horizontal scrolling reveals the final Sources column inside the table region.');
    await tableRegion.evaluate(element => { element.scrollLeft = 0; });
  }
  await activate(page, disclosure.locator('summary'));
  assert.equal(await disclosure.evaluate(element => element.open), false, 'The data table also collapses natively.');
  assert.equal(await table.isVisible(), false);

  for (const [id, paragraphs] of [['methods', report.methods], ['limitations', report.limitations]]) {
    const detail = page.locator(`#${id}`);
    assert.equal(await detail.evaluate(element => element.tagName), 'DETAILS', 'Methods and limitations use native, script-free disclosure.');
    await activate(page, detail.locator('summary'));
    assert.equal(await detail.evaluate(element => element.open), true);
    for (const item of paragraphs) assert((await detail.innerText()).includes(paragraph(item)), 'The disclosure contains the full reviewed explanation.');
  }
  for (const source of report.sources) {
    const citation = page.locator(`.research-citations a[href="#source-${source.id}"]`).first();
    assert(await citation.count(), 'Each source has an inline citation.');
    await activate(page, citation);
    await page.waitForURL(ORIGIN + pathname + '#source-' + source.id);
    const entry = page.locator(`#source-${source.id}`);
    assert(await entry.isVisible(), 'The citation resolves to its visible original-source entry.');
    assert.equal(await entry.locator('a').getAttribute('href'), source.url);
    assert((await entry.innerText()).includes(source.publisher));
    assert(await entry.locator(`time[datetime="${source.accessedOn}"]`).count(), 'The source review date is explicit.');
  }
  checkReportSchemas(report, (await page.locator('script[type="application/ld+json"]').allTextContents()).flatMap(value => {
    const schema = JSON.parse(value); return schema['@graph'] || [].concat(schema);
  }));
  for (const format of ['csv', 'json']) {
    const link = page.locator(`#downloads a[download][href="${dataPath(report, format)}"]`);
    assert(await link.isVisible(), 'Readers can download ' + format.toUpperCase() + ' directly.');
    if (downloads) {
      const [download] = await Promise.all([page.waitForEvent('download'), activate(page, link)]);
      assert.equal(await download.failure(), null, 'The real download completes.');
      assert.equal(download.suggestedFilename(), `${dataset.id}.${format}`);
      checkExport(report, format, await fs.readFile(await download.path(), 'utf8'));
      await download.saveAs(path.join(OUTPUT, `${device}-${download.suggestedFilename()}`));
    }
  }
  const allReports = page.getByRole('link', {name: 'More stories', exact: true});
  assert(await allReports.isVisible(), 'The report offers an explicit return to the research hub.');
  assert.equal(await allReports.getAttribute('href'), '/research/');
  await responsive(page, pathname);
}

(async () => {
  const manifest = JSON.parse(await fs.readFile(path.join(ROOT, 'content/research/reports.json'), 'utf8'));
  const reports = manifest.reports;
  await fixtures(reports);
  if (process.argv.includes('--fixtures-only')) return;
  const concurrency = researchConcurrency(process.env.RESEARCH_BROWSER_CONCURRENCY);
  const {chromium} = require('playwright');
  await fs.mkdir(OUTPUT, {recursive: true});
  const events = {growth: [], writes: [], remote: [], api: [], downloadRequests: [], serverErrors: []}, errors = [], failures = [];
  const downloadServer = await startDownloadServer(reports, events);
  ORIGIN = downloadServer.origin;
  let browser;
  let journeys = 0;
  const devices = [
    ['desktop', {width: 1440, height: 1000}, true],
    ['tablet', {width: 1024, height: 900}, true],
    ['phone', {width: 390, height: 844}, true],
    ['small-phone', {width: 320, height: 844}, true],
    ['no-js-phone', {width: 390, height: 844}, false]
  ];
  const deviceResults = devices.map(([device, viewport, javaScriptEnabled]) => ({device, viewport, javaScriptEnabled, expectedJourneys: reports.length + 1 + (['desktop', 'phone'].includes(device) ? 3 : 0), journeys: 0, contextClosed: false}));
  const startedAt = performance.now();
  try {
    browser = await chromium.launch({executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium', args: ['--no-sandbox']});
    const results = await runDevicePool(devices, async ([device, viewport, javaScriptEnabled], index) => {
      const result = deviceResults[index], deviceStartedAt = performance.now();
      let context, page;
      try {
        context = await browser.newContext({viewport, javaScriptEnabled, serviceWorkers: 'block', acceptDownloads: true, userAgent: HUMAN_VISITOR_UA});
        await emulateHumanVisitor(context);
        await mount(context, device, events, downloadServer.paths);
        page = await context.newPage();
        if (!javaScriptEnabled) KEYBOARD_PAGES.add(page);
        page.setDefaultTimeout(15000);
        page.on('pageerror', error => errors.push({device, message: error.message}));
        page.on('response', response => {if (response.status() >= 400) failures.push({device, status: response.status(), url: response.url()});});
        if (['desktop', 'phone'].includes(device)) {
          for (const [pathname, selector, location] of [
            ['/', 'header[data-ds-header] a[href="/research/"]', 'the public header'],
            ['/', 'footer a[href="/research/"]', 'the homepage footer'],
            ['/resources/', 'main a[href="/research/"]', 'Resources']
          ]) {
            await navigate(page, pathname);
            if (location === 'the public header') {
              const menu = page.locator('header[data-ds-header] button.ds-header-toggle');
              if (await menu.isVisible()) {
                await activate(page, menu);
                assert.equal(await menu.getAttribute('aria-expanded'), 'true', 'The phone menu opens before choosing Research.');
                await responsive(page, pathname + ' with the navigation open');
              }
              // On wide screens Research sits under the header's More menu.
              const more = page.locator('header[data-ds-header] .ds-header-more-toggle');
              if (await more.isVisible()) await activate(page, more);
            }
            const discovery = page.locator(selector).first();
            assert(await discovery.isVisible(), 'Research is discoverable from ' + location);
            await activate(page, discovery);
            await page.waitForURL(ORIGIN + '/research/');
            assert.equal(await page.locator('.research-report-card').count(), reports.length);
            journeys++; result.journeys++; console.log(`PASS ${device} research discovery from ${location}`);
          }
        }
        await hub(page, reports);
        if (['desktop', 'phone'].includes(device)) await page.screenshot({path: path.join(OUTPUT, `hub-${device}.png`), fullPage: true});
        await activate(page, page.getByRole('link', {name: 'How we check the numbers', exact: true}));
        await page.waitForURL(ORIGIN + '/research/methodology/');
        await methodology(page);
        journeys++; result.journeys++; console.log(`PASS ${device} research hub and publication standards`);
        for (const report of reports) {
          await hub(page, reports);
          await activate(page, page.getByRole('link', {name: report.title, exact: true}));
          await page.waitForURL(ORIGIN + reportPath(report));
          await reportContent(page, report, {downloads: ['desktop', 'phone'].includes(device), device});
          if (['desktop', 'phone'].includes(device)) {
            await page.evaluate(() => scrollTo(0, 0));
            await page.screenshot({path: path.join(OUTPUT, `${report.slug}-${device}.png`), fullPage: true});
            await page.locator('#chart').scrollIntoViewIfNeeded();
            await page.screenshot({path: path.join(OUTPUT, `${report.slug}-chart-${device}.png`)});
          }
          journeys++; result.journeys++; console.log(`PASS ${device} ${reportPath(report)} citations, dates, native methods, chart, semantic table and data downloads`);
        }
      } catch (error) {
        if (page) await page.screenshot({path: path.join(OUTPUT, `failure-${device}.png`), fullPage: true}).catch(() => {});
        throw error;
      } finally {
        try { if (context) { await context.close(); result.contextClosed = true; } }
        finally { result.durationMs = Math.round(performance.now() - deviceStartedAt); }
      }
    }, concurrency);
    for (const [index, result] of results.entries()) deviceResults[index].status = result.status;
    const browserDurationMs = Math.round(performance.now() - startedAt);
    await fs.writeFile(path.join(OUTPUT, 'device-results.json'), JSON.stringify({concurrency, browserDurationMs, devices: deviceResults}, null, 2) + '\n');
    const rejected = results.filter(result => result.status === 'rejected');
    if (rejected.length) throw new AggregateError(rejected.map(result => result.reason), 'Research device checks failed after all devices completed.');
    for (const result of deviceResults) {
      assert.equal(result.contextClosed, true, result.device + ' closes its context before global verification.');
      assert.equal(result.journeys, result.expectedJourneys, result.device + ' runs its complete original workload.');
    }
    assert.deepEqual(errors, [], 'Research routes have no JavaScript errors.');
    assert.deepEqual(events.writes, [], 'No unexpected write method is allowed, including non-API URLs.');
    assert.deepEqual(events.api, [], 'Research reading needs no account or provider API.');
    assert.deepEqual(events.remote, [], 'All resources come from the real checked-out build.');
    assert.deepEqual(failures, [], 'All requested pages and assets resolve.');
    assert.deepEqual(events.serverErrors, [], 'The download server receives only declared exports or the exact built icon files.');
    for (const pathname of downloadServer.paths) {
      assert(events.downloadRequests.filter(request => request.path === pathname && request.method === 'GET').length >= 2, 'Desktop and phone downloads receive real HTTP bytes for ' + pathname);
    }
    assert(events.growth.some(({body}) => body.event === 'landing_view'), 'Page views still reach the mocked growth endpoint.');
    assert(events.growth.some(({body}) => body.event === 'entry_day'), 'A fresh visitor records an anonymous entry.');
    for (const event of events.growth) {
      assert.deepEqual(Object.keys(event.body).sort(), ['context', 'event'], 'Public page views must not send private records or visitor identifiers.');
      if (event.body.event === 'entry_day') assert.equal(event.body.context, 'workspace');
      else assert.equal(event.body.event, 'landing_view');
    }
    const summary = {researchJourneys: journeys, reports: reports.length, widths: [1440, 1024, 390, 320], noJavaScript: true, browserErrors: 0, unexpectedWrites: 0, mockedGrowthEvents: events.growth.length, realDownloadRequests: events.downloadRequests.length, screenshots: 'outputs/research/browser', concurrency, browserDurationMs, deviceResults};
    await fs.writeFile(path.join(OUTPUT, 'summary.json'), JSON.stringify(summary, null, 2) + '\n');
    console.log(JSON.stringify(summary));
  } finally {
    try { if (browser) await browser.close(); }
    finally { await downloadServer.close(); }
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
