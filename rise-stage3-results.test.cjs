/* Rise stage 3: results page (start.html). Pins the two phone bug fixes and the audit rules on the rated cards. */
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const css=fs.readFileSync('dist/start.css','utf8');
const js=fs.readFileSync('dist/start.js','utf8');
const html=fs.readFileSync('dist/start.html','utf8');
const phone=css.slice(css.indexOf('/* ===== Rise stage 3: results page ===== */'));

test('phone chip groups scroll only their chip row, so the legend never slides over the next group',()=>{
  assert.match(js,/el\.innerHTML=legend\+'<div class="start-chip-row">'/,);
  assert.match(phone,/@media \(max-width:640px\)\{\s*\.start-chips\{display:flex;flex-direction:column;flex-wrap:nowrap;align-items:stretch;gap:6px;overflow:visible/);
  assert.match(phone,/\.start-chips legend\{float:none;width:auto;margin:0\}/);
  assert.match(phone,/\.start-chip-row\{display:flex;flex-wrap:nowrap;gap:8px;min-width:0;max-width:100%;overflow-x:auto/);
});

test('phone header is compact and the page leaves room for the bottom nav',()=>{
  assert.match(phone,/#start-step-degree \.start-progress\{position:absolute;width:1px;height:1px/);
  assert.match(phone,/\.start-paths\{grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/);
  assert.match(phone,/\.start-path small\{position:absolute;width:1px;height:1px/);
  assert.match(phone,/\.start-app\{padding-bottom:calc\(32px \+ var\(--dp-bottom-nav-height,0px\)\)\}/);
  // The three ways to start stay in the page (screen readers and the journey tests still find them).
  for(const id of ['start-path-find','start-path-courses','start-quiz-link'])assert.match(html,new RegExp('id="'+id+'"'));
});

test('rated cards keep the confirmation status, the estimate labels and a folded note on head start',()=>{
  assert.match(js,/\(needsConfirmation\(p\)\?'<span class="start-badge">Needs school confirmation<\/span>':''\)/);
  assert.match(js,/Head start<sup>/);
  assert.match(html,/<details class="start-notes-fold" id="start-head-start-note">/);
  assert.match(html,/Head start is a DegreeSteps measure, not a school rating/);
  assert.doesNotMatch(js+html,/Accepted/);
  // Sources are folded into Details, not dropped.
  assert.match(js,/<details class="start-card-more"><summary>Details<\/summary>/);
  assert.match(js,/\['billing','Tuition source'\],\['learning','Study format source'\]/);
  // Per-card action is a link, so the screen keeps one primary button style for requests only.
  assert.match(js,/class="start-card-cta" data-build-plan=/);
});

test('head start only uses the plan’s own start figures',()=>{
  assert.match(js,/Math\.round\(s\.outside\/s\.total\*100\)/);
  assert.match(js,/if\(personalEnabled\|\|!index\.plans\[p\.id\]\|\|!s\|\|!\(s\.total>0\)\|\|!\(s\.outside>=0\)\|\|s\.outside>s\.total\)return '';/);
});
