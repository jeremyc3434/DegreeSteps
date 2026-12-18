// Rise stage 6: the student app shell and the consolidated shared stylesheets.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync,existsSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {coreSources,coreBundle} from './apply-brand-system.mjs';

const dist=resolve(import.meta.dirname,'../dist');
const read=name=>readFileSync(join(dist,name),'utf8');
const walk=dir=>readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?(e.name==='vendor'?[]:walk(join(dir,e.name))):[join(dir,e.name)]);
const retired=['homeschool-hub.css','homeschool-first-semester.css','homeschool-worksheet.css','guide-save.css','saved-items.css'];
const rules=css=>[...css.replace(/\/\*[\s\S]*?\*\//g,'').matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(m=>({selector:m[1].trim(),body:m[2]}));

test('ds-core.css is the current bundle of the four shared foundations, in cascade order',()=>{
  const sources=Object.fromEntries(coreSources.map(name=>[name,read(name)]));
  assert.deepEqual(coreSources,['ds-tokens.css','brand.css','experience.css','ds-components.css']);
  assert.equal(read('ds-core.css'),coreBundle(sources),'rebuild with node scripts/apply-brand-system.mjs');
});

test('every page loads the bundle once and no page references a merged stylesheet',()=>{
  // The transfer cleanup removed 135 consolidated course pages and added 8 provider hubs.
  const pages=walk(dist).filter(f=>f.endsWith('.html'));assert(pages.length>=580,pages.length+' HTML pages');
  for(const file of pages){
    const html=readFileSync(file,'utf8');
    assert.equal((html.match(/href="\/ds-core\.css"/g)||[]).length,1,file);
    for(const name of retired)assert(!html.includes(name),file+' still links '+name);
  }
  for(const name of retired)assert(!existsSync(join(dist,name)),name+' was merged and removed');
});

test('merged guide styles keep each print page setup scoped to its own page',()=>{
  const css=read('high-school-guide.css');
  for(const hook of ['.hs-hub-goals','.hs-first-semester-intro','.hs-worksheet-sheet','.guide-save-trigger'])assert(css.includes(hook),hook);
  assert.doesNotMatch(css,/@page\s*\{/,'no unnamed @page rule leaks onto every guide');
  assert.match(css,/body\.public-page:has\(#homeschool-first-semester\) \{ page: hs-first-semester; \}/);
  assert.match(css,/@page hs-first-semester \{ size: Letter; margin: 13mm; \}/);
  assert.match(css,/body\.public-page:has\(#homeschool-course-worksheet\) \{ page: hs-worksheet; \}/);
  assert.match(css,/@page hs-worksheet \{ margin: 14mm; \}/);
  assert(read('app-shell.css').includes('.saved-page .saved-card'),'Saved page styles live with the shell');
});

test('the shell stays quiet: no orange-filled shell control, and the tab bar has one column per destination',()=>{
  const css=read('app-shell.css'),js=read('app-shell.js');
  for(const {selector,body} of rules(css)){
    if(!/dp-shell/.test(selector)||/::before/.test(selector))continue;
    assert.doesNotMatch(body,/background(?:-color)?:\s*var\(--(?:dp-blue|tok-acc-btn|tok-acc)\b/,selector+' must not fill a shell control with the accent');
  }
  const destinations=(js.match(/\{id:'[a-z]+',title:'[^']+',href:'[^']+\.html',icon:'[a-z]+'\}/g)||[]).length;
  assert.equal(destinations,3);
  assert.match(css,new RegExp('\\.dp-shell-bottom \\{[^}]*grid-template-columns:repeat\\('+destinations+',minmax\\(0,1fr\\)\\)'));
  assert.match(css,/#degree-app-shell \.dp-shell-save-account \{[^}]*color:var\(--dp-ink\)/,'Save plan is a quiet secondary control');
});

test('focus never lands under the fixed header or phone tab bar',()=>{
  const css=read('app-shell.css'),js=read('app-shell.js');
  assert.match(css,/html:has\(> body\.dp-app-shell\) \{ scroll-padding-top:calc\(var\(--dp-header-height,72px\) \+ 12px\); \}/);
  assert.match(css,/scroll-padding-bottom:calc\(72px \+ env\(safe-area-inset-bottom,0px\) \+ 12px\)/);
  assert.match(js,/addEventListener\('focusin'/);
  assert.match(js,/document\.documentElement\?\.style\?\.setProperty\?\.\('--dp-header-height'/);
});
