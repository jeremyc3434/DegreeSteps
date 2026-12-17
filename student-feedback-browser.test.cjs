/* Self-guided study page: synthetic notes only; all API/external traffic is blocked. */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path');
const {chromium}=require('playwright');
const Import=require('./dist/record-import-engine.js');
const BASE=(process.env.DEGREEPATH_TEST_URL||'http://127.0.0.1:8136/').replace(/\/?$/,'/'),ORIGIN=new URL(BASE).origin;
const OUT=process.env.DEGREESTEPS_FEEDBACK_ARTIFACTS||'/tmp/degreesteps-student-feedback-qa';
let browser;const contexts=[],results=[],errors=[],privateRequests=[],assetFailures=[];
async function open(width,{javaScriptEnabled=true,clipboard=false}={}){
 const context=await browser.newContext({viewport:{width,height:width<700?844:1000},javaScriptEnabled,reducedMotion:'reduce'});contexts.push(context);
 if(!process.env.DEGREEPATH_TEST_URL)await require('./test-support/offline-site.cjs').mountOfflineSite(context,{origin:ORIGIN});
 await context.route('**/*',route=>{const request=route.request(),url=new URL(request.url());if(url.origin!==ORIGIN||url.pathname.startsWith('/api/')||!['GET','HEAD','OPTIONS'].includes(request.method())){privateRequests.push({url:request.url(),method:request.method()});return route.abort('blockedbyclient');}return route.fallback();});
 if(clipboard)await context.addInitScript(()=>{window.__copied=null;Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async value=>{window.__copied=value;}}});});
 else await context.addInitScript(()=>{Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async()=>{throw Error('Synthetic clipboard rejection');}}});});
 const page=await context.newPage();page.setDefaultTimeout(15000);page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.status()>=400)assetFailures.push({url:r.url(),status:r.status()});});
 await page.goto(BASE+'student-test.html',{waitUntil:'networkidle'});return page;
}
async function test(name,fn){try{await fn();results.push({name,status:'passed'});console.log('PASS '+name);}catch(error){results.push({name,status:'failed',error:String(error.stack||error)});console.error('FAIL '+name+' '+error.message);const page=contexts.at(-1)?.pages()[0];if(page){await page.screenshot({path:path.join(OUT,name.replace(/[^a-z0-9]+/gi,'-')+'-failure.png')}).catch(()=>{});await fs.writeFile(path.join(OUT,name.replace(/[^a-z0-9]+/gi,'-')+'-failure.txt'),await page.locator('body').innerText().catch(()=>''));}}finally{for(const c of contexts.splice(0))await c.close();}}
async function layout(p){const size=await p.evaluate(()=>({width:innerWidth,document:document.documentElement.scrollWidth,body:document.body.scrollWidth}));assert(size.document<=size.width+1&&size.body<=size.width+1,JSON.stringify(size));const targets=await p.locator('button,#test-open-site,#test-sample-download,select').evaluateAll(nodes=>nodes.map(n=>({text:n.textContent.trim(),visible:n.getClientRects().length>0,height:n.getBoundingClientRect().height,font:parseFloat(getComputedStyle(n).fontSize)})).filter(n=>n.visible));assert(targets.every(n=>n.height>=44&&n.font>=14),JSON.stringify(targets));}
(async()=>{try{await fs.mkdir(OUT,{recursive:true});browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox','--disable-dev-shm-usage']});
 for(const width of[320,390,1440])await test('shareable feedback page readable and sample CSV downloads '+width,async()=>{const p=await open(width);await layout(p);assert.match(await p.locator('meta[name=robots]').getAttribute('content'),/noindex/);assert.equal(await p.locator('h1').count(),1);assert.equal(await p.locator('.test-task').count(),5);assert.equal(await p.locator('#test-open-site').getAttribute('target'),'_blank');assert.match(await p.locator('body').innerText(),/Sign-in is optional/);assert.equal(await p.locator('input[type=email],input[type=password],input[name=name]').count(),0);const downloading=p.waitForEvent('download');await p.locator('#test-sample-download').click();const download=await downloading;assert.equal(download.suggestedFilename(),'degreesteps-sample-courses.csv');const text=await fs.readFile(await download.path(),'utf8'),parsed=Import.parseCSV(text).rows.map(row=>row.record);assert.equal(parsed.length,3);assert.equal(parsed.filter(r=>r.status==='earned').length,2);assert(parsed.some(r=>r.status==='saved'));await p.screenshot({path:path.join(OUT,'student-test-'+width+'.png'),fullPage:false});});
 await test('answers persist on reload and feedback downloads only locally',async()=>{const p=await open(390);await p.selectOption('#test-situation','Changing my degree or school');await p.check('input[name=task1][value="Got stuck"]');await p.fill('#task1-note','SYNTHETIC FEEDBACK <script>not executed</script>');await p.selectOption('#test-confidence','2');await p.reload({waitUntil:'networkidle'});assert.equal(await p.locator('#task1-note').inputValue(),'SYNTHETIC FEEDBACK <script>not executed</script>');assert(await p.locator('input[name=task1][value="Got stuck"]').isChecked());const downloading=p.waitForEvent('download');await p.locator('#test-download-feedback').click();const download=await downloading;assert.match(download.suggestedFilename(),/^degreesteps-feedback-\d{4}-\d{2}-\d{2}\.txt$/);const text=await fs.readFile(await download.path(),'utf8');assert.match(text,/Result: Got stuck/);assert.match(text,/Confidence about the next step \(1–5\): 2/);assert.match(text,/SYNTHETIC FEEDBACK <script>not executed<\/script>/);assert.match(await p.locator('#test-status').innerText(),/nothing was sent automatically/);assert.equal(await p.evaluate(()=>localStorage.getItem('degreepath-guide-v3')),null);});
 await test('optional planning feedback previews, copies and downloads identical text',async()=>{
  const p=await open(320,{clipboard:true});
  const timing=p.locator('#test-plan-time'),clarity=p.locator('#test-after-save'),area=p.locator('#test-feedback-text');
  assert.equal(await p.locator('#student-feedback-form :required').count(),0);
  await p.locator('#test-feedback-preview summary').click();
  await p.waitForFunction(()=>document.getElementById('test-feedback-text').value.includes('Time to first plan (estimate): Not answered'));
  assert.match(await area.inputValue(),/Did I know what to do after saving\? Not answered/);
  await timing.selectOption('Under 2 minutes');await clarity.selectOption('I didn’t save');
  await p.fill('#task1-note','SYNTHETIC <b>feedback</b>');
  const text=await area.inputValue();
  assert.match(text,/Time to first plan \(estimate\): Under 2 minutes/);
  assert.match(text,/Did I know what to do after saving\? I didn’t save/);
  assert.match(text,/SYNTHETIC <b>feedback<\/b>/);
  assert.equal(await p.locator('#test-feedback-preview b').count(),0);await layout(p);
  await p.reload({waitUntil:'networkidle'});
  assert.equal(await timing.inputValue(),'Under 2 minutes');assert.equal(await clarity.inputValue(),'I didn’t save');
  await p.locator('#test-copy-feedback').click();assert.equal(await p.evaluate(()=>window.__copied),text);
  const downloading=p.waitForEvent('download');await p.locator('#test-download-feedback').click();
  const download=await downloading;assert.equal(await fs.readFile(await download.path(),'utf8'),text);
  await clarity.selectOption('After looking around');await p.locator('#test-copy-feedback').click();
  assert.match(await p.evaluate(()=>window.__copied),/Did I know what to do after saving\? After looking around/);
  await p.locator('#test-clear-answers').click();await p.locator('#test-confirm-clear').click();
  assert.equal(await timing.inputValue(),'');assert.equal(await clarity.inputValue(),'');
  assert.equal(await area.inputValue(),'');assert(await area.isHidden());
 });
 await test('clipboard rejection offers a selectable readable fallback',async()=>{const p=await open(390);await p.fill('#test-blocker','SYNTHETIC copy fallback');await p.locator('#test-copy-feedback').click();const fallback=p.locator('#test-feedback-text');await fallback.waitFor();assert.match(await fallback.inputValue(),/SYNTHETIC copy fallback/);assert(await fallback.evaluate(n=>n===document.activeElement&&n.selectionEnd>n.selectionStart));await layout(p);});
 await test('clipboard success copies notes without a backend',async()=>{const p=await open(1440,{clipboard:true});await p.fill('#test-trust','SYNTHETIC copied feedback');await p.locator('#test-copy-feedback').click();assert.match(await p.evaluate(()=>window.__copied),/SYNTHETIC copied feedback/);assert(await p.locator('#test-copy-fallback').isHidden());assert.match(await p.locator('#test-status').innerText(),/Feedback copied/);});
 await test('clear has a cancel path and does not touch a student plan',async()=>{const p=await open(390);await p.evaluate(()=>localStorage.setItem('degreepath-guide-v3','SYNTHETIC ORIGINAL PLAN'));await p.fill('#task1-note','Keep until confirmed');await p.locator('#test-clear-answers').click();await p.locator('#test-cancel-clear').click();assert.equal(await p.locator('#task1-note').inputValue(),'Keep until confirmed');await p.locator('#test-clear-answers').click();await p.locator('#test-confirm-clear').click();assert.equal(await p.locator('#task1-note').inputValue(),'');assert.equal(await p.evaluate(()=>sessionStorage.getItem('degreesteps-student-test-feedback-v1')),null);assert.equal(await p.evaluate(()=>localStorage.getItem('degreepath-guide-v3')),'SYNTHETIC ORIGINAL PLAN');assert(await p.locator('#test-clear-answers').evaluate(n=>n===document.activeElement));});
 await test('tasks and sample download remain available without JavaScript',async()=>{const p=await open(390,{javaScriptEnabled:false});assert(await p.locator('noscript').isVisible());assert.equal(await p.locator('.test-task').count(),5);assert.match(await p.locator('#test-sample-download').getAttribute('href'),/^data:text\/csv/);await layout(p);});
 assert.deepEqual(errors,[]);assert.deepEqual(privateRequests,[],'No private or external requests were made.');assert.deepEqual(assetFailures,[],'No missing page assets.');console.log(JSON.stringify({passed:results.filter(r=>r.status==='passed').length,failed:results.filter(r=>r.status==='failed').length,realParticipants:0,privateRequests:privateRequests.length}));if(results.some(r=>r.status==='failed'))process.exitCode=1;
}finally{await browser?.close();await fs.writeFile(path.join(OUT,'report.json'),JSON.stringify({results,errors,privateRequests,assetFailures,realParticipants:0},null,2)+'\n');}})().catch(error=>{console.error(error);process.exitCode=1;});
