import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {MAX_TITLE,MAX_DESCRIPTION,brandTitle,clampDescription,pickTitle} from './seo-copy.mjs';

const dist=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../dist');
const decode=text=>text.replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;|&#x27;/g,"'");
function indexablePages(){
  const pages=[];
  const walk=dir=>{for(const entry of fs.readdirSync(dir,{withFileTypes:true})){
    const full=path.join(dir,entry.name);
    if(entry.isDirectory()){if(!['data','node_modules'].includes(entry.name))walk(full);continue;}
    if(!entry.name.endsWith('.html'))continue;
    const html=fs.readFileSync(full,'utf8');
    if(/<meta[^>]+name="robots"[^>]+noindex/i.test(html))continue;
    const title=(html.match(/<title>([\s\S]*?)<\/title>/)||[])[1];
    const description=(html.match(/<meta name="description" content="([^"]*)"/)||[])[1];
    pages.push({file:path.relative(dist,full),title:decode(title||'').trim(),description:decode(description||'').trim()});
  }};
  walk(dist);return pages;
}
const pages=indexablePages();

test('search copy: every indexable page has a title of 60 characters or fewer and a description of 155 or fewer',()=>{
  assert.ok(pages.length>300,'expected the public site, found '+pages.length+' indexable pages');
  const problems=[];
  for(const page of pages){
    if(!page.title||page.title.length>MAX_TITLE)problems.push(page.file+': title is '+page.title.length+' characters');
    if(!page.description||page.description.length>MAX_DESCRIPTION)problems.push(page.file+': description is '+page.description.length+' characters');
    else if(page.description.length<50)problems.push(page.file+': description is only '+page.description.length+' characters');
  }
  assert.deepEqual(problems,[]);
});

test('search copy: titles and descriptions are unique across indexable pages',()=>{
  const seenTitles=new Map(),seenDescriptions=new Map(),duplicates=[];
  for(const page of pages){
    if(seenTitles.has(page.title))duplicates.push('title "'+page.title+'" on '+seenTitles.get(page.title)+' and '+page.file);else seenTitles.set(page.title,page.file);
    if(seenDescriptions.has(page.description))duplicates.push('description on '+seenDescriptions.get(page.description)+' and '+page.file);else seenDescriptions.set(page.description,page.file);
  }
  assert.deepEqual(duplicates,[]);
});

test('search copy helpers: brand is added only when it fits and descriptions end on a word boundary',()=>{
  assert.equal(brandTitle('Compare colleges'),'Compare colleges | DegreeSteps');
  const long='x'.repeat(50);
  assert.equal(brandTitle(long),long);
  const clamped=clampDescription('First sentence stays here. '+'word '.repeat(60));
  assert.ok(clamped.length<=MAX_DESCRIPTION);
  assert.ok(/\.$/.test(clamped));
  assert.throws(()=>pickTitle(['y'.repeat(70)]),/No search title fits/);
});

test('search copy: a shortened description never ends on a dangling word or a half list item',()=>{
  const clamped=clampDescription('Example University online degree completion: $270 per course, 60 credits required to start, a 90-credit transfer cap, Sophia and StraighterLine credit, pros and cons.');
  assert.ok(clamped.length<=MAX_DESCRIPTION);
  assert.doesNotMatch(clamped,/\b(and|or|the|a|of|to|with|for)\.$/);
  assert.equal(clamped,'Example University online degree completion: $270 per course, 60 credits required to start, a 90-credit transfer cap, Sophia and StraighterLine credit.');
  for(const page of pages)if(/^schools\//.test(page.file))assert.doesNotMatch(page.description,/\b(and|or|the|a|of|to|with|for)\.$/,page.file);
});

test('business plan search titles keep the full degree name when the institution has a long name',()=>{
  const pages=indexablePages();
  for(const [slug,subject] of [
    ['snhu-bs-business-administration','Business Administration'],
    ['umgc-bachelor-of-science-in-human-resource-management','Human Resource Management'],
    ['umgc-bachelor-of-science-in-marketing','Marketing']
  ]){
    const result=pages.find(page=>page.file===path.join('degree-plans',slug,'index.html'));
    assert(result?.title.includes(subject),slug);
    assert(!result.title.includes('…'));
    assert(result.title.length<=MAX_TITLE);
  }
});
