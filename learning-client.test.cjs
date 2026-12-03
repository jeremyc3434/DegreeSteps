const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const Learning=require('./dist/learning-client.js');

test('private learning transport uses HttpOnly cookie identity and same-origin write guard',async()=>{
  const calls=[],client=Learning.create({fetch:async(url,options)=>{calls.push({url,options});return Response.json({item:{id:'project'}});}});
  await client.api('/projects',{method:'POST',body:{title:'Private assignment',studentNotes:'My own private thinking'}});
  assert.equal(calls[0].url,'/api/learning/projects');
  assert.equal(calls[0].options.credentials,'same-origin');assert.equal(calls[0].options.cache,'no-store');assert.equal(calls[0].options.redirect,'error');
  assert.equal(calls[0].options.headers['X-Learning-Request'],'1');assert.equal(calls[0].options.headers['Content-Type'],'application/json');
  assert.deepEqual(JSON.parse(calls[0].options.body),{title:'Private assignment',studentNotes:'My own private thinking'});
  assert(!Object.keys(calls[0].options.headers).some(name=>/authorization|user.?id|paid|entitlement/i.test(name)));
});

test('learning reads never manufacture allowance or purchase information',async()=>{
  let sent;const response={enabled:true,authenticated:true,usage:{projectsRemaining:0},products:[{id:'writing',priceCents:1700}]};
  const client=Learning.create({fetch:async(url,options)=>{sent=options;return Response.json(response);}});
  assert.deepEqual(await client.api('/status'),response);assert.equal(sent.method,'GET');assert.equal(sent.body,undefined);assert.equal(sent.headers['X-Learning-Request'],undefined);
});

test('allowance and revision errors retain machine-readable recovery codes',async()=>{
  for(const [status,code]of [[402,'allowance_exhausted'],[409,'revision_conflict'],[401,'sign_in_required']]){
    const client=Learning.create({fetch:async()=>Response.json({error:'A useful student-facing message',code},{status})});
    await assert.rejects(client.api('/projects/one/run',{method:'POST',body:{requestId:'retained-request-id'}}),value=>value.status===status&&value.code===code&&value.message==='A useful student-facing message');
  }
});

test('network and invalid API results cannot be presented as generated success',async()=>{
  const missing=Learning.create({fetch:async()=>{throw Error('internal provider credential detail');}});
  await assert.rejects(missing.api('/projects'),value=>value.code==='network_error'&&!value.message.includes('credential'));
  for(const result of [new Response('<h1>Proxy failure</h1>',{status:502}),Response.json([]),Response.json(null)]){
    const client=Learning.create({fetch:async()=>result});await assert.rejects(client.api('/status'),value=>value.code==='invalid_response');
  }
});

test('source input requires an explicit HTTPS URL and source title',()=>{
  for(const url of ['javascript:alert(1)','data:text/html,hello','https://user:secret@example.com/','/relative','http://example.com/'])assert.equal(Learning.safeURL(url),null,url);
  assert.equal(Learning.safeURL('https://example.com/source'),'https://example.com/source');
  assert.throws(()=>Learning.sourceValues([{title:'Only a title'}]),/https/);
  assert.throws(()=>Learning.sourceValues([{url:'https://example.com/'}]),/title/);
  assert.throws(()=>Learning.sourceValues(Array.from({length:9},()=>({url:'https://example.com/',title:'Source'}))),/eight/);
  assert.deepEqual(Learning.sourceValues([{url:'',title:'',excerpt:''},{url:'https://example.com/source',title:' A real title ',excerpt:' A relevant passage '}]),[{url:'https://example.com/source',title:'A real title',excerpt:'A relevant passage'}]);
});

test('checkout redirects accept only the expected secure hosted-checkout origin',()=>{
  assert.equal(Learning.checkoutURL('https://checkout.stripe.com/c/pay/cs_test_fixture'),'https://checkout.stripe.com/c/pay/cs_test_fixture');
  for(const value of ['http://checkout.stripe.com/c/pay/one','https://checkout.stripe.com.evil.example/pay','https://evil.example/?next=checkout.stripe.com','https://user:secret@checkout.stripe.com/c/pay/one','javascript:alert(1)','/billing/success','https://checkout.stripe.com:444/c/pay/one'])assert.equal(Learning.checkoutURL(value),null,value);
  assert.equal(Learning.portalURL('https://billing.stripe.com/p/session/test_fixture'),'https://billing.stripe.com/p/session/test_fixture');assert.equal(Learning.portalURL('https://checkout.stripe.com/c/pay/cs_test_fixture'),null);
  for(const value of ['http://billing.stripe.com/p/session/one','https://billing.stripe.com.evil.example/p','https://user:secret@billing.stripe.com/p/session/one','javascript:alert(1)','https://billing.stripe.com:444/p/session/one'])assert.equal(Learning.portalURL(value),null,value);
});

test('untrusted student and model content is escaped rather than executed as markup',()=>{
  const attack='</textarea><img src=x onerror="alert(1)"><script>alert(2)</script>';
  const escaped=Learning.escape(attack);assert(!escaped.includes('<'));assert(!escaped.includes('"'));assert.match(escaped,/&lt;\/textarea&gt;/);
});

test('editable exports preserve actual saved text and validated citations without inventing work',()=>{
  const project={title:'Evidence & argument',artifact:{summary:'My actual argument',content:'A saved draft\n\nWith paragraphs.',sources:[{title:'Real source',url:'https://example.com/read'},{title:'Unsafe URL',url:'javascript:alert(1)'}],nextStep:'Strengthen the evidence'}};
  const output=Learning.markdown(project,{title:'Management',provider:'My college'});
  assert.match(output,/A saved draft\n\nWith paragraphs/);assert.match(output,/https:\/\/example.com\/read/);assert(!output.includes('javascript:'));assert.match(output,/Strengthen the evidence/);
  assert.equal(Learning.markdown({title:'Empty project'},{}),'# Empty project\n');
  for(const value of ['../../private','<script>','💙',''])assert.match(Learning.filename(value,'txt'),/^[A-Za-z0-9-]+\.txt$/);
});

test('new workspace never persists raw course materials or fabricates payment access in the browser',()=>{
  const ui=readFileSync(new URL('./dist/learn.js','file://'+__filename),'utf8'),transport=readFileSync(new URL('./dist/learning-client.js','file://'+__filename),'utf8');
  for(const source of [ui,transport])assert(!/\b(?:localStorage|sessionStorage|indexedDB)\s*[.(]/.test(source));
  assert(!/paid\s*[:=]\s*true|payment_status\s*[:=]/.test(ui));assert.match(ui,/requestId:request\.requestId/);
  const html=readFileSync(new URL('./dist/learn.html','file://'+__filename),'utf8');assert.match(html,/noindex,nofollow,noarchive/);assert.match(html,/type="url"/);assert.match(html,/Source checks cover the passages we could read/);
});

const feedbackProject='11111111-1111-4111-8111-111111111111',feedbackRequest='22222222-2222-4222-8222-222222222222';
const feedbackUsage=(rating=null,reason=null)=>({workflow:'learning-homework',requestId:feedbackRequest,feedback:{rating,reason}});

test('homework feedback waits for confirmation, supports changes and can be cleared',async()=>{
  const calls=[];let release,hold=true;
  const client=Learning.create({fetch:async(url,options)=>{const body=JSON.parse(options.body);calls.push({url,options,body});const result=Response.json({runUsage:feedbackUsage(body.rating==='clear'?null:body.rating,body.reason)});return hold?new Promise(resolve=>{release=()=>resolve(result);}):result;}});
  const controller=Learning.feedbackController(client,feedbackProject,{...feedbackUsage(),prompt:'Private course assignment that must not be sent as feedback',inputTokens:999999});
  const pending=controller.update('helpful');
  assert.deepEqual(controller.snapshot(),{pending:true,feedback:{rating:null,reason:null}},'A click must not look saved before the server confirms it');
  await controller.update('nothelpful','unclear_steps');assert.equal(calls.length,1,'A pending write cannot produce another rating request');
  release();assert.deepEqual(await pending,{pending:false,feedback:{rating:'helpful',reason:null}});hold=false;
  await controller.update('nothelpful','unclear_steps');assert.deepEqual(controller.snapshot().feedback,{rating:'nothelpful',reason:'unclear_steps'});
  await controller.update('helpful','unclear_steps');assert.deepEqual(controller.snapshot().feedback,{rating:'helpful',reason:null},'Changing to Helpful removes the old negative reason');
  await controller.update('clear');assert.deepEqual(controller.snapshot().feedback,{rating:null,reason:null});
  assert.equal(calls[0].url,'/api/learning/projects/'+feedbackProject+'/history/'+feedbackRequest+'/feedback');
  for(const {options,body}of calls){assert.equal(options.headers['X-Learning-Request'],'1');assert.equal(options.credentials,'same-origin');assert.equal(options.cache,'no-store');assert.deepEqual(Object.keys(body).sort(),['rating','reason']);assert(!JSON.stringify(body).includes('Private course'));}
  assert.deepEqual(calls.map(row=>row.body),[{rating:'helpful',reason:null},{rating:'nothelpful',reason:'unclear_steps'},{rating:'helpful',reason:null},{rating:'clear',reason:null}]);
});

test('failed or mismatched feedback responses preserve the previous saved rating',async()=>{
  let mode='offline',calls=0;
  const client=Learning.create({fetch:async()=>{calls++;if(mode==='offline')throw Error('network unavailable');if(mode==='mismatched')return Response.json({runUsage:{...feedbackUsage(),requestId:'33333333-3333-4333-8333-333333333333'}});return Response.json({runUsage:feedbackUsage('nothelpful','wrong_answer')});}});
  const controller=Learning.feedbackController(client,feedbackProject,feedbackUsage('helpful'));
  await assert.rejects(controller.update('nothelpful','wrong_answer'),value=>value.code==='network_error');
  assert.deepEqual(controller.snapshot(),{pending:false,feedback:{rating:'helpful',reason:null}});
  mode='saved';await controller.update('nothelpful','wrong_answer');assert.equal(controller.snapshot().feedback.rating,'nothelpful');
  mode='mismatched';await assert.rejects(controller.update('clear'),/could not be confirmed/);assert.deepEqual(controller.snapshot().feedback,{rating:'nothelpful',reason:'wrong_answer'});
  await assert.rejects(controller.update('nothelpful','My private assignment answer'),/Choose a reason/);assert.equal(calls,3,'Free-text reasons must be rejected before any request');
});

test('feedback eligibility requires the homework receipt and accepts only fixed metadata',()=>{
  assert.deepEqual(Learning.feedbackReceipt({...feedbackUsage(),inputTokens:99999,model:'technical-model-detail',studentNotes:'Private notes'}),{requestId:feedbackRequest,feedback:{rating:null,reason:null}});
  for(const value of [{...feedbackUsage(),workflow:'learning-writing'},{...feedbackUsage(),requestId:'not-a-server-request'},{...feedbackUsage(),feedback:{rating:'passed',reason:null}},{...feedbackUsage(),feedback:{rating:'helpful',reason:'wrong_answer'}}])assert.equal(Learning.feedbackReceipt(value),null);
  assert.throws(()=>Learning.feedbackController({api(){}},'wrong-project',feedbackUsage()),/not available/);
  assert.deepEqual(Learning.feedbackBody('nothelpful','source_issue'),{rating:'nothelpful',reason:'source_issue'});
  assert.equal(Learning.feedbackReasons.unnatural_style,'Writing feels unnatural');
  assert.deepEqual(Learning.feedbackBody('nothelpful','unnatural_style'),{rating:'nothelpful',reason:'unnatural_style'});
  assert.deepEqual(Learning.feedbackReceipt(feedbackUsage('nothelpful','unnatural_style')).feedback,{rating:'nothelpful',reason:'unnatural_style'});
  assert.deepEqual(Learning.feedbackBody('clear','source_issue'),{rating:'clear',reason:null});
  assert.throws(()=>Learning.feedbackBody('a raw assignment response'),/Choose Helpful/);
});

test('Word export review prefills only provided document and account details',()=>{
  const artifact=Object.freeze({content:'An exact quotation: “The wording stays unchanged.” [S1]',assignmentFormat:{profile:'apa7'},documentMetadata:{title:'Actual assignment title',studentName:'Avery Smith',instructor:'Dr. Rivera',date:'November 28, 2026',lastName:'Smith'}}),project=Object.freeze({title:'My saved project',artifact});
  const metadata=Learning.wordMetadata(project,{title:'Business 101'},{displayName:'Another provided account name',alias:'Public pen name'});
  assert.deepEqual(metadata,{title:'Actual assignment title',studentName:'Avery Smith',instructor:'Dr. Rivera',institution:'',course:'Business 101',date:'November 28, 2026',lastName:'Smith'});
  assert.equal(artifact.content,'An exact quotation: “The wording stays unchanged.” [S1]');
  assert.equal(artifact.assignmentFormat.profile,'apa7');
});

test('Word metadata never invents a school, instructor, date or surname',()=>{
  const project={title:'A paper',artifact:{content:'My saved work'}};
  assert.deepEqual(Learning.wordMetadata(project,{title:'Management'},{displayName:'Taylor Jones'}),{title:'A paper',studentName:'Taylor Jones',instructor:'',institution:'',course:'Management',date:'',lastName:''});
  assert.equal(Learning.wordMetadata(project,{}, {alias:'A public alias'}).studentName,'');
  assert.equal(Learning.wordMetadata(project,{}, {displayName:'Student'}).studentName,'');
  assert.equal(Learning.wordMetadata({title:'A'.repeat(250),artifact:{documentMetadata:{date:123}}},{},{}).title.length,200);
  assert.equal(Learning.wordMetadata({artifact:{documentMetadata:{date:123}}},{},{}).date,'');
});

test('review flags expose only bounded actionable checks and never invent generic verification work',()=>{
  const personal={id:'personal-example',kind:'student-input',severity:'input',message:'Your assignment asks for an example from your experience.',nextAction:'Add one example from your work or life',target:'notes'};
  assert.deepEqual(Learning.reviewFlags({review:{status:'needs-review',flags:[personal]}}),[{id:'personal-example',kind:'student-input',severity:'input',target:'notes',message:personal.message,nextAction:personal.nextAction}]);
  assert.deepEqual(Learning.reviewFlags({content:'2 + 2 = 4'}),[],'A math explanation does not get generic source warnings');
  assert.deepEqual(Learning.reviewFlags({review:{flags:[{...personal,target:'javascript:alert(1)'},{...personal,severity:'99% confidence'},{...personal,nextAction:''}]}}),[]);
  assert.equal(Learning.reviewFlags({review:{flags:Array.from({length:20},()=>personal)}}).length,8);
  const artifact={content:'An actual saved paper with exact quotes. [S1]',review:{flags:[personal]}};Learning.reviewFlags(artifact);assert.equal(artifact.content,'An actual saved paper with exact quotes. [S1]');
});

test('research retry preserves the current assignment or study workflow',()=>{
  for(const [kind,current,expected]of [['writing','plan','plan'],['writing','draft','draft'],['writing','review','draft'],['presentation','plan','plan'],['presentation','review','presentation'],['discussion','plan','plan'],['discussion','discussion','discussion'],['study','study','study'],['study','quiz','quiz'],['quiz','flashcards','flashcards'],['flashcards','quiz','quiz'],['quiz','plan','quiz']])assert.equal(Learning.researchRetryAction(kind,current),expected,kind+'/'+current);
  assert.equal(Learning.researchRetryAction('unknown','review'),null);
});

test('paper export requires a current student review receipt and never infers AI certification',()=>{
  const project={kind:'writing',artifact:{content:'My revised argument.'}},receipt={version:1,status:'reviewed-by-student',canExport:true,artifactDigest:'sha256:revision-one',bodyWordCount:321,blockers:[],aiFreeCertified:false,detectorAssessment:'not-performed'};
  assert.equal(Learning.exportReviewGate(project,receipt).canExport,true);
  assert.equal(Learning.exportReviewGate(project,receipt).bodyWordCount,321);
  for(const readiness of [null,{}, {...receipt,version:2},{...receipt,status:'review-required'},{...receipt,canExport:false},{...receipt,artifactDigest:''},{...receipt,aiFreeCertified:true},{...receipt,detectorAssessment:'passed'},{...receipt,blockers:null},{...receipt,blockers:[{}]},{...receipt,blockers:[{code:'source-gap',message:'Open the source.',nextAction:'Check the original reading.'}]}])assert.equal(Learning.exportReviewGate(project,readiness).canExport,false,JSON.stringify(readiness));
  assert.equal(Learning.exportReviewGate({...project,artifact:{...project.artifact,stale:true}},receipt).canExport,false);
  assert.equal(Learning.exportReviewGate({kind:'writing'},receipt).canExport,false);
  assert.equal(Learning.exportReviewGate(project,{...receipt,status:'blocked',canExport:false,artifactDigest:null,blockers:[{code:'not-a-paper',message:'Build the paper first.',nextAction:'Build my draft'}]}).blockers[0].code,'not-a-paper');
  for(const kind of ['study','quiz','flashcards','presentation','discussion'])assert.equal(Learning.exportReviewGate({...project,kind},null).canExport,true,kind);
});

test('draft review is an editable student workflow with privacy-preserving raw backup wording',()=>{
  const html=readFileSync(new URL('./dist/learn.html','file://'+__filename),'utf8'),ui=readFileSync(new URL('./dist/learn.js','file://'+__filename),'utf8');
  for(const id of ['learning-export-readiness','learning-draft-review-dialog','learning-draft-body','learning-draft-changes','learning-draft-reflection','learning-draft-check-assignment','learning-draft-check-facts','learning-draft-check-sources','learning-draft-check-aiPolicy'])assert(html.includes('id="'+id+'"'),id);
  assert.match(html,/Raw project backup \(JSON\)/);assert.match(html,/does not certify work as AI-free/);assert(!/certified ready to submit|human(?:ity)? score|bypass.{0,30}detector/i.test(html));
  assert.match(ui,/await authorizeFormalExport\(wordTarget\.selection\)/);assert.match(ui,/ext!==\x27json\x27\)await authorizeFormalExport/);assert.match(ui,/unsavedDraftReview\(\)/);
});

test('beta paper pause blocks current and historical downloads while preserving private student review',()=>{
  const project={kind:'writing',artifact:{action:'draft',content:'My revised paper.',studentRevision:{changesSummary:'I revised the evidence and reasoning with an example I can explain.'}}},pause={code:'paper-downloads-paused',message:'Paper downloads are paused during beta.',nextAction:'Keep revising in your workspace.'};
  const readiness={version:1,status:'blocked',canExport:false,artifactDigest:'sha256:saved-revision',bodyWordCount:300,blockers:[{code:'student-review-required',message:'Review the saved revision.',nextAction:'Complete your checks.'},pause],aiFreeCertified:false,detectorAssessment:'not-performed'};
  assert.deepEqual(Learning.studentReviewState(project,readiness),{paused:true,reviewed:false,canReview:true});
  assert.equal(Learning.exportReviewGate(project,readiness).canExport,false);
  const reviewed={...project,exportReview:{artifactDigest:readiness.artifactDigest}},saved={...readiness,blockers:[pause]};
  assert.deepEqual(Learning.studentReviewState(reviewed,saved),{paused:true,reviewed:true,canReview:true});
  for(const item of [reviewed,{...reviewed,artifact:{...reviewed.artifact}}])assert.equal(Learning.exportReviewGate(item,saved).canExport,false);
  for(const blocker of [{code:'student-revision-required',message:'Save a revision.',nextAction:'Revise your argument.'},{code:'word-count',message:'The body is too short.',nextAction:'Develop your explanation.'}])assert.equal(Learning.studentReviewState(project,{...readiness,blockers:[blocker,pause]}).canReview,false);
  assert.equal(Learning.studentReviewState({...project,artifact:{...project.artifact,stale:true}},readiness).canReview,false);
  assert.equal(Learning.studentReviewState({...project,artifact:{content:'Generated draft'}},readiness).canReview,false);
  assert.equal(Learning.studentReviewState({...reviewed,exportReview:{artifactDigest:'sha256:old-version'}},saved).reviewed,false);
  const ui=readFileSync(new URL('./dist/learn.js','file://'+__filename),'utf8');assert.match(ui,/Paper downloads (?:are )?paused during beta/);assert.match(ui,/Your review is saved\. Paper downloads are paused during beta/);
});

test('text and Markdown exports retain complete structured quizzes, flashcards and presentation notes',()=>{
  const cases=[
    {kind:'quiz',artifact:{content:'Try the questions below.',quiz:[{question:'Which policy covers supplier delay?',choices:['A deliberate buffer','No buffer'],answerIndex:0,explanation:'A buffer covers uncertain lead-time demand.'}]},expected:['Try the questions below.','Which policy covers supplier delay?','A. A deliberate buffer','B. No buffer','Correct answer: A. A deliberate buffer','Explanation: A buffer covers uncertain lead-time demand.']},
    {kind:'flashcards',artifact:{content:'Review both sides of each card.',flashcards:[{front:'When do I reorder?',back:'At expected lead-time demand plus a buffer.'}]},expected:['Review both sides of each card.','Front: When do I reorder?','Back: At expected lead-time demand plus a buffer.']},
    {kind:'presentation',artifact:{content:'Use these slides to explain the decision.',slides:[{title:'Recommendation',bullets:['Use a deliberate buffer','Measure supplier variability'],speakerNotes:'Explain why uncertain delivery threatens availability.'}]},expected:['Use these slides to explain the decision.','Slide 1: Recommendation','Use a deliberate buffer','Measure supplier variability','Speaker notes: Explain why uncertain delivery threatens availability.']},
  ];
  for(const row of cases){const original=JSON.stringify(row.artifact),body=Learning.artifactText(row.artifact),download=Learning.markdown({title:'Saved result',kind:row.kind,artifact:row.artifact},{title:'Course'});for(const text of row.expected){assert(body.includes(text),row.kind+': '+text);assert(download.includes(text),row.kind+': text/Markdown '+text);}assert.equal(JSON.stringify(row.artifact),original,'Export cannot mutate saved work');}
});

test('complete structured bodies avoid duplication while an incomplete question intro cannot hide missing answers',()=>{
  const quiz={content:'Practice introduction.',quiz:[{question:'What is the order size?',choices:['Ten','Twenty'],answerIndex:1,explanation:'Twenty follows the stated method.'},{question:'When do I reorder?',choices:['At the trigger','Never'],answerIndex:0,explanation:'The trigger protects lead-time demand.'}]};
  const once=Learning.artifactText(quiz);assert.equal(Learning.artifactText({...quiz,content:once}),once);
  const partial=Learning.artifactText({...quiz,content:'What is the order size? Ten or Twenty. A later question asks when to reorder.'});assert(partial.includes('Correct answer: B. Twenty'));assert(partial.includes('When do I reorder?'));assert(partial.includes('The trigger protects lead-time demand.'));
  const cards={content:'Study cards.',flashcards:[{front:'Demand?',back:'Units needed.'}]},cardBody=Learning.artifactText(cards);assert.equal(Learning.artifactText({...cards,content:cardBody}),cardBody);
  const slides={content:'Presentation.',slides:[{title:'First slide',bullets:['A point'],speakerNotes:'Explain the point.'}]},slideBody=Learning.artifactText(slides);assert.equal(Learning.artifactText({...slides,content:slideBody}),slideBody);
});

test('writing text remains byte-for-byte unchanged and oversized composed results fail without silent loss',()=>{
  const content='  # A saved paper\r\n\r\nExact “quoted & cited” words [S1].\nUse x*y*z and https://example.edu/a_b.\n  ';
  assert.equal(Learning.artifactText({content,quiz:[],flashcards:[],slides:[]}),content);
  assert.throws(()=>Learning.artifactText({content:'x'.repeat(99950),flashcards:[{front:'An actual question',back:'An answer that cannot fit in the complete export.'}]}),/too large to export completely/);
  assert.throws(()=>Learning.artifactText({content:'Intro',quiz:Array(101).fill({question:'q'})}),/too many|unreadable/);
  assert.throws(()=>Learning.artifactText({content:'Intro',slides:[{title:'Slide',bullets:[{not:'text'}]}]}),/unreadable text/);
});

test('deduplication never substitutes case-changed code, notation or selected answers for the saved structured text',()=>{
  const cards={content:'Front: What exact abbreviation is required?\nBack: us',flashcards:[{front:'What exact abbreviation is required?',back:'US'}]};assert(Learning.artifactText(cards).includes('Back: US'));
  const quiz={content:'Which exact expression is required?\nA. x + X\nB. x + x\nCorrect answer: A. x + x\nExplanation: Case changes the variable.',quiz:[{question:'Which exact expression is required?',choices:['x + X','x + x'],answerIndex:0,explanation:'Case changes the variable.'}]};assert(Learning.artifactText(quiz).includes('Correct answer: A. x + X'));
  const slides={content:'Slide 1: Case matters\n- Use Token\nSpeaker notes: Read token exactly.',slides:[{title:'Case matters',bullets:['Use Token'],speakerNotes:'Read Token exactly.'}]};assert(Learning.artifactText(slides).includes('Speaker notes: Read Token exactly.'));
});

test('structured export preserves meaningful spaces, line breaks and code indentation while de-duplicating only complete text',()=>{
  const spaced={content:'Front: What is the exact string?\nBack: "a b"',flashcards:[{front:'What is the exact string?',back:'"a  b"'}]};assert(Learning.artifactText(spaced).includes('Back: "a  b"'));
  const code='if ready:\n    send("a  b")\n    finish()',changed='if ready:\nsend("a b")\nfinish()';
  const cards={content:'Front: What code is required?\nBack: '+changed,flashcards:[{front:'What code is required?',back:code}]};const full=Learning.artifactText(cards);assert(full.includes('Back: '+code));assert.equal(Learning.artifactText({...cards,content:full}),full);
  const slides={content:'Slide 1: Exact code\n- Run the check\nSpeaker notes: '+changed,slides:[{title:'Exact code',bullets:['Run the check'],speakerNotes:code}]};assert(Learning.artifactText(slides).includes('Speaker notes: '+code));
});

test('known ambiguous quiz exports warn and preserve proposals without calling the flagged answer correct',()=>{
  const artifact={content:'Review the practice set.',quiz:[{question:'Simplify 5(3x - 2) + 4.',choices:['15x - 6','15x - 10 + 4 = 15x - 6'],answerIndex:1,explanation:'The saved proposal preferred showing steps.'},{question:'What is 2 + 2?',choices:['4','5'],answerIndex:0,explanation:'Add two and two.'}],quizReview:{status:'needs-review',issues:[{quizIndex:0,choiceIndices:[0,1],reason:'equivalent-correct-choices'}]}};
  const original=JSON.stringify(artifact),text=Learning.artifactText(artifact),download=Learning.markdown({title:'Quiz',artifact});
  for(const output of[text,download]){assert(output.includes('Automatic grading is paused'));assert(output.includes('A. 15x - 6'));assert(output.includes('B. 15x - 10 + 4 = 15x - 6'));assert(output.includes('Saved proposed answer (needs review): B. 15x - 10 + 4 = 15x - 6'));assert(output.includes('Saved explanation (needs review): The saved proposal preferred showing steps.'));assert(!output.includes('Correct answer: B. 15x'));assert(output.includes('Correct answer: A. 4'));}
  assert.equal(Learning.artifactText({...artifact,content:text}),text,'Review warnings remain idempotent');assert.equal(JSON.stringify(artifact),original);
});
