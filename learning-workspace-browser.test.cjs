/* Real Chromium against the shipped UI and stateful synthetic account APIs.
 * No external AI, payment, source-fetch, email or production writes occur.
 * This verifies interface behavior; it does not measure learning efficacy or real AI quality. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const { unzipSync } = require('fflate');
const { createHash, randomUUID } = require('node:crypto');

const root = __dirname, staticRoot = path.join(root, 'dist');
const screenshotRoot = path.join(root, 'outputs', 'learning', 'browser');
fs.mkdirSync(screenshotRoot, { recursive: true });
const contexts = [], errors = [];
let browser, passed = 0;
const origin = 'https://learning.degreesteps.test';
const stamp = Date.UTC(2026, 10, 28, 12);
const copy = value => JSON.parse(JSON.stringify(value));
const itemFromPath = (items, pathname) => items.find(item => pathname.includes('/' + item.id));
// Synthetic layout material only, never a shared model prompt or quality example.
// Six distinct coherent paragraphs fill the first 500 words. Repetition begins
// beyond the initial reading viewport solely to exercise a 2,500-word editor.
const layoutPaperSection=[
  "This original practice paragraph considers a flexible work policy for a fictional service team. The proposal would let employees arrange some hours around their responsibilities while keeping shared hours for customers and colleagues. Flexibility is the proposed benefit, and reliable service is the condition for keeping it. The team should treat the policy as a trial rather than assume it will solve every staffing problem. A useful recommendation needs to explain who benefits, who might face extra work, and what would change the decision.",
  "Coverage should be planned before the trial begins. The manager and employees would identify the hours when customers most often need help, agree on a shared schedule, and name a backup for urgent requests. People working different hours would record important decisions in one place so their colleagues could continue the work. Exceptions would need a clear process instead of informal favors. These arrangements would make flexibility easier to evaluate because everyone would know which service commitments the team is trying to preserve.",
  "A fixed schedule offers a serious alternative. It makes availability predictable and can reduce the effort of arranging meetings or finding help. A flexible policy could also place an unfair burden on employees whose roles require them to be present at particular times. That objection should shape the proposal. The team could discuss other useful forms of flexibility for those roles and review whether shared duties remain balanced. Agreement should depend on practical access and fair treatment, not only on which option sounds more appealing.",
  "The trial would begin with a short preparation period. Employees would review the schedule, raise concerns, and explain how their work connects with other roles. The manager would then choose a limited trial period and publish the conditions for changing or ending it. Regular conversations would give colleagues a way to report difficulties before they become routine. A small trial keeps the decision open. If coverage becomes unreliable, the team can adjust shared hours or return to the previous schedule while considering other approaches.",
  "Evaluation should compare service and employee experiences. Useful measures could include unanswered customer requests, delays in handing work to a colleague, and the amount of unplanned coverage others provide. Employees could also describe whether the schedule makes it easier to manage their responsibilities. No single measure would settle the question. An improvement in one area could come with a cost in another, and a busy week could distort the comparison. The team should examine the pattern and discuss what may explain it.",
  "The recommendation remains conditional because this is a fictional case with limited information. The team has not supplied evidence about customer demand, staffing costs, or differences between roles. Those gaps should guide the next questions rather than be filled with invented findings. My position is to try a small, reversible change with clear coverage commitments. I would support expanding it only if the team can explain the results, address the strongest objection, and show that the arrangement remains workable for everyone involved."
].join('\n\n');
const layoutPaper=Array.from({length:5},()=>layoutPaperSection).join('\n\n');
assert.equal(layoutPaper.trim().split(/\s+/).length,2500);


async function check(name, fn) {
  if (process.env.LEARNING_BROWSER_ONLY && !name.includes(process.env.LEARNING_BROWSER_ONLY)) return;
  await fn(); passed++; console.log('PASS ' + name);
}
async function screenshot(page, name) {
  await page.evaluate(() => window.scrollTo({ top: 0, left: 0, behavior: 'instant' }));
  await page.screenshot({ path: path.join(screenshotRoot, name), fullPage: true });
}
async function fixture({ signedIn = true, enabled = true, width = 1440, failFirstRun = false, terminalFailure = false, injectedContent = false, structuredIntroOnly = false, quizItems = null, quizReview = null, delayFeedback = false, failFeedback = false, delayProjectSave = false, delayDraftSave = false, assignmentFormat = null, reviewFlags = [], paperExportsEnabled = true, longPaper = false, draftsRetired = false } = {}) {
  const context = await browser.newContext({ viewport: { width, height: width < 600 ? 844 : 1100 }, acceptDownloads: true });
  contexts.push(context);
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  page.on('pageerror', error => errors.push(error.message));
  // Positive paper journeys explicitly model a local flag=1 test environment.
  // Production/staging's flag=0 policy is exercised separately below.
  const state = { writes: [], reads: [], courses: [], projects: [], runs: new Map(), exportReviews:new Map(), runCalls: 0, modelCalls: 0, failFirstRun, paperExportsEnabled, holdFeedback: delayFeedback, holdProjectSave: delayProjectSave, holdDraftSave:delayDraftSave, feedbackFailures: failFeedback ? 1 : 0, longPaper };
  const contentDigest=content=>'sha256:'+createHash('sha256').update(String(content||'').trim()).digest('hex');
  const artifactDigest=(item,artifact=item.artifact)=>'sha256:'+createHash('sha256').update(JSON.stringify({artifact,inputs:[item.prompt,item.rubric,item.studentNotes,item.sources]})).digest('hex');
  function readiness(item,artifact=item.artifact){
    if(item.kind!=='writing')return null;
    const digest=artifactDigest(item,artifact),blockers=[],receipt=state.exportReviews.get(item.id),bodyWordCount=String(artifact?.content||'').trim().split(/\s+/).filter(Boolean).length;
    if(artifact?.stale)blockers.push({code:'stale-paper',message:'Assignment details changed after this draft was saved.',nextAction:'Build a new draft from your saved details.'});
    if(artifact?.action!=='draft')blockers.push({code:'not-a-paper',message:'A paper draft is required for formal export.',nextAction:'Build my draft.'});
    if(!artifact?.studentRevision)blockers.push({code:'student-revision-required',message:'Save a substantive revision in your own words before formal paper export.',nextAction:'Review my draft.'});
    else if(!receipt||receipt.artifactDigest!==digest)blockers.push({code:'student-review-required',message:'Review the assignment, facts, sources and course AI rules for this saved version.',nextAction:'Complete your review.'});
    if(state.hardPaperBlocker)blockers.push(copy(state.hardPaperBlocker));
    if(!state.paperExportsEnabled)blockers.push({code:'paper-downloads-paused',message:'Paper downloads are paused during beta.',nextAction:'Keep revising in your workspace. DegreeSteps cannot certify AI-detector outcomes.'});
    const canExport=!blockers.length;
    const status=canExport?'reviewed-by-student':blockers.some(row=>!['student-revision-required','student-review-required'].includes(row.code))?'blocked':'review-required';
    return{version:1,status,canExport,artifactDigest:digest,blockers,bodyWordCount,aiFreeCertified:false,detectorAssessment:'not-performed'};
  }
  const betaUsage={projectsRemaining:3,studyQuestionsRemaining:10,studySessionsRemaining:10,followUpsPerProject:12,label:'Free beta · monthly limits'};
  const disabledPaymentProducts=[{id:'writing-project',name:'Writing project',priceCents:1500,currency:'USD',description:'One assignment project with related follow-ups.'},{id:'study-pack',name:'50 study questions',priceCents:900,currency:'USD',description:'Study activities with related follow-ups.'}];
  await context.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url());
    if (url.origin !== origin) return route.abort('blockedbyclient');
    if (!url.pathname.startsWith('/api/')) {
      let filename;
      try { filename = path.resolve(staticRoot, '.' + decodeURIComponent(url.pathname)); } catch { return route.fulfill({ status: 400, body: 'Invalid path' }); }
      if (!filename.startsWith(staticRoot + path.sep) || !fs.existsSync(filename) || !fs.statSync(filename).isFile()) return route.fulfill({ status: 404, body: 'Not found' });
      const type = filename.endsWith('.js') || filename.endsWith('.mjs') ? 'application/javascript' : filename.endsWith('.css') ? 'text/css' : filename.endsWith('.json') ? 'application/json' : filename.endsWith('.svg') ? 'image/svg+xml' : filename.endsWith('.png') ? 'image/png' : filename.endsWith('.ico') ? 'image/x-icon' : 'text/html';
      return route.fulfill({ status: 200, contentType: type, body: fs.readFileSync(filename) });
    }
    const p = url.pathname, method = request.method();
    const data = method === 'GET' ? null : JSON.parse(request.postData() || '{}');
    const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', headers: { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow' }, body: JSON.stringify(body) });
    if (data) state.writes.push({ path: p, method, body: copy(data), headers: request.headers() }); else state.reads.push(p);
    if (p === '/api/auth/session' || p === '/api/portal/session') return json({ user: signedIn ? { id: 'sb-11111111-1111-4111-8111-111111111111', alias: 'Avery', displayName: 'Avery' } : null, authConfigured: true });
    if (p === '/api/auth/status') return json({ configured: true, providers: ['email', 'google'] });
    if (p === '/api/learning/status') return json({ enabled, signedIn, authenticated: signedIn, user: signedIn ? { id: 'sb-11111111-1111-4111-8111-111111111111', displayName: 'Avery' } : null, storageReady: true, paperExportsEnabled: state.paperExportsEnabled, ...(draftsRetired?{draftsEnabled:false,retiredActions:['draft','presentation','discussion'],retiredKinds:['presentation','flashcards']}:{}), aiConfigured: true, kinds: ['writing', 'study', 'quiz', 'flashcards', 'presentation', 'discussion'], actions: ['plan', 'draft', 'review', 'study', 'quiz', 'flashcards', 'presentation', 'discussion'], limits: { courses: 50, projects: 100, syllabus: 24000, prompt: 12000 }, usage:copy(betaUsage) });
    if (p === '/api/learning/billing/status') return json({ checkoutEnabled: false, paymentsEnabled: false, pilotEnabled: true, enabled: true, currency: 'USD', products:copy(disabledPaymentProducts), usage:copy(betaUsage), message:'All six tools are included in the free beta.' });
    if (p.startsWith('/api/learning/billing/')) return json({error:'Purchases are not available during the beta.',code:'payments_disabled'},503);
    if (!signedIn && p.startsWith('/api/learning/')) return json({ error: 'Sign in to open your private course workspace.', code: 'sign_in_required' }, 401);
    if (p === '/api/learning/courses' && method === 'GET') return json({ items: copy(state.courses) });
    if (p === '/api/learning/courses' && method === 'POST') {
      const item = { id: '00000000-0000-4000-8000-' + String(state.courses.length + 1).padStart(12, '0'), ...data, revision: 1, createdAt: stamp, updatedAt: stamp };
      state.courses.push(item); return json({ item: copy(item) }, 201);
    }
    if (/^\/api\/learning\/courses\/[^/]+$/.test(p)) {
      const item = itemFromPath(state.courses, p);
      if (!item) return json({ error: 'Course not found.' }, 404);
      if(method==='GET'&&state.holdCourseId===item.id){state.holdCourseId=null;await new Promise(resolve=>{state.releaseCourseOpen=resolve;});}
      if (method === 'PATCH') { if (data.revision !== item.revision) return json({ error: 'This course changed. Refresh before saving.', code: 'revision_conflict' }, 409); Object.assign(item, data, { revision: item.revision + 1, updatedAt: stamp + 1 }); }
      if (method === 'DELETE') { state.courses = state.courses.filter(course => course !== item); state.projects = state.projects.filter(project => project.courseId !== item.id); return json({ deleted: true }); }
      return json({ item: copy(item) });
    }
    if (p === '/api/learning/projects' && method === 'GET') return json({ items: copy(state.projects.filter(project => !url.searchParams.get('courseId') || project.courseId === url.searchParams.get('courseId'))) });
    if (p === '/api/learning/projects' && method === 'POST') {
      const item = { id: '10000000-0000-4000-8000-' + String(state.projects.length + 1).padStart(12, '0'), ...data, revision: 1, artifact: null, status: 'draft', createdAt: stamp, updatedAt: stamp };
      state.projects.push(item); return json({ item: copy(item) }, 201);
    }
    const draftMatch=p.match(/^\/api\/learning\/projects\/([^/]+)\/(draft|export-review)$/);
    if(draftMatch){
      const item=state.projects.find(item=>item.id===draftMatch[1]);if(!item)return json({error:'Assignment not found.'},404);
      if(data.revision!==item.revision)return json({error:'This project changed. Open the latest saved version before continuing.',code:'revision_conflict'},409);
      if(draftMatch[2]==='draft'){
        if(state.holdDraftSave){state.holdDraftSave=false;await new Promise(resolve=>{state.releaseDraftSave=resolve;});}
        if(method!=='PATCH'||typeof data.content!=='string'||data.content.trim()===item.artifact?.content?.trim()||data.content.trim().length-(item.artifact?.content?.trim().length||0)<40||String(data.changesSummary||'').trim().length<60)return json({error:'Make a substantive revision and explain what you changed in at least 60 characters.',code:'student_revision_required'},400);
        const latest=[...state.runs].filter(([,run])=>run.item.id===item.id&&run.action==='draft').at(-1),prior=item.artifact?.action==='draft'?item.artifact:latest?.[1].item.artifact;if(!prior)return json({error:'Build a paper before saving a revision.'},409);const baseRunId=prior.studentRevision?.baseRunId||latest?.[0]||item.lastRunId;item.artifact={...prior,action:'draft',content:data.content.trim(),studentRevision:{version:1,baseRunId,baseContentDigest:prior.studentRevision?.baseContentDigest||contentDigest(prior.content),contentDigest:contentDigest(data.content),editedAt:stamp+state.writes.length,changesSummary:data.changesSummary.trim()}};delete item.artifact.stale;
        item.revision++;item.status='ready';item.lastRunId=randomUUID();item.updatedAt=stamp+state.writes.length;state.exportReviews.delete(item.id);item.exportReview=null;
        const response={item:copy(item),action:'draft',exportReadiness:readiness(item)};state.runs.set(item.lastRunId,response);return json(response);
      }
      if(method!=='POST'||data.artifactDigest!==artifactDigest(item))return json({error:'This saved draft changed. Review the latest version.',code:'revision_conflict'},409);
      if(readiness(item).blockers.some(row=>!['paper-downloads-paused','student-review-required'].includes(row.code)))return json({error:'Resolve the saved paper issues before recording your review.',code:'export_review_blocked'},409);
      if(!item.artifact?.studentRevision||!['assignment','facts','sources','aiPolicy'].every(key=>data.checks?.[key]===true)||String(data.reflection||'').trim().length<60)return json({error:'Save your revision and complete every review check with your own reflection.',code:'export_review_required'},400);
      const receipt={version:1,artifactDigest:data.artifactDigest,reviewedAt:stamp+state.writes.length,reflection:data.reflection.trim(),checks:copy(data.checks)};state.exportReviews.set(item.id,receipt);item.exportReview=copy(receipt);item.revision++;
      return json({item:copy(item),exportReadiness:readiness(item)});
    }
    const feedbackMatch=p.match(/^\/api\/learning\/projects\/([^/]+)\/history\/([^/]+)\/feedback$/);
    if(feedbackMatch){
      const run=state.runs.get(feedbackMatch[2]);
      if(method!=='POST'||!run||run.item.id!==feedbackMatch[1]||run.runUsage?.workflow!=='learning-homework')return json({error:'Feedback result not found.'},404);
      if(state.holdFeedback){state.holdFeedback=false;await new Promise(resolve=>{state.releaseFeedback=resolve;});}
      if(state.feedbackFailures){state.feedbackFailures--;return json({error:'Feedback is temporarily unavailable.'},503);}
      run.runUsage.feedback={rating:data.rating==='clear'?null:data.rating,reason:data.rating==='nothelpful'?data.reason:null};
      return json({runUsage:copy(run.runUsage)});
    }
    if (/^\/api\/learning\/projects\/[^/]+(?:\/run)?$/.test(p)) {
      const item = itemFromPath(state.projects, p);
      if (!item) return json({ error: 'Assignment not found.' }, 404);
      if(method==='GET'&&state.holdProjectId===item.id){state.holdProjectId=null;await new Promise(resolve=>{state.releaseProjectOpen=resolve;});}
      if (p.endsWith('/run')) {
        state.runCalls++;
        if (state.runs.has(data.requestId)) return json(copy(state.runs.get(data.requestId)));
        if (state.failFirstRun) { state.failFirstRun = false; if (terminalFailure) item.revision++; return json({ error: 'We could not finish this request. Your assignment is saved. Try again.', code: 'provider_unavailable', ...(terminalFailure ? { retryMode: 'new-request', projectRevision: item.revision } : {}) }, 503); }
        if (data.revision !== item.revision) return json({ error: 'Refresh the saved assignment before continuing.', code: 'revision_conflict' }, 409);
        state.modelCalls++;
        const content = injectedContent ? '<img src=x onerror="window.__learningXss=true"><script>window.__learningXss=true</script>' : data.action === 'plan' ? 'Build a recommendation, compare the alternatives, and support your reasoning with the assigned reading.' : data.action === 'draft' ? state.longPaper ? layoutPaper : 'The student recommends a flexible work policy because it can improve retention while preserving service quality. Evaluate the evidence and address the strongest objection.' : data.action === 'review' ? 'Your recommendation is clear. Support the retention claim with a specific source passage and explain its limitations.' : data.action === 'quiz' ? 'Question 1: What is the difference between revenue and profit?\nExplain your answer before checking it.' : data.action === 'flashcards' ? 'Front: Opportunity cost\nBack: The value of the next-best alternative you give up.' : data.action === 'presentation' ? 'Slide 1: Recommendation\nSlide 2: Evidence\nSpeaker notes: Explain how the evidence supports the recommendation.' : data.action === 'discussion' ? 'Connect the course concept to an example you can explain from your experience.' : 'Revenue is the amount earned from sales. Profit is what remains after subtracting expenses. Try a new example using these two ideas.';
        item.artifact = { summary: data.action === 'plan' ? 'Your assignment plan is ready.' : 'Your next course step is ready.', content:structuredIntroOnly&&['quiz','flashcards','presentation'].includes(data.action)?'A short introduction; the complete activity follows in its structured fields.':content, questions: data.action === 'plan' ? [{ id: 'q1', question: 'Which recommendation would you make, and why?', why: 'Your judgment determines the argument.' }] : [], sources: [{ id: 'S1', title: 'Assigned course reading', url: 'https://example.edu/reading' }], checks: [{ label: 'Source coverage', status: 'limited', detail: 'Compared with supplied source passages only. This is not a comprehensive plagiarism check.' }], nextStep: data.action === 'plan' ? 'Add your reasoning to build the draft.' : 'Explain the main idea in your own words.' };
        if(state.longPaper&&data.action==='draft')item.artifact.sources=Array.from({length:5},(_,index)=>({id:'S'+(index+1),title:'Public reading '+(index+1),url:'https://example.edu/reading-'+(index+1),excerpt:('Retained public evidence '+(index+1)+' about the research question, author limitations and competing explanations. ').repeat(65).slice(0,6000)}));
        Object.assign(item.artifact, { action: data.action, sourceChecks: { coverage: 'Compared with supplied source passages only. This is not a comprehensive plagiarism check.', checkedSources: [{ id: 'S1', status: 'provided' }], overlaps: [], claimSupportVerified: false }, ...(data.action === 'quiz' ? { quiz: [{ question: 'What is profit?', choices: ['All sales revenue', 'Revenue minus expenses'], answerIndex: 1, explanation: 'Profit remains after expenses are subtracted from revenue.' }] } : {}), ...(data.action === 'flashcards' ? { flashcards: [{ front: 'Opportunity cost', back: 'The value of the next-best alternative you give up.' }] } : {}), ...(data.action === 'presentation' ? { slides: [{ title: 'Recommendation', bullets: ['Flexible schedules', 'Shared service hours'], speakerNotes: 'Explain how the evidence supports the recommendation.' }] } : {}) });
        if(data.action==='quiz'){if(quizItems)item.artifact.quiz=copy(quizItems);if(quizReview)item.artifact.quizReview=copy(quizReview);}
        if(assignmentFormat)item.artifact.assignmentFormat=copy(assignmentFormat);
        if(reviewFlags.length)item.artifact.review={status:'needs-review',flags:copy(reviewFlags)};
        state.exportReviews.delete(item.id); item.exportReview=null; item.revision++; item.status = 'ready'; item.updatedAt = stamp + state.writes.length; item.lastRunId=data.requestId;
        const response = { item: copy(item), exportReadiness:readiness(item), action: data.action, runUsage:{requestId:data.requestId,workflow:item.kind==='study'&&data.action==='study'?'learning-homework':'learning-'+item.kind,feedback:{rating:null,reason:null},inputTokens:987654,cacheReadTokens:123456}, usage: { inputTokens: 400, outputTokens: 200 }, remaining: { writingProjects: 1, studyQuestions: 49 } };
        state.runs.set(data.requestId, response); return json(response);
      }
      if (method === 'PATCH') { if(state.holdProjectSave){state.holdProjectSave=false;await new Promise(resolve=>{state.releaseProjectSave=resolve;});}if (data.revision !== item.revision) return json({ error: 'Refresh the saved assignment before continuing.', code: 'revision_conflict' }, 409); Object.assign(item, data, { revision: item.revision + 1 }); if(item.artifact)item.artifact.stale=true;state.exportReviews.delete(item.id);item.exportReview=null; }
      if (method === 'DELETE') { if(state.holdProjectDeleteId===item.id){state.holdProjectDeleteId=null;await new Promise(resolve=>{state.releaseProjectDelete=resolve;});}state.projects = state.projects.filter(project => project !== item); return json({ deleted: true }); }
      return json({ item: copy(item),exportReadiness:readiness(item),runUsage:copy(state.runs.get(item.lastRunId)?.runUsage||null) });
    }
    if (/^\/api\/learning\/projects\/[^/]+\/history(?:\/[^/]+)?$/.test(p)) {
      const project = itemFromPath(state.projects, p);
      if (!project) return json({ error: 'Assignment not found.' }, 404);
      const id = p.split('/history/')[1];
      if(!id&&state.historyFailures){state.historyFailures--;return json({error:'Saved paper lookup is temporarily unavailable.'},503);}
      if(state.holdHistoryProjectId===project.id&&(!state.holdHistoryRunId||state.holdHistoryRunId===id)){state.holdHistoryProjectId=null;await new Promise(resolve=>{state.releaseHistoryOpen=resolve;});}
      const rows = [...state.runs].filter(([, run]) => run.item.id === project.id).map(([id, run]) => ({ id, projectId: project.id, action: run.action, status: 'completed', createdAt:run.item.createdAt||stamp, updatedAt:run.item.updatedAt||stamp, artifact:run.item.artifact }));
      return id ? json({ item: rows.find(row => row.id === id),exportReadiness:readiness(project,rows.find(row=>row.id===id)?.artifact),runUsage:copy(state.runs.get(id)?.runUsage||null) }) : json({ items: rows.map(({ artifact, ...row }) => row) });
    }
    if (p === '/api/growth/events') return json({ accepted: true });
    if (p === '/api/coach/status') return json({ enabled: false });
    if (p === '/api/community/session') return json({ user: signedIn ? { id: 'sb-student', alias: 'Avery' } : null });
    return json({ error: 'Unexpected synthetic API route: ' + p }, 404);
  });
  await page.goto(origin + '/learn.html', { waitUntil: 'networkidle' });
  return { context, page, state };
}
async function paperPanel(page,name){
  const tab=page.locator('[data-paper-tab="'+name+'"]');
  if(await tab.count()&&await tab.isVisible())await tab.click();
}
async function openDetails(page){await paperPanel(page,'details');const detail=page.locator('.learning-brief');if(!await detail.evaluate(node=>node.open))await detail.locator(':scope > summary').click();}
async function openHistory(page){await paperPanel(page,'history');if(!await page.locator('#learning-history').evaluate(node=>node.open))await page.locator('#learning-history > summary').click();}
async function openExports(page){await paperPanel(page,'history');if(!await page.locator('.learning-export-menu').evaluate(node=>node.open))await page.locator('.learning-export-menu summary').click();}
async function fillRevisionNote(page,value){const details=page.locator('#learning-revision-note');if(await details.count()&&!await details.evaluate(node=>node.open))await details.locator(':scope > summary').click();await page.locator('#learning-draft-changes').fill(value);}
async function fillFollowup(page,value){await paperPanel(page,'review');const field=page.locator('#learning-followup'),details=field.locator('xpath=ancestor::details');for(const detail of await details.all()){if(!await detail.evaluate(node=>node.open))await detail.locator(':scope > summary').click();}await field.fill(value);}
async function clickReviewAction(page,selector){await paperPanel(page,'review');const button=page.locator(selector),details=button.locator('xpath=ancestor::details');for(const detail of await details.all()){if(!await detail.evaluate(node=>node.open))await detail.locator(':scope > summary').click();}await button.click();}
async function runAction(page,action){if(await page.locator('#learning-writing-workspace').isVisible()){await paperPanel(page,'review');const tools=page.locator('#learning-paper-ai-actions');if(!await tools.evaluate(node=>node.open))await tools.locator(':scope > summary').click();}await page.locator('[data-run-action="'+action+'"]').click();}
async function openPaperReview(page){await paperPanel(page,'review');await page.locator('#learning-paper-review-button').click();await page.locator('#learning-draft-review-dialog').waitFor();}
async function waitForPaper(page,expected='The student recommends'){await page.waitForFunction(expected=>document.getElementById('learning-draft-body')?.value.includes(expected),expected);await page.locator('#learning-draft-body').waitFor();}
async function waitForResult(page,expected){await page.waitForFunction(expected=>document.getElementById('learning-result-content')?.textContent.includes(expected),expected);}

async function createCourse(page,title='Business 101') {
  await page.locator('#learning-add-course').click();
  await page.locator('#learning-course-form [name="title"]').fill(title);
  await page.locator('#learning-course-form [name="provider"]').fill('Example College');
  await page.locator('#learning-course-form [name="syllabus"]').fill('Business 101. Assignment: recommend a workplace policy and support it with evidence. Final assessment: June 20.');
  await page.locator('#learning-course-save').click();
  await page.locator('#learning-course-title').filter({ hasText: title }).waitFor();
}
async function createProject(page, kind = 'writing', {direct=false,title,structuredIntroOnly=false,notes}={}) {
  if (await page.locator('#learning-project-view').isVisible()) await page.locator('#learning-back-projects').click();
  await page.locator(direct?'[data-new-kind="'+kind+'"]':'#learning-new-project').click();
  if(direct)assert.equal(await page.locator('#learning-project-form [name="kind"]').inputValue(),kind,'Direct tool entry must preselect its own activity');
  await page.locator('#learning-project-form [name="kind"]').selectOption(kind);
  await page.locator('#learning-project-form [name="title"]').fill(title||(kind === 'writing' ? 'Workplace policy recommendation' : 'Business concepts ' + kind));
  await page.locator('#learning-project-form [name="prompt"]').fill('Recommend a workplace policy. Compare an alternative and support the recommendation with the course reading.');
  if (!await page.locator('#learning-project-form details.learning-new-details').evaluate(details => details.open)) await page.locator('#learning-project-form details.learning-new-details summary').click();
  await page.locator('#learning-project-form [name="rubric"]').fill('Clear recommendation, supporting evidence, thoughtful counterargument.');
  await page.locator('#learning-project-form [name="studentNotes"]').fill(notes??'I favor flexible work because my team retained experienced colleagues when schedules became more flexible.');
  await page.locator('#learning-project-create').click();
  if(kind==='writing')await waitForResult(page,'recommendation');else await page.locator('#learning-result-content').filter({ hasText:structuredIntroOnly&&['quiz','flashcards'].includes(kind)?'A short introduction':/recommendation|Revenue|Opportunity cost|Question 1|Slide 1|Connect the course/ }).waitFor();
  if (['presentation', 'discussion'].includes(kind)) {
    await runAction(page,kind);
    await page.locator('#learning-result-content').filter({ hasText: kind === 'presentation' ? structuredIntroOnly?'A short introduction':'Slide 1' : 'Connect the course concept' }).waitFor();
  }
  if (kind === 'writing') await screenshot(page, 'degreesteps-learning-' + page.viewportSize().width + '.png');
}
const studentPaper='I recommend a flexible work policy with shared service hours because predictable access and employee control can support one another. In my team, an experienced colleague remained in the role after receiving a later start time. This example supports testing a flexible schedule, but it does not establish that every employee or workplace will benefit. I would compare retention and missed customer requests before and after a short trial, then discuss the results with the team.\n\nA fixed schedule offers a credible alternative: customers and colleagues always know when help is available. Its drawback is that unnecessary rigidity may push experienced employees away. Shared service hours preserve that predictable access while letting employees arrange other work around family responsibilities. The assigned reading should be checked directly before I connect its claims to my recommendation [S1]. I would not treat a single workplace example as proof of a general causal effect.\n\nImplementation should begin with a clear trial period, published coverage expectations, and an accessible process for requesting changes. The manager should invite feedback from colleagues who cannot change their schedules, since a policy can shift extra work onto them. A fair evaluation would measure service quality as well as retention. If the evidence shows poorer coverage, the team should adjust the shared hours before expanding the policy. This approach makes the recommendation specific, testable, and responsive to the strongest objection.\n\nExact quotation: “The original words stay unchanged.” [S1]';
const revisionSummary='I replaced the generic recommendation with my workplace example, compared a fixed schedule, explained the limits of the evidence, and designed a fair trial with specific measures.';
const reviewReflection='I can explain why shared service hours address the strongest objection and why my workplace example cannot establish a general causal claim. I checked each statement against the assignment and reading.';
async function reviewStudentDraft(page,{content=studentPaper,paused=false}={}){
  await page.locator('#learning-review-draft').click();await page.locator('#learning-draft-body').waitFor();
  await page.locator('#learning-draft-body').fill(content);await fillRevisionNote(page,revisionSummary);
  const saving=page.waitForResponse(response=>response.url().endsWith('/draft')&&response.request().method()==='PATCH');await page.locator('#learning-draft-save').click();assert.equal((await saving).status(),200);
  await page.locator('#learning-draft-review-status').filter({hasText:/saved/i}).waitFor();await openPaperReview(page);
  for(const name of['assignment','facts','sources','aiPolicy'])await page.locator('#learning-draft-check-'+name).check();
  await page.locator('#learning-draft-reflection').fill(reviewReflection);
  assert(await page.locator('#learning-draft-review-confirm').isEnabled(),'A saved revision and all four checks must allow saving a private review');
  const reviewing=page.waitForResponse(response=>response.url().endsWith('/export-review')&&response.request().method()==='POST');await page.locator('#learning-draft-review-confirm').click();assert.equal((await reviewing).status(),200);
  await page.waitForFunction(()=>!document.getElementById('learning-draft-review-dialog').open);await page.locator('#learning-export-readiness').filter({hasText:paused?/Review saved[\s\S]*Paper downloads are paused/i:/Review saved/i}).waitFor();
}
async function decideUnsaved(page,accept,action){
  const waiting=page.waitForEvent('dialog'),trigger=action(),dialog=await waiting;
  const message=dialog.message(),general=/unsaved changes.*discard/i.test(message),checklist=/^Discard the unsaved checklist changes\? Your paper stays in the editor\.$/.test(message);
  if(dialog.type()!=='confirm'||!general&&!checklist){await dialog.dismiss();await trigger;assert.fail('Unexpected unsaved-change confirmation: '+dialog.type()+' '+message);}
  await (accept?dialog.accept():dialog.dismiss());await trigger;
}
async function waitUntil(predicate,label){const deadline=Date.now()+8000;while(!predicate()){assert(Date.now()<deadline,label);await new Promise(resolve=>setTimeout(resolve,10));}}
async function openSavedProject(page,id){const pending=page.waitForResponse(response=>new URL(response.url()).pathname==='/api/learning/projects/'+id&&response.request().method()==='GET');await page.locator('[data-open-project="'+id+'"]').click();assert.equal((await pending).status(),200);await page.waitForFunction(id=>new URL(location.href).searchParams.get('project')===id,id);await page.locator('#learning-project-view').waitFor();}
async function openSavedHistory(page,id,expected){
  const pending=page.waitForResponse(response=>new URL(response.url()).pathname.endsWith('/history/'+id)&&response.request().method()==='GET');await page.locator('[data-open-history="'+id+'"]').click();assert.equal((await pending).status(),200);
  await page.locator('#learning-history-dialog').waitFor();if(expected)await page.locator('#learning-history-content').filter({hasText:expected}).waitFor();
}

(async () => {
  try {
    browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium', args: ['--no-sandbox'], timeout: 15000 });

    await check('signed-out visitors see a clear sign-in route and no private writes', async () => {
      const { page, state } = await fixture({ signedIn: false });
      await page.locator('#learning-signin').waitFor();
      assert(await page.locator('#learning-signin-link').getAttribute('href'));
      assert(!await page.locator('#learning-workspace').isVisible());
      assert.equal(state.writes.filter(write => write.path.startsWith('/api/learning/')).length, 0);
      assert.equal(state.reads.filter(p => p === '/api/learning/courses').length, 0);
    });

    await check('free beta clearly explains shared limits and never shows prices or checkout even when products are returned',async()=>{
      const {page,state}=await fixture();await page.locator('#learning-more-help').waitFor();
      assert.equal(await page.locator('#learning-beta-label').innerText(),'Free beta');
      const usage=await page.locator('#learning-usage').innerText();assert.match(usage,/3 assignment projects available/);assert.match(usage,/10 study activities available/);assert.match(usage,/up to 12 AI steps per project/);assert(!/50 (?:questions|study)/i.test(usage));
      await page.locator('#learning-more-help').click();await page.locator('#learning-billing-dialog').waitFor();
      const modal=await page.locator('#learning-billing-dialog').innerText();assert.match(modal,/Your free beta/);assert.match(modal,/No payment details needed/);assert.match(modal,/All six tools/);assert.match(modal,/shared across papers, discussion posts and presentations/);assert.match(modal,/homework help, practice quizzes and flashcards/);
      assert(!/\$\s*(?:15|9)\b|continue to checkout|secure checkout|50 study questions/i.test(modal));assert.equal(await page.locator('[data-buy-product]').count(),0);
      assert.equal(await page.locator('#learning-billing-dialog a[href="/privacy/#course-workspace"]').count(),1);assert.equal(await page.locator('#learning-billing-dialog a[href="/help.html"]').count(),1);
      await page.locator('#learning-refresh-billing').click();assert.equal(await page.locator('[data-buy-product]').count(),0);assert(!state.writes.some(row=>row.path.includes('/checkout')));
      await page.locator('#learning-billing-dialog [data-close-dialog]').click();
    });

    await check('all six course cards start the matching tool directly and remain readable on desktop and phone',async()=>{
      for(const width of[1440,390]){
        const {page,state}=await fixture({width});await createCourse(page);
        const cards=page.locator('[data-new-kind]');assert.equal(await cards.count(),6);assert.deepEqual((await cards.evaluateAll(nodes=>nodes.map(node=>node.dataset.newKind))).sort(),['discussion','flashcards','presentation','quiz','study','writing']);
        for(const card of await cards.all()){assert(await card.isVisible());const box=await card.boundingBox();assert(box.width>=120&&box.height>=44);}
        assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Course overview overflows at '+width);
        await screenshot(page,'degreesteps-learning-course-overview-'+width+'.png');
        if(width===1440){for(const kind of['writing','study','quiz','flashcards','discussion','presentation'])await createProject(page,kind,{direct:true});assert.deepEqual(state.projects.map(project=>project.kind),['writing','study','quiz','flashcards','discussion','presentation']);assert.equal(state.projects.length,6);assert(!state.writes.some(row=>row.path.includes('/checkout')));}
      }
    });

    await check('new paper projects explain the download pause before inputs and hide it for other tools or enabled local exports',async()=>{
      for(const paperExportsEnabled of[false,true]){
        const {page,state}=await fixture({paperExportsEnabled});await createCourse(page);await page.locator('[data-new-kind="writing"]').click();await page.locator('#learning-project-dialog').waitFor();
        const notice=page.locator('#learning-new-paper-notice'),kind=page.locator('#learning-new-kind');assert.equal(await page.locator('#learning-new-title').inputValue(),'');assert.equal(await page.locator('#learning-new-prompt').inputValue(),'');assert.equal(await notice.isVisible(),!paperExportsEnabled);
        assert.equal(await notice.textContent(),'Paper downloads are paused during beta. You can develop, edit and review a paper in your private workspace.');assert(await notice.evaluate(node=>Boolean(node.compareDocumentPosition(document.getElementById('learning-new-title'))&Node.DOCUMENT_POSITION_FOLLOWING)),'The pause must be disclosed before project inputs');
        for(const value of['study','quiz','flashcards','presentation','discussion']){await kind.selectOption(value);assert.equal(await notice.isVisible(),false,value+' must not display a paper-only pause');}await kind.selectOption('writing');assert.equal(await notice.isVisible(),!paperExportsEnabled);
        await page.locator('#learning-project-dialog [data-close-dialog]').first().click();await page.locator('[data-new-kind="study"]').click();assert.equal(await notice.isVisible(),false,'Opening another tool must recompute the notice');await page.locator('#learning-project-dialog [data-close-dialog]').first().click();await page.locator('#learning-new-project').click();assert.equal(await kind.inputValue(),'writing');assert.equal(await notice.isVisible(),!paperExportsEnabled,'Opening a writing project must recompute the notice');assert.equal(state.writes.filter(row=>row.path==='/api/learning/projects').length,0,'The disclosure is available before any project is created');
      }
    });

    await check('long papers stay readable and editable while full source evidence is available on demand',async()=>{
      for(const width of[1440,390]){
        const {page,state}=await fixture({width,longPaper:true,paperExportsEnabled:false});await createCourse(page);await createProject(page,'writing',{title:'Flexible work policy · layout sample'});await runAction(page,'draft');await waitForPaper(page,'This original practice paragraph');
        const editor=page.locator('#learning-draft-body'),box=await editor.boundingBox();assert(await editor.isVisible());assert(box.height>=280&&box.height<=page.viewportSize().height*.85,'The paper has a bounded editable reading area at '+width);assert(await editor.evaluate(node=>node.scrollHeight>node.clientHeight*2),'The complete 2500-word paper scrolls inside its editor');assert((await editor.inputValue()).split(/\s+/).length>=2500);assert.equal(await editor.getAttribute('readonly'),null);assert.equal(await page.locator('#learning-draft-review-dialog').isVisible(),false);
        const height=await page.evaluate(()=>document.documentElement.scrollHeight);assert(height<page.viewportSize().height*2.6,'Supporting detail must not turn the paper into an endless page at '+width);assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'No horizontal overflow at '+width);
        await screenshot(page,'degreesteps-paper-editor-'+width+'.png');const calls=state.modelCalls,writes=state.writes.length;
        const sourceTab=page.locator('[data-paper-tab=sources]');await sourceTab.focus();await page.keyboard.press('Enter');assert.equal(await sourceTab.getAttribute('aria-selected'),'true');const cards=page.locator('.learning-source-card');assert.equal(await cards.count(),5);assert.equal(await page.locator('.learning-source-card[open]').count(),0);assert((await page.locator('#learning-sources').textContent()).length>25000,'All five full excerpts remain available, rather than being dropped for appearance');await cards.first().locator('summary').click();assert(await cards.first().evaluate(node=>node.open));assert.match(await cards.first().innerText(),/Retained public evidence/);assert((await page.evaluate(()=>document.documentElement.scrollHeight))<page.viewportSize().height*2.8,'Expanding one source does not expand the entire page');
        await paperPanel(page,'details');assert.equal(await page.locator('[data-paper-tab=details]').getAttribute('aria-selected'),'true');await paperPanel(page,'review');assert.equal(state.modelCalls,calls,'Changing panels never starts AI');assert.equal(state.writes.length,writes,'Changing panels does not save private work');assert.equal(await editor.inputValue(),state.projects[0].artifact.content);await screenshot(page,'degreesteps-paper-workspace-'+width+'.png');
      }
    });

    await check('unsaved notes can be kept, discarded or saved before leaving and refreshing the project',async()=>{
      const {page,state}=await fixture();await createCourse(page);await createProject(page,'writing');const first=state.projects[0],original=first.studentNotes;
      await openDetails(page);await page.locator('#learning-project-notes').fill('Unsaved recommendation that must survive cancelling navigation.');
      await decideUnsaved(page,false,()=>page.locator('#learning-back-projects').click());assert(await page.locator('#learning-project-view').isVisible());assert.match(await page.locator('#learning-project-notes').inputValue(),/survive cancelling/);assert.equal(first.studentNotes,original);
      const reads=state.reads.length,refreshPrompt=page.waitForEvent('dialog'),refresh=page.reload({waitUntil:'networkidle'}).then(()=>true,()=>false),prompt=await refreshPrompt;assert.equal(prompt.type(),'beforeunload');await prompt.dismiss();await refresh;assert.equal(state.reads.length,reads,'Cancelled browser refresh must not replace private edits');
      await page.locator('#learning-save-notes').click();await page.waitForFunction(()=>document.getElementById('learning-status').textContent.includes('changes are saved'));
      assert.match(first.studentNotes,/survive cancelling/);await page.locator('#learning-back-projects').click();await openSavedProject(page,first.id);
      await openDetails(page);
      await page.locator('#learning-project-notes').fill('Discard this accidental edit.');await decideUnsaved(page,true,()=>page.locator('#learning-back-projects').click());
      await openSavedProject(page,first.id);assert.match(await page.locator('#learning-project-notes').inputValue(),/survive cancelling/);assert(!first.studentNotes.includes('accidental edit'));
    });

    await check('saving notes retains development answers, follow-ups and newer edits while a save is pending',async()=>{
      const {page,state}=await fixture({delayProjectSave:true});await createCourse(page);await createProject(page,'writing');
      const answer='I recommend shared service hours because customers need predictable access while employees need flexibility.',followup='Please retain this follow-up until I choose to send it.';
      await page.locator('[data-question-answer]').first().fill(answer);await fillFollowup(page,followup);await openDetails(page);
      await page.locator('#learning-project-notes').fill('The notes submitted by the first save.');await page.locator('#learning-save-notes').click();
      await waitUntil(()=>typeof state.releaseProjectSave==='function','The synthetic save did not start.');
      await page.locator('#learning-project-notes').fill('A newer edit entered while the save is pending.');state.releaseProjectSave();
      await page.waitForFunction(()=>document.getElementById('learning-status').textContent.includes('changes are saved'));
      assert.equal(state.projects[0].studentNotes,'The notes submitted by the first save.');assert.equal(await page.locator('#learning-project-notes').inputValue(),'A newer edit entered while the save is pending.');assert.equal(await page.locator('[data-question-answer]').first().inputValue(),answer);assert.equal(await page.locator('#learning-followup').inputValue(),followup);
      await decideUnsaved(page,false,()=>page.locator('#learning-back-projects').click());
      const saving=page.waitForResponse(response=>response.url().includes('/api/learning/projects/')&&response.request().method()==='PATCH'&&response.status()===200);await page.locator('#learning-save-notes').click();await(await saving).finished();await page.waitForFunction(()=>document.getElementById('learning-status').textContent.includes('changes are saved'));
      assert.equal(await page.locator('[data-question-answer]').first().inputValue(),answer);assert.equal(await page.locator('#learning-followup').inputValue(),followup);
      await page.locator('#learning-build-draft').click();await waitForPaper(page);assert.match(state.projects[0].studentNotes,/shared service hours/);assert.equal(await page.locator('#learning-followup').inputValue(),'');
    });

    await check('a delayed save from another project cannot replace the current project or its newer unsaved notes',async()=>{
      const {page,state}=await fixture({delayProjectSave:true});await createCourse(page);
      await createProject(page,'study',{title:'Project A saved topic'});await createProject(page,'study',{title:'Project B current topic'});const [first,second]=state.projects;
      await page.locator('#learning-back-projects').click();await openSavedProject(page,first.id);
      await openDetails(page);
      await page.locator('#learning-project-notes').fill('Project A notes captured by the delayed save.');const completed=page.waitForResponse(response=>new URL(response.url()).pathname==='/api/learning/projects/'+first.id&&response.request().method()==='PATCH');await page.locator('#learning-save-notes').click();
      await waitUntil(()=>typeof state.releaseProjectSave==='function','The delayed project A save did not start.');
      await decideUnsaved(page,true,()=>page.locator('#learning-back-projects').click());await openSavedProject(page,second.id);
      await openDetails(page);
      const currentNotes='Project B new notes must survive project A finishing in the background.';await page.locator('#learning-project-notes').fill(currentNotes);state.releaseProjectSave();assert.equal((await completed).status(),200);await(await completed).finished();
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      assert.equal(new URL(page.url()).searchParams.get('project'),second.id);assert.equal(await page.locator('#learning-project-title').innerText(),second.title);assert.equal(await page.locator('#learning-project-notes').inputValue(),currentNotes);assert.equal(first.studentNotes,'Project A notes captured by the delayed save.');assert(!second.studentNotes.includes('must survive'));
      await decideUnsaved(page,false,()=>page.locator('#learning-back-projects').click());assert.equal(await page.locator('#learning-project-notes').inputValue(),currentNotes);
      const saving=page.waitForResponse(response=>new URL(response.url()).pathname==='/api/learning/projects/'+second.id&&response.request().method()==='PATCH');await page.locator('#learning-save-notes').click();await(await saving).finished();await page.waitForFunction(()=>document.getElementById('learning-status').textContent.includes('changes are saved'));assert.equal(second.studentNotes,currentNotes);
    });

    await check('a navigation response started before an AI action cannot replace the course and result being worked on',async()=>{
      const {page,state}=await fixture();await createCourse(page,'Active course A');await createProject(page,'study',{title:'Active project A'});const active=state.projects[0];await createCourse(page,'Other course B');const other=state.courses[1];
      await page.locator('[data-open-course="'+active.courseId+'"]').click();await openSavedProject(page,active.id);state.holdCourseId=other.id;
      const opening=page.waitForResponse(response=>new URL(response.url()).pathname==='/api/learning/courses/'+other.id&&response.request().method()==='GET');await page.locator('[data-open-course="'+other.id+'"]').click();await waitUntil(()=>typeof state.releaseCourseOpen==='function','The older course navigation did not start.');
      const priorCalls=state.modelCalls;await runAction(page,'quiz');await page.locator('#learning-result-content').filter({hasText:'Question 1'}).waitFor();assert.equal(state.modelCalls,priorCalls+1);
      state.releaseCourseOpen();await(await opening).finished();await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      assert.equal(new URL(page.url()).searchParams.get('course'),active.courseId);assert.equal(new URL(page.url()).searchParams.get('project'),active.id);assert.equal(await page.locator('#learning-project-title').innerText(),'Active project A');assert.match(await page.locator('#learning-result-content').innerText(),/Question 1/);assert.equal(state.projects[0].artifact.action,'quiz');
    });

    await check('delayed course and project navigation rechecks new inline edits before discarding them',async()=>{
      const {page,state}=await fixture({paperExportsEnabled:false});await createCourse(page,'Current writing course');await createProject(page,'writing',{title:'Paper A current work'});await runAction(page,'draft');await waitForPaper(page);await createProject(page,'writing',{title:'Paper B other work'});await runAction(page,'draft');await waitForPaper(page);const[first,second]=state.projects;
      await page.locator('#learning-back-projects').click();await createCourse(page,'Other writing course');const other=state.courses[1];await page.locator('[data-open-course="'+first.courseId+'"]').click();await openSavedProject(page,first.id);await waitForPaper(page);const saved=copy(first.artifact),calls=state.modelCalls,writes=state.writes.length;
      const dispatch=async(selector)=>page.locator(selector).evaluate(node=>node.dispatchEvent(new MouseEvent('click',{bubbles:true}))),settled=async()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      const assertKept=async text=>{await settled();assert.equal(new URL(page.url()).searchParams.get('course'),first.courseId);assert.equal(new URL(page.url()).searchParams.get('project'),first.id);assert.equal(await page.locator('#learning-project-title').innerText(),first.title);assert.equal(await page.locator('#learning-draft-body').inputValue(),text);assert(await page.locator('#learning-draft-body').isVisible());assert.deepEqual(first.artifact,saved);};
      state.holdCourseId=other.id;let opening=page.waitForResponse(response=>new URL(response.url()).pathname==='/api/learning/courses/'+other.id&&response.request().method()==='GET');await dispatch('[data-open-course="'+other.id+'"]');await waitUntil(()=>typeof state.releaseCourseOpen==='function','The delayed course navigation did not start.');const firstEdit=studentPaper+'\n\nThis new paragraph was typed after course navigation began.';await page.locator('#learning-draft-body').fill(firstEdit);
      await decideUnsaved(page,false,async()=>{state.releaseCourseOpen();await(await opening).finished();});await assertKept(firstEdit);
      state.releaseCourseOpen=null;state.holdCourseId=other.id;opening=page.waitForResponse(response=>new URL(response.url()).pathname==='/api/learning/courses/'+other.id&&response.request().method()==='GET');await decideUnsaved(page,true,()=>dispatch('[data-open-course="'+other.id+'"]'));await waitUntil(()=>typeof state.releaseCourseOpen==='function','The retried course navigation did not start.');const laterCourseEdit=firstEdit+'\n\nThis later thought was added after the first discard approval.';await page.locator('#learning-draft-body').fill(laterCourseEdit);await decideUnsaved(page,true,async()=>{state.releaseCourseOpen();await(await opening).finished();});await page.locator('#learning-course-title').filter({hasText:other.title}).waitFor();assert.equal(new URL(page.url()).searchParams.get('course'),other.id);assert.equal(new URL(page.url()).searchParams.get('project'),null);assert(await page.locator('#learning-project-list-view').isVisible());assert.deepEqual(first.artifact,saved,'Explicit discard must not silently save discarded paper edits');
      await page.locator('[data-open-course="'+first.courseId+'"]').click();await openSavedProject(page,first.id);await waitForPaper(page);assert.equal(await page.locator('#learning-draft-body').inputValue(),saved.content);
      state.holdProjectId=second.id;opening=page.waitForResponse(response=>new URL(response.url()).pathname==='/api/learning/projects/'+second.id&&response.request().method()==='GET');await dispatch('[data-open-project="'+second.id+'"]');await waitUntil(()=>typeof state.releaseProjectOpen==='function','The delayed project navigation did not start.');const projectEdit=studentPaper+'\n\nThis paragraph was typed after a different paper began opening.';await page.locator('#learning-draft-body').fill(projectEdit);await decideUnsaved(page,false,async()=>{state.releaseProjectOpen();await(await opening).finished();});await assertKept(projectEdit);
      state.releaseProjectOpen=null;state.holdProjectId=second.id;opening=page.waitForResponse(response=>new URL(response.url()).pathname==='/api/learning/projects/'+second.id&&response.request().method()==='GET');await decideUnsaved(page,true,()=>dispatch('[data-open-project="'+second.id+'"]'));await waitUntil(()=>typeof state.releaseProjectOpen==='function','The retried project navigation did not start.');await page.locator('#learning-draft-body').fill(projectEdit+'\n\nA newer edit still requires its own discard decision.');await decideUnsaved(page,true,async()=>{state.releaseProjectOpen();await(await opening).finished();});await page.waitForFunction(id=>new URL(location.href).searchParams.get('project')===id,second.id);await waitForPaper(page);assert.equal(await page.locator('#learning-project-title').innerText(),second.title);assert.equal(await page.locator('#learning-draft-body').inputValue(),second.artifact.content);assert.deepEqual(first.artifact,saved);assert.equal(state.modelCalls,calls);assert.equal(state.writes.length,writes,'Navigation and explicit discard must not save or submit the private edits');
    });

    await check('a delayed development-answer save cannot start a draft in a different project',async()=>{
      const {page,state}=await fixture({delayProjectSave:true});await createCourse(page);await createProject(page,'writing',{title:'Development project A'});await createProject(page,'writing',{title:'Independent project B'});const[first,second]=state.projects;
      await page.locator('#learning-back-projects').click();await openSavedProject(page,first.id);const priorCalls=state.modelCalls;
      const saved=page.waitForResponse(response=>new URL(response.url()).pathname==='/api/learning/projects/'+first.id&&response.request().method()==='PATCH');await page.locator('[data-question-answer]').first().fill('My project A answer is to keep shared service hours while allowing flexible schedules.');await page.locator('#learning-build-draft').click();await waitUntil(()=>typeof state.releaseProjectSave==='function','The development-answer save did not start.');
      await decideUnsaved(page,true,()=>page.locator('#learning-back-projects').click());await openSavedProject(page,second.id);await openDetails(page);const privateNotes='Project B independent notes have not been submitted for a draft.';await page.locator('#learning-project-notes').fill(privateNotes);
      state.releaseProjectSave();await(await saved).finished();await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      assert.equal(new URL(page.url()).searchParams.get('project'),second.id);assert.equal(await page.locator('#learning-project-title').innerText(),second.title);assert.equal(await page.locator('#learning-project-notes').inputValue(),privateNotes);assert.equal(state.modelCalls,priorCalls,'Finishing project A notes must not launch AI for project B');assert.equal(state.writes.filter(row=>row.path.endsWith('/run')&&row.body.action==='draft').length,0);assert.match(first.studentNotes,/My project A answer/);
    });

    await check('a delayed retry lookup cannot overwrite another project or launch an unintended request',async()=>{
      const {page,state}=await fixture({terminalFailure:true});await createCourse(page);await createProject(page,'study',{title:'Retry project A'});await createProject(page,'study',{title:'Current project B'});const[first,second]=state.projects;
      await page.locator('#learning-back-projects').click();await openSavedProject(page,first.id);state.failFirstRun=true;await runAction(page,'study');await page.locator('#learning-retry').filter({hasText:'Start a new attempt'}).waitFor();const priorCalls=state.modelCalls,priorRuns=state.runCalls;
      state.holdProjectId=first.id;const opening=page.waitForResponse(response=>new URL(response.url()).pathname==='/api/learning/projects/'+first.id&&response.request().method()==='GET');await page.locator('#learning-retry').click();await waitUntil(()=>typeof state.releaseProjectOpen==='function','The retry lookup did not start.');
      await page.locator('#learning-back-projects').click();await openSavedProject(page,second.id);await openDetails(page);const privateNotes='New project B notes must survive a delayed project A retry lookup.';await page.locator('#learning-project-notes').fill(privateNotes);
      state.releaseProjectOpen();await(await opening).finished();await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      assert.equal(new URL(page.url()).searchParams.get('project'),second.id);assert.equal(await page.locator('#learning-project-title').innerText(),second.title);assert.equal(await page.locator('#learning-project-notes').inputValue(),privateNotes);assert.equal(state.modelCalls,priorCalls);assert.equal(state.runCalls,priorRuns,'An abandoned retry lookup must not execute an AI request');
    });

    await check('an in-flight delete keeps its confirmation modal open through Cancel and Escape until the exact deletion finishes',async()=>{
      const {page,state}=await fixture();await createCourse(page);await createProject(page,'study',{title:'Delete project A'});await createProject(page,'study',{title:'Keep project B'});const[first,second]=state.projects;await page.locator('#learning-back-projects').click();await openSavedProject(page,first.id);
      state.holdProjectDeleteId=first.id;await page.locator('#learning-delete-project').click();const deleted=page.waitForResponse(response=>new URL(response.url()).pathname==='/api/learning/projects/'+first.id&&response.request().method()==='DELETE');await page.locator('#learning-delete-confirm').click();await waitUntil(()=>typeof state.releaseProjectDelete==='function','The deletion did not start.');
      assert.equal(state.projects.length,2);assert(await page.locator('#learning-delete-confirm').isDisabled());const cancel=page.locator('#learning-delete-dialog [data-close-dialog]');if(await cancel.isEnabled())await cancel.click();assert(await page.locator('#learning-delete-dialog').evaluate(node=>node.open));
      await page.keyboard.press('Escape');await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(resolve)));assert(await page.locator('#learning-delete-dialog').evaluate(node=>node.open&&node.matches(':modal')));assert.equal(new URL(page.url()).searchParams.get('project'),first.id);assert.equal(state.projects.length,2);
      state.releaseProjectDelete();await(await deleted).finished();await page.waitForFunction(()=>!document.getElementById('learning-delete-dialog').open);assert.deepEqual(state.projects.map(item=>item.id),[second.id]);await openSavedProject(page,second.id);assert.equal(await page.locator('#learning-project-title').innerText(),'Keep project B');
    });

    await check('course and project changes guard private follow-ups and discard them only after confirmation',async()=>{
      const {page,state}=await fixture();await createCourse(page);await createProject(page,'study');const first=state.projects[0];await createProject(page,'study');const second=state.projects[1];
      await fillFollowup(page,'PRIVATE FIRST QUESTION pending for this project only.');await decideUnsaved(page,false,()=>page.locator('#learning-back-projects').click());assert.match(await page.locator('#learning-followup').inputValue(),/PRIVATE FIRST/);
      await decideUnsaved(page,true,()=>page.locator('#learning-back-projects').click());await openSavedProject(page,first.id);assert.equal(await page.locator('#learning-followup').inputValue(),'');
      await createCourse(page,'Accounting 102');const otherCourse=state.courses[1];await page.locator('[data-open-course="'+first.courseId+'"]').click();await openSavedProject(page,second.id);
      await fillFollowup(page,'PRIVATE SECOND FOLLOWUP must stay in this project.');await decideUnsaved(page,false,()=>page.locator('[data-open-course="'+otherCourse.id+'"]').click());assert.equal(await page.locator('#learning-project-title').innerText(),second.title);assert.match(await page.locator('#learning-followup').inputValue(),/PRIVATE SECOND/);
      await decideUnsaved(page,true,()=>page.locator('[data-open-course="'+otherCourse.id+'"]').click());await page.locator('#learning-course-title').filter({hasText:'Accounting 102'}).waitFor();await page.locator('[data-open-course="'+first.courseId+'"]').click();await openSavedProject(page,second.id);assert.equal(await page.locator('#learning-followup').inputValue(),'');
      assert(!state.writes.filter(row=>row.path.endsWith('/run')).some(row=>/PRIVATE (?:FIRST|SECOND)/.test(row.body.message||'')),'Unsubmitted follow-ups must never be sent in another project');
    });

    await check('browser reload protects an unsubmitted follow-up and only discards it after native confirmation',async()=>{
      const {page,state}=await fixture();await createCourse(page);await createProject(page,'study');const originalCalls=state.modelCalls;
      await fillFollowup(page,'A private follow-up I have not submitted yet.');
      const waiting=page.waitForEvent('dialog'),reloading=page.reload({waitUntil:'networkidle'}).then(()=>true,()=>false),cancel=await waiting;
      assert.equal(cancel.type(),'beforeunload');await cancel.dismiss();await reloading;assert.equal(await page.locator('#learning-followup').inputValue(),'A private follow-up I have not submitted yet.');
      const accepted=page.waitForEvent('dialog'),reload=page.reload({waitUntil:'networkidle'}),discard=await accepted;assert.equal(discard.type(),'beforeunload');await discard.accept();await reload;
      await page.locator('#learning-project-view').waitFor();assert.equal(await page.locator('#learning-followup').inputValue(),'');assert.equal(state.modelCalls,originalCalls,'Reloading does not rerun AI or send an unsubmitted question');
    });

    await check('course, syllabus and a student-led writing project remain saved across reload', async () => {
      const { page, state } = await fixture();
      await createCourse(page); await createProject(page);
      assert.equal(state.courses.length, 1); assert.match(state.courses[0].syllabus, /Final assessment/);
      assert.match(state.projects[0].studentNotes, /experienced colleagues/);
      await page.locator('[data-question-answer]').first().fill('I recommend flexible schedules, while requiring shared service hours so customers still receive timely help.');
      await page.locator('#learning-build-draft').click();
      await waitForPaper(page);
      const saved = state.projects[0];
      assert.match(saved.studentNotes, /shared service hours/);
      await runAction(page,'review');
      await waitForResult(page,'Your recommendation is clear');await waitForPaper(page);
      await page.reload({ waitUntil: 'networkidle' });await waitForPaper(page);await page.locator('#learning-back-projects').click();
      await page.locator('[data-open-course="' + saved.courseId + '"]').click();
      await page.locator('[data-open-project="' + saved.id + '"]').click();
      await waitForResult(page,'Your recommendation is clear');await waitForPaper(page);
      const storage = await page.evaluate(() => ({ local: { ...localStorage }, session: { ...sessionStorage } }));
      assert(!JSON.stringify(storage).includes('experienced colleagues'));
      assert(!JSON.stringify(storage).includes('shared service hours'));
      for (const write of state.writes.filter(write => write.path.startsWith('/api/learning/'))) assert.equal(write.headers['x-learning-request'], '1');
      assert(state.writes.filter(write => write.path.endsWith('/run')).every(write => typeof write.body.requestId === 'string' && write.body.requestId.length > 10));
    });

    await check('a failed request preserves the project and retries the same request ID', async () => {
      const { page, state } = await fixture({ failFirstRun: true });
      await createCourse(page);
      await page.locator('#learning-new-project').click();
      await page.locator('#learning-project-form [name="title"]').fill('A saved assignment');
      await page.locator('#learning-project-form [name="prompt"]').fill('Explain the most important business concept from this week.');
      await page.locator('#learning-project-create').click();
      await page.locator('#learning-retry').waitFor();
      assert.equal(state.projects.length, 1);
      const first = state.writes.find(write => write.path.endsWith('/run')).body.requestId;
      await page.locator('#learning-retry').click();
      await waitForResult(page,'Build a recommendation');
      assert.equal(state.writes.filter(write => write.path.endsWith('/run')).at(-1).body.requestId, first);
      assert.equal(state.projects.length, 1); assert.equal(state.modelCalls, 1);
    });

    await check('a confirmed terminal failure starts a new attempt without duplicating the project', async () => {
      const { page, state } = await fixture({ failFirstRun: true, terminalFailure: true });
      await createCourse(page);
      await page.locator('#learning-new-project').click();
      await page.locator('#learning-project-form [name="title"]').fill('A recoverable assignment');
      await page.locator('#learning-project-form [name="prompt"]').fill('Explain how a budget helps a small business.');
      await page.locator('#learning-project-create').click();
      await page.locator('#learning-retry').filter({ hasText: 'Start a new attempt' }).waitFor();
      const first = state.writes.find(write => write.path.endsWith('/run')).body.requestId;
      await page.locator('#learning-retry').click();
      await waitForResult(page,'Build a recommendation');
      assert.notEqual(state.writes.filter(write => write.path.endsWith('/run')).at(-1).body.requestId, first);
      assert.equal(state.projects.length, 1); assert.equal(state.modelCalls, 1);
    });

    await check('study, quizzes, flashcards, presentations and discussions show distinct useful results', async () => {
      const { page } = await fixture(); await createCourse(page);
      for (const kind of ['study', 'quiz', 'flashcards', 'presentation', 'discussion']) {
        await createProject(page, kind);
        const expected = { study: /Revenue is/, quiz: /Question 1/, flashcards: /Opportunity cost/, presentation: /Slide 1/, discussion: /Connect the course concept/ }[kind];
        assert.match(await page.locator('#learning-result-content').innerText(), expected);
        if (kind === 'quiz') {
          await page.locator('.learning-quiz-question input[value="1"]').check();
          await page.locator('.learning-quiz-question button[type="submit"]').click();
          assert.match(await page.locator('.learning-quiz-feedback').innerText(), /That’s right/);
        }
        if (kind === 'flashcards') {
          await page.locator('#learning-study-cards summary').first().click();
          assert.match(await page.locator('#learning-study-cards').innerText(), /next-best alternative/);
        }
        if (kind === 'presentation') assert.match(await page.locator('#learning-study-cards').innerText(), /Shared service hours/);
      }
    });

    await check('server quiz-review issues disable grading only for the exact affected question and clear after a corrected result',async()=>{
      const quizItems=[{question:'What is 2 + 2?',choices:['3','4'],answerIndex:1,explanation:'Adding two and two gives four.'},{question:'Which number equals one half?',choices:['0.5','50%','1'],answerIndex:0,explanation:'0.5 and 50% both represent one half, so this question has two correct choices.'}];
      const quizReview={version:'quiz-ambiguity-v1',status:'needs-review',issues:[{quizIndex:1,choiceIndices:[0,1],reason:'equivalent-correct-choices',message:'This practice question has more than one mathematically equivalent correct choice. It needs revision before automatic grading.'}],correctionAttempts:1,outcome:'needs-review',completeVerification:false};
      const {page,state}=await fixture({quizItems,quizReview});await createCourse(page);await createProject(page,'quiz');const questions=page.locator('.learning-quiz-question'),valid=questions.nth(0),affected=questions.nth(1);assert.equal(await questions.count(),2);
      assert.equal(await valid.locator('input:disabled').count(),0);await valid.locator('input[value="1"]').check();await valid.locator('button[type="submit"]').click();assert.match(await valid.locator('.learning-quiz-feedback').innerText(),/That’s right/);
      assert.equal(await affected.locator('input:disabled').count(),3);const check=affected.locator('button[type="submit"]');assert(await check.count()===0||await check.isDisabled());assert.match(await affected.innerText(),/more than one correct answer|not graded/i);assert.equal(await affected.locator('.learning-quiz-feedback[data-correct]').count(),0);
      await affected.locator('summary').filter({hasText:'Review the explanation'}).click();assert.match(await affected.innerText(),/0\.5 and 50% both represent one half/);assert.equal(state.projects[0].artifact.quizReview.issues[0].quizIndex,1);
      quizItems[1].choices=['0.5','0.25','1'];quizItems[1].explanation='0.5 represents one half; the other two choices differ.';Object.assign(quizReview,{status:'no-detected-ambiguity',issues:[],outcome:'corrected'});
      await runAction(page,'quiz');await page.waitForFunction(()=>{const question=document.querySelectorAll('.learning-quiz-question')[1];return question&&question.querySelector('button[type="submit"]')&&!question.querySelector('input:disabled');});
      const corrected=page.locator('.learning-quiz-question').nth(1);assert(!/not graded/i.test(await corrected.innerText()));await corrected.locator('input[value="0"]').check();await corrected.locator('button[type="submit"]').click();assert.match(await corrected.locator('.learning-quiz-feedback').innerText(),/That’s right/);assert.match(await corrected.locator('.learning-quiz-feedback').innerText(),/other two choices differ/);
    });

    await check('homework feedback waits for the server and supports changing reasons, clearing, history and reload',async()=>{
      const {page,state}=await fixture({delayFeedback:true});await createCourse(page);await createProject(page,'study');
      const feedback=page.locator('#learning-feedback-current'),helpful=feedback.locator('[data-feedback-rating=helpful]'),notHelpful=feedback.locator('[data-feedback-rating=nothelpful]');
      await feedback.waitFor();assert(!/987654|123456|cache.?read|input.?tokens/i.test(await feedback.innerText()));
      await helpful.click();assert.equal(await helpful.getAttribute('aria-pressed'),'false');assert.equal(await feedback.getAttribute('aria-busy'),'true');assert.match(await feedback.innerText(),/Saving feedback/);
      assert.equal(typeof state.releaseFeedback,'function');state.releaseFeedback();
      await page.waitForFunction(()=>document.querySelector('#learning-feedback-current [data-feedback-rating=helpful]')?.getAttribute('aria-pressed')==='true');
      await notHelpful.click();await feedback.locator('[data-feedback-reason]').waitFor();await feedback.locator('[data-feedback-reason]').selectOption('unclear_steps');
      await page.waitForFunction(()=>document.querySelector('#learning-feedback-current [role=status]')?.textContent==='Feedback saved.');
      const saved=state.runs.get(state.projects[0].lastRunId);assert.deepEqual(saved.runUsage.feedback,{rating:'nothelpful',reason:'unclear_steps'});
      await feedback.locator('[data-feedback-rating=clear]').click();await page.waitForFunction(()=>document.querySelector('#learning-feedback-current [role=status]')?.textContent==='Feedback cleared.');assert.deepEqual(saved.runUsage.feedback,{rating:null,reason:null});
      await helpful.click();await page.waitForFunction(()=>document.querySelector('#learning-feedback-current [data-feedback-rating=helpful]')?.getAttribute('aria-pressed')==='true');
      await openHistory(page);await page.locator('[data-open-history]').first().click();
      const historic=page.locator('#learning-feedback-history');await historic.waitFor();assert.equal(await historic.locator('[data-feedback-rating=helpful]').getAttribute('aria-pressed'),'true');await historic.locator('[data-feedback-rating=clear]').click();
      await page.waitForFunction(()=>document.querySelector('#learning-feedback-history [role=status]')?.textContent==='Feedback cleared.');await page.locator('#learning-history-dialog [data-close-dialog]').click();assert.equal(await helpful.getAttribute('aria-pressed'),'false');
      await page.reload({waitUntil:'networkidle'});await page.locator('#learning-feedback-current').waitFor();assert.equal(await page.locator('#learning-feedback-current [data-feedback-rating=helpful]').getAttribute('aria-pressed'),'false');
      const writes=state.writes.filter(row=>row.path.endsWith('/feedback'));assert(writes.length>=6);for(const write of writes){assert.deepEqual(Object.keys(write.body).sort(),['rating','reason']);assert.equal(write.headers['x-learning-request'],'1');assert(!JSON.stringify(write.body).includes('experienced colleagues'));}
      await page.locator('#learning-back-projects').click();await createProject(page,'writing');assert.equal(await page.locator('#learning-feedback-current').count(),0,'Writing results do not display homework feedback');
    });
    await check('failed feedback keeps the previous rating and course work available',async()=>{
      const {page,state}=await fixture({failFeedback:true});await createCourse(page);await createProject(page,'study');const originalNotes=state.projects[0].studentNotes,feedback=page.locator('#learning-feedback-current');
      await feedback.locator('[data-feedback-rating=helpful]').click();await feedback.locator('[role=alert]').waitFor();assert.equal(await feedback.locator('[data-feedback-rating=helpful]').getAttribute('aria-pressed'),'false');assert.match(await feedback.innerText(),/wasn’t saved/);assert.equal(state.projects[0].studentNotes,originalNotes);
      await feedback.locator('[data-feedback-rating=nothelpful]').click();await feedback.locator('[data-feedback-reason]').waitFor();assert.equal(state.runs.get(state.projects[0].lastRunId).runUsage.feedback.rating,'nothelpful');assert.equal(state.projects[0].studentNotes,originalNotes);
    });

    await check('specific review flags lead to editing controls while unreviewed writing stays gated',async()=>{
      const flags=[{id:'personal-example',kind:'student-input',severity:'input',message:'Your assignment asks for an example from your own experience.',nextAction:'Add your personal example',target:'notes'},{id:'source-passage',kind:'source-evidence',severity:'review',message:'The retention claim has no supplied supporting passage.',nextAction:'Add the supporting source passage',target:'sources'},{id:'assignment-format',kind:'format',severity:'review',message:'The assignment format has not been identified.',nextAction:'Review the document format',target:'format'},{id:'length',kind:'word-count',severity:'review',message:'This draft is shorter than the requested length.',nextAction:'Review the draft before expanding it',target:'result'}];
      const {page,state}=await fixture({reviewFlags:flags});await createCourse(page);await createProject(page,'writing');await runAction(page,'draft');await waitForPaper(page);
      assert.equal(await page.locator('#learning-project-state').innerText(),'AI-assisted draft');assert.equal(await page.locator('#learning-project-state').getAttribute('data-status'),'needs-review');assert.equal(await page.locator('#learning-review-current [data-review-flag]').count(),4);
      await clickReviewAction(page,'#learning-review-current [data-review-target=notes]');assert.equal(await page.evaluate(()=>document.activeElement.id),'learning-project-notes');
      await clickReviewAction(page,'#learning-review-current [data-review-target=sources]');assert.equal(await page.evaluate(()=>document.activeElement.id),'learning-project-add-source');assert(await page.locator('#learning-project-source-list').evaluate(node=>node.closest('details').open));
      await clickReviewAction(page,'#learning-review-current [data-review-target=result]');assert.equal(await page.evaluate(()=>document.activeElement.id),'learning-draft-body');
      await clickReviewAction(page,'#learning-review-current [data-review-target=format]');assert.equal(await page.locator('#learning-word-dialog').isVisible(),false);assert(await page.locator('#learning-export-word').isDisabled());assert.match(await page.locator('#learning-draft-body').inputValue(),/The student recommends/);assert.equal(state.projects.length,1);
      const clean=await fixture();await createCourse(clean.page);await createProject(clean.page,'study');assert.equal(await clean.page.locator('#learning-review-current').count(),0,'A result with no specific flags does not get a generic verification panel');
    });

    await check('assignment-format conflicts edit the instructions while citation-format flags prepare an actual draft repair',async()=>{
      const flags=[{id:'format-conflict-instructions',kind:'format-conflict',severity:'input',message:'The assignment contains conflicting APA and MLA instructions.',nextAction:'Choose the instructor’s required format in the assignment details.',target:'format'},{id:'citation-format-labels',kind:'citation-format',severity:'review',message:'The body still uses internal source labels instead of APA in-text citations.',nextAction:'Format these citations from the actual source details.',target:'format'}];
      const {page,state}=await fixture({reviewFlags:flags,assignmentFormat:{profile:'apa7',style:'apa',label:'APA 7'}});await createCourse(page);await createProject(page,'writing');
      await clickReviewAction(page,'[data-review-flag=format-conflict-instructions] [data-review-target=format]');assert.equal(await page.evaluate(()=>document.activeElement.id),'learning-project-rubric');assert.equal(await page.locator('#learning-word-dialog').isVisible(),false,'Assignment conflicts must not open an export-only format selector');
      await page.locator('#learning-project-rubric').fill('Use APA 7. Clear recommendation, supporting evidence, thoughtful counterargument.');await page.locator('#learning-save-notes').click();await page.waitForFunction(()=>document.getElementById('learning-status').textContent.includes('changes are saved'));
      const calls=state.modelCalls;await clickReviewAction(page,'[data-review-flag=citation-format-labels] [data-review-target=format]');assert.equal(await page.evaluate(()=>document.activeElement.id),'learning-followup');const repair=await page.locator('#learning-followup').inputValue();assert.match(repair,/APA 7/);assert.match(repair,/established metadata/);assert.match(repair,/Preserve all exact quotations/);assert.match(repair,/Do not invent authors/);assert.equal(state.modelCalls,calls,'Preparing the repair request does not call AI automatically');assert.equal(await page.locator('#learning-word-dialog').isVisible(),false);
      assert.equal(await page.locator('#learning-followup-submit').innerText(),'Update citations in my draft');await page.locator('#learning-followup-submit').click();await waitForPaper(page);const request=state.writes.filter(row=>row.path.endsWith('/run')).at(-1);assert.equal(request.body.action,'draft','A repair must update the paper rather than generate another review report');assert.equal(request.body.message,repair);assert.equal(await page.locator('#learning-followup-submit').innerText(),'Continue with my question');
    });

    await check('unreadable-source and missing-evidence flags prepare explicit research retries without losing work',async()=>{
      const flags=[{id:'research-evidence-empty',kind:'research-evidence',severity:'review',message:'No verified passages were retrieved for the required evidence.',nextAction:'Run research again using accessible sources.',target:'sources'},{id:'requested-source-unreadable-requested',kind:'requested-source-unreadable',severity:'review',message:'The requested reading did not return a readable source passage.',nextAction:'Retry research or replace the unreadable link.',target:'sources'},{id:'citation-metadata-s1',kind:'citation-metadata',severity:'review',message:'S1 is missing its publication date.',nextAction:'Supply the established source details.',target:'sources'}];
      for(const kind of ['writing','study']){
        const {page,state}=await fixture({reviewFlags:flags});await createCourse(page);await createProject(page,kind);
        async function retry(flag,expected){
          const calls=state.modelCalls,oldResults=new Map([...state.runs].map(([id,run])=>[id,run.item.artifact.content]));
          await clickReviewAction(page,'[data-review-flag="'+flag+'"] [data-review-target=sources]');assert.equal(await page.evaluate(()=>document.activeElement.id),'learning-followup');assert.equal(await page.locator('#learning-followup-submit').innerText(),'Research sources again');assert.match(await page.locator('#learning-followup').inputValue(),/Do more research/);assert.equal(state.modelCalls,calls,'Selecting a research retry flag must not call AI automatically');assert.equal(await page.locator('#learning-review-current [data-review-flag]').count(),3);
          await page.locator('#learning-followup-submit').click();await page.waitForFunction(()=>document.getElementById('learning-project-view').getAttribute('aria-busy')==='false'&&document.getElementById('learning-followup-submit').textContent==='Continue with my question');
          const request=state.writes.filter(row=>row.path.endsWith('/run')).at(-1);assert.equal(request.body.action,expected);assert.match(request.body.message,/Do more research/);assert.match(request.body.message,/without claiming to have read/);assert.match(request.body.message,/Preserve useful reasoning, exact quotations/);
          for(const [id,content]of oldResults)assert.equal(state.runs.get(id)?.item.artifact.content,content,'Earlier drafts and results must remain unchanged');assert.equal(await page.locator('#learning-review-current [data-review-flag]').count(),3,'Only server results may resolve review flags');assert.equal(await page.locator('#learning-export-word').isEnabled(),kind!=='writing');
        }
        await retry('research-evidence-empty',kind==='writing'?'plan':'study');
        if(kind==='writing'){await runAction(page,'draft');await waitForPaper(page);await retry('requested-source-unreadable-requested','draft');}
        else{await runAction(page,'quiz');await page.locator('#learning-result-content').filter({hasText:'Question 1'}).waitFor();await retry('requested-source-unreadable-requested','quiz');await runAction(page,'flashcards');await page.locator('#learning-result-content').filter({hasText:'Opportunity cost'}).waitFor();await retry('research-evidence-empty','flashcards');}
        await clickReviewAction(page,'[data-review-flag=citation-metadata-s1] [data-review-target=sources]');assert.equal(await page.evaluate(()=>document.activeElement.id),'learning-project-add-source','Missing citation metadata must retain the source-editing route');
      }
    });

    await check('AI-assisted writing is readable but formal exports and historical bypasses require saved student revision and explicit review',async()=>{
      const {page,state}=await fixture();await createCourse(page);await createProject(page,'writing');
      await runAction(page,'draft');await waitForPaper(page);const original=copy(state.projects[0].artifact),generatedId=state.projects[0].lastRunId;
      const status=await page.locator('#learning-export-readiness').innerText();assert.match(status,/AI.assisted draft/i);assert(await page.locator('#learning-review-draft').isVisible(),'An unreviewed paper must expose editing directly');assert(!/certified|ready to submit|100% human/i.test(status));assert(await page.locator('#learning-source-checks details').evaluate(node=>!node.open));
      await openExports(page);for(const id of['learning-export-word','learning-export-text','learning-export-markdown'])assert(await page.locator('#'+id).isDisabled());assert(await page.locator('#learning-export-json').isEnabled());
      const backupPending=page.waitForEvent('download');await page.locator('#learning-export-json').click();const backup=JSON.parse(fs.readFileSync(await(await backupPending).path(),'utf8'));assert.equal(backup.kind,'degreesteps-course-project-backup');assert.equal(backup.project.artifact.content,original.content);assert.match(await page.locator('#learning-export-json').innerText(),/raw|backup/i);
      const downloads=[];page.on('download',file=>downloads.push(file));await page.evaluate(()=>{for(const id of['learning-export-word','learning-export-text','learning-export-markdown'])document.getElementById(id).dispatchEvent(new MouseEvent('click',{bubbles:true}));});
      assert.equal(await page.locator('#learning-word-dialog').isVisible(),false);assert.equal(downloads.length,0,'Calling click handlers cannot bypass a disabled export');
      await openHistory(page);await openSavedHistory(page,generatedId,'The student recommends');for(const id of['learning-history-word','learning-history-text','learning-history-markdown'])assert(await page.locator('#'+id).isDisabled());await page.evaluate(()=>document.getElementById('learning-history-text').dispatchEvent(new MouseEvent('click',{bubbles:true})));assert.equal(downloads.length,0);await page.locator('#learning-history-dialog [data-close-dialog]').click();
      await page.locator('#learning-review-draft').click();await page.locator('#learning-draft-body').waitFor();assert.equal(await page.locator('#learning-draft-body').inputValue(),original.content);assert(await page.locator('#learning-draft-review-confirm').isDisabled());
      await page.locator('#learning-draft-body').fill(studentPaper);await fillRevisionNote(page,revisionSummary);const saved=page.waitForResponse(response=>response.url().endsWith('/draft'));await page.locator('#learning-draft-save').click();assert.equal((await saved).status(),200);await page.locator('#learning-draft-review-status').filter({hasText:/saved/i}).waitFor();
      assert.equal(await page.locator('#learning-draft-review-dialog').isVisible(),false);await openPaperReview(page);assert(await page.locator('#learning-draft-review-confirm').isDisabled());assert.equal(state.runs.get(generatedId).item.artifact.content,original.content,'The AI draft remains an immutable earlier result');
      await page.locator('#learning-draft-reflection').fill(reviewReflection);for(const name of['assignment','facts','sources'])await page.locator('#learning-draft-check-'+name).check();assert(await page.locator('#learning-draft-review-confirm').isDisabled(),'Course AI rules require their own explicit check');await page.locator('#learning-draft-check-aiPolicy').check();
      const reviewed=page.waitForResponse(response=>response.url().endsWith('/export-review'));await page.locator('#learning-draft-review-confirm').click();assert.equal((await reviewed).status(),200);await page.waitForFunction(()=>!document.getElementById('learning-draft-review-dialog').open);
      assert.match(await page.locator('#learning-export-readiness').innerText(),/Review saved/i);assert(!/AI.free|certified|ready to submit|100% human/i.test(await page.locator('#learning-project-state').innerText()));for(const id of['learning-export-word','learning-export-text','learning-export-markdown'])assert(await page.locator('#'+id).isEnabled());
      const reviewWrite=state.writes.find(row=>row.path.endsWith('/export-review'));assert.deepEqual(reviewWrite.body.checks,{assignment:true,facts:true,sources:true,aiPolicy:true});assert.equal(reviewWrite.body.reflection,reviewReflection);assert.equal(reviewWrite.body.artifactDigest,state.exportReviews.get(state.projects[0].id).artifactDigest);
    });

    await check('paused paper policy keeps private revision and review usable and persists the review without enabling downloads',async()=>{
      const {page,state}=await fixture({paperExportsEnabled:false});await createCourse(page);await createProject(page,'writing');await runAction(page,'draft');await waitForPaper(page);
      assert.match(await page.locator('#learning-export-readiness').innerText(),/Paper downloads are paused during beta/);const calls=state.modelCalls;
      await reviewStudentDraft(page,{paused:true});const item=state.projects[0],receipt=copy(item.exportReview),savedRun=item.lastRunId;
      assert.equal(receipt.version,1);assert.equal(receipt.reflection,reviewReflection);assert.deepEqual(receipt.checks,{assignment:true,facts:true,sources:true,aiPolicy:true});assert.equal(state.modelCalls,calls);
      await page.reload({waitUntil:'networkidle'});await page.locator('#learning-export-readiness').filter({hasText:/Review saved[\s\S]*Paper downloads are paused/}).waitFor();assert.equal(await page.locator('#learning-project-state').innerText(),'Reviewed by you');assert.equal(await page.locator('#learning-export-readiness').getAttribute('data-reviewed'),'true');assert.match(await page.locator('#learning-export-readiness').innerText(),/Review saved[\s\S]*Paper downloads are paused/);
      await openExports(page);for(const id of['learning-export-word','learning-export-text','learning-export-markdown'])assert(await page.locator('#'+id).isDisabled());
      const pending=page.waitForEvent('download');await page.locator('#learning-export-json').click();const backup=JSON.parse(fs.readFileSync(await(await pending).path(),'utf8'));assert.equal(backup.project.artifact.content,studentPaper);assert.deepEqual(backup.project.exportReview,receipt);
      await openHistory(page);await openSavedHistory(page,savedRun,'shared service hours');assert.match(await page.locator('#learning-history-content').innerText(),/shared service hours/);for(const id of['learning-history-word','learning-history-text','learning-history-markdown'])assert(await page.locator('#'+id).isDisabled());await page.locator('#learning-history-dialog [data-close-dialog]').click();
      await page.locator('#learning-review-draft').click();await page.locator('#learning-draft-body').waitFor();assert.equal(await page.locator('#learning-draft-body').inputValue(),studentPaper);await openPaperReview(page);for(const name of['assignment','facts','sources','aiPolicy'])await page.locator('#learning-draft-check-'+name).check();await page.locator('#learning-draft-reflection').fill(reviewReflection);assert(await page.locator('#learning-draft-review-confirm').isEnabled(),'The owner pause must not disable Save my review');
      const reviewing=page.waitForResponse(response=>response.url().endsWith('/export-review'));await page.locator('#learning-draft-review-confirm').click();assert.equal((await reviewing).status(),200);await page.waitForFunction(()=>!document.getElementById('learning-draft-review-dialog').open);assert.equal(state.modelCalls,calls);
    });

    await check('every current and historical paper format rechecks server readiness and Word checks again at final download',async()=>{
      const {page,state}=await fixture();await createCourse(page);await createProject(page,'writing');await runAction(page,'draft');await waitForPaper(page);await reviewStudentDraft(page);
      const item=state.projects[0],runId=item.lastRunId,receipt=copy(item.exportReview),writes=state.writes.length,calls=state.modelCalls,downloads=[];page.on('download',file=>downloads.push(file));
      async function restore(scope){
        state.exportReviews.set(item.id,copy(receipt));item.exportReview=copy(receipt);state.paperExportsEnabled=true;await page.reload({waitUntil:'networkidle'});
        if(scope==='history'){await openHistory(page);await openSavedHistory(page,runId,'shared service hours');}else await openExports(page);
      }
      for(const scope of['export','history'])for(const format of['text','markdown','word']){
        await restore(scope);const selector='#learning-'+scope+'-'+format,path='/api/learning/projects/'+item.id+(scope==='history'?'/history/'+runId:'');assert(await page.locator(selector).isEnabled());
        state.exportReviews.delete(item.id);item.exportReview=null;const reads=state.reads.filter(value=>value===path).length,response=page.waitForResponse(value=>new URL(value.url()).pathname===path&&value.request().method()==='GET');await page.locator(selector).click();assert.equal((await response).status(),200);
        await page.locator('#learning-error').filter({hasText:/Review the assignment/}).waitFor();assert.equal(state.reads.filter(value=>value===path).length,reads+1,scope+' '+format+' must get fresh readiness');assert(await page.locator(selector).isDisabled());assert.equal(downloads.length,0);assert.equal(await page.locator('#learning-word-dialog').isVisible(),false);
      }
      for(const scope of['export','history']){
        await restore(scope);await page.locator('#learning-'+scope+'-word').click();await page.locator('#learning-word-dialog').waitFor();state.paperExportsEnabled=false;
        const path='/api/learning/projects/'+item.id+(scope==='history'?'/history/'+runId:''),response=page.waitForResponse(value=>new URL(value.url()).pathname===path&&value.request().method()==='GET');await page.locator('#learning-word-download').click();assert.equal((await response).status(),200);await page.locator('#learning-word-error').filter({hasText:/Paper downloads are paused/}).waitFor();assert.equal(downloads.length,0,'A policy change after opening Word must block the final file');await page.locator('#learning-word-dialog [data-close-dialog]').first().click();
      }
      assert.equal(state.writes.length,writes,'Readiness checks do not save or invoke AI');assert.equal(state.modelCalls,calls);assert.equal(item.artifact.content,studentPaper);
    });

    await check('unsaved assignment details and paper editor changes cannot use a previous review for downloads',async()=>{
      const {page,state}=await fixture();await createCourse(page);await createProject(page,'writing');await runAction(page,'draft');await waitForPaper(page);await reviewStudentDraft(page);const saved=copy(state.projects[0]),downloads=[];page.on('download',file=>downloads.push(file));
      await openHistory(page);await openSavedHistory(page,saved.lastRunId,'shared service hours');await page.locator('#learning-history-dialog [data-close-dialog]').click();await openDetails(page);await page.locator('#learning-project-rubric').fill(saved.rubric+' Use the updated instructor instructions.');
      for(const scope of['export','history'])for(const format of['word','text','markdown'])assert(await page.locator('#learning-'+scope+'-'+format).isDisabled());
      const reads=state.reads.length;await page.evaluate(()=>{for(const scope of['export','history'])for(const format of['word','text','markdown'])document.getElementById('learning-'+scope+'-'+format).dispatchEvent(new MouseEvent('click',{bubbles:true}));});await page.locator('#learning-error').filter({hasText:/Save your changes/}).waitFor();assert.equal(state.reads.length,reads,'Unsaved inputs must block before fetching a saved export');assert.equal(downloads.length,0);
      await page.locator('#learning-project-rubric').fill(saved.rubric);await page.locator('#learning-review-draft').click();await page.locator('#learning-draft-body').fill(studentPaper+'\n\nAn unsaved new conclusion must be reviewed before it can leave the editor.');
      for(const format of['word','text','markdown'])await page.evaluate(format=>document.getElementById('learning-export-'+format).dispatchEvent(new MouseEvent('click',{bubbles:true})),format);await page.locator('#learning-error').filter({hasText:/Save your changes/}).waitFor();assert.equal(downloads.length,0);assert.deepEqual(state.projects[0],saved);assert(await page.locator('#learning-draft-review-confirm').isDisabled());
      await decideUnsaved(page,true,()=>page.locator('#learning-back-projects').click());assert.deepEqual(state.projects[0],saved);
    });

    await check('inline paper edits survive cancelled navigation and reload, while an in-flight save preserves newer typing',async()=>{
      const {page,state}=await fixture({delayDraftSave:true});await createCourse(page);await createProject(page,'writing');await runAction(page,'draft');await waitForPaper(page);
      const input=studentPaper+'\n\n';await page.locator('#learning-review-draft').click();await page.locator('#learning-draft-body').fill(input);await fillRevisionNote(page,revisionSummary);
      assert.equal(await page.locator('#learning-draft-review-dialog').isVisible(),false,'Editing is inline, not hidden in a review dialog');
      await decideUnsaved(page,false,()=>page.locator('#learning-back-projects').click());assert.equal(await page.locator('#learning-draft-body').inputValue(),input);assert(await page.locator('#learning-draft-body').isVisible());
      const pending=page.waitForEvent('dialog'),reloading=page.reload({waitUntil:'networkidle'}).then(()=>true,()=>false),reloadPrompt=await pending;assert.equal(reloadPrompt.type(),'beforeunload');await reloadPrompt.dismiss();await reloading;assert.equal(await page.locator('#learning-draft-body').inputValue(),input);
      const saved=page.waitForResponse(response=>response.url().endsWith('/draft'));await page.locator('#learning-draft-save').click();await waitUntil(()=>typeof state.releaseDraftSave==='function','Paper save did not start.');assert(await page.locator('#learning-draft-save').isDisabled());await page.keyboard.press('Escape');assert(await page.locator('#learning-draft-body').isVisible());assert(!state.projects[0].artifact.studentRevision);
      const projectURL=page.url();await page.locator('#learning-back-projects').click();assert.equal(page.url(),projectURL,'Navigation must remain fenced during an inline save');
      state.releaseDraftSave();assert.equal((await saved).status(),200);await page.locator('#learning-draft-review-status').filter({hasText:/saved/i}).waitFor();assert.equal(state.projects[0].artifact.content,studentPaper);assert.equal(await page.locator('#learning-draft-body').inputValue(),studentPaper,'Server-trimmed trailing newlines must be mirrored in the editor');
      await openPaperReview(page);for(const name of['assignment','facts','sources','aiPolicy'])await page.locator('#learning-draft-check-'+name).check();await page.locator('#learning-draft-reflection').fill(reviewReflection);assert(await page.locator('#learning-draft-review-confirm').isEnabled(),'A trailing newline must not permanently trap the saved paper in review');
      await decideUnsaved(page,true,()=>page.locator('#learning-draft-review-dialog [data-close-dialog]').first().click());assert.equal(await page.locator('#learning-draft-body').inputValue(),studentPaper,'Discarding a checklist must preserve the inline saved paper');
      const second=studentPaper+'\n\nMy second saved revision adds a careful check of service coverage before the trial expands.',newer=second+'\n\nThis later editor change has not yet been saved.';state.holdDraftSave=true;await page.locator('#learning-draft-body').fill(second);const secondSave=page.waitForResponse(response=>response.url().endsWith('/draft'));await page.locator('#learning-draft-save').click();await waitUntil(()=>typeof state.releaseDraftSave==='function'&&state.holdDraftSave===false,'Second paper save did not start.');await page.locator('#learning-draft-body').fill(newer);state.releaseDraftSave();assert.equal((await secondSave).status(),200);await page.locator('#learning-draft-review-status').filter({hasText:/saved/i}).waitFor();assert.equal(state.projects[0].artifact.content,second);assert.equal(await page.locator('#learning-draft-body').inputValue(),newer,'A save response must preserve newer editor changes');assert(await page.locator('#learning-draft-review-confirm').isDisabled());
    });

    await check('changed saved inputs, replacement drafts and revision conflicts revoke a previous review',async()=>{
      const {page,state}=await fixture();await createCourse(page);await createProject(page,'writing');await runAction(page,'draft');await waitForPaper(page);await reviewStudentDraft(page);const reviewedId=state.projects[0].lastRunId;
      await openDetails(page);await page.locator('#learning-project-rubric').fill('Compare two alternatives and explain which evidence would change your judgment.');await page.locator('#learning-save-notes').click();await page.waitForFunction(()=>document.getElementById('learning-status').textContent.includes('changes are saved'));assert(await page.locator('#learning-export-word').isDisabled());assert.match(await page.locator('#learning-export-readiness').innerText(),/changed|revis|review/i);
      await openHistory(page);await openSavedHistory(page,reviewedId,'shared service hours');assert(await page.locator('#learning-history-word').isDisabled());assert.match(await page.locator('#learning-history-content').innerText(),/shared service hours/);await page.locator('#learning-history-dialog [data-close-dialog]').click();
      await runAction(page,'draft');await waitForPaper(page);assert(await page.locator('#learning-export-text').isDisabled());await page.locator('#learning-review-draft').click();await page.locator('#learning-draft-body').fill(studentPaper);await fillRevisionNote(page,revisionSummary);state.projects[0].revision++;
      const conflict=page.waitForResponse(response=>response.url().endsWith('/draft'));await page.locator('#learning-draft-save').click();assert.equal((await conflict).status(),409);await page.locator('#learning-paper-editor-error').filter({hasText:/changed|latest|refresh/i}).waitFor();assert.equal(await page.locator('#learning-draft-body').inputValue(),studentPaper);assert(await page.locator('#learning-draft-review-confirm').isDisabled());
      assert(await page.locator('#learning-paper-conflict').isVisible());await page.locator('#learning-paper-conflict-open').click();await page.locator('#learning-paper-conflict-content').filter({hasText:'The student recommends'}).waitFor();assert.equal(await page.locator('#learning-draft-body').inputValue(),studentPaper,'Comparing the saved version must not overwrite private edits');await page.locator('#learning-paper-conflict-keep').click();assert.equal(await page.locator('#learning-draft-body').inputValue(),studentPaper);const recovered=page.waitForResponse(response=>response.url().endsWith('/draft'));await page.locator('#learning-draft-save').click();assert.equal((await recovered).status(),200);assert.equal(state.projects[0].artifact.content,studentPaper);
    });

    await check('source coverage stays limited and exports contain the actual saved work', async () => {
      const { page } = await fixture(); await createCourse(page); await createProject(page);
      await runAction(page,'draft');await waitForPaper(page);await reviewStudentDraft(page);
      await paperPanel(page,'sources');await page.locator('#learning-source-checks summary').click();
      assert.match(await page.locator('#learning-source-checks').innerText(), /not a comprehensive plagiarism check/i);
      await openExports(page);
      const download = page.waitForEvent('download');
      await page.locator('#learning-export-text').click();
      const file = await download, filename = await file.path();
      assert.match(fs.readFileSync(filename, 'utf8'), /shared service hours/);
      assert.match(file.suggestedFilename(), /\.(?:txt|md)$/);
    });

    await check('student-reviewed Word export retains exact quotations, supported styles and local metadata without invoking AI',async()=>{
      const {page,state}=await fixture({assignmentFormat:{profile:'apa7',label:'APA 7'}});await createCourse(page);await createProject(page,'writing');
      await runAction(page,'draft');await waitForPaper(page);const generatedId=state.projects[0].lastRunId,modelCalls=state.modelCalls;
      await reviewStudentDraft(page);const draftId=state.projects[0].lastRunId,saved=copy(state.projects[0]),writeCount=state.writes.filter(row=>row.path.startsWith('/api/learning/')).length;
      await openExports(page);await page.locator('#learning-export-word').click();await page.locator('#learning-word-dialog').waitFor();
      assert.match(await page.locator('#learning-word-version').innerText(),/Paper draft/);assert.equal(await page.locator('#learning-word-format').inputValue(),'auto');
      await page.locator('#learning-word-details > summary').click();assert.equal(await page.locator('#learning-word-instructor').inputValue(),'');assert.equal(await page.locator('#learning-word-date').inputValue(),'');
      await page.locator('#learning-word-student-name').fill('Avery Smith');await page.locator('#learning-word-instructor').fill('Dr. Rivera');await page.locator('#learning-word-institution').fill('Example College');await page.locator('#learning-word-date').fill('November 28, 2026');
      const downloading=page.waitForEvent('download');await page.locator('#learning-word-download').click();const file=await downloading,bytes=fs.readFileSync(await file.path()),zip=unzipSync(bytes);
      assert.match(file.suggestedFilename(),/\.docx$/);assert.equal(bytes.subarray(0,2).toString(),'PK');assert(zip['[Content_Types].xml']);assert(zip['word/document.xml']);assert(zip['word/styles.xml']);
      const xml=Buffer.from(zip['word/document.xml']).toString('utf8');assert.match(xml,/shared service hours/);assert.match(xml,/The original words stay unchanged/);assert.match(xml,/Avery Smith/);assert.match(xml,/Dr\. Rivera/);assert(!xml.includes('Your recommendation is clear'));
      assert.deepEqual(state.projects[0],saved);assert.equal(state.writes.filter(row=>row.path.startsWith('/api/learning/')).length,writeCount,'Export metadata stays local');assert.equal(state.modelCalls,modelCalls,'Student revision and review never invoke AI');
      await openHistory(page);await openSavedHistory(page,draftId,'shared service hours');await page.locator('#learning-history-word').click();await page.locator('#learning-word-dialog').waitFor();await page.locator('#learning-word-format').selectOption('mla9');assert(await page.locator('#learning-word-download').isDisabled());assert.match(await page.locator('#learning-word-error').innerText(),/assignment requires APA 7/);assert.match(await page.locator('#learning-word-format-hint').innerText(),/Required by the saved assignment: APA 7/);assert(await page.locator('#learning-word-change-requirement').isVisible());
      const rejected=[];page.on('download',file=>rejected.push(file));await page.locator('#learning-word-form').evaluate(form=>form.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})));await page.locator('#learning-word-error').filter({hasText:/assignment requires APA 7/}).waitFor();assert.equal(rejected.length,0,'Submitting the form directly cannot override the reviewed APA requirement');
      await page.locator('#learning-word-format').selectOption('apa7');assert(await page.locator('#learning-word-download').isEnabled());const historyPending=page.waitForEvent('download');await page.locator('#learning-word-download').click();const historicZip=unzipSync(fs.readFileSync(await(await historyPending).path())),historicXML=Buffer.from(historicZip['word/document.xml']).toString('utf8');assert.match(historicXML,/shared service hours/);assert.match(historicXML,/The original words stay unchanged/);assert.deepEqual(state.projects[0],saved);assert.equal(state.modelCalls,modelCalls);
      await page.locator('#learning-history-dialog [data-close-dialog]').click();
      await openSavedHistory(page,generatedId,'The student recommends');assert(await page.locator('#learning-history-word').isDisabled());assert(await page.locator('#learning-history-text').isDisabled());assert(await page.locator('#learning-history-markdown').isDisabled());assert.match(await page.locator('#learning-history-content').innerText(),/The student recommends/);assert.match(await page.locator('#learning-draft-body').inputValue(),/shared service hours/);
      const currentBody=await page.locator('#learning-draft-body').inputValue();await page.locator('#learning-history-readiness [data-student-review]').click();await page.waitForFunction(()=>!document.getElementById('learning-history-dialog').open&&document.activeElement?.id==='learning-draft-body');assert(await page.locator('#learning-draft-body').isEditable(),'Edit current paper must leave the history modal and make the inline paper usable');assert.equal(await page.locator('#learning-draft-body').inputValue(),currentBody,'Historical AI text must not replace the current student revision');assert.equal(await page.locator('#learning-draft-review-dialog').isVisible(),false);assert.equal(state.modelCalls,modelCalls);assert.equal(state.writes.filter(row=>row.path.startsWith('/api/learning/')).length,writeCount,'Returning from history to edit must not submit an AI request or save');
    });

    await check('MLA requirements reject an APA override while unknown writing profiles allow either supported local format',async()=>{
      for(const profile of['mla9','neutral']){
        const {page,state}=await fixture({assignmentFormat:{profile,label:profile==='mla9'?'MLA 9':'Unspecified'}});await createCourse(page);await createProject(page,'writing');await runAction(page,'draft');await waitForPaper(page);await reviewStudentDraft(page);const saved=copy(state.projects[0]),calls=state.modelCalls,writes=state.writes.length;
        for(const format of profile==='mla9'?['mla9']:['apa7','mla9']){
          await openExports(page);await page.locator('#learning-export-word').click();await page.locator('#learning-word-dialog').waitFor();
          if(profile==='mla9'){await page.locator('#learning-word-format').selectOption('apa7');assert(await page.locator('#learning-word-download').isDisabled());assert.match(await page.locator('#learning-word-error').innerText(),/assignment requires MLA 9/);}
          await page.locator('#learning-word-format').selectOption(format);assert(await page.locator('#learning-word-download').isEnabled());assert.equal(await page.locator('#learning-word-change-requirement').isVisible(),profile==='mla9');const pending=page.waitForEvent('download');await page.locator('#learning-word-download').click();const archive=unzipSync(fs.readFileSync(await(await pending).path())),xml=Buffer.from(archive['word/document.xml']).toString('utf8');assert.match(xml,/shared service hours/);assert.match(xml,/The original words stay unchanged/);
        }
        assert.deepEqual(state.projects[0],saved);assert.equal(state.modelCalls,calls);assert.equal(state.writes.length,writes);
      }
    });

    await check('all five other tools retain complete current and historical exports while supported Word styles remain selectable',async()=>{
      const expected={study:['Revenue is the amount earned from sales.','Profit is what remains after subtracting expenses.'],discussion:['Connect the course concept to an example you can explain from your experience.'],quiz:['What is profit?','All sales revenue','Revenue minus expenses','Profit remains after expenses are subtracted from revenue.'],flashcards:['Opportunity cost','The value of the next-best alternative you give up.'],presentation:['Recommendation','Flexible schedules','Shared service hours','Explain how the evidence supports the recommendation.']};
      function complete(text,kind){const plain=text.replace(/<[^>]*>/g,' ').replace(/\*\*/g,'');for(const sentinel of expected[kind])assert(plain.includes(sentinel),kind+' export/history omitted '+sentinel);if(kind==='quiz')assert(/(?:correct\s+answer|answer)[^\n]{0,80}Revenue minus expenses/i.test(plain),'Quiz must identify the correct choice, not merely list it');assert(!plain.includes('The student recommends a flexible work policy'),'An unrelated paper must not replace the structured activity');}
      async function downloadText(page,selector,exportTrace){
        console.log('EXPORT CHECK '+selector);const pending=page.waitForEvent('download').then(file=>({file}),error=>({error}));
        try{await page.locator(selector).click();const result=await pending;if(result.error)throw result.error;return fs.readFileSync(await result.file.path(),'utf8');}
        catch(error){const details=await page.evaluate(selector=>{const node=document.querySelector(selector);return{selector,project:new URL(location.href).searchParams.get('project'),button:node?{disabled:node.disabled,visible:Boolean(node.getClientRects().length),inert:node.inert,dialog:node.closest('dialog')?.id}:null,dialogs:[...document.querySelectorAll('dialog[open]')].map(dialog=>({id:dialog.id,modal:dialog.matches(':modal')})),error:document.getElementById('learning-error')?.textContent,status:document.getElementById('learning-status')?.textContent};},selector).catch(()=>({selector,unavailable:true}));console.error('STRUCTURED EXPORT DIAGNOSTICS '+JSON.stringify({...details,...exportTrace}));throw error;}
      }
      async function downloadWord(page,selector){await page.locator(selector).click();await page.locator('#learning-word-dialog').waitFor();await page.locator('#learning-word-format').selectOption('mla9');assert(await page.locator('#learning-word-download').isEnabled(),'A non-paper activity can choose a local layout even when APA metadata is present');assert.equal(await page.locator('#learning-word-change-requirement').isVisible(),false);const pending=page.waitForEvent('download');await page.locator('#learning-word-download').click();const file=await pending;assert.match(file.suggestedFilename(),/\.docx$/);const archive=unzipSync(fs.readFileSync(await file.path()));assert(archive['word/document.xml']);return Buffer.from(archive['word/document.xml']).toString('utf8');}
      for(const kind of['study','discussion','quiz','flashcards','presentation']){
        // Isolate each workflow's six exports instead of flooding one Chrome
        // page with eighteen downloads in a single synthetic interaction burst.
        const {page,state}=await fixture({structuredIntroOnly:true,assignmentFormat:{profile:'apa7',label:'APA 7'},paperExportsEnabled:false});await createCourse(page);
        const exportTrace={console:[],pageErrors:[]};page.on('console',entry=>{if(['warning','error'].includes(entry.type()))exportTrace.console.push(entry.text().slice(0,500));});page.on('pageerror',value=>exportTrace.pageErrors.push(value.message.slice(0,500)));
        await createProject(page,kind,{structuredIntroOnly:true,title:'Complete '+kind+' export'});const item=state.projects.at(-1),snapshot=copy(state.projects),writes=state.writes.filter(row=>row.path.startsWith('/api/learning/')).length,calls=state.modelCalls;
        if(['quiz','flashcards','presentation'].includes(kind))assert.equal(item.artifact.content,'A short introduction; the complete activity follows in its structured fields.');assert.equal(await page.locator('#learning-review-draft').isVisible(),false,'Private paper review gates do not appear on the other tools');
        await openExports(page);complete(await downloadText(page,'#learning-export-text',exportTrace),kind);complete(await downloadText(page,'#learning-export-markdown',exportTrace),kind);complete(await downloadWord(page,'#learning-export-word'),kind);
        const historic=state.runs.get(item.lastRunId),marker='Saved '+kind+' version marker.';historic.item.artifact.content+='\n\n'+marker;
        await openHistory(page);await openSavedHistory(page,item.lastRunId,marker);await page.locator('#learning-history-dialog').waitFor();const historicText=await page.locator('#learning-history-content').innerText();assert(historicText.includes(marker));complete(historicText,kind);
        for(const selector of['#learning-history-text','#learning-history-markdown']){const text=await downloadText(page,selector,exportTrace);assert(text.includes(marker));complete(text,kind);}
        const word=await downloadWord(page,'#learning-history-word');assert(word.includes(marker));complete(word,kind);await page.locator('#learning-history-dialog [data-close-dialog]').click();
        assert.deepEqual(state.projects,snapshot,'Exporting must not rewrite current work');assert.equal(state.writes.filter(row=>row.path.startsWith('/api/learning/')).length,writes,'Exports must not save, purchase or invoke AI');assert.equal(state.modelCalls,calls);assert(!await page.locator('#learning-result-content').innerText().then(text=>text.includes(marker)),'Opening saved history must not replace the current result');
      }
    });

    await check('generated markup is displayed safely and cannot execute', async () => {
      const { page } = await fixture({ injectedContent: true }); await createCourse(page);
      await page.locator('#learning-new-project').click();
      await page.locator('#learning-project-form [name="title"]').fill('Check rendering');
      await page.locator('#learning-project-form [name="prompt"]').fill('Explain this paragraph with an example.');
      await page.locator('#learning-project-create').click();
      await page.locator('#learning-paper-outline > summary').click();await page.locator('#learning-result-content').waitFor();
      assert.equal(await page.evaluate(() => Boolean(window.__learningXss)), false);
      assert.equal(await page.locator('#learning-result-content script,#learning-result-content img').count(), 0);
    });

    await check('project deletion requires confirmation and removes saved results', async () => {
      const { page, state } = await fixture(); await createCourse(page); await createProject(page);
      await paperPanel(page,'history');await page.locator('#learning-delete-project').click(); await page.locator('#learning-delete-dialog').waitFor();
      assert.equal(state.projects.length, 1);
      await page.locator('#learning-delete-confirm').click();
      await page.waitForFunction(() => !document.getElementById('learning-delete-dialog').open);
      assert.equal(state.projects.length, 0);
    });

    await check('a prompt-only student has one clear path from ideas to the inline paper and saved checklist',async()=>{
      const {page,state}=await fixture({paperExportsEnabled:false});await createCourse(page);await createProject(page,'writing',{notes:''});
      const next=page.locator('#learning-paper-next-action');assert(await next.isVisible());assert.equal(await page.locator('#learning-project-state').innerText(),'Outline saved','A plan-only project is an outline, not an AI-assisted paper draft');assert.match(await next.innerText(),/idea|answer|start/i);assert.equal(await page.locator('#learning-export-readiness').isVisible(),false,'An outline is not an unreviewed paper and must not show a paper warning wall');
      await next.click();assert(await page.evaluate(()=>document.activeElement.matches('[data-question-answer],#learning-project-notes')),'The next action must focus the ideas input');
      await page.locator('[data-question-answer]').first().fill('I recommend a trial with shared service hours because customers need predictable help and employees need flexible schedules.');await page.locator('#learning-build-draft').click();await waitForPaper(page);assert(await page.locator('#learning-review-draft').isVisible());
      await page.locator('#learning-review-draft').click();assert.equal(await page.evaluate(()=>document.activeElement.id),'learning-draft-body');assert.equal(await page.locator('#learning-draft-review-dialog').isVisible(),false,'Editing must happen directly in the portal');
      const calls=state.modelCalls,writes=state.writes.length;await page.locator('#learning-draft-body').fill(studentPaper);assert.match(await next.innerText(),/save/i);await next.click();assert.equal(await page.evaluate(()=>document.activeElement.id),'learning-draft-changes');assert.equal(state.writes.length,writes,'A missing revision note must not send a partial save');
      await page.locator('#learning-draft-changes').fill(revisionSummary);const saving=page.waitForResponse(response=>response.url().endsWith('/draft'));await next.click();assert.equal((await saving).status(),200);await page.locator('#learning-draft-review-status').filter({hasText:/saved/i}).waitFor();assert.match(await next.innerText(),/review|check/i);
      await next.click();await page.locator('#learning-draft-review-dialog').waitFor();assert.equal(await page.locator('#learning-draft-review-dialog #learning-draft-body').count(),0,'The checklist must not contain a second paper editor');
      for(const name of['assignment','facts','sources','aiPolicy'])await page.locator('#learning-draft-check-'+name).check();await page.locator('#learning-draft-reflection').fill(reviewReflection);await page.locator('#learning-draft-review-confirm').click();await page.waitForFunction(()=>!document.getElementById('learning-draft-review-dialog').open);assert.equal(state.modelCalls,calls);assert.equal(state.projects[0].artifact.content,studentPaper);assert(state.projects[0].exportReview);await openExports(page);assert(await page.locator('#learning-export-word').isDisabled());
    });

    await check('AI review notes stay beside the latest saved paper and an inline revision preserves its original history',async()=>{
      const {page,state}=await fixture({paperExportsEnabled:false});await createCourse(page);await createProject(page,'writing');await runAction(page,'draft');await waitForPaper(page);const item=state.projects[0],original=copy(item.artifact),originalId=item.lastRunId;
      await runAction(page,'review');await waitForResult(page,'Your recommendation is clear');await waitForPaper(page);assert.equal(item.artifact.action,'review','The authoritative latest server result remains the actual AI review');assert.equal(await page.locator('#learning-draft-body').inputValue(),original.content,'Review notes never replace the editable paper');assert.match(await page.locator('#learning-paper-feedback-content').textContent(),/Your recommendation is clear/);assert.equal(await page.locator('#learning-result').isVisible(),false,'The review report must not be duplicated as the main document');
      const calls=state.modelCalls;await page.locator('#learning-draft-body').fill(studentPaper);await fillRevisionNote(page,revisionSummary);const saving=page.waitForResponse(response=>response.url().endsWith('/draft'));await page.locator('#learning-draft-save').click();assert.equal((await saving).status(),200);await page.locator('#learning-draft-review-status').filter({hasText:/saved/i}).waitFor();assert.equal(item.artifact.action,'draft');assert.equal(item.artifact.studentRevision.baseRunId,originalId);assert.equal(state.runs.get(originalId).item.artifact.content,original.content);assert.equal(state.modelCalls,calls);
      await page.reload({waitUntil:'networkidle'});await waitForPaper(page,'shared service hours');assert.equal(await page.locator('#learning-draft-body').inputValue(),studentPaper);await openHistory(page);await openSavedHistory(page,originalId,'The student recommends');assert.equal(await page.locator('#learning-history-content textarea').count(),0,'Historical versions remain read-only');assert.equal(state.runs.get(originalId).item.artifact.content,original.content);
    });

    await check('paper source panels keep draft evidence separate from a newer AI review using the same source ID',async()=>{
      const {page,state}=await fixture({paperExportsEnabled:false});await createCourse(page);await createProject(page,'writing');await runAction(page,'draft');await waitForPaper(page);const item=state.projects[0],paperId=item.lastRunId;
      const paper=state.runs.get(paperId).item.artifact;paper.sources=[{id:'S1',title:'Original paper evidence',url:'https://example.edu/paper-evidence',excerpt:'Original paper evidence retained for the exact saved paper.'}];paper.sourceChecks.checkedSources=[{id:'S1',url:paper.sources[0].url,status:'provided'}];
      await runAction(page,'review');await waitForResult(page,'Your recommendation is clear');await waitForPaper(page);const review=item.artifact;review.sources=[{id:'S1',title:'Different review evidence',url:'https://example.edu/review-evidence',excerpt:'This evidence belongs only to the AI feedback.'}];await page.reload({waitUntil:'networkidle'});await waitForPaper(page);
      await paperPanel(page,'sources');assert.equal(await page.locator('#learning-sources a[href="https://example.edu/paper-evidence"]').count(),1);assert.equal(await page.locator('#learning-sources a[href="https://example.edu/review-evidence"]').count(),0,'A reused source label cannot substitute feedback evidence for the paper');assert.match(await page.locator('#learning-sources').textContent(),/Original paper evidence/);
      await paperPanel(page,'review');assert.equal(await page.locator('#learning-paper-feedback-sources a[href="https://example.edu/review-evidence"]').count(),1);assert.equal(await page.locator('#learning-draft-body').inputValue(),paper.content);assert.equal(state.runs.get(paperId).item.artifact.sources[0].url,'https://example.edu/paper-evidence');
    });

    await check('a saved paper with a blocking check offers See checks instead of a disabled checklist dead end',async()=>{
      const {page,state}=await fixture({paperExportsEnabled:false});await createCourse(page);await createProject(page,'writing');await runAction(page,'draft');await waitForPaper(page);await page.locator('#learning-draft-body').fill(studentPaper);await fillRevisionNote(page,revisionSummary);const saved=page.waitForResponse(response=>response.url().endsWith('/draft'));await page.locator('#learning-draft-save').click();assert.equal((await saved).status(),200);await page.locator('#learning-draft-review-status').filter({hasText:/saved/i}).waitFor();
      state.hardPaperBlocker={code:'source-attribution',message:'A substantial matching passage needs quotation marks and a supported citation.',nextAction:'Quote and cite the passage accurately or explain it with attribution in your own words.'};await page.reload({waitUntil:'networkidle'});await waitForPaper(page,'shared service hours');const calls=state.modelCalls,writes=state.writes.length,next=page.locator('#learning-paper-next-action');assert.equal(await next.innerText(),'See checks');assert(await next.isEnabled());assert(await page.locator('#learning-paper-review-button').isDisabled());
      await paperPanel(page,'history');await next.click();assert.equal(await page.locator('[data-paper-tab=review]').getAttribute('aria-selected'),'true');assert(await page.locator('#learning-export-readiness details').evaluate(node=>node.open));assert.match(await page.locator('#learning-export-readiness').innerText(),/matching passage needs quotation marks/);assert.equal(await page.locator('#learning-draft-review-dialog').isVisible(),false);assert.equal(state.modelCalls,calls);assert.equal(state.writes.length,writes);
    });

    await check('editing a reviewed paper clears old checks and a second save does not create a false unsaved state',async()=>{
      const {page,state}=await fixture({paperExportsEnabled:false});await createCourse(page);await createProject(page,'writing');await runAction(page,'draft');await waitForPaper(page);await reviewStudentDraft(page,{paused:true});const item=state.projects[0],calls=state.modelCalls,second=studentPaper+'\n\nBefore expanding the trial, I would compare service coverage and discuss the limits of the evidence with the team.';
      await page.locator('#learning-draft-body').fill(second);await fillRevisionNote(page,revisionSummary+' I also made the final trial decision depend on service coverage and a discussion of evidence limits.');assert(await page.locator('#learning-draft-review-confirm').isDisabled());const saved=page.waitForResponse(response=>response.url().endsWith('/draft'));await page.locator('#learning-draft-save').click();assert.equal((await saved).status(),200);await page.locator('#learning-draft-review-status').filter({hasText:/saved/i}).waitFor();assert.equal(item.artifact.content,second);assert.equal(item.exportReview,null);assert.match(await page.locator('#learning-paper-next-action').innerText(),/review|check/i);assert.equal(state.modelCalls,calls);
      const dialogs=[],onDialog=async dialog=>{dialogs.push(dialog.type());await dialog.dismiss();};page.on('dialog',onDialog);await page.locator('#learning-back-projects').click();await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(resolve)));page.off('dialog',onDialog);assert.deepEqual(dialogs,[],'Saving a new version must reset its checklist baseline rather than falsely report discarded edits');assert(await page.locator('#learning-project-list-view').isVisible());assert.equal(item.artifact.content,second);
    });

    await check('a failed saved-paper lookup offers a free retry instead of inviting a replacement AI draft',async()=>{
      const {page,state}=await fixture({paperExportsEnabled:false});await createCourse(page);await createProject(page,'writing');await runAction(page,'draft');await waitForPaper(page);const paper=state.projects[0].artifact.content;await runAction(page,'review');await waitForResult(page,'Your recommendation is clear');await waitForPaper(page);const calls=state.modelCalls,writes=state.writes.length;
      state.historyFailures=1;await page.reload({waitUntil:'networkidle'});await page.locator('#learning-paper-load-error').waitFor();const next=page.locator('#learning-paper-next-action');assert.match(await next.innerText(),/retry opening paper/i);assert(!await next.isDisabled());assert(await page.locator('[data-run-action=draft]').isDisabled(),'An uncertain lookup must not start a replacement paid draft');assert.equal(state.modelCalls,calls);await next.click();await waitForPaper(page);assert.equal(await page.locator('#learning-draft-body').inputValue(),paper);assert.equal(await page.locator('#learning-paper-load-error').isVisible(),false);assert.equal(state.modelCalls,calls);assert.equal(state.writes.length,writes,'Retrying a lookup only reads private saved work');
    });

    await check('an abandoned historical paper lookup cannot replace a different project or newer inline edits',async()=>{
      const {page,state}=await fixture({paperExportsEnabled:false});await createCourse(page);await createProject(page,'writing',{title:'Paper A with review notes'});await runAction(page,'draft');await waitForPaper(page);await runAction(page,'review');await waitForResult(page,'Your recommendation is clear');await waitForPaper(page);const first=state.projects[0];
      await createProject(page,'writing',{title:'Paper B current work'});await runAction(page,'draft');await waitForPaper(page);const second=state.projects[1],calls=state.modelCalls;
      await page.locator('#learning-back-projects').click();state.holdHistoryProjectId=first.id;const older=page.waitForResponse(response=>new URL(response.url()).pathname==='/api/learning/projects/'+first.id+'/history');await openSavedProject(page,first.id);await waitUntil(()=>typeof state.releaseHistoryOpen==='function','The delayed saved-paper lookup did not start');await page.locator('#learning-back-projects').click();await openSavedProject(page,second.id);await waitForPaper(page);
      const text=studentPaper+'\n\nThis unsaved paragraph belongs only to the second current project.';await page.locator('#learning-draft-body').fill(text);state.releaseHistoryOpen();await(await older).finished();await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));assert.equal(new URL(page.url()).searchParams.get('project'),second.id);assert.equal(await page.locator('#learning-project-title').innerText(),second.title);assert.equal(await page.locator('#learning-draft-body').inputValue(),text);assert.equal(state.modelCalls,calls);assert.notEqual(second.artifact.content,text,'New typing remains unsaved until the student saves it');await decideUnsaved(page,false,()=>page.locator('#learning-back-projects').click());assert.equal(await page.locator('#learning-draft-body').inputValue(),text);
    });


    await check('retired drafting hides paper, post and slide generation, offers an outline, and keeps earlier AI drafts read-only',async()=>{
      for(const width of[1440,390]){
        const {page,state}=await fixture({width,draftsRetired:true});await createCourse(page);
        assert.equal(await page.locator('#learning-retired-notice').isVisible(),false,'no retirement note without an earlier AI draft');
        assert.equal(await page.locator('#learning-coach-line').innerText(),'You write, we coach: hints, explanations and feedback on your draft.');
        assert.equal(await page.locator('#learning-retired-notice a[href="/integrity/"]').count(),1);
        const visible=await page.locator('[data-new-kind]').evaluateAll(nodes=>nodes.filter(node=>!node.hidden&&node.getClientRects().length).map(node=>node.dataset.newKind).sort());
        assert.deepEqual(visible,['discussion','quiz','study','writing']);
        await createProject(page,'writing');
        if(await page.locator('#learning-writing-workspace').isVisible()){await paperPanel(page,'review');const tools=page.locator('#learning-paper-ai-actions');if(!await tools.evaluate(node=>node.open))await tools.locator(':scope > summary').click();}
        const actions=await page.locator('[data-run-action]').evaluateAll(nodes=>nodes.map(node=>node.dataset.runAction));
        assert(!actions.includes('draft'),'no draft action: '+actions.join(','));assert(actions.includes('plan'));
        assert.equal(await page.locator('#learning-paper-next-action').innerText(),'Build my outline');
        assert.equal(await page.locator('#learning-paper-next-action').getAttribute('data-paper-action'),'outline');
        assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'retired workspace overflows at '+width);
        await screenshot(page,'degreesteps-learning-retired-'+width+'.png');
        if(await page.locator('#learning-build-draft').isVisible())assert.equal(await page.locator('#learning-build-draft').innerText(),'Add to my outline');
        assert(!state.writes.some(row=>row.body?.action==='draft'),'no draft request was sent');
        const item=state.projects.at(-1);item.artifact={...item.artifact,action:'draft',content:'An earlier AI-generated beta paper about flexible work.'};item.revision+=1;
        await page.goto(origin+'/learn.html?course='+item.courseId+'&project='+item.id);await page.locator('#learning-project-view').waitFor();
        await page.waitForFunction(()=>document.getElementById('learning-draft-body')?.value.includes('earlier AI-generated'));
        assert.equal(await page.locator('#learning-draft-body').evaluate(node=>node.readOnly),true,'earlier AI draft is read-only');
        assert(await page.locator('#learning-retired-notice').isVisible(),'the retirement note shows once the student has an earlier AI draft');
        assert.match(await page.locator('#learning-project-state').innerText(),/AI-generated \(beta\) · read-only/);
        for(const id of['learning-draft-save','learning-paper-review-button'])assert.equal(await page.locator('#'+id).isVisible(),false,id+' hidden');
        assert.equal(await page.locator('#learning-paper-next-action').getAttribute('data-paper-action'),'ideas');
      }
    });

    await check('desktop and phone keep readable task controls within the viewport', async () => {
      for (const width of [390, 1440]) {
        const { page } = await fixture({ width }); await createCourse(page); await createProject(page);
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'horizontal overflow at ' + width);
        const sizes = await page.locator('#learning-main input,#learning-main textarea,#learning-main select').evaluateAll(nodes => nodes.filter(node => node.getClientRects().length).map(node => ({ id: node.id, size: parseFloat(getComputedStyle(node).fontSize) })));
        for (const value of sizes) assert(value.size >= 16, 'small field text: ' + JSON.stringify(value));
        await screenshot(page, 'degreesteps-learning-' + width + '.png');
      }
    });

    assert.deepEqual(errors, []);
    console.log('\n' + passed + ' learning workspace browser journeys passed. Synthetic APIs only; no live quality or cost certification.');
  } catch (error) { console.error(error.stack || error); process.exitCode = 1; const page = contexts.at(-1)?.pages().at(-1); if (page) await screenshot(page, 'degreesteps-learning-failure.png').catch(() => {}); }
  finally { for (const context of contexts) await context.close().catch(() => {}); await browser?.close(); }
})();
