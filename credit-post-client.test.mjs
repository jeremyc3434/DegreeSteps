import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { renderTransferCourse, creditPostCourseKey } from './scripts/transfer-pages.mjs';

const CreditPost = createRequire(import.meta.url)('./dist/credit-post.js');

test('posting summary copy stays empty-safe and never reports zero', () => {
  assert.equal(CreditPost.summaryText({ reportCount: 0 }), 'Be the first to say if this posted.');
  assert.equal(CreditPost.summaryText({ reportCount: 3, posted: 3, latestAt: Date.UTC(2026, 9, 12) }), '3 students reported this posted, last Oct 2026.');
  assert.equal(CreditPost.summaryText({ reportCount: 3, posted: 2, partial: 1, latestAt: Date.UTC(2026, 9, 12) }), '2 posted, 1 partial, last Oct 2026.');
  assert.doesNotMatch(CreditPost.summaryText({ reportCount: 0 }), /0 reports/);
});

test('course keys stay stable for provider and code identity', () => {
  assert.equal(CreditPost.courseKey('Sophia', 'SOPH-0012'), 'sophia:soph0012');
  assert.equal(creditPostCourseKey('Study.com', 'SDCM-0037'), 'study-com:sdcm0037');
});

test('transfer rows keep official status first and add a separate student-report invite', () => {
  const html = renderTransferCourse({
    provider: 'Sophia', code: 'SOPH-0012', title: 'Macroeconomics', url: 'https://www.sophia.org/',
    schools: ['Liberty University'], plans: 1, path: '/transfer/sophia/soph-0012-macroeconomics/',
    matches: [{ school: 'Liberty University', schoolId: 'liberty', program: 'B.S. Business', routeId: 'liberty-business-residential', planHref: '/degree-plans/liberty-business-residential/', canOpen: true, tier: 'reviewed', receivingCode: 'ECON 213', receivingTitle: 'Macroeconomics', credits: 3, creditSystem: 'semester', evidenceUrl: 'https://www.liberty.edu/guide.pdf', evidenceTitle: 'Liberty guide', evidenceChecked: '2026-10-01', condition: '' }]
  });
  assert.match(html, /Reviewed plan/);
  assert.match(html, /Liberty guide/);
  assert.match(html, /Be the first to say if this posted\./);
  assert.match(html, /Did this credit post\?/);
  assert.match(html, /data-school-id="liberty"/);
  assert.match(html, /data-course-key="sophia:soph0012"/);
  assert.ok(html.indexOf('Plan status') < html.indexOf('>Student reports</th>'));
  assert.ok(html.indexOf('Reviewed plan') < html.indexOf('data-label="Student reports"'));
  assert.doesNotMatch(html, /0 reports/);
  assert.doesNotMatch(html, /\baccept(s|ed)?\b/i);
});
