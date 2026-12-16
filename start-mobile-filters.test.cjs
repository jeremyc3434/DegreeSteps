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
  assert.match(css,/\.start-filters-drawer\{grid-area:filters/);
  assert.match(css,/\.start-personal-tools\{grid-area:personal/);
  assert.match(css,/"search search sort" "filters active active" "filters personal personal"\s+"filters count count" "filters results results"/);
});
test('the search box sits outside the Filters drawer so it is always visible, and sort stays available without opening it',()=>{
  const drawerStart=html.indexOf('<details class="start-filters-drawer"'),drawerEnd=html.indexOf('</details>\n    <div class="start-sort-row"');
  assert(drawerStart>0&&drawerEnd>drawerStart,'drawer and sort row found');
  const search=html.indexOf('id="start-q"'),sort=html.indexOf('id="start-sort"'),confirm=html.indexOf('id="start-confirm"');
  assert(search>0&&search<drawerStart,'search is above and outside the drawer');
  assert(sort>drawerEnd,'sort is outside the drawer');assert(confirm>drawerStart&&confirm<drawerEnd,'the confirmation toggle is a filter');
  for(const id of ['start-subjects','start-levels','start-formats','start-pace','start-billing'])assert(html.indexOf('id="'+id+'"')>drawerStart&&html.indexOf('id="'+id+'"')<drawerEnd,id+' stays inside Filters');
  assert(html.indexOf('id="start-search-block"')<html.indexOf('id="start-results"'));
});
