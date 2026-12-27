/* Degree-plan progress tracker: check-off, live remaining totals, device persistence, reset, layout and axe. */
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {mountOfflineSite}=require('./test-support/offline-site.cjs');
const {HUMAN_VISITOR_UA,emulateHumanVisitor}=require('./test-support/human-visitor.cjs');
const axe=require('axe-core');
const origin='http://127.0.0.1:8133';
const PLAN='/degree-plans/wgu-business-management/';
const KEY='degreesteps-plan-progress-v1:wgu-business-management';

async function withPage(browser,width,run){
  const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block',userAgent:HUMAN_VISITOR_UA});
  await emulateHumanVisitor(context);
  await mountOfflineSite(context,{origin});
  const page=await context.newPage();
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  try{await run(page);assert.deepEqual(errors,[]);}
  finally{await context.close();}
}

async function noOverflow(page){
  const overflow=await page.evaluate(()=>({scroll:document.documentElement.scrollWidth,width:window.innerWidth}));
  assert(overflow.scroll<=overflow.width+1,'horizontal overflow '+overflow.scroll+' > '+overflow.width);
}

async function checkUmpiDeadline(page){
  const calendar='/schools/university-of-maine-at-presque-isle/#sl-deadlines';
  await page.goto(origin+'/degree-plans/umpi-ba-business-leadership/');
  const cue=page.locator('[data-progress-cutoff] a');
  const next=page.locator('[data-progress-next]');
  assert.equal(await page.locator('.plan-step-one a[href="'+calendar+'"]').count(),1);
  assert.match(await page.locator('#plan-step-one-title').innerText(),/deadline before paying/);
  assert.match(await next.innerText(),/^Review English Composition I/);
  await cue.waitFor({state:'visible'});
  assert.equal(await cue.getAttribute('href'),calendar);
  await noOverflow(page);
  // Marking a course complete is distinct from sending its official transcript.
  await page.evaluate(()=>{
    const model=JSON.parse(document.getElementById('plan-progress-data').textContent);
    const completed=model.courses.filter(c=>c.outside).flatMap(c=>c.ids);
    localStorage.setItem('degreesteps-plan-progress-v1:'+model.slug,JSON.stringify({v:1,slug:model.slug,completed}));
  });
  await page.reload();
  await cue.waitFor({state:'visible'});
  assert.match(await next.innerText(),/Review UMPI’s transcript deadline/);
  assert.equal(await next.getAttribute('href'),calendar);
  assert.match(await page.locator('[data-progress-next-detail]').innerText(),/CLEP transcript request/);
  assert.match(await page.locator('[data-progress-cutoff]').innerText(),/receive alternative credit by the first session/);
  await noOverflow(page);
  assert.equal(await cue.count(),1);
  await cue.click();
  await page.waitForURL(origin+calendar);
  const table=page.locator('#sl-deadlines table');
  assert.match(await table.innerText(),/Alternative credit due/);
  assert.match(await table.innerText(),/Classes start/);
  for(const slug of ['umpi-maol-yourpace','wgu-business-management']){
    await page.goto(origin+'/degree-plans/'+slug+'/');
    assert.equal(await page.locator('[data-progress-cutoff] a').count(),0);
    if(slug==='umpi-maol-yourpace')assert.doesNotMatch(await next.innerText(),/transcript/i);
  }
}

async function checkPrivateUmpiDeadline(page){
  const Sheet=require('./dist/sheet-state.js'),Journey=require('./dist/journey-engine.js'),Catalog=require('./dist/program-catalog.js');
  const registry=Catalog.attachRegistry(Catalog.merge(require('./dist/data/pathways.json'),require('./dist/data/program-catalog.json')),require('./dist/data/curriculum-registry.json'));
  const route=registry.pathways.find(row=>row.modelId==='curriculum-umpi-ba-business-leadership');
  const student=Journey.initialize(Sheet.selectPathway(Sheet.initialize(null,null,registry),route),null,registry);
  student.profile={...student.profile,hasPrior:'none',learnerStage:'new',modality:'online'};
  student.journey.answers={...student.journey.answers,prior:'none'};
  student.journey.completed=true;
  const key='degreepath-guide-v3',calendar='/schools/university-of-maine-at-presque-isle/#sl-deadlines';
  await page.addInitScript(({key,student})=>{
    if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(student));
  },{key,student});
  await page.goto(origin+'/plan.html');
  await page.locator('#plan-next-action [data-plan-task="check-transfer-deadline"]').click();
  const task=page.locator('#sheet-home [data-dc-task="check-transfer-deadline"]');
  await task.waitFor({state:'visible'});
  assert.match(await task.innerText(),/first session/);
  assert.equal(await task.locator('a[href="'+calendar+'"]').count(),1);
  await noOverflow(page);
  await task.locator('[data-dc-check]').check();
  await page.locator('#plan-next-action[data-next-action="first-course"]').waitFor();
  await page.reload();
  await page.locator('#plan-next-action[data-next-action="first-course"]').waitFor();
  assert.deepEqual(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)).learning,key),student.learning);
  await page.goto(origin+'/portal.html?view=school');
  const rules=page.locator('[aria-label="Published school rules"]');
  await rules.waitFor({state:'visible'});
  assert.match(await rules.innerText(),/first session/);
  await rules.locator('a[href="'+calendar+'"]').click();
  await page.locator('#sl-deadlines table').waitFor();
}

async function runAxe(page){
  await page.addScriptTag({content:axe.source});
  const result=await page.evaluate(async()=>await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}}));
  assert.deepEqual(result.violations.map(item=>item.id+' '+item.nodes.length+' '+item.help),[]);
}

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/google-chrome',args:['--no-sandbox','--disable-dev-shm-usage']});
  try{
    for(const width of [1440,390]){
      await withPage(browser,width,checkUmpiDeadline);
      await withPage(browser,width,checkPrivateUmpiDeadline);
      await withPage(browser,width,async page=>{
        await page.goto(origin+PLAN);
        const panel=page.locator('[data-plan-progress]');
        await panel.waitFor();
        await page.evaluate(()=>{for(const node of document.querySelectorAll('details.public-plan-leaf, details.public-plan-section'))node.open=true;});
        await page.locator('[data-progress-course]').first().waitFor();
        assert.equal(await page.locator('[data-progress-course]').first().isDisabled(),false);
        await noOverflow(page);
        const beforeCredits=await page.locator('[data-progress-credits]').innerText();
        const beforeCost=await page.locator('[data-progress-cost]').innerText();
        const beforeTime=await page.locator('[data-progress-time]').innerText();
        assert.match(beforeCredits,/^0 of 110 competency units completed$/);
        const boxes=page.locator('[data-progress-course]');
        const ids=await boxes.first().getAttribute('data-progress-course');
        await boxes.first().check();
        await page.waitForFunction(()=>document.querySelector('[data-progress-credits]')?.textContent!=='0 of 110 competency units completed');
        const afterCredits=await page.locator('[data-progress-credits]').innerText();
        assert.notEqual(afterCredits,beforeCredits);
        const count=await boxes.count();
        for(let i=1;i<count;i++){
          if(await page.locator('[data-progress-cost]').innerText()!==beforeCost&&await page.locator('[data-progress-time]').innerText()!==beforeTime)break;
          await boxes.nth(i).check();
          await page.waitForFunction(()=>document.querySelector('[data-progress-reset]')?.hidden===false);
        }
        const afterCost=await page.locator('[data-progress-cost]').innerText();
        const afterTime=await page.locator('[data-progress-time]').innerText();
        assert.notEqual(afterCost,beforeCost);
        assert.notEqual(afterTime,beforeTime);
        assert.match(await page.locator('[data-progress-next]').innerText(),/^Start /);
        assert.match(await page.locator('[data-progress-cutoff]').innerText(),/WGU evaluates transfer credit/);
        const stored=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),KEY);
        assert(stored.completed.includes(ids.split(' ')[0]));
        await page.reload();
        await page.locator('[data-plan-progress]').waitFor();
        await page.evaluate(()=>{for(const node of document.querySelectorAll('details.public-plan-leaf, details.public-plan-section'))node.open=true;});
        assert.equal(await page.locator('[data-progress-course="'+ids+'"]').isChecked(),true);
        assert.equal(await page.locator('[data-progress-credits]').innerText()!==beforeCredits,true);
        await page.locator('[data-progress-reset]').click();
        await page.waitForFunction(()=>document.querySelector('[data-progress-credits]')?.textContent==='0 of 110 competency units completed');
        assert.equal(await page.locator('[data-progress-course]').first().isChecked(),false);
        await noOverflow(page);
        await page.evaluate(()=>window.scrollTo(0,1600));
        const sticky=await page.evaluate(()=>{
          const panel=document.querySelector('[data-plan-progress]').getBoundingClientRect();
          const trail=document.querySelector('.step-trail.is-visible')||document.querySelector('.step-trail');
          const trailBottom=trail?trail.getBoundingClientRect().bottom:0;
          return {top:panel.top,trailBottom,visible:panel.bottom>trailBottom&&panel.top>=trailBottom-1};
        });
        assert(sticky.visible,'progress tracker stays visible below the step trail: '+JSON.stringify(sticky));
        await page.evaluate(()=>window.scrollTo(0,0));
        await runAxe(page);
        await page.evaluate(()=>{for(const node of document.querySelectorAll('details'))node.open=true;});
        await page.waitForTimeout(300);
        await runAxe(page);
        await noOverflow(page);
      });
    }
    console.log(JSON.stringify({suite:'plan-progress-browser',viewports:[1440,390],ok:true}));
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exit(1);});
