/* Transfer discovery through a real plan and a reviewed CSV import.
 * All assets are local; external requests and account APIs never reach a server. */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path');
const {chromium}=require('playwright');
const Library=require('./dist/course-library-engine.js');
const {mountOfflineSite}=require('./test-support/offline-site.cjs');

const BASE='http://127.0.0.1:8133',KEY='degreepath-guide-v3';
const COURSE_PATH='/transfer/sophia/soph-0015-english-composition-i/';
const PLAN_ID='liberty-business-residential',PLAN_PATH='/degree-plans/'+PLAN_ID+'/';
const OUTPUT=path.join(__dirname,'outputs/transfer-guide/browser');
const CSV='provider,code,title,credits,creditSystem,status,grade,score,completedOn\nSophia,SOPH-0015,English Composition I,3,semester,earned,B+,,2025-06-15\n';
const prior={id:'synthetic-existing-course',provider:'My former college',code:'HIST 999',title:'Synthetic prior history course',credits:4,creditSystem:'quarter',status:'earned',grade:'B',completedOn:'2024-05-20',evaluations:[]};
const stored=page=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),KEY);
const fits=async(page,stage)=>assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),stage+' must fit the viewport.');
async function clearCourseTitles(page){
 const result=await page.evaluate(()=>{
  let checked=0;const overlaps=[];
  for(const row of document.querySelectorAll('tr.course-plan-row')){
   const title=row.querySelector('.course-plan-name'),credits=row.querySelector('.course-plan-credits');
   if(!title||!credits||!title.getClientRects().length)continue;
   checked++;const c=credits.getBoundingClientRect(),walker=document.createTreeWalker(title,NodeFilter.SHOW_TEXT);let node;
   while(node=walker.nextNode())if(node.textContent.trim()){
    const range=document.createRange();range.selectNodeContents(node);
    for(const r of range.getClientRects())if(r.left<c.right-1&&r.right>c.left+1&&r.top<c.bottom-1&&r.bottom>c.top+1)overlaps.push(title.textContent.trim());
   }
  }
  return {checked,overlaps:[...new Set(overlaps)]};
 });
 assert(result.checked>0,'Check the actual course titles, not an empty plan.');
 assert.deepEqual(result.overlaps,[],'Course titles must not collide with their credit labels.');
}
async function screenshot(page,device,stage){await page.screenshot({path:path.join(OUTPUT,device+'-'+stage+'.png'),fullPage:true});}
function noAwards(state){
 for(const record of state.learning){
  assert.deepEqual(record.evaluations,[],'Course records must not create school-awarded placements.');
  assert.notEqual(record.confirmed,true);
 }
}
function preserved(state){
 assert.deepEqual(state.learning.find(record=>record.id===prior.id),prior,'Choosing a plan and importing must preserve the existing original record.');
 assert.equal(state.sheet.notes.private,'Keep this synthetic private note.');
 noAwards(state);
}
async function publicState(page,seed){const state=await stored(page);assert.equal(state.selectedPathwayId,'');assert.deepEqual(state.learning,seed.learning);assert.deepEqual(state.sheet.notes,seed.sheet.notes);}

(async()=>{
 await fs.mkdir(OUTPUT,{recursive:true});
 let browser,count=0;const errors=[],privateWrites=[];
 try{
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox','--disable-dev-shm-usage']});
  for(const [device,viewport] of [['desktop',{width:1440,height:1000}],['phone',{width:390,height:844}]]){
   const context=await browser.newContext({viewport,reducedMotion:'reduce'});
   await mountOfflineSite(context,{origin:BASE});
   context.on('request',request=>{if(!['GET','HEAD'].includes(request.method())&&/\/api\/(?:portal|account|auth|community|leads|owner|evaluations|templates|plans)(?:\/|$)/.test(new URL(request.url()).pathname))privateWrites.push({device,method:request.method(),url:request.url()});});
   const seed=Library.initialize(null);seed.learning=[structuredClone(prior)];seed.sheet.notes={private:'Keep this synthetic private note.'};
   await context.addInitScript(({key,state})=>{if(localStorage.getItem(key)===null)localStorage.setItem(key,JSON.stringify(state));},{key:KEY,state:seed});
   const page=await context.newPage();page.setDefaultTimeout(20000);
   page.on('pageerror',error=>errors.push({device,message:error.message}));
   try{
    await page.goto(BASE+'/transfer/',{waitUntil:'networkidle'});
    const search=page.getByRole('searchbox',{name:'Find a course',exact:true});
    await search.fill('no-such-course-for-this-browser-test');
    assert.equal(await page.locator('[data-resource-card]:visible').count(),0);
    assert.equal(await page.locator('[data-resource-group]:visible').count(),0);
    assert.equal((await page.locator('[data-resource-count]').innerText()).trim(),'0 matching resources');
    await search.fill('SOPH-0015');
    assert.equal(await page.locator('[data-resource-card]:visible').count(),1);
    assert.equal((await page.locator('[data-resource-count]').innerText()).trim(),'1 matching resource');
    const result=page.locator('[data-resource-card]:visible');assert.match(await result.innerText(),/English Composition I/);
    await fits(page,'Transfer directory');await publicState(page,seed);await screenshot(page,device,'directory');
    await result.locator('a[href="'+COURSE_PATH+'"]').click();
    await page.locator('[data-transfer-course="Sophia|SOPH-0015"]').waitFor();
    assert.equal((await page.locator('h1').innerText()).trim(),'Where Sophia English Composition I counts');
    assert.match(await page.locator('[data-transfer-qualifier]').innerText(),/Published school guidance, not credit awarded to you/);
    const row=page.locator('.transfer-table tbody tr').filter({has:page.locator('a[href="'+PLAN_PATH+'"]')});
    assert.equal(await row.count(),1);assert.match(await row.innerText(),/ENGL 101.*Composition and Rhetoric/s);
    assert.equal((await row.locator('[data-label="Credit in the school’s guide"]').innerText()).trim(),'3 credits');
    assert.equal((await row.locator('.transfer-status').innerText()).trim(),'Reviewed plan');
    const source=row.locator('.transfer-source');await source.locator('summary').click();
    assert(await source.evaluate(element=>element.open));
    assert(await source.locator('a[href="https://www.liberty.edu/residential/wp-content/uploads/Sophia-Learning-Transfer-Equivalencies.pdf"]').isVisible());
    await fits(page,'Open transfer evidence');await screenshot(page,device,'course-source');await source.locator('summary').click();
    await publicState(page,seed);

    // The primary action reaches the existing library with this exact course open.
    await page.getByRole('link',{name:'Add it to My courses',exact:true}).click();
    await page.waitForURL('**/courses.html?provider=Sophia&code=SOPH-0015');
    await page.locator('#courses-results[aria-busy="false"]').waitFor();
    const details=page.locator('#course-details-dialog[open]');await details.waitFor();
    assert(await details.getByRole('button',{name:'Save to My courses: English Composition I',exact:true}).isVisible());
    await publicState(page,seed);await fits(page,'Course library');
    await page.goBack({waitUntil:'networkidle'});await page.locator('[data-transfer-course="Sophia|SOPH-0015"]').waitFor();

    await page.locator('.transfer-table a[href="'+PLAN_PATH+'"]').click();
    await page.locator('[data-public-plan-id="'+PLAN_ID+'"]').waitFor();
    await publicState(page,seed);await fits(page,'Public plan preview');await screenshot(page,device,'plan-preview');
    await page.locator('.public-plan-actions').getByRole('link',{name:'Use this plan',exact:true}).click();
    await page.waitForURL('**/plan.html');await page.locator('tr.course-plan-row').first().waitFor();
    const selected=await stored(page);assert.equal(selected.selectedPathwayId,PLAN_ID);preserved(selected);assert.equal(selected.learning.length,1);

    // Use the plan's real upload action, then review original facts before saving.
    await page.locator('#sheet-toolbar').getByRole('link',{name:'Add my courses',exact:true}).click();
    await page.waitForURL('**/import-courses.html?from=plan');
    await page.locator('#import-files').setInputFiles({name:'synthetic-original-courses.csv',mimeType:'text/csv',buffer:Buffer.from(CSV)});
    await page.locator('#import-file-list').filter({hasText:'1 course row found'}).waitFor();
    await page.locator('#import-review').waitFor();
    assert.match(await page.locator('#import-review-count').innerText(),/^1 course from 1 file/);
    const imported=page.locator('#import-rows [data-course-row]');
    assert.equal(await imported.locator('[data-field="code"]').inputValue(),'SOPH-0015');
    assert.equal(await imported.locator('[data-field="credits"]').inputValue(),'3');
    assert.equal(await imported.locator('[data-field="creditSystem"]').inputValue(),'semester');
    assert.equal(await imported.locator('[data-field="status"]').inputValue(),'earned');
    const reviewed=await stored(page);assert.deepEqual(reviewed.learning,selected.learning,'Reviewing a file must not add records.');preserved(reviewed);
    await fits(page,'Course import review');await screenshot(page,device,'import-review');
    await page.locator('#import-apply').click();await page.locator('#import-success').waitFor();
    const saved=await stored(page),record=saved.learning.find(item=>item.provider==='Sophia'&&item.code==='SOPH-0015');
    assert(record,'The reviewed original course must be in My courses.');
    assert.equal(saved.selectedPathwayId,PLAN_ID);assert.equal(saved.learning.length,2);preserved(saved);
    assert.equal(record.title,'English Composition I');assert.equal(record.credits,3);assert.equal(record.creditSystem,'semester');assert.equal(record.status,'earned');assert.equal(record.grade,'B+');assert.equal(record.completedOn,'2025-06-15');
    assert.equal(await page.locator('#import-next').getAttribute('href'),'plan.html');await page.locator('#import-next').click();
    await page.waitForURL('**/plan.html');await page.locator('tr.course-plan-row').first().waitFor();
    const returned=await stored(page);assert.equal(returned.selectedPathwayId,PLAN_ID);assert.deepEqual(returned.learning,saved.learning);preserved(returned);
    await fits(page,'Returned plan');await clearCourseTitles(page);await screenshot(page,device,'plan-after-import');

    await page.goto(BASE+COURSE_PATH,{waitUntil:'networkidle'});
    const personal=page.locator('[data-my-course-add]');
    await personal.getByText('In My courses · Finished',{exact:true}).waitFor();
    assert.equal(await personal.locator('[data-my-course-default]').isVisible(),false);
    assert.equal(await personal.getByRole('link',{name:'View or change it',exact:true}).getAttribute('href'),'/courses.html?tab=mine&record='+encodeURIComponent(record.id));
    assert.deepEqual((await stored(page)).learning,saved.learning);await fits(page,'Saved transfer course');
    count++;console.log('PASS '+device+' transfer search → plan → reviewed original-course import');
   }catch(error){await screenshot(page,device,'failure').catch(()=>{});throw error;}
   finally{await context.close();}
  }
  assert.deepEqual(errors,[]);assert.deepEqual(privateWrites,[]);
  console.log(JSON.stringify({transferGuideJourneys:count,viewports:2,pageErrors:0,privateWrites:0,scope:'Actual built transfer discovery, source disclosure, library link, plan choice and reviewed local CSV import; no school awards or account writes.'}));
 }finally{await browser?.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
