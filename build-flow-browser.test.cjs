/* Redesign 3/6 (Build my plan): home search → step 1 (pick a degree) → step 2 (credits you have) → My plan, every step-2
   answer path, the 1-minute quiz, the redirects and every older portal view/param, at phone and desktop widths. The home
   page keeps its search content (title, meta, JSON-LD, section headings). Needs a running preview
   (DEGREEPATH_TEST_URL, default http://127.0.0.1:8133/). No saved plan is seeded except where stated. */
const assert=require('node:assert/strict'),{chromium}=require('playwright');
const S=require('./dist/sheet-state.js'),J=require('./dist/journey-engine.js'),C=require('./dist/program-catalog.js');
const BASE=(process.env.DEGREEPATH_TEST_URL||'http://127.0.0.1:8133/').replace(/\/?$/,'/'),KEY='degreepath-guide-v3';
const catalog=C.attachRegistry(C.merge(require('./dist/data/pathways.json'),require('./dist/data/program-catalog.json')),require('./dist/data/curriculum-registry.json'));
const seed=id=>J.initialize(S.selectPathway(S.initialize(null,null,catalog),catalog.pathways.find(route=>route.id===id)),null,catalog);
// A published plan the portal opens (the builder offers "Build this plan" only for these; see builder-every-card-browser).
const PLAN='wgu-catalog-19be0ad2d1922f49';
let browser,count=0;const contexts=[];
async function test(name,fn){await fn();count++;console.log('PASS '+name);}
async function open(width,path,{plan=null,state=null}={}){
  const context=await browser.newContext({viewport:{width,height:900}});contexts.push(context);
  if(state||plan)await context.addInitScript(({key,state})=>{if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(state));},{key:KEY,state:state||seed(plan)});
  const page=await context.newPage(),errors=[];page.on('pageerror',error=>errors.push(String(error)));
  await page.goto(BASE+path,{waitUntil:'load'});
  return {page,errors};
}
const overflow=page=>page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);
const stored=page=>page.evaluate(key=>localStorage.getItem(key),KEY);

(async()=>{try{
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});

  await test('home: search-first hero, quiz link and 3-step explainer, with every search section and tag kept',async()=>{
    const {page,errors}=await open(390,'');
    assert.equal(await page.locator('main h1').count(),1);
    assert.equal((await page.locator('main h1').innerText()).trim(),'Finish your degree faster for less');
    const form=page.locator('form.home-search-form');
    assert.equal(await form.getAttribute('action'),'/start.html');
    assert(await page.getByLabel('What do you want to study?').isVisible());
    assert.equal(await page.locator('.home-search-chip').count(),5);
    assert.equal(await page.getByRole('link',{name:/1-minute quiz/}).first().getAttribute('href'),'/start.html?step=quiz');
    assert.equal(await page.locator('.home-search-steps li').count(),3);
    // Search content below the hero is kept: the example chapters, the cost tool, guides, FAQ, founder story.
    for(const id of ['#home-step-1','#home-step-2','#home-step-3','.home-proof-story','.home-reading','.home-questions','.home-final'])assert(await page.locator(id).count(),id+' is kept');
    assert(await page.locator('#home-steps-title').count(),'the example chapter heading is kept (as an h2)');
    assert.match(await page.title(),/^Finish your degree faster for less \| DegreeSteps$/);
    assert(await page.locator('meta[name="description"]').getAttribute('content'));
    assert(await page.locator('link[rel="canonical"]').count());
    assert(await page.locator('meta[property="og:title"]').count());
    const types=await page.locator('script[type="application/ld+json"]').evaluateAll(nodes=>nodes.flatMap(node=>{const v=JSON.parse(node.textContent);return (Array.isArray(v)?v:[v]).map(item=>item['@type']);}));
    for(const type of ['Organization','WebSite'])assert(types.includes(type),type+' JSON-LD is kept');
    assert.equal(await overflow(page),0);assert.deepEqual(errors,[]);
    await page.getByLabel('What do you want to study?').fill('psychology');
    await page.getByRole('button',{name:'Show my options'}).click();
    await page.waitForURL(/start\.html\?q=psychology/);
    await page.locator('#start-step-degree:not([hidden])').waitFor();
    assert.equal(await page.locator('#start-q').inputValue(),'psychology');
  });

  for(const width of [390,1440]){
    await test('step 1 at '+width+'px: filters, cards with cost and low-cost credits, and Build this plan opens step 2',async()=>{
      const {page,errors}=await open(width,'start.html?subject=psychology');
      await page.locator('#start-step-degree:not([hidden])').waitFor({timeout:30000});
      assert.match(await page.locator('.start-step-label').first().innerText(),/Step 1 of 3/);
      assert.equal(await page.locator('[data-filter="subject"][aria-pressed="true"]').getAttribute('data-value'),'psychology');
      const cards=page.locator('.start-card');assert(await cards.count()>0);
      const first=cards.first();assert.match(await first.innerText(),/Est\. cost/);assert.match(await first.innerText(),/Low-cost (credits|units)/);
      assert.equal(await overflow(page),0,'no horizontal overflow');
      await page.locator('[data-filter="level"][data-value="associate"]').click();
      assert.equal(await page.locator('[data-filter="level"][data-value="associate"]').getAttribute('aria-pressed'),'true');
      await page.locator('[data-filter="level"][data-value=""]').click();
      await page.locator('#start-sort').selectOption('outside');
      assert.match(page.url(),/sort=outside/);
      // Only plans the portal opens offer "Build this plan"; the others offer "Request this plan" (see builder-every-card-browser).
      await page.locator('.start-card [data-build-plan]').first().click();
      await page.locator('#start-step-credits:not([hidden])').waitFor();
      assert.match(await page.locator('#start-step-credits .start-step-label').innerText(),/Step 2 of 3/);
      assert.equal(await stored(page),null,'choosing a degree writes nothing until the plan opens');
      assert.equal(await overflow(page),0);assert.deepEqual(errors,[]);
    });
  }

  // Each step-2 answer opens the plan on the matching existing step.
  for(const [answer,check] of [
    ['none',async page=>{await page.waitForURL(/plan\.html\?task=credits&prior=none/,{timeout:60000});}],
    ['some',async page=>{await page.waitForURL(/plan\.html\?task=credits&manual=1/,{timeout:60000});await page.locator('#sheet-dialog[open]').waitFor({timeout:30000});}],
    ['upload',async page=>{await page.waitForURL(/import-courses\.html\?from=plan/,{timeout:60000});}]
  ]){
    for(const width of [390,1440]){
      await test('step 2 at '+width+'px: "'+answer+'" opens the plan on its step and saves the chosen degree',async()=>{
        const {page,errors}=await open(width,'start.html?step=credits&plan='+PLAN);
        await page.locator('#start-step-credits:not([hidden])').waitFor({timeout:30000});
        assert.match(await page.locator('#start-picked').innerText(),/Psychology/);
        await page.locator('input[name="prior"][value="'+answer+'"]').check();
        await page.getByRole('button',{name:{none:'See my plan',some:'Enter my courses',upload:'Upload my courses'}[answer],exact:true}).click();
        await check(page);
        const state=JSON.parse(await stored(page));
        assert.equal(state.selectedPathwayId,PLAN,'the plan is saved through the existing portal path');
        assert.deepEqual(errors,[]);
      });
    }
  }

  await test('step 2: Skip records "later" and the military line opens the military preferences',async()=>{
    const {page}=await open(390,'start.html?step=credits&plan='+PLAN);
    await page.locator('#start-step-credits:not([hidden])').waitFor({timeout:30000});
    assert.match(await page.locator('#start-credits-skip').getAttribute('href'),new RegExp('usePlan='+PLAN+'&then=later'));
    await page.locator('#start-military').click();
    await page.waitForURL(/plan\.html\?task=preferences/,{timeout:60000});
    await page.locator('#sheet-dialog[open]').waitFor({timeout:30000});
    assert.match(await page.locator('#sheet-dialog').innerText(),/Military/);
  });

  await test('deep links that name a plan skip to step 2; an unknown plan falls back to step 1 with a note',async()=>{
    for(const path of ['start.html?usePlan='+PLAN,'start.html?school='+encodeURIComponent('Western Governors University')+'&program='+PLAN+'&format=online']){
      const {page}=await open(390,path);await page.locator('#start-step-credits:not([hidden])').waitFor({timeout:30000});
    }
    const {page}=await open(390,'start.html?plan=not-a-real-plan');
    await page.locator('#start-step-degree:not([hidden])').waitFor({timeout:30000});
    assert.match(await page.locator('#start-error').innerText(),/isn’t available/);
  });

  for(const width of [390,1440]){
    await test('the 1-minute quiz at '+width+'px is one card per question and ends on matching step-1 results',async()=>{
      const {page,errors}=await open(width,'start.html?step=quiz');
      await page.locator('#start-step-quiz:not([hidden])').waitFor({timeout:30000});
      const pick=async label=>{await page.locator('[data-quiz-answer]').filter({hasText:label}).first().click();};
      assert.match(await page.locator('#start-quiz-count').innerText(),/Question 1 of 5/);
      await pick('Change careers');
      await page.keyboard.press('Tab');
      await pick('Bachelor’s');await pick('Psychology & human services');await pick('Online');
      await page.locator('#start-quiz-back').click();assert.match(await page.locator('#start-quiz-count').innerText(),/Question 4 of 5/);
      await pick('Online');await pick('Most credits for less');
      await page.waitForURL(/start\.html\?.*level=bachelor/);
      const url=new URL(page.url());
      assert.equal(url.searchParams.get('subject'),'psychology');assert.equal(url.searchParams.get('format'),'online');assert.equal(url.searchParams.get('sort'),'outside');
      await page.locator('#start-step-degree:not([hidden])').waitFor();
      assert.equal(await overflow(page),0);assert.deepEqual(errors,[]);
    });
  }

  await test('a licensed-career answer shows the licensure note',async()=>{
    const {page}=await open(390,'start.html?step=quiz');
    await page.locator('#start-step-quiz:not([hidden])').waitFor({timeout:30000});
    await page.locator('[data-quiz-answer="licensed"]').click();
    assert.match(await page.locator('#start-quiz-card').innerText(),/confirm licensure with the school/);
  });

  await test('reviewed Excelsior cards open the builder and disclose incomplete course prices',async()=>{
    const {page,errors}=await open(390,'start.html?q=Excelsior');
    await page.locator('#start-step-degree:not([hidden])').waitFor({timeout:30000});
    const cards=page.locator('.start-card[data-plan^="excelsior-"]');assert.equal(await cards.count(),4);
    for(const card of await cards.all()){
      assert.match(await card.innerText(),/Known charges so far/i);
      assert.match(await card.innerText(),/StraighterLine prices not included/);
      assert.doesNotMatch(await card.innerText(),/Est\. cost/i);
      const route=await card.getAttribute('data-plan');
      const href=await card.getByRole('link',{name:'Build this plan'}).getAttribute('href');
      const target=new URL(href,BASE);
      assert.equal(target.searchParams.get('step'),'credits');
      assert.equal(target.searchParams.get('plan'),route);
    }
    assert.equal(await overflow(page),0);assert.deepEqual(errors,[]);
  });

  await test('explicit quiz intent survives a credits-step reload and keeps the original course collection',async()=>{
    const state=seed('liberty-criminal-justice-residential');state.profile.goal='career-growth';state.profile.priority='cost';
    state.learning=[{id:'quiz-original-course',provider:'College',title:'Original composition course',code:'ENG101',credits:3,creditSystem:'semester',status:'earned'}];state.sheet.notes={private:'Keep my original note'};
    const {page,errors}=await open(390,'start.html?step=credits&plan='+PLAN+'&from=quiz&purpose=change-career&priority=speed',{state});
    await page.locator('#start-step-credits:not([hidden])').waitFor({timeout:30000});await page.reload();await page.locator('#start-step-credits:not([hidden])').waitFor();
    assert.match(await page.locator('#start-credits-back').getAttribute('href'),/purpose=change-career/);
    await page.locator('#start-credits-skip').click();await page.waitForURL(/plan\.html\?task=credits&prior=later/,{timeout:60000});
    const saved=JSON.parse(await stored(page));assert.equal(saved.selectedPathwayId,PLAN);assert.equal(saved.profile.goal,'change-career');assert.equal(saved.profile.priority,'speed');assert.equal(saved.journey.answers.purpose,'change-career');assert.deepEqual(saved.learning,state.learning);assert.deepEqual(saved.sheet.notes,state.sheet.notes);assert.deepEqual(errors,[]);
  });

  await test('licensed intent asks for a profession and keeps an incompatible degree behind the existing review guard',async()=>{
    const state=seed('liberty-criminal-justice-residential');state.learning=[{id:'licensed-original-course',provider:'College',title:'Original course',credits:3,creditSystem:'semester',status:'earned'}];
    const {page,errors}=await open(390,'start.html?step=credits&plan='+PLAN+'&from=quiz&purpose=licensed-career&priority=speed',{state});
    await page.locator('#start-step-credits:not([hidden])').waitFor({timeout:30000});await page.locator('#start-credits-next').click();await page.locator('#portal-quiz-career-form').waitFor({timeout:60000});
    assert.match(await page.locator('#portal-question-title').innerText(),/Which career/);assert.match(await page.locator('.portal-profile-note').innerText(),/Psychology/);
    await page.reload();await page.locator('#portal-quiz-career-form').waitFor();await page.locator('#portal-quiz-career-form select[name=career]').selectOption('teacher');await page.locator('#portal-quiz-career-form [type=submit]').click();
    await page.locator('.portal-readiness-card').waitFor();assert.equal(new URL(page.url()).searchParams.get('career'),'teacher');assert.equal(new URL(page.url()).searchParams.get('priority'),'speed');
    assert(await page.locator('[data-action=change-preferences]').isVisible());assert(await page.locator('[data-action=degree-search]').isVisible());
    const saved=JSON.parse(await stored(page));assert.equal(saved.selectedPathwayId,state.selectedPathwayId,'an unsupported career target does not overwrite the existing plan');assert.deepEqual(saved.learning,state.learning);assert.deepEqual(errors,[]);
  });

  await test('a fresh licensed-career build keeps its exact goal and speed priority during compatibility review',async()=>{
    const {page,errors}=await open(390,'portal.html?usePlan='+PLAN+'&then=later&from=quiz&purpose=licensed-career&priority=speed');
    await page.locator('#portal-quiz-career-form').waitFor({timeout:60000});
    await page.locator('#portal-quiz-career-form select[name=career]').selectOption('teacher');await page.locator('#portal-quiz-career-form [type=submit]').click();
    await page.locator('.portal-readiness-card').waitFor();
    const saved=JSON.parse(await stored(page));assert.equal(saved.profile.goal,'teacher');assert.equal(saved.profile.priority,'speed');assert.equal(saved.journey.answers.purpose,'licensed-career');assert.equal(saved.journey.answers.career,'teacher');
    assert(await page.locator('[data-action=change-preferences]').isVisible());assert.deepEqual(errors,[]);
  });

  await test('an ordinary degree link keeps prior goal and priority preferences',async()=>{
    const state=seed('liberty-criminal-justice-residential');state.profile.goal='career-growth';state.profile.priority='speed';
    const {page,errors}=await open(1440,'start.html?step=credits&plan='+PLAN,{state});await page.locator('#start-step-credits:not([hidden])').waitFor({timeout:30000});await page.locator('#start-credits-skip').click();await page.waitForURL(/plan\.html\?task=credits&prior=later/,{timeout:60000});
    const saved=JSON.parse(await stored(page));assert.equal(saved.profile.goal,'career-growth');assert.equal(saved.profile.priority,'speed');assert.deepEqual(errors,[]);
  });

  await test('guided.html redirects to the quiz; header, home and footer entry points reach the new flow',async()=>{
    const {page}=await open(390,'guided.html');
    await page.waitForURL(/start\.html\?step=quiz/,{timeout:30000});
    const home=await open(1440,'');
    assert.equal(await home.page.locator('header .nav-cta, header a:has-text("Build my plan")').first().getAttribute('href'),'/start.html');
    assert.equal(await home.page.locator('[data-home-step-build]').getAttribute('href'),'/start.html');
    assert(await home.page.locator('footer a[href="/portal.html"]').count(),'the setup flow stays reachable from the footer');
    const help=(await open(1440,'start.html')).page;
    await help.locator('#start-step-degree:not([hidden])').waitFor({timeout:30000});
    for(const href of ['start.html?step=quiz','portal.html?view=setup','request-plan.html','programs.html'])assert(await help.locator('.start-help a[href="'+href+'"]').count(),href+' is linked from step 1');
  });

  await test('every older portal view and parameter keeps working',async()=>{
    // No saved plan: setup, edit, about, preferences and school/program deep links open the setup questions.
    for(const path of ['portal.html','portal.html?view=setup','portal.html?view=edit','portal.html?view=about','portal.html?view=preferences','portal.html?school='+encodeURIComponent('Liberty University')+'&program=liberty-business-residential&format=campus']){
      const {page,errors}=await open(390,path);
      await page.locator('#portal-question-title, #portal-content h1').first().waitFor({timeout:60000});
      assert.deepEqual(errors,[],path);
    }
    // ?usePlan= still opens the plan directly (public plan pages link here).
    const used=await open(390,'portal.html?usePlan='+PLAN);await used.page.waitForURL(/plan\.html$/,{timeout:60000});
    // With a saved plan: review and school views, and the plan's task links.
    for(const path of ['portal.html?view=review','portal.html?view=school']){
      const {page,errors}=await open(390,path,{plan:PLAN});
      await page.locator('#portal-content h1, main h1').first().waitFor({timeout:60000});assert.deepEqual(errors,[],path);
    }
    for(const task of ['credits','checks','next','download','cost-time','preferences','ask-school']){
      const {page,errors}=await open(390,'plan.html?task='+task+(task==='credits'?'&manual=1':''),{plan:PLAN});
      await page.locator('#sheet-dialog[open]').waitFor({timeout:60000});assert.deepEqual(errors,[],task);
    }
  });

  console.log('\n'+count+' build-flow checks passed');
}catch(error){console.error(error);process.exitCode=1;}finally{for(const context of contexts)await context.close().catch(()=>{});await browser?.close();}})();
