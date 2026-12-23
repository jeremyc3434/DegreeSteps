import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {applyExperience} from './apply-brand-system.mjs';

test('a local feedback worksheet retains shared styling without acquiring analytics or account transport',async()=>{
 const source=await readFile(new URL('../dist/student-test.html',import.meta.url),'utf8'),result=applyExperience(source,'student-test.html');
 assert(result.html.includes('noindex,nofollow,noarchive'));assert(result.html.includes('student-test.js'));
 for(const script of ['growth-metrics.js','social-utm.js','site-header.js','app-shell.js','plan-save.js','coach.js','leads.js'])assert(!result.html.includes('src="/'+script+'"'));
 assert(result.styles.includes('ds-core.css'));assert.equal(result.styles.at(-1),'ds-overlays.css');
 assert.equal(applyExperience(result.html,'student-test.html').html,result.html);
 assert(applyExperience('<html><head></head><body></body></html>','index.html').html.includes('growth-metrics.js'),'Other public pages retain their existing behavior.');
 assert(applyExperience('<html><head></head><body></body></html>','index.html').html.includes('social-utm.js'),'Public pages capture first-party social UTM attribution.');
});

test('homepage walkthrough styling follows shared styles once and stays scoped to the homepage',()=>{
 const source='<html><head><link rel="stylesheet" href="/home-steps.css"><script src="/home-steps.js" defer></script></head><body class="public-page home-public"><main id="keep-home"></main></body></html>';
 const result=applyExperience(source,'index.html');
 assert.equal(result.styles.at(-1),'ds-overlays.css');
 const other=applyExperience('<html><head></head><body class="public-page"></body></html>','schools/example/index.html');
 for(const feature of ['home-return','home-match']){
  for(const asset of [feature+'.css',feature+'.js']){
   assert.equal(result.html.split('/'+asset+'"').length,2);
   assert(!other.html.includes(asset));
  }
 }
 assert.equal((result.html.match(/href="\/home-steps.css"/g)||[]).length,1);
 assert.equal((result.html.match(/src="\/home-steps.js"/g)||[]).length,1);
 assert(result.html.indexOf('href="/home-steps.css"')>result.html.indexOf('href="/public-design.css"'));
 assert.equal(applyExperience(result.html,'index.html').html,result.html);
 assert(!applyExperience('<html><head></head><body class="public-page"></body></html>','schools/example/index.html').styles.includes('home-steps.css'));
});

const css=html=>[...html.matchAll(/<link\b[^>]*\bhref="([^" ]+\.css)"/g)].map(match=>match[1]);
test('This week and the other Save plan pages load one complete save flow before and after rebuilding',async()=>{
 for(const name of ['week.html','plan.html','portal.html','courses.html','compare-plans.html','import-courses.html','credits-worth.html','degree-audit.html']){
  const source=await readFile(new URL('../dist/'+name,import.meta.url),'utf8');
  assert.equal(applyExperience(source,name).html,source,name+' must ship with its generated dependencies');
  const scripts=[...source.matchAll(/<script\b[^>]*\bsrc="\/?([^"]+)"/g)].map(match=>match[1]);
  for(const file of ['account-client.js','account-return.js','plan-save.js']){
   assert.equal(scripts.filter(src=>src===file).length,1,name+' needs one '+file);
   assert(scripts.indexOf(file)<=scripts.indexOf('plan-save.js'),name+' needs '+file+' by the time the save dialog starts');
  }
  assert.equal(css(source).filter(path=>path==='/plan-save.css').length,1,name+' needs the save dialog style');
 }
});

test('the complete working plan retains every source control while shared styles precede its dedicated design',async()=>{
 const before=await readFile(new URL('../dist/plan.html',import.meta.url),'utf8'),result=applyExperience(before,'plan.html');
 const required=['sheet-grid','sheet-task-panel','sheet-home','sheet-dialog','sheet-search'];
 for(const id of required.filter(id=>before.includes('id="'+id+'"')))assert(result.html.includes('id="'+id+'"'));
 assert.deepEqual(result.styles,['ds-core.css','workspace-design.css','plan-alerts.css','plan-save.css','plan-email.css','provider-offers.css','plan-design.css','plan-starter-workspace.css','ds-overlays.css']);
 assert.equal((result.html.match(/<script src="\/plan-email\.js"><\/script>/g)||[]).length,1,'The plan email script runs once, before the planner, so reopen links leave before the draft is read');
 assert.equal(css(result.html).at(-1),'/ds-overlays.css');
 assert.equal(css(result.html).filter(path=>path==='/plan-design.css').length,1,'The canonical worksheet design loads once');
 assert.equal(css(result.html).filter(path=>path==='/provider-offers.css').length,1,'Optional offers load once before the canonical worksheet style.');
 assert.equal(css(result.html).filter(path=>path==='/plan-redesign.css').length,0,'Retired visual layers cannot override the canonical worksheet');
 assert.equal(applyExperience(result.html,'plan.html').html,result.html);
 assert.deepEqual([...before.matchAll(/<script\b[^>]*\bsrc="([^"]+)"/g)].map(match=>match[1]),[...result.html.matchAll(/<script\b[^>]*\bsrc="([^"]+)"/g)].map(match=>match[1]));
});

test('public metadata, structured content and external styles survive deterministic wiring',()=>{
 const input='<!doctype html><html><head><title>Keep this title</title><link rel="canonical" href="https://degreesteps.com/guides/example/"><link rel="stylesheet" href="https://external.example/brand.css"><link rel="stylesheet" href="/brand.css"><script type="application/ld+json">{"@type":"Article","headline":"Keep this evidence"}</script></head><body class="public-page article-public"><main id="main"><p>Keep every researched paragraph.</p></main></body></html>';
 const result=applyExperience(input,'guides/example/index.html');
 assert.deepEqual(result.styles,['ds-core.css','public-design.css','ds-overlays.css']);assert.equal(result.workspace,false);
 for(const text of ['<title>Keep this title</title>','href="https://degreesteps.com/guides/example/"','href="https://external.example/brand.css"','{"@type":"Article","headline":"Keep this evidence"}','<p>Keep every researched paragraph.</p>'])assert(result.html.includes(text));
 assert.match(result.html,/<body class="public-page article-public ds-experience ds-public-page">/);assert.equal(applyExperience(result.html,'guides/example/index.html').html,result.html);
});

test('bare legacy builder bodies receive family styling without introducing a new setup flow or rewriting inline scripts',()=>{
 const inline="const example='<link rel=\"stylesheet\" href=\"/brand.css\">';";
 const source='<html><head><meta name="theme-color" content="#123456"></head><body><form id="existing-audit"><input type="hidden" name="existingContext" value="kept"></form><script>'+inline+'</script></body></html>';
 const result=applyExperience(source,'audit.html');
 assert.deepEqual(result.styles,['ds-core.css','workspace-design.css','discovery-design.css','ds-overlays.css']);
 assert.match(result.html,/<body class="ds-experience ds-workspace-page ds-discovery-page">/);
 assert(result.html.includes(inline));assert(result.html.includes('<input type="hidden" name="existingContext" value="kept">'));
 assert.equal((result.html.match(/id="existing-audit"/g)||[]).length,1);assert.equal(applyExperience(result.html,'audit.html').html,result.html);
});

test('course, comparison, community and protected settings routes keep separate presentation families',()=>{
 const source='<html><head></head><body class="existing-page"><form id="keep-me"></form></body></html>';
 for(const [name,family]of [['courses.html','collection'],['import-courses.html','collection'],['compare-plans.html','comparison'],['community.html','community'],['account.html','settings'],['admin.html','settings'],['coverage.html','settings']]){
  const result=applyExperience(source,name);assert.equal(result.family,family);assert.equal(result.workspace,true);assert(result.styles.includes(family+'-design.css'));assert(result.styles.indexOf(family+'-design.css')>result.styles.indexOf('workspace-design.css'));if(['courses.html','compare-plans.html'].includes(name))assert(result.styles.indexOf('plan-save.css')>result.styles.indexOf(family+'-design.css'));assert(result.html.includes('id="keep-me"'));assert(result.html.includes('existing-page'));
 }
 const library=applyExperience(source,'library.html');assert.equal(library.family,null);assert.equal(library.styles.at(-1),'ds-overlays.css');
});

test('reachable private tools share navigation without changing redirect or public pages',()=>{
 const source='<html><head></head><body><main id="kept-tool"></main></body></html>';
 for(const name of ['degree-audit.html','growth.html','coverage.html']){
  const result=applyExperience(source,name);assert.equal((result.html.match(/src="\/app-shell.js"/g)||[]).length,1);assert(result.html.indexOf('src="/site-header.js"')<result.html.indexOf('src="/app-shell.js"'));assert.equal(applyExperience(result.html,name).html,result.html);assert(result.html.includes('id="kept-tool"'));
 }
 for(const name of ['audit.html','guided.html','about/index.html'])assert(!applyExperience(source,name).html.includes('src="/app-shell.js"'));
});

test('a partial fragment cannot silently become a branded public page',()=>{
 for(const source of ['<div>Private form</div>','<html><head></head></html>','<body>Missing head</body>'])assert.throws(()=>applyExperience(source,'account.html'),/complete HTML document/);
});


test('starting-plan components follow their page designs once, including the protected review view',()=>{
 const source='<html><head><link rel="stylesheet" href="/plan-starter-workspace.css"><link rel="stylesheet" href="/plan-starter-discovery.css"><link rel="stylesheet" href="/plan-starter-review.css"></head><body></body></html>';
 for(const[name,base,component]of [['plan.html','plan-design.css','plan-starter-workspace.css'],['programs.html','discovery-design.css','plan-starter-discovery.css'],['plan-starter-review.html','settings-design.css','plan-starter-review.css']]){
  const result=applyExperience(source,name);
  assert(result.styles.indexOf(component)>result.styles.indexOf(base));
  assert.equal(css(result.html).filter(value=>value==='/'+component).length,1);
  assert.equal(result.workspace,true);
  assert.equal(result.styles.at(-1),'ds-overlays.css');
  assert.equal(applyExperience(result.html,name).html,result.html);
 }
});
