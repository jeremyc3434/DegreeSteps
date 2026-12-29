/** SEO recovery acceptance checks for the December 2026 quality fixes. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {resolve} from 'node:path';

const dist=resolve(import.meta.dirname,'../dist');
const read=path=>readFile(resolve(dist,path),'utf8');
const sitemap=await read('sitemap.xml');
const locs=[...sitemap.matchAll(/<loc>https:\/\/degreesteps\.com([^<]*)<\/loc>/g)].map(match=>match[1]);
const locSet=new Set(locs);

function mainWords(html){
  const main=html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i)?.[1]||'';
  return main.replace(/<script[\s\S]*?<\/script>/gi,' ').replace(/<[^>]+>/g,' ').replace(/&[a-z]+;/gi,' ').trim().split(/\s+/).filter(Boolean).length;
}

test('sitemap drops off-core directories and stays in the high-value range',()=>{
  assert.equal(locSet.size,locs.length);
  assert.equal(locSet.has('/programs.html'),false);
  assert.equal(locs.filter(path=>path.startsWith('/careers/')).length,0);
  assert.equal(locs.filter(path=>path.startsWith('/high-school/')).length,0);
  assert.ok(locs.length>=280&&locs.length<=310,'sitemap URL count '+locs.length);
});

test('careers, high-school, and unmapped credit sources are noindex,follow and still render',async()=>{
  for(const path of ['careers/index.html','careers/business/index.html','high-school/dual-enrollment/index.html','programs.html','credit-sources/google-certificates/index.html']){
    const html=await read(path);
    assert.match(html,/<meta name="robots" content="noindex,follow">/,path);
    assert.match(html,/<h1[\s>]/,path);
  }
  assert.doesNotMatch(await read('credit-sources/sophia/index.html'),/<meta name="robots" content="noindex/);
  assert.ok(locSet.has('/credit-sources/sophia/'));
  assert.ok(locSet.has('/doctorates/'));
});

test('top credit-source pages are expanded, dated, and free of annual-price hedging',async()=>{
  for(const id of ['sophia','study-com','modern-states','straighterline','clep','dsst','wgu-single-courses','portage','westcott','asu-ulc']){
    const html=await read('credit-sources/'+id+'/index.html');
    assert.ok(mainWords(html)>=700,id+' words '+mainWords(html));
    assert.match(html,/Last verified/);
    assert.match(html,/"@type":"Article"/);
    assert.match(html,/"@type":"FAQPage"/);
    assert.match(html,/Reviewed by/);
    assert.doesNotMatch(html,/official pages disagree|verify checkout/i);
  }
});

test('author page, titles, and verification bylines meet the E-E-A-T bar',async()=>{
  const author=await read('authors/carson-collins/index.html');
  assert.match(author,/<title>Carson Collins \| DegreeSteps<\/title>/);
  assert.ok(mainWords(author)>=300,'author words '+mainWords(author));
  assert.match(author,/Liberty University student/);
  assert.doesNotMatch(author,/Jeremy Collins|DBA/);
  for(const path of ['blog/index.html','guides/how-transfer-credit-works/index.html','schools/western-governors-university/index.html','credit-sources/sophia/index.html','degree-plans/wgu-accounting/index.html']){
    const html=await read(path);
    assert.match(html,/Reviewed by <a href="\/authors\/carson-collins\/">Carson Collins<\/a>/,path);
    assert.match(html,/"@type":"Person"/,path);
    assert.doesNotMatch(html,/\| DegreeSteps \| DegreeSteps/);
  }
});

test('footer app links to robots-disallowed pages use nofollow',async()=>{
  const html=await read('index.html');
  for(const href of ['/plan.html','/portal.html','/account.html']){
    assert.match(html,new RegExp('<a href="'+href.replace('.','\\.')+'" rel="nofollow">'));
  }
});
