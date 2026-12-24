/* Voice-guide sample rewrites: the Walden notice, plan-page search copy and the rankings hero keep the audit rules. */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const Sheet=require('./dist/sheet-state.js'),index=require('./dist/data/plan-library-index.json');
const dist=path.join(__dirname,'dist');
const decode=value=>value.replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&amp;/g,'&');
const attr=(html,re)=>decode((html.match(re)||[])[1]||'');

test('the Walden notice is one line plus one action, with both handbook rules kept in their own units',()=>{
  const notice=Sheet.schoolNotice(index,'walden-university-mba-tempo',{school:'Walden University'});
  assert.equal(notice.lead,'Walden University lists two transfer rules for this program. Ask which one applies to you before you count transfer credit.');
  assert(notice.lead.split(/\s+/).length<=25,'the visible line stays short');
  assert.equal(notice.detailsLabel,'See Walden’s handbook rules');
  assert.deepEqual(notice.rows.map(row=>[row.label,row.credits,row.unit]),[['May 2024 or later',25,'quarter'],['Before May 2024',15,'semester']]);
  const questions=Sheet.schoolQuestions(index,'walden-university-mba-tempo');
  for(const row of notice.rows)assert(questions.some(question=>question.includes('“'+row.quote+'”')),'the quote is exact: '+row.label);
  assert.equal(notice.asks.length+notice.rows.length,questions.length,'nothing is dropped');
  assert.match(notice.asks.join(' '),/assumes no transfer/,'the estimate assumption stays in the details');
  assert.doesNotMatch(JSON.stringify(notice),/\bAccepted\b/);
});
test('Walden has a published contact page, so the copy action points to it',()=>{
  const email=Sheet.schoolEmail(index,'walden-university-mba-tempo',{school:'Walden University',title:'MBA'});
  assert.equal(email.contact.contactPage,'https://www.waldenu.edu/contact-us');assert.equal(email.contact.email,'');
  assert.match(email.body,/Which rule applies to me/);
});
test('other plans get one honest line and keep every question behind a disclosure',()=>{
  const notice=Sheet.schoolNotice(index,'tesu-general-management',{school:'Thomas Edison State University'});
  assert.equal(notice.conflict,false);assert.match(notice.lead,/aren’t confirmed in Thomas Edison State University’s published policy\. Ask before you pay for courses\.$/);
  assert.equal(notice.asks.length,Sheet.schoolQuestions(index,'tesu-general-management').length);
  assert.equal(Sheet.schoolNotice(index,'not-a-plan',{school:'X'}),null);
  assert.equal(Sheet.schoolNotice({},'walden-university-mba-tempo',{}),null);
});
test('every public plan page has a unique title of 60 characters or fewer, a description of 155 or fewer, and one H1',()=>{
  const dirs=fs.readdirSync(path.join(dist,'degree-plans'),{withFileTypes:true}).filter(entry=>entry.isDirectory());
  assert(dirs.length>=50);const titles=new Set();
  for(const dir of dirs){
    const html=fs.readFileSync(path.join(dist,'degree-plans',dir.name,'index.html'),'utf8'),title=attr(html,/<title>([^<]*)<\/title>/),meta=attr(html,/<meta name="description" content="([^"]*)"/);
    assert(title.length>0&&title.length<=60,dir.name+' title '+title.length+': '+title);assert(meta.length>20&&meta.length<=155,dir.name+' meta '+meta.length);
    assert(!titles.has(title),'duplicate title '+title);titles.add(title);
    assert.equal((html.match(/<h1[ >]/g)||[]).length,1,dir.name+' has one H1');
    assert.match(html,/transfer plan/i,dir.name+' keeps the search phrase in the H1');
    assert.doesNotMatch(html.match(/<main[\s\S]*<\/main>/)[0].replace(/<script[\s\S]*?<\/script>/g,''),/This course plan is complete/);
  }
});
test('the rankings page leads with the student’s search phrase and a short why',()=>{
  const html=fs.readFileSync(path.join(dist,'rankings/index.html'),'utf8'),title=attr(html,/<title>([^<]*)<\/title>/);
  assert.equal(title,'Compare transfer-friendly online colleges | DegreeSteps');assert(title.length<=60);
  assert.match(html,/<h1>Compare transfer-friendly online colleges<\/h1>/);
  assert(attr(html,/<meta name="description" content="([^"]*)"/).length<=155);
  assert.match(html,/Compare top transfer-friendly schools by transfer limits, published tuition, study format, and free DegreeSteps plans/);
  assert.match(attr(html,/<meta name="description" content="([^"]*)"/),/Compare transfer limits, published tuition, study format, and free DegreeSteps plans/);
  assert.doesNotMatch(html,/Opportunity, with the evidence in view/);
});
test('the voice guide keeps the audit rules and the journey steps',()=>{
  const guide=fs.readFileSync(path.join(__dirname,'docs/voice-guide.md'),'utf8');
  for(const phrase of ['Never call a future course "Accepted"','Real units','estimates','Sources and quotes stay available','No invented badges','School-confirmation needs stay visible','Find a program','Check transfer credit','Estimate cost and time','Confirm with the school','Enroll','Plan courses','Finish','60 characters or fewer','155 characters or fewer'])assert(guide.includes(phrase),phrase);
});
test('articles: the long author bio is folded behind "How we research" and the closing note stays short and visible',()=>{
  const html=fs.readFileSync(path.join(dist,'guides/ace-nccrs-and-accreditation/index.html'),'utf8');
  assert.match(html,/<details><summary>How we research<\/summary><p>We explain educational choices using university catalogs/);
  assert.match(html,/<strong>Check your own records\.<\/strong><p>Examples name their school and degree\. Your records and the school’s evaluation decide what applies to you\.<\/p>/);
  assert.doesNotMatch(html,/Keep the exact program in view/);
  assert.match(html,/id="sources"/,'sources stay on the page');
});
test('transfer course pages: one qualifier line stays visible, the long explanation is folded not deleted, no personal award is claimed',()=>{
  const html=fs.readFileSync(path.join(dist,'transfer/asu-universal-learner/eng101-eng-101-first-year-composition/index.html'),'utf8');
  assert.match(html,/Published school guidance, not credit awarded to you\./);
  assert.match(html,/The school reviews your transcript before it gives credit\./);
  assert.match(html,/<details class="transfer-more"><summary>What a listing means<\/summary>[\s\S]*not itself a school award/);
  assert.doesNotMatch(html,/Each school evaluates your official transcript, completion dates and eligibility before it gives credit\./);
  assert.match(html,/<h1>Where [^<]{1,90} counts<\/h1>/);
  const visible=html.replace(/<details[\s\S]*?<\/details>/g,'');assert.doesNotMatch(visible,/\bAccepted\b/);
});
test('school pages and the journal keep school confirmation visible while the repeated blocks are short or folded',()=>{
  const school=fs.readFileSync(path.join(dist,'schools/east-texas-aandm-university/index.html'),'utf8');
  assert.match(school,/Ask the school to evaluate your records\./);assert.match(school,/written confirmation/);
  assert.match(school,/what to confirm with the school before you transfer credit/);
});
test('the plan screen labels school-confirmed credits as confirmed by the school, never "Already accepted"',()=>{
  const source=fs.readFileSync(path.join(dist,'plan-starter-workspace.js'),'utf8');
  assert.match(source,/<dt>Confirmed by the school<\/dt>/);
  assert.doesNotMatch(source,/Already accepted/);
});
