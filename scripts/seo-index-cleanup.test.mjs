/** SEO index cleanup: thin transfer pages, plan-less schools, founder E-E-A-T. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {loadPublicPlans} from './public-plan-pages.mjs';
import {loadSchoolLandings} from './school-landing.mjs';
import {FOUNDER_BIO,FOUNDER_PATH} from './citation-assets.mjs';

const dist=resolve(import.meta.dirname,'../dist');
const read=path=>readFile(resolve(dist,path),'utf8');
const sitemap=await read('sitemap.xml');
const locs=[...sitemap.matchAll(/<loc>https:\/\/degreesteps\.com([^<]*)<\/loc>/g)].map(match=>match[1]);
const locSet=new Set(locs);

test('the sitemap keeps published hubs and drops thin transfer and plan-less school URLs',async()=>{
  assert.equal(locSet.size,locs.length,'sitemap locations are unique');
  const plans=await loadPublicPlans(dist);
  assert.equal(plans.length,174);
  assert.equal(locs.filter(path=>/^\/degree-plans\/[^/]+\/$/.test(path)).length,174);
  for(const path of ['/transfer/','/credit-sources/','/blog/','/guides/','/doctorates/','/rankings/','/membership/','/schools/','/about/',FOUNDER_PATH,'/authors/']){
    assert.ok(locSet.has(path),path+' stays indexable');
  }
  assert.equal(locs.filter(path=>/^\/transfer\/[^/]+\/[^/]+\/$/.test(path)).length,0);
  const landings=await loadSchoolLandings(resolve(import.meta.dirname,'..'));
  const published=new Set(plans.map(plan=>plan.school));
  const schoolDirs=(await readdir(resolve(dist,'schools'),{withFileTypes:true})).filter(entry=>entry.isDirectory()).map(entry=>entry.name);
  let indexedSchools=0,noindexSchools=0;
  for(const slug of schoolDirs){
    const html=await read('schools/'+slug+'/index.html');
    const landing=[...landings.values()].find(item=>item.slug===slug);
    const hasPlans=published.has(landing?.planSchool)||published.has(landing?.school)||plans.some(plan=>plan.school&&('/schools/'+slug+'/')===('/schools/'+String(plan.school).normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/&/g,'and').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')+'/'));
    if(hasPlans){
      indexedSchools++;
      assert.doesNotMatch(html,/<meta name="robots" content="noindex,follow">/,slug);
      assert.ok(locSet.has('/schools/'+slug+'/'),slug+' stays in the sitemap');
    }else{
      noindexSchools++;
      assert.match(html,/<meta name="robots" content="noindex,follow">/,slug);
      assert.equal(locSet.has('/schools/'+slug+'/'),false,slug+' leaves the sitemap');
      assert.match(html,/<h1[\s>]/,slug+' stays reachable');
    }
  }
  assert.equal(indexedSchools,7,'existing school pages for published-plan schools stay indexed');
  assert.ok(noindexSchools>=60,'plan-less school pages are noindexed');
  assert.doesNotMatch(await read('schools/index.html'),/<meta name="robots" content="noindex/);
  assert.doesNotMatch(await read('transfer/index.html'),/<meta name="robots" content="noindex/);
  assert.ok(locSet.has('/credit-sources/'));
  for(const hub of ['sophia','study-com','clep','straighterline'])assert.ok(locSet.has('/transfer/'+hub+'/'),hub+' hub stays indexed');
});

test('every live transfer course page is noindex,follow and still renders',async()=>{
  const transferRoot=resolve(dist,'transfer');
  let coursePages=0;
  for(const provider of await readdir(transferRoot,{withFileTypes:true})){
    if(!provider.isDirectory())continue;
    for(const course of await readdir(resolve(transferRoot,provider.name),{withFileTypes:true})){
      if(!course.isDirectory())continue;
      const html=await read('transfer/'+provider.name+'/'+course.name+'/index.html');
      coursePages++;
      assert.match(html,/<meta name="robots" content="noindex,follow">/,provider.name+'/'+course.name);
      assert.match(html,/<link rel="canonical" href="https:\/\/degreesteps\.com\/transfer\//);
    }
  }
  assert.ok(coursePages>=150,'live transfer course pages remain available');
});

test('Jeremy Collins founder bio and Person JSON-LD appear on about, author, guides and blog hubs',async()=>{
  for(const path of ['about/index.html','authors/index.html','authors/jeremy-collins/index.html','guides/index.html','blog/index.html']){
    const html=await read(path);
    assert.match(html,/Jeremy Collins/);
    assert.match(html,/"@type":"Person"/);
    assert.match(html,/South College/);
    const blocks=[...html.matchAll(/<script type="application\/ld\+json">([^<]+)<\/script>/g)].map(match=>JSON.parse(match[1]));
    assert.ok(blocks.some(block=>block['@type']==='Person'&&block.name==='Jeremy Collins'),path+' Person JSON-LD');
  }
  const about=await read('about/index.html');
  assert.match(about,new RegExp(FOUNDER_BIO.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')));
  assert.match(about,/"@type":"Organization"/);
  assert.match(about,/"founder":\{/);
  const author=await read('authors/jeremy-collins/index.html');
  assert.match(author,/<h1>Jeremy Collins<\/h1>/);
  assert.match(author,/Founder of DegreeSteps/);
  assert.doesNotMatch(author,/BSBA|MBA from Purdue|without student debt/);
  const orgHome=await read('index.html');
  assert.match(orgHome,/"founder":\{/);
});
