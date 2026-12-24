/* Rise stage 5: transfer guide pages. Pins the one primary action, the real-count stats, folded sources, visible
   school-confirmation status, the "lists, not accepts" wording and the Rise styles. Synthetic course only. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {renderTransferCourse,renderTransferIndex} from './transfer-pages.mjs';

const course={provider:'Sophia',code:'SOPH-0012',title:'Macroeconomics',url:'https://www.sophia.org/online-courses/social-science/macroeconomics/',sourceCredits:3,sourceCreditSystem:'semester',
  schools:['Example State University','Sample College'],plans:3,path:'/transfer/sophia/soph-0012-macroeconomics/',
  matches:[
    {school:'Example State University',program:'B.S. Business',routeId:'a',planHref:'/portal.html?usePlan=a',canOpen:true,tier:'reviewed',receivingCode:'ECON 214',receivingTitle:'Macroeconomics',credits:3,creditSystem:'semester',evidenceUrl:'https://example.edu/guide',evidenceTitle:'Example transfer guide',condition:''},
    {school:'Sample College',program:'B.A. Economics',routeId:'b',planHref:'/portal.html?usePlan=b',canOpen:true,tier:'confirmation',receivingCode:'EC 200',receivingTitle:'Economics elective',credits:3,creditSystem:'semester',evidenceUrl:'https://sample.edu/a',evidenceTitle:'Sample guide A',condition:''},
    {school:'Sample College',program:'B.A. Economics',routeId:'b',planHref:'/portal.html?usePlan=b',canOpen:true,tier:'confirmation',receivingCode:'EC 201',receivingTitle:'Social science',credits:3,creditSystem:'semester',evidenceUrl:'https://sample.edu/b',evidenceTitle:'Sample guide B',condition:''},
    {school:'Sample College',program:'B.S. Data',routeId:'c',planHref:'https://degreesteps.com/request-plan.html?x=1',canOpen:false,tier:'reviewed',receivingCode:'',receivingTitle:'Free elective',credits:3,creditSystem:'semester',evidenceUrl:'',evidenceTitle:'',condition:''}
  ]};
const html=renderTransferCourse(course);

test('one primary action in the intro: save the course to My courses',()=>{
  assert.equal((html.match(/class="site-button"/g)||[]).length,2,'the intro action and the closing Browse degree plans');
  assert.match(html,/<p data-my-course-default><a class="site-button" href="\/courses\.html\?provider=Sophia&amp;code=SOPH-0012">Add it to My courses<\/a><span>Taken it\? Save it to match it to plans\.<\/span><\/p>/);
  assert.ok(html.indexOf('Add it to My courses')<html.indexOf('<table'),'the action comes before the list');
});

test('stats are real counts and the provider credit keeps its unit',()=>{
  assert.match(html,/<ul class="transfer-facts transfer-stats"><li><span>Degree plans<\/span><strong>3<\/strong><\/li><li><span>Schools<\/span><strong>2<\/strong><\/li><li><span>Provider recommends<\/span><strong>3 credits<\/strong><\/li><\/ul>/);
  assert.match(html,/<h1>Where Sophia Macroeconomics counts<\/h1><p class="page-lede">Check the requirement it fills in each plan, then open the plan\.<\/p>/);
  assert.match(html,/Listed by Example State University and Sample College in 3 researched degree plans\./);
});

test('sources fold away per plan; nothing is deleted',()=>{
  assert.match(html,/<details class="transfer-source"><summary>Source<\/summary><span><a href="https:\/\/example\.edu\/guide" target="_blank" rel="noopener noreferrer">Example transfer guide<\/a><\/span><\/details>/);
  assert.match(html,/<summary>Sources \(2\)<\/summary><span><a href="https:\/\/sample\.edu\/a"[^>]*>Sample guide A<\/a><br><a href="https:\/\/sample\.edu\/b"/);
  assert.match(html,/<td data-label="Evidence"><span>School transfer guidance<\/span><\/td>/);
});

test('school-confirmation status stays visible and nothing reads as accepted or awarded',()=>{
  assert.match(html,/<span class="transfer-status transfer-status-confirm">Needs school confirmation<\/span>/);
  assert.match(html,/<span class="transfer-status transfer-status-confirm">Not published yet<\/span>/);
  assert.match(html,/published guidance lists this course for that requirement/);
  assert.doesNotMatch(html,/\baccept(s|ed)?\b/i);
  assert.match(html,/Published school guidance, not credit awarded to you\./);
});

test('directory copy leads with the action and keeps real counts',()=>{
  const index=renderTransferIndex([course]);
  assert.match(index,/<p class="page-lede">Search a course to see which degree plans list it and the requirement it fills\.<\/p><p class="transfer-schools">Courses from Sophia\.<\/p>/);
  assert.match(index,/<li><strong>1<\/strong> courses<\/li><li><strong>2<\/strong> schools<\/li><li><strong>1<\/strong> providers<\/li>/);
});

test('Rise styles are scoped to the transfer pages and keep the cobalt primary',async()=>{
  const css=await readFile(new URL('../dist/public-design.css',import.meta.url),'utf8'),riseStart=css.indexOf('/* ===== Rise stage 5: transfer guide pages ===== */'),contrastStart=css.indexOf('/* Light editorial page-intro:'),rise=css.slice(riseStart,contrastStart>riseStart?contrastStart:undefined);
  assert.ok(rise.length>200);
  for(const rule of rise.replace(/\/\*[\s\S]*?\*\//g,'').match(/^[^@\s}][^{]*\{/gm))assert.match(rule,/data-growth-context="transfer"/,rule);
  assert.match(rise,/\.transfer-my-course \.site-button, body\[data-growth-context="transfer"\] \.final-cta \.site-button \{[^}]*background:var\(--tok-acc-btn,#1D4ED8\); color:#fff; font-weight:600;/);
  assert.match(rise,/\.transfer-status-confirm \{ border:1px solid #e8cf9f; background:#fffaf0; color:#7a4a12; \}/);
});
