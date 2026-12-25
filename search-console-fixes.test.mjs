/** Search Console fixes (2026-12-09): school page links and canonicals, search copy, internal links. No network. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {createRequire} from 'node:module';
import {buildSchoolPageIndex,schoolPageFor,schoolKey,legacySchoolRedirect} from './scripts/school-page-links.mjs';
const require=createRequire(import.meta.url);
const root=import.meta.dirname,read=path=>readFileSync(resolve(root,path),'utf8'),json=path=>JSON.parse(read(path));

test('school page index uses exact names and reviewed aliases, and drops ambiguous matches',()=>{
 const index=buildSchoolPageIndex({
  pages:[{name:'Liberty University',path:'/schools/liberty-university/'},{name:'Colorado Technical University',path:'/schools/colorado-technical-university/'},{name:'Bad',path:'javascript:alert(1)'}],
  colleges:[{id:'liberty',name:'Liberty University',shortName:'Liberty'},{id:'ipeds-126827',name:'Colorado Technical University-Colorado Springs'},{id:'liberty-online',name:'Liberty University Online'},{id:'twin',name:'Liberty University',aliases:['Colorado Technical University']}]
 });
 assert.equal(index.ids.liberty,'/schools/liberty-university/');
 assert.equal(index.ids['ipeds-126827'],'/schools/colorado-technical-university/','reviewed IPEDS unit name');
 assert.equal(index.ids['liberty-online'],undefined,'no fuzzy matches');
 assert.equal(index.ids.twin,undefined,'a college that matches two pages links neither');
 assert.equal(schoolPageFor(index,'LIBERTY'),'/schools/liberty-university/');
 assert.equal(schoolPageFor(index,'Liberty University'),'/schools/liberty-university/');
 assert.equal(schoolPageFor(index,'nope'),null);
 assert.equal(schoolPageFor(index,'Bad'),null);
 assert.equal(schoolKey('Texas A&M–Commerce'),'texasamcommerce');
 assert.equal(legacySchoolRedirect(index,new URLSearchParams('school=liberty')),'/schools/liberty-university/');
 assert.equal(legacySchoolRedirect(index,new URLSearchParams('slug=liberty-university')),'/schools/liberty-university/');
 assert.equal(legacySchoolRedirect(index,new URLSearchParams('id=liberty')),'/schools/liberty-university/');
 assert.equal(legacySchoolRedirect(index,new URLSearchParams('school=nope')),'/schools/');
 assert.equal(legacySchoolRedirect(index,new URLSearchParams()),'/schools/');
});

test('rankings link colleges with a school page to /schools/, others keep the school view',()=>{
 const pages=json('dist/data/school-pages.json');
 assert(Object.keys(pages.ids).length>=30,'ranked colleges with school pages');
 for(const path of Object.values(pages.ids))assert.match(path,/^\/schools\/[a-z0-9-]+\/$/);
 for(const path of new Set(Object.values(pages.ids)))assert(read('dist'+path+'index.html').includes('<h1'),path+' exists');
 for(const view of ['rankings/index.html','rankings/campus/index.html','rankings/military/index.html']){
  const html=read('dist/'+view);
  for(const [id,path] of Object.entries(pages.ids)){
   assert.doesNotMatch(html,new RegExp('school\\.html\\?school='+id.replace(/[-]/g,'\\-')+'"'),view+' '+id);
  }
  assert.match(html,/<script type="application\/json" id="ds-school-pages">\{/,view);
 }
 const UI=require('./dist/rankings.js');UI.setSchoolPages({wgu:'/schools/western-governors-university/',x:'https://evil.test/'});
 assert.equal(UI.schoolURL({id:'wgu'}),'/schools/western-governors-university/');
 assert.equal(UI.schoolURL({id:'x'}),'/school.html?school=x');
 assert.equal(UI.schoolURL({id:'umgc'}),'/school.html?school=umgc');
});

test('the Worker 301s legacy school views and sends /high-school/ to the high school guide',()=>{
 const worker=read('worker/index.mjs');
 assert.match(worker,/legacySchoolRedirect\(schoolPageIndex,target\.searchParams\)/);
 assert.match(worker,/\['\/school\.html','\/school\.html\/'\]\.includes\(target\.pathname\)\)return Response\.redirect\(target\.origin\+legacySchoolRedirect\(schoolPageIndex,target\.searchParams\),301\)/);
 assert.match(worker,/'\/high-school\/'\]\.includes\(target\.pathname\)\)return Response\.redirect\(target\.origin\+'\/high-school\/dual-enrollment\/',301\)/);
 assert.match(worker,/\['\/authors\/jeremy-collins','\/authors\/jeremy-collins\/'\]\.includes\(target\.pathname\)\)return Response\.redirect\(target\.origin\+'\/authors\/carson-collins\/'\+target\.search,301\)/);
 assert(read('dist/high-school/dual-enrollment/index.html').includes('<h1'));
});

const meta=html=>({title:(html.match(/<title>([^<]*)<\/title>/)||[])[1],description:(html.match(/<meta name="description" content="([^"]*)"/)||[])[1]});
test('high-impression credit-source pages have rewritten search copy and no "Current offer." opener',()=>{
 const expected={
  'modern-states':'Modern States: Free CLEP Prep Courses and Exam Vouchers','sophia':'Sophia Learning: $99 a Month, Course Format and Transfer','westcott':'Westcott Courses: Prices and UMass Global Credit',
  'wgu-single-courses':'WGU Single Courses: Transcript, Credits and Transfer Checks','portage':'Portage Learning: $230 per Credit, Labs and Transcripts','straighterline':'StraighterLine: Monthly Cost, Course Fees and Transfer','tecep':'TECEP Exams: Cost per Credit and Transfer'
 };
 for(const [id,title] of Object.entries(expected)){const page=meta(read('dist/credit-sources/'+id+'/index.html'));assert(page.title.startsWith(title),id);assert(page.description.length<=155,id);}
 for(const source of json('dist/data/credit-sources.json').sources){
  let html;try{html=read('dist/credit-sources/'+source.id+'/index.html');}catch{continue;}
  assert.doesNotMatch(meta(html).description||'',/^Current offer\./,source.id);
 }
});

test('WGU single courses: the journal post explains the price, the source page covers transcript and transfer checks, and they link each other',()=>{
 const post=read('dist/blog/wgu-single-courses-prices-transfer-and-assessments/index.html'),source=read('dist/credit-sources/wgu-single-courses/index.html');
 assert.notEqual(meta(post).title,meta(source).title);
 assert.match(meta(post).title,/\$59\b/);assert.doesNotMatch(meta(post).title,/\$25\b/);assert.match(meta(source).title,/Transfer Checks/);
 assert(post.includes('href="/credit-sources/wgu-single-courses/"'));
 assert.match(source,/Read next: <a href="\/blog\/wgu-single-courses-prices-transfer-and-assessments\/">/);
});

test('every degree plan links to the career guides for its field, and every target exists',()=>{
 const library=json('dist/data/plan-library-index.json'),sitemap=read('dist/sitemap.xml');
 const plans=[...sitemap.matchAll(/<loc>https:\/\/degreesteps\.com(\/degree-plans\/[^<]+\/)<\/loc>/g)].map(m=>m[1]).filter(path=>path!=='/degree-plans/');
 assert(plans.length>=100,'plan pages in the sitemap');
 let linked=0;
 for(const path of plans){
  const html=read('dist'+path+'index.html'),section=html.match(/<section class="site-container public-plan-related public-plan-careers"><h2>Jobs for this degree<\/h2><ul>(.*?)<\/ul><\/section>/);
  if(!/data-public-plan-id/.test(html))continue;
  assert(section,path+' has career links');linked++;
  for(const [,href] of section[1].matchAll(/href="([^"]+)"/g)){assert.match(href,/^\/careers\/(?:professional-pathways\/)?[a-z-]+\/$/);assert(read('dist'+href+'index.html').includes('<h1'),href);}
 }
 assert(linked>=100,'plans with career links: '+linked);
 assert(Object.keys(library.subjects).every(id=>read('dist/careers/'+id+'/index.html')));
});
