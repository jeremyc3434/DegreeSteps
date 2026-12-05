/* Rise stage 4: plan page (plan.html). Pins the head-start measure, the school-confirmation status next to the title,
   the progress filter names, and the Rise styles. The measure uses the plan's own counts and real units only. */
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const js=fs.readFileSync('dist/sheet.js','utf8');
const css=fs.readFileSync('dist/plan-design.css','utf8');
const rise=css.slice(css.indexOf('/* ===== Rise stage 4: plan page ===== */'));
const esc=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const source=(start,end)=>{const from=js.indexOf(start),to=js.indexOf(end,from);assert(from>0&&to>from,start);return js.slice(from,to);};
const number=value=>new Intl.NumberFormat('en-US',{maximumFractionDigits:1}).format(value);
const headStart=new Function('esc','program','pathway',source('function headStartHTML','  // School-confirmation status')+'return headStartHTML;');
const status=new Function('planIndex','pathway',source('function planStatusHTML','  function planStatusSlotHTML')+'return planStatusHTML;');

test('head start is the share of the degree planned through lower-cost courses, one mark per credit',()=>{
  const html=headStart(esc,{school:'Example University'},{school:'Example University'})({done:6,less:84,pick:6,school:24},120,'credits',number);
  assert.match(html,/<strong>70<\/strong><span>%<\/span>/);
  assert.match(html,/<strong>84 of 120<\/strong> credits planned through lower-cost courses/);
  assert.equal((html.match(/<i class="o"><\/i>/g)||[]).length,84);
  assert.equal((html.match(/<i class="d"><\/i>/g)||[]).length,6);
  assert.equal((html.match(/<i class="p"><\/i>/g)||[]).length,6);
  assert.equal((html.match(/<i( class="[a-z]")?><\/i>/g)||[]).length,120);
  assert.match(html,/aria-label="Plan: 6 done, 84 for less, 6 your pick, 24 at Example University, of 120 credits"/);
  // The explanation folds away and never claims the school accepted anything.
  assert.match(html,/<details class="plan-head-start-note"><summary>What head start means<\/summary><p>A DegreeSteps measure, not a school rating: .*Example University decides which credits it accepts\.<\/p><\/details>/);
  assert.doesNotMatch(html,/Accepted|accepted credits|guaranteed/i);
});

test('head start keeps the plan unit and is left out when the counts cannot support it',()=>{
  const fn=headStart(esc,{school:'WGU'},{school:'WGU'});
  assert.match(fn({done:0,less:78,pick:0,school:39},117,'competency units',number),/78 of 117<\/strong> competency units planned/);
  assert.equal(fn({done:0,less:0,pick:0,school:0},0,'credits',number),'');
  assert.equal(fn({done:0,less:130,pick:0,school:0},120,'credits',number),'');
  assert.equal(fn({done:0,less:10,pick:0,school:500},510,'credits',number),'');
});

test('school-confirmation status sits by the title for plans the index marks as needing confirmation',()=>{
  const index={plans:{a:{tier:'confirmation'},b:{tier:'reviewed'}}};
  assert.equal(status(index,{id:'a'})(),'<a class="plan-status-chip" href="#sheet-school-check">Needs school confirmation</a>');
  assert.equal(status(index,{id:'b'})(),'');
  assert.equal(status(null,{id:'a'})(),'');
  assert.match(js,/<h1 class="sheet-title">'\+esc\(pathway\.title\)\+'<\/h1>'\+planStatusSlotHTML\(\)/);
  assert.match(js,/if\(planIndex\)renderGlance\(\);\n    renderPlanStatus\(\);/);
});

test('progress filter buttons are named by their visible label',()=>{
  assert.match(js,/'<button type="button" class="progress-color-'\+color\+'" data-progress-filter="'\+value\+'" aria-pressed="'\+\(progressFilter===value\)\+'"><i aria-hidden="true"><\/i><strong'/);
  assert.doesNotMatch(js,/aria-label="Show '\+label\.toLowerCase\(\)\+' courses"/);
});

test('Rise styles: one orange primary with a 600 label, mono labels, phone rows and print left alone',()=>{
  assert.match(rise,/^\/\* ===== Rise stage 4: plan page ===== \*\/[\s\S]*?@media screen \{/);
  assert.match(rise,/\.plan-next-action-buttons \.primary \{[^}]*background:var\(--tok-acc-btn,#C84A00\); color:#fff;/);
  assert.match(rise,/\.plan-next-action-buttons \.button \{ font-weight:600;/);
  assert.match(rise,/\.plan-head-start-label, body\.course-plan-page \.plan-summary-stat > span:first-child \{ font:600 11\.5px\/1\.4 "Geist Mono"/);
  assert.match(rise,/\.plan-status-chip \{[^}]*border:1px solid #e8cf9f;[^}]*background:#fffaf0; color:#7a4a12;/);
  assert.match(rise,/@media screen and \(max-width:880px\) \{[\s\S]*\.course-plan-table \.course-plan-row \{ grid-template-columns:minmax\(0,1fr\) auto;/);
  assert.doesNotMatch(rise,/@media print/);
});
