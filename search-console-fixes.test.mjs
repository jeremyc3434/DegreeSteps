/** Search Console fixes (2026-12-09): school page links and canonicals, search copy, internal links. No network. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {createRequire} from 'node:module';
import {buildSchoolPageIndex,schoolPageFor,schoolKey} from './scripts/school-page-links.mjs';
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

test('the Worker canonicalizes legacy school views and sends /high-school/ to the high school guide',()=>{
 const worker=read('worker/index.mjs');
 assert.match(worker,/schoolPageFor\(schoolPageIndex,target\.searchParams\.get\('school'\)\)/);
 assert.match(worker,/'\/high-school\/'\]\.includes\(target\.pathname\)\)return Response\.redirect\(target\.origin\+'\/high-school\/dual-enrollment\/',301\)/);
 assert(read('dist/high-school/dual-enrollment/index.html').includes('<h1'));
});
