/** Accessibility and consistency audit fixes (2026-12-10). Reads the built site; no network or browser. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
const root=import.meta.dirname,read=path=>readFileSync(resolve(root,path),'utf8');

test('rankings fact lists hold only dt and dd groups (axe definition-list)',()=>{
 for(const view of ['rankings/campus/index.html','rankings/military/index.html']){
  const html=read('dist/'+view),lists=[...html.matchAll(/<dl class="rankings-facts">(.*?)<\/dl>/gs)].map(m=>m[1]);
  assert(lists.length>=12,view);
  for(const list of lists)for(const [,group] of list.matchAll(/<div[^>]*>(.*?)<\/div>/gs)){
   const children=[...group.matchAll(/<(\/?)([a-z]+)\b[^>]*>/g)];let depth=0;
   for(const [,close,tag] of children){if(!close&&depth===0)assert(['dt','dd'].includes(tag),view+': '+tag+' directly inside a fact group');if(close)depth--;else if(!['br','img','input'].includes(tag))depth++;}
  }
 }
 assert.doesNotMatch(read('dist/rankings.js'),/<\/dd><small>/);
});

test('plan "where else" links name the course after their visible text (axe label-content-name-mismatch)',()=>{
 const html=read('dist/degree-plans/wgu-business-management/index.html'),links=[...html.matchAll(/<a class="public-plan-elsewhere"([^>]*)>(.*?)<\/a>/gs)];
 assert(links.length>0);
 for(const [,attributes,body] of links){assert.doesNotMatch(attributes,/aria-label/);assert.match(body,/^Where else this course counts<span class="ds-visually-hidden">: .+<\/span>$/);}
});

test('career guides fold their complete source lists',()=>{
 const guides=[];const walk=dir=>{for(const entry of readdirSync(dir,{withFileTypes:true}))if(entry.isDirectory())walk(resolve(dir,entry.name));else if(entry.name==='index.html')guides.push(resolve(dir,entry.name));};
 walk(resolve(root,'dist/careers'));
 let folded=0;
 for(const file of guides){
  const html=readFileSync(file,'utf8'),section=html.match(/<section id="sources" class="article-sources">(.*?)<\/section>/s);
  if(!section)continue;
  const fold=section[1].match(/^<h2>Sources<\/h2><details class="article-sources-fold"><summary>Show all (\d+) sources<\/summary><ul class="source-list">(.*)<\/ul><\/details>$/s);
  assert(fold,file+' folds its sources');
  assert.equal((fold[2].match(/<li>/g)||[]).length,Number(fold[1]),file+' count matches');
  folded++;
 }
 assert(folded>=22,'career guides with folded sources: '+folded);
 for(const id of ['business','technology','ai-careers'])for(const source of JSON.parse(read('content/careers/'+id+'.json')).sources)assert(read('dist/careers/'+id+'/index.html').includes('href="'+source.url.replace(/&/g,'&amp;')+'"'),id+' keeps '+source.url);
});

test('the school directory has a section heading and workspace skip links stay first',()=>{
 assert.match(read('dist/schools/index.html'),/<h1>[^<]*<\/h1>.*?<h2 id="featured-schools-title">Schools with published degree plans<\/h2>.*?<article class="school-card/s);
 assert.match(read('dist/schools/index.html'),/<h2 id="school-grid-title" class="ds-visually-hidden">All schools<\/h2>/);
 const shell=read('dist/app-shell.js');
 for(const skip of ['start-skip','pf-skip','starter-review-skip'])assert(new RegExp('\\.'+skip+'[,)]').test(shell),skip);
 assert.match(read('dist/start.html'),/<body[^>]*>\s*<a class="start-skip" href="#start-app">/);
});

test('course-category pills meet text contrast on their tint',()=>{
 const css=read('dist/public-design.css');
 assert.match(css,/--cat-courses-ink:#1D4ED8;/);
 assert.match(read('dist/ds-tokens.css'),/--tok-cobalt:#1d4ed8/);
 assert.match(css,/\.source-group-count \{[^}]*color:var\(--cat-ink,var\(--cat\)\)/);
 assert.match(css,/\.source-card > \.source-kind \{[^}]*color:var\(--cat-ink,var\(--cat\)\)/);
});

test('step trail links are named by their own text, not an aria-label (axe label-content-name-mismatch)',()=>{
 const js=read('dist/step-trail.js');
 assert.doesNotMatch(js,/link\.setAttribute\('aria-label'/);
 assert.match(js,/class="step-trail-pos" style="' \+ HIDDEN \+ '">Section /);
 assert.match(js,/querySelector\('\.step-trail-pos'\)\.textContent = 'Section '/);
});

test('navy page-intro cards and nested controls keep readable ink and cobalt colors',()=>{
 const css=read('dist/public-design.css'),benchmark=read('dist/transfer-benchmark.css');
 assert.match(css,/body\.public-page \.page-intro \.benchmark-takeaways li \{[^}]*color:var\(--public-ink/);
 assert.match(css,/body\.public-page \.page-intro \.benchmark-takeaways a:not\(\.site-button\) \{ color:var\(--tok-cobalt/);
 assert.match(css,/body\.public-page \.page-intro \.transfer-hub-nav a:not\(\.site-button\) \{ color:var\(--public-ink/);
 assert.match(css,/body\.public-page \.school-card-top \.ds-chip \{ color:var\(--tok-cobalt/);
 assert.match(benchmark,/\.benchmark-takeaways li \{[^}]*color: var\(--public-ink/);
 assert.match(benchmark,/\.benchmark-takeaways a \{ color: var\(--tok-cobalt/);
});

test('muted text in expanded sections meets 4.5:1 (home route example, plan assessments, cost list, program coverage)',()=>{
 assert.match(read('dist/home-steps.css'),/body\.home-public \.home-route-example \{ --journey-muted:var\(--tok-muted,#4e5e74\);/);
 assert.match(read('dist/program-requirements.css'),/\.program-requirement-scope\{[^}]*color:#4e5e74\}/);
 assert.match(read('dist/course-assessment.css'),/\.course-assessment-reviewed\{[^}]*color:#4e5e74\}/);
 assert.match(read('dist/cost-comparison.css'),/\.cost-school-price del \{ color: #5f6b7a;/);
 assert.match(read('dist/programs.css'),/\.pf-coverage a\{color:#3d5f94\}/);
});

test('public plan pages keep the heading outline and unique table regions',()=>{
 const html=read('dist/degree-plans/wgu-business-management/index.html');
 assert.match(html,/<h2>Outside courses<\/h2>/);assert.doesNotMatch(html,/<h3>Outside courses<\/h3>/);
 const psych=read('dist/degree-plans/wgu-psychology/index.html'),labels=[...psych.matchAll(/role="region" aria-label="([^"]+)"/g)].map(m=>m[1]);
 assert(labels.length>1);assert.equal(new Set(labels).size,labels.length,'every course-choice table region has its own name');
 assert.match(read('dist/degree-plans/index.html'),/<select data-plan-sort aria-label="Sort plans">/);
 assert.match(read('dist/course-assessment-view.js'),/options\.headingLevel===2\?2:3/);
});
