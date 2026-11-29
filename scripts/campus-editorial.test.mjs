import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {articleAction, renderEditorialSection, safeEditorialHref} from './public-editorial.mjs';

const content = JSON.parse(await readFile(new URL('../content/public-content.json', import.meta.url), 'utf8'));
const bySlug = new Map(content.articles.map(article => [article.slug, article]));
const slugs = [
  'campus-transfer-credit-one-year-finish',
  'campus-transfer-budget-and-housing',
  'compare-campus-transfer-credit-limits'
];
const articles = slugs.map(slug => bySlug.get(slug));
const body = article => [article.lede, ...article.sections.flatMap(section => [
  ...(section.paragraphs || []), ...(section.bullets || []),
  ...(section.table?.rows || []).flat()
])].join(' ');

test('campus strategy articles have distinct practical jobs, dated evidence and supported public actions', () => {
  assert.equal(bySlug.size, content.articles.length, 'Editorial slugs remain unique.');
  assert.deepEqual(articles.map(article => article.type), ['guide', 'article', 'article']);
  for (const article of articles) {
    assert.equal(article.reviewedOn, '2026-11-29', article.slug);
    assert.equal(article.authorId, 'degreesteps-editorial', article.slug);
    assert(article.sections.length >= 5, article.slug);
    assert(body(article).split(/\s+/).length >= 600, article.slug);
    assert(article.sources.length >= 3, article.slug);
    for (const source of article.sources) {
      assert.equal(source.checkedOn, '2026-11-29', source.url);
      assert.equal(new URL(source.url).protocol, 'https:');
    }
    assert.equal(safeEditorialHref(articleAction(article).href), articleAction(article).href);
    assert(article.planLinks.some(link => link.href === '/campuses.html'), article.slug);
    assert(article.planLinks.some(link => link.href === '/resources/'), article.slug);
    for (const related of article.related) assert(bySlug.has(related), related);
    for (const section of article.sections) {
      assert(!section.planPreview, 'A research-only school must not be promoted as an available plan.');
      assert.doesNotThrow(() => renderEditorialSection(section, 0));
    }
    assert(article.faq.length >= 3 && article.faq.length <= 12, article.slug);
    assert(article.faq.every(item => item.question.endsWith('?') && item.answer.length > 90));
    assert(!article.sections.some(section => /^Questions/.test(section.heading)), 'The shared FAQ renderer owns visible Q&A.');
  }
});

test('the strategy guide is featured and linked to the existing campus overview without replacing its role', () => {
  const guide = articles[0], overview = bySlug.get('transfer-credit-for-campus-degrees');
  assert.equal(content.featuredGuide, guide.slug);
  assert.match(body(guide), /My courses/);
  assert.match(body(guide), /Upload a transcript/);
  assert.match(body(guide), /rather than maintaining another spreadsheet/);
  assert(overview.related.includes(guide.slug));
  assert(guide.related.includes(overview.slug));
  assert(overview.sections.some(section => section.callout?.href === '/guides/' + guide.slug + '/'));
  assert(guide.sections.some(section => section.callout?.href === '/guides/' + overview.slug + '/'));
  const timeline = guide.sections.find(section => section.table?.headers.includes('Stage')).table;
  assert.equal(timeline.rows.length, 6);
  assert.match(timeline.caption, /not promised durations/);
  assert.match(body(guide), /credits describes an amount of academic credit, not a promise/);
  assert.match(body(guide), /term-by-term schedule/);
  assert.match(body(guide), /student athletes/i);
});

test('the budget article keeps tuition and housing arithmetic separate from a total-degree or aid claim', () => {
  const article = articles[1], section = article.sections.find(section => section.calculator === 'campus-finish');
  assert(section, 'Only the budget article carries the campus scenario calculator.');
  assert.equal(articles.filter(article => article.sections.some(section => section.calculator === 'campus-finish')).length, 1);
  const rows = section.table.rows, amount = name => Number(rows.find(row => row[0] === name)[1].replace(/[$,]/g, ''));
  assert.equal(amount('Published campus tuition'), 9875);
  assert.equal(amount('Published room and board'), 9300);
  assert.equal(amount('Combined listed components'), 9875 + 9300);
  assert.equal(amount('Three years of room and board at unchanged rates'), 3 * 9300);
  assert.match(section.table.note, /does not establish a one-year degree plan/);
  assert.match(body(article), /illustrative \$500 outside-course budget/);
  assert.match(body(article), /before aid and excluded costs/);
  assert.match(body(article), /both outside-study and campus periods/);
  assert.match(body(article), /loans separately/);
});

test('the school comparison preserves distinct program versions and unresolved provider scope', () => {
  const article = articles[2], text = body(article);
  const table = article.sections[0].table;
  assert.equal(table.rows.length, 7, 'Upper Iowa has separate standard and reduced-credit program rows.');
  assert.match(text, /90-credit BSBA/);
  assert.match(text, /transfer maximum is 60/);
  assert.match(text, /30 from Sophia plus 30 from Study\.com as a question/);
  assert.match(text, /online four-digit course codes/);
  assert.match(text, /at most 88 outside credits/);
  assert.match(text, /does not imply only 24 university credits left/);
  assert.match(text, /No Study\.com acceptance is established/);
  const cited = new Set(article.sources.map(source => new URL(source.url).hostname));
  for (const school of ['www.ucumberlands.edu', 'uiu.edu', 'www.tiffin.edu', 'waldorf.edu', 'catalog.apu.edu', 'undergraduate.catalog.calbaptist.edu']) {
    assert(cited.has(school), school);
  }
});
