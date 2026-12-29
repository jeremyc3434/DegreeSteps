import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {renderEditorialSection} from './public-editorial.mjs';

const read=path=>readFile(new URL('../'+path,import.meta.url),'utf8');
const content=JSON.parse(await read('content/public-content.json'));
const slug='90-credit-bachelors-programs-nationwide';
const article=content.articles.find(item=>item.slug===slug);

test('the national comparison separates current offerings from conditional 2027 launches',()=>{
 assert(article);
 const current=article.sections[0].table.rows.map(row=>row[0]).join(' ');
 assert.match(current,/Creighton/);assert.match(current,/George Fox/);assert.match(current,/Phoenix/);
 assert.doesNotMatch(current,/Northern Iowa|Social Work|BSW/);
 const pending=article.sections[1].table.rows;
 assert(pending.some(row=>/Northern Iowa/.test(row[0])&&/2027/.test(row[1])&&/HLC/.test(row[2])));
 assert(pending.some(row=>/Social Work/.test(row[0])&&/2027/.test(row[1])&&/NWCCU/.test(row[2])));
 assert.match(JSON.stringify(article.sections),/does not automatically make your remaining education 25% cheaper/);
 assert.match(JSON.stringify(article.sections),/Neither an online format nor prior-learning assessment establishes acceptance/);
 for(const section of article.sections)assert.doesNotThrow(()=>renderEditorialSection(section,0));
 const bySlug=new Map(content.articles.map(item=>[item.slug,item]));
 for(const related of article.related)assert(bySlug.has(related));
 assert(bySlug.get('maine-90-credit-applied-bachelors-degrees').related.includes(slug));
});

test('the actual generated comparison has current canonical metadata, citations and sitemap entry',async()=>{
 const url='https://degreesteps.com/blog/'+slug+'/';
 const [html,sitemap]=await Promise.all([read('dist/blog/'+slug+'/index.html'),read('dist/sitemap.xml')]);
 assert(html.includes('rel="canonical" href="'+url+'"'));
 assert(html.includes(article.description.replaceAll('&','&amp;')));
 assert(sitemap.includes('<loc>'+url+'</loc><lastmod>'+article.reviewedOn+'</lastmod>'));
 const schemas=[...html.matchAll(/<script type="application\/ld\+json">([^]*?)<\/script>/g)].map(match=>JSON.parse(match[1]));
 assert(schemas.some(item=>item['@type']==='BlogPosting'&&item.url===url&&item.dateModified===article.reviewedOn));
 for(const source of article.sources)assert(html.includes(source.url.replaceAll('&','&amp;')),source.url);
});

test('Google source guidance covers both ACE periods and keeps the older awards intact',async()=>{
 const catalog=JSON.parse(await read('dist/data/credit-sources.json'));
 const google=catalog.sources.find(source=>source.id==='google-certificates');
 assert.equal(google.mappingStatus,'catalog-only');
 assert.equal(google.checkedOn,'2026-12-28','The December 28 provider recheck updates the whole-provider date.');
 const sitemap=await read('dist/sitemap.xml');
 // The directory follows the latest review across providers. A price change at
 // WGU must advance that index without silently re-dating Google's ACE evidence.
 const latest=[catalog.checkedOn,...catalog.sources.flatMap(source=>[source.checkedOn,source.recommendationReview?.checkedOn])].filter(Boolean).sort().at(-1);
 assert(sitemap.includes('<loc>https://degreesteps.com/credit-sources/</loc><lastmod>'+latest+'</lastmod>'));
 assert.equal(sitemap.includes('<loc>https://degreesteps.com/credit-sources/google-certificates/</loc>'),false,'Google certificates stay reachable and leave the sitemap until a published plan maps them');
 assert.match(await read('dist/credit-sources/google-certificates/index.html'),/<meta name="robots" content="noindex,follow">/);
 assert.equal(google.recommendationReview.checkedOn,'2026-12-12');
 assert.equal(google.recommendationReview.followUpOn,'2026-12-18');
 const html=await read('dist/credit-sources/google-certificates/index.html');
 assert.match(html,/2026-12-01 to 2029-11-30/);
 assert.match(html,/2025-12-01 to 2026-11-30/);
 assert.match(html,/Earlier completions and college awards remain intact/);
 const directory=await read('dist/credit-sources/index.html');
 const guide=await read('dist/guides/ace-nccrs-and-accreditation/index.html');
 for(const page of [html,directory,guide]){
  assert.doesNotMatch(page,/These reviewed recommendation periods have ended|no later recommendation was found|showed a later successor/i);
  assert.match(page,/November 30, 2029/);
 }
 for(const record of google.recommendationReview.records){
  const href=record.url.replaceAll('&','&amp;');
  assert(html.includes(href));assert(guide.includes(href));
 }
});

test('South general exclusions do not become a graduate CBE transfer allowance',async()=>{
 const input=JSON.parse(await read('content/school-insights.json'));
 const output=JSON.parse(await read('dist/data/school-insights.json'));
 const school=input.schools.find(item=>item.id==='south-college');
 assert.deepEqual(output.schools.find(item=>item.id===school.id),school);
 assert.match(school.transferPolicy.note,/excludes Sophia Learning and StraighterLine/);
 assert.match(school.transferPolicy.note,/no common CBE transfer cap was verified/);
 assert.equal(school.metrics.transferAllowance,null);
 assert(!school.scope.levels.includes('bachelor'));
});
