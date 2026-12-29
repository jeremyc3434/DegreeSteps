// Check the same reviewed offer across separate student journeys. The price
// record drives the comparisons. Dated historical offers may stay in the post.
import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');
const slug = 'wgu-single-courses-prices-transfer-and-assessments';
const subscriptions = 'plan-subscriptions-before-paying';
const [catalog, content, seo, profilePage, postPage, subscriptionPage] = await Promise.all([
  read('dist/data/credit-sources.json'), read('content/public-content.json'), read('content/seo/page-copy.json'),
  read('dist/credit-sources/wgu-single-courses/index.html'), read('dist/blog/'+slug+'/index.html'),
  read('dist/blog/'+subscriptions+'/index.html')
]);
const provider = JSON.parse(catalog).sources.find(row => row.id === 'wgu-single-courses');
const articles = JSON.parse(content).articles;
const article = articles.find(row => row.slug === slug);
const subscription = articles.find(row => row.slug === subscriptions);
const metadata = JSON.parse(seo).pages['/blog/'+slug+'/'];
const paragraphs = item => item.sections.flatMap(section => section.paragraphs ?? []);
const subscriptionExample = paragraphs(subscription).find(p => /WGU/.test(p) && p.includes('$'));
const amounts = text => [...text.matchAll(/\$([\d,]+(?:\.\d+)?)/g)].map(m => Number(m[1].replaceAll(',','')));
const captures = (text, regex) => {
  const match = text.match(regex);
  assert.ok(match, 'Check the product and billing units for '+regex);
  return match.slice(1).map(Number);
};

function offerTerms(record) {
  const [single, bundle] = captures(record.priceNote, /single courses at \$(\d+) and two-course bundles at \$(\d+)\b/);
  const [monthly] = captures(record.priceNote, /Extra time usually costs \$(\d+)\/month/);
  const special = [...record.priceNote.matchAll(/([^.]+?) costs \$(\d+) initially and \$(\d+)\/month/g)]
    .map(([,name,initial,renewal]) => ({name:name.trim(),initial:Number(initial),renewal:Number(renewal)}));
  assert.ok(special.length, 'Named courses with different terms need their own renewals');
  return {single, bundle, monthly, special};
}

function compareSubscription(paragraph, {single, bundle, monthly, special}) {
  assert.deepEqual(captures(paragraph, /individual courses at \$(\d+) and two-course bundles at \$(\d+)\b/),
    [single, bundle], 'Separate one course from one two-course purchase');
  assert.deepEqual(captures(paragraph, /\$(\d+) monthly extension takes a \$(\d+) course to \$(\d+)\b/),
    [monthly, single, single + monthly], 'Incorrect subscription renewal example');
  for (const {name,initial,renewal} of special) {
    const sentence = paragraph.split('. ').find(part => part.startsWith(name));
    assert.ok(sentence?.includes('per extra month'), 'Missing monthly exception for '+name);
    assert.deepEqual(amounts(sentence), [initial,renewal], name+' subscription terms');
  }
}

test('WGU billing units and current renewal examples agree across both articles and the rendered student pages', () => {
  const offer = offerTerms(provider);
  compareSubscription(subscriptionExample, offer);
  const current = paragraphs(article).find(p => p.includes('two-course bundles at'));
  assert.deepEqual(captures(current, /most courses at \$(\d+) and two-course bundles at \$(\d+)\b/),
    [offer.single,offer.bundle]);
  const access = provider.pace.match(/([a-z]+)- or ([a-z]+)-month initial access/);
  assert.ok(access, 'Expected an initial access range in the provider profile');
  const examples = [...current.matchAll(/gives you ([a-z]+) months/g)].map(match => match[1]);
  assert.deepEqual(examples.sort(), access.slice(1).sort(), 'Initial course access periods differ');
  const renewal = paragraphs(article).find(p => p.includes('usual extension'));
  assert.deepEqual(captures(renewal, /usual extension costs \$(\d+) per month/), [offer.monthly]);
  const terms = paragraphs(article).find(p => p.includes('two-course bundle is a separate purchase'));
  assert.deepEqual(captures(terms, /Count its initial \$(\d+) once/), [offer.bundle]);
  // A matching card or a historical paragraph must not mask stale body copy.
  for (const [html, text] of [[subscriptionPage,subscriptionExample],[postPage,current],
    [postPage,renewal],[postPage,terms],[profilePage,provider.priceNote],[profilePage,provider.pace]]) {
    assert.ok(html.includes('>'+text+'<'), 'Missing rendered billing or access terms: '+text.slice(0,60));
  }
  const row = article.sections.find(section => section.table).table.rows.find(([label]) => label.startsWith('Typical'));
  const cells = [...postPage.matchAll(/<tr><th scope="row">([^<]+)<\/th>(.*?)<\/tr>/gs)]
    .find(([,label]) => label === row[0]);
  assert.ok(cells, 'Expected rendered individual-course example');
  assert.deepEqual(amounts(cells[2]),[offer.single,offer.single+offer.monthly,offer.single+2*offer.monthly]);
});

test('review dates, official offer links and search previews refer to the same WGU price check', () => {
  const {single, monthly} = offerTerms(provider);
  assert.deepEqual(amounts(metadata.description), [single,single+monthly]);
  assert.deepEqual(amounts(article.lede), [single,single+monthly]);
  assert.ok(postPage.includes('<title>'+metadata.title+'</title>'));
  for (const field of ['name="description"','property="og:description"','name="twitter:description"']) {
    assert.ok(postPage.includes(field+' content="'+metadata.description+'"'), 'Stale '+field);
  }
  for (const [entry,html] of [[article,postPage],[subscription,subscriptionPage]]) {
    const source = entry.sources.find(item => item.url === provider.url);
    assert.equal(source?.checkedOn, provider.checkedOn, entry.slug+' pricing evidence');
    assert.ok(entry.reviewedOn >= source.checkedOn, 'The article review cannot predate its new price evidence');
    const post = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)]
      .map(item => JSON.parse(item[1])).find(item => item['@type'] === 'BlogPosting');
    assert.equal(post?.dateModified,entry.reviewedOn);
    assert.equal(post.headline,entry.title);
    assert.ok(html.includes('href="'+provider.url+'"'));
    assert.ok(html.includes('<time datetime="'+entry.reviewedOn+'">'));
  }
});

test('a different price, per-course bundle wording or renewal drift in the companion guide is rejected', () => {
  const offer = offerTerms(provider);
  for (const stale of [
    subscriptionExample.replace('at $'+offer.single, 'at $'+(offer.single+1)),
    subscriptionExample.replace('two-course bundles at', 'each course in a bundle at'),
    subscriptionExample.replace('course to $'+(offer.single+offer.monthly), 'course to $'+offer.single),
    subscriptionExample.replace('per extra month', 'per term')
  ]) {
    assert.notEqual(stale,subscriptionExample);
    assert.throws(() => compareSubscription(stale,offer), assert.AssertionError);
  }
});
