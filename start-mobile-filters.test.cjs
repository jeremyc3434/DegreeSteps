const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const html=fs.readFileSync('dist/start.html','utf8');
const css=fs.readFileSync('dist/start.css','utf8');
test('degree results keep a collapsed Filters control on the phone and a visible sidebar on desktop',()=>{
  assert.match(html,/<details class="start-filters-drawer" id="start-filters-drawer" open>/);
  assert.match(html,/<summary><span class="start-filters-summary-title">Filters<\/span><\/summary>/);
  assert.match(html,/id="start-filters"/);
  assert.match(html,/id="start-active-filters"/);
  assert.match(html,/id="start-results"/);
  assert(html.indexOf('start-filters-drawer')<html.indexOf('id="start-results"'));
  assert.match(html,/matchMedia\('\(max-width:1049px\)'\)\.matches\)d\.removeAttribute\('open'\)/);
  assert.match(css,/@media \(max-width:1049px\)/);
  assert.match(css,/\.start-filters-drawer>summary\{display:list-item\}/);
  assert.match(css,/\.start-results\{order:7\}/);
  assert.match(css,/\.start-filter-cluster\{grid-area:filters/);
});
