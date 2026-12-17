'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const School=require('./dist/school.js'),insights=require('./dist/data/school-insights.json');
const source=fs.readFileSync('dist/school.js','utf8');
const official={id:'national',url:'https://nces.ed.gov/ipeds/',title:'IPEDS public institutional data',kind:'official',checkedOn:'2026-11-30',academicYear:'2024–25'};
function college(id='ipeds-123456',name='Example State University'){
 return{id,name,aliases:['Example State'],state:'VA',city:'Example City',levels:['bachelor'],modalities:['campus','online'],website:'https://example.edu/',sourceIds:['national'],sources:[{id:'campus',url:'https://example.edu/campus',title:'Official campus and athletics',kind:'official',checkedOn:'2026-11-30'},{id:'military',url:'https://example.edu/veterans',title:'Official veteran support',kind:'official',checkedOn:'2026-11-30'}],tuition:{amount:12000,year:'2024–25',unit:'year',cohort:'Published in-state undergraduate tuition and required fees',sourceIds:['national'],conditions:'Full-time undergraduate reference; individual programs may differ.'},campus:{status:'documented',label:'Residential campus',sourceIds:['campus']},athletics:{status:'documented',label:'Varsity athletics',sourceIds:['campus']},military:{badges:[{id:'veteran-services',status:'documented',label:'Veteran support office',sourceIds:['military']}]},actions:{readyTemplates:99,startingPlans:0}};
}
function fixture(search,{schools=[college()],failNational=false,routes=[]}={}){
 const nodes=new Map(),fetches=[],writes=[];
 const node=id=>{if(!nodes.has(id))nodes.set(id,{id,innerHTML:'',textContent:'',value:'',hidden:false,classList:{toggle(){}},dataset:{},focus(){}});return nodes.get(id);};
 const rankings={sources:[official],schools};
 const root={location:{search},document:{getElementById:node},DegreeProgramCatalog:{load:async()=>({pathways:routes}),publishedPlans:catalog=>catalog.pathways.filter(item=>item.ready),planChoiceCount:()=>0},DegreeReadyTemplates:{canonicalSchoolId:name=>name.toLowerCase().replace(/[^a-z0-9]+/g,'-'),launchURL:route=>'portal.html?program='+route.id},DegreeSchoolInsights:{rank:()=>({groups:[]})},localStorage:{setItem(...args){writes.push(args);}},fetch:async url=>{fetches.push(url);if(url==='data/school-insights.json')return{ok:true,json:async()=>structuredClone(insights)};if(url==='data/pathways.json')return{ok:true,json:async()=>({})};if(url==='data/college-rankings.json'){if(failNational)throw Error('Optional directory is unavailable');return{ok:true,json:async()=>structuredClone(rankings)};}if(url==='/api/colleges/status')return{ok:true,json:async()=>({organizations:[],interests:[]})};throw Error('Unexpected request '+url);}};
 vm.runInNewContext(source,{window:root,URL,URLSearchParams,Intl,Date,console},{filename:'school.js'});
 const ready=async()=>{for(let i=0;i<8;i++)await new Promise(resolve=>setImmediate(resolve));assert.equal(node('school-status').textContent,'');};
 return{node,fetches,writes,ready,html:()=>node('school-content').innerHTML};
}

test('national school profiles resolve exact identities and shared sources without inventing reviews or accreditation',()=>{
 const item=college(),data={sources:[official],schools:[item]},before=JSON.stringify(data);
 for(const wanted of [item.id,item.name,item.aliases[0]]){const profile=School.profileFor(insights,wanted,data);assert.equal(profile.id,item.id);assert.equal(profile.name,item.name);assert.equal(profile.market.sources.length,3);assert.equal(profile.reviews.count,0);assert.equal(profile.recognition.status,'not-reviewed');}
 assert.equal(JSON.stringify(data),before);
 const html=School.collegeEvidenceHTML(School.matchCollege(data,item.id));
 for(const text of ['Example City, VA','On campus · Online','$12,000','2024–25','Published in-state undergraduate tuition','Residential campus','Varsity athletics','Veteran support office','not the cost to finish your degree','college-source-0','https://nces.ed.gov/ipeds/'])assert(html.includes(text),text);
 assert(!html.includes('Community perspective'));
});

test('known summaries retain their complete evidence and institutional distinctions',()=>{
 const global=college('umass-global','University of Massachusetts Global'),amherst=college('ipeds-166629','University of Massachusetts-Amherst'),apu=college('american-public-university','American Public University'),apus=college('ipeds-449339','American Public University System');
 const data={sources:[official],schools:[global,amherst,apu,apus]};
 for(const item of insights.schools){const profile=School.profileFor(insights,item.id,data);assert.equal(profile.id,item.id);assert.deepEqual(profile.pros,item.pros);assert.deepEqual(profile.tradeoffs,item.tradeoffs);assert.deepEqual(profile.sources,item.sources);}
 assert.equal(School.profileFor(insights,'ipeds-166629',data).name,amherst.name);
 assert.equal(School.profileFor(insights,'american-public-university',data).name,apu.name);
 assert.equal(School.profileFor(insights,'ipeds-449339',data).name,apus.name);
});

test('undocumented and unsafe evidence cannot become claimed campus, athletics, military or tuition facts',()=>{
 const item=college();item.sources=[];item.sourceIds=[];item.campus.label='UNSUPPORTED_CAMPUS';item.athletics.label='UNSUPPORTED_ATHLETICS';item.military.badges[0].label='UNSUPPORTED_MILITARY';
 const html=School.collegeEvidenceHTML(item);
 assert(!html.includes('UNSUPPORTED_'));assert(!html.includes('$12,000'));assert(html.includes('A comparable published tuition figure is not recorded'));
 assert.equal(School.officialCollegeLink({website:'javascript:alert(1)'}),'');assert.equal(School.officialCollegeLink({website:'https://user:password@example.edu/'}),'');
 assert(School.officialCollegeLink({website:'https://example.edu/'}).includes('Visit college website'));
 assert(School.officialCollegeLink({website:'https://example.edu/',programsUrl:'https://example.edu/programs'}).includes('Explore official programs'));
});

test('a broad school without a complete plan has exact college, audit and research handoffs',async()=>{
 const item=college(),f=fixture('?school='+item.id);await f.ready();
 assert(f.html().includes('<h1>'+item.name+'</h1>'));assert(f.html().includes('0 ready to customize'));
 assert(f.html().includes('degree-audit.html?school='+encodeURIComponent(item.name)));assert(f.html().includes('request-plan.html?school='+encodeURIComponent(item.name)));
 assert(f.html().includes('https://example.edu/'));assert(f.html().includes('href="/rankings/"'));assert(!f.html().includes('99 ready to customize'));
 assert.equal(f.writes.length,0);
});

test('known school pages do not fetch the optional national file and retain the publication guard',async()=>{
 const routes=[{id:'ready',school:'Liberty University',title:'Available degree',ready:true},{id:'draft',school:'Liberty University',title:'Unpublished degree',ready:false}],f=fixture('?school=liberty',{failNational:true,routes});await f.ready();
 assert(!f.fetches.includes('data/college-rankings.json'));assert(f.html().includes('Why it may fit'));assert(f.html().includes('Available degree'));assert(!f.html().includes('Unpublished degree'));assert(f.html().includes('1 ready to customize'));assert.equal(f.writes.length,0);
});

test('optional national failure and unknown IDs retain a useful school next step',async()=>{
 const f=fixture('?school=ipeds-987654',{failNational:true});await f.ready();
 assert(f.html().includes('We have not matched this college to a sourced profile yet'));assert(f.html().includes('degree-audit.html?school=ipeds-987654'));assert(f.html().includes('request-plan.html?school=ipeds-987654'));assert(!f.html().includes('school-retry'));
});

test('APUS keeps its institutional identity and exposes only source-bound published APU brand plans',async()=>{
 const parent=college('apus','American Public University System');parent.actions.programBrand='American Public University';
 const routes=Array.from({length:3},(_,i)=>({id:'apus-published-'+i,school:'American Public University',title:'APU degree '+i,url:'https://catalog.apus.edu/apu/academic-programs/degree-'+i+'/',ready:true}));
 routes.push({id:'apus-military',school:'American Military University',title:'MILITARY_OTHER_BRAND',url:'https://catalog.apus.edu/amu/academic-programs/degree/',ready:true},{id:'apus-wrong-source',school:'American Public University',title:'UNBOUND_BRAND',url:'https://other.edu/apu/',ready:true},{id:'unrelated-prefix',school:'American Public University',title:'WRONG_ROUTE_PREFIX',url:'https://catalog.apus.edu/apu/academic-programs/degree/',ready:true},{id:'apus-unpublished',school:'American Public University',title:'UNPUBLISHED_APU',url:'https://catalog.apus.edu/apu/academic-programs/degree/',ready:false});
 const data={sources:[official],schools:[parent]},profile=School.profileFor(insights,'apus',data);assert.equal(profile.name,parent.name);assert.equal(School.matchCollege(data,'American Public University'),null);assert.equal(School.brandPlansFor(profile,routes.filter(route=>route.ready)).length,3);assert.equal(School.brandPlansFor({...profile,market:{...profile.market,actions:{}}},routes).length,0);
 const f=fixture('?school=apus',{schools:[parent],routes});await f.ready();assert(f.html().includes('<h1>American Public University System</h1>'));assert(f.html().includes('American Public University degree plans'));assert(f.html().includes('3 APU plans ready to customize'));
 for(const title of ['MILITARY_OTHER_BRAND','UNBOUND_BRAND','WRONG_ROUTE_PREFIX','UNPUBLISHED_APU'])assert(!f.html().includes(title),title);
 assert(f.html().includes('Each degree plan keeps its own')||f.html().includes('each degree plan keeps its own'));assert.equal(f.writes.length,0);
});

test('explicit starting-plan links keep their confirmation labels and reject external or executable actions',async()=>{
 const item=college();item.actions.startingPlanLinks=[{label:'Business — needs school confirmation',href:'portal.html?usePlan=confirmed-route'},{label:'Requirements outline',href:'plan.html?starterSeed=starter-1&revision=1'},{label:'UNSAFE_EXTERNAL',href:'https://other.edu/portal.html'},{label:'UNSAFE_SCRIPT',href:'javascript:alert(1)'}];
 const f=fixture('?school='+item.id,{schools:[item]});await f.ready();assert(f.html().includes('2 available starting points'));assert(f.html().includes('Business — needs school confirmation'));assert(f.html().includes('/portal.html?usePlan=confirmed-route'));assert(f.html().includes('/plan.html?starterSeed=starter-1&amp;revision=1'));assert(!f.html().includes('UNSAFE_'));assert(f.html().includes('0 ready to customize'));
});

test('the ranking college directory includes schools without ready plans and paginates search results',async()=>{
 const schools=Array.from({length:60},(_,i)=>college('ipeds-'+(200000+i),'National College '+String(i).padStart(2,'0'))),f=fixture('',{schools});await f.ready();assert(f.html().includes('Colleges in our rankings'));assert(f.html().includes('relevant transfer and flexible-study options'));
 assert.equal((f.node('school-browse-results').innerHTML.match(/class="school-card school-browse-card"/g)||[]).length,24);
 assert(!f.node('school-browse-more').hidden);f.node('school-browse-more').onclick();assert.equal((f.node('school-browse-results').innerHTML.match(/class="school-card school-browse-card"/g)||[]).length,48);
 f.node('school-browse-search').value='National College 59';f.node('school-browse-search').oninput();assert(f.node('school-browse-results').innerHTML.includes('National College 59'));assert(f.node('school-browse-more').hidden);assert(f.node('school-browse-count').textContent.includes('1 of 1'));assert.equal(f.writes.length,0);
});

test('every curated ranking school ID opens its own exact profile with sourced facts',()=>{
 const data=JSON.parse(fs.readFileSync('dist/data/college-rankings.json','utf8'));assert(data.schools.length>0);assert.equal(data.schools.length,data.summary.schools);assert.equal(new Set(data.schools.map(item=>item.id)).size,data.schools.length);
 let prices=0,reportedCampuses=0,resolvedBadges=0;
 for(const item of data.schools){
  const profile=School.profileFor(insights,item.id,data),market=profile.market;assert.equal(market?.id,item.id,item.id);assert.equal(market?.name,item.name,item.id);assert.notEqual(profile.unmatched,true,item.id);
  const html=School.collegeEvidenceHTML(market);assert(!html.includes('undefined'),item.id+' renders an undefined value');
  if(item.tuition){prices++;for(const id of item.tuition.sourceIds)assert(market.sources.some(source=>source.id===id&&School.safe(source.url)),item.id+' missing tuition source '+id);assert(html.includes(item.tuition.academicYear||String(item.tuition.year)),item.id+' missing tuition period');assert(html.includes('Undergraduate annual tuition benchmark'),item.id+' missing undergraduate scope');assert(html.includes('Graduate tuition, online program rates, residency prices and current-year charges may differ.'),item.id+' missing benchmark limitation');}
  if(item.campus.status==='reported'){reportedCampuses++;assert(html.includes(item.campus.label),item.id+' missing reported campus signal');assert(html.includes('Confirm the exact teaching location, delivery format, housing and campus access'),item.id+' missing reported campus scope');}
  for(const badge of market.military.badges){assert.equal(typeof badge.label,'string',item.id+' missing compressed badge label');assert(badge.sourceIds.length,item.id+' missing compressed badge source');if(['documented','reported'].includes(badge.status)){resolvedBadges++;assert(html.includes(badge.label.replace(/&/g,'&amp;')),item.id+' missing positive military signal');}}
  if(item.athletics.status==='documented-no')assert(html.includes(item.athletics.label),item.id+' missing explicit no-athletics response');
 }
 assert.equal(prices,data.summary.tuitionKnown);assert.equal(reportedCampuses,data.summary.reportedCampus);assert.equal(resolvedBadges,data.schools.reduce((sum,item)=>sum+item.military.badges.filter(badge=>['documented','reported'].includes(badge.status)).length,0));
});
test('rankings shortlist preserves the school, level and format only with a matching reviewed degree',()=>{
 const rankings=require('./dist/rankings-engine.js'),ui=require('./dist/rankings.js'),data=require('./dist/data/college-rankings.json');
 const scope={level:'bachelor',modality:'campus'};
 const choices=['liberty','umpi'].map(id=>rankings.profile(data,id,scope));
 const html=ui.comparisonTable(choices,'general');
 assert(html.includes('/start.html?school=Liberty%20University&amp;confirm=0&amp;level=bachelor&amp;format=campus'));
 assert.equal(html.split('Find matching degrees').length-1,1);
 assert(html.includes(ui.schoolURL(choices[1])+'">Explore degree plans'));
});
