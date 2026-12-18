/* Build my plan search: school short names match as whole words, and an empty search offers to request the degree. */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const Journey=require('./dist/journey-engine.js'),Sheet=require('./dist/sheet-state.js'),Guide=require('./dist/guide-engine.js'),Catalog=require('./dist/program-catalog.js');
const library=require('./dist/data/plan-library-index.json');
const registry=require('./dist/data/curriculum-registry.json');
const catalog=Catalog.attachRegistry(Catalog.merge(require('./dist/data/pathways.json'),require('./dist/data/program-catalog.json')),registry);
const plain=value=>JSON.parse(JSON.stringify(value));
function environment(search=''){
 const elements=new Map(),events={};
 const element=id=>{if(!elements.has(id))elements.set(id,{id,innerHTML:'',textContent:'',hidden:false,value:'',checked:false,addEventListener(){},setAttribute(){},removeAttribute(){},closest(){return null;},querySelectorAll(){return[];},querySelector(){return {outerHTML:'<legend>Filter</legend>',focus(){}};},focus(){}});return elements.get(id);};
 const location={search,pathname:'/portal.html',assigned:'',assign(value){this.assigned=value;}};
 const document={getElementById:element,addEventListener(name,callback){events[name]=callback;},querySelector(){return null;},body:{},activeElement:null};
 const window={document,location,DegreeJourney:Journey,DegreeSheet:Sheet,DegreeGuide:Guide,DegreeProgramOpportunities:require('./dist/program-opportunities.js'),addEventListener(){},scrollTo(){}};
 const context={window,document,location,URLSearchParams,URL,console,Intl,Map,Set,WeakMap,CSS:{escape:value=>value},history:{replaceState(state,_b,value){this.state=state;location.assigned=value;}},localStorage:{getItem(){return null;},setItem(){}},DegreeProgramCatalog:Catalog,DegreeGuide:Guide,fetch:async()=>{throw Error('No network in this test');}};
 return {context,elements,events,location};
}
function start(search=''){
 const env=environment(search),source=fs.readFileSync('dist/start.js','utf8');
 const exposed='globalThis.frontDoor={setReviewed:ids=>reviewedIds=new Set(ids),setOpen:ids=>openIds=new Set(ids),setIndex:value=>index=value,setRows:value=>rows=value,filters,answers,sorted,card,openCredits,finishQuiz,planUrl,creditsUrl,syncUrl,renderDegree,renderQuiz,quizItem,goTo:value=>quizAt=value};';
 vm.runInNewContext(source.replace('(async()=>{try{',exposed+'\n(async()=>{try{'),env.context);
 env.api=env.context.frontDoor;env.api.setIndex(library);return env;
}

test('search matches the short names students type for a school',()=>{
 const env=start();const rows=[{id:'w1',title:'Business Management – B.S.',school:'Western Governors University',level:'bachelor',modalities:['online']},{id:'s1',title:'Psychology',school:'Southern New Hampshire University',level:'bachelor',modalities:['online']},{id:'a1',title:'Marketing',school:'Example State College',level:'bachelor',modalities:['online']}];
 env.api.setRows(rows);
 const shown=q=>{env.api.filters.q=q;env.api.renderDegree();return ['w1','s1','a1'].filter(id=>env.elements.get('start-results').innerHTML.includes(id));};
 assert.deepEqual(shown('wgu'),['w1']);assert.deepEqual(shown('WGU business'),['w1']);assert.deepEqual(shown('snhu'),['s1']);
 assert.deepEqual(shown('asu'),[],'a short name matches only its own school');
});
test('a search with no matches names the query and offers to request the degree',()=>{
 const env=start();env.api.setRows([{id:'w1',title:'Business',school:'Western Governors University',level:'bachelor',modalities:['online']}]);
 env.api.filters.q='zzqq';env.api.renderDegree();
 assert.equal(env.elements.get('start-count').textContent,'No matches for “zzqq”. Try a school name or subject, or request this degree.');
 assert.match(env.elements.get('start-results').innerHTML,/href="\/request-plan.html">Request this degree</);
 env.api.filters.q='';env.api.filters.level='master';env.api.renderDegree();assert.equal(env.elements.get('start-count').textContent,'No degrees match. Try fewer filters.');
});

test('the default list ranks buildable degrees by transfer share and keeps request-only degrees reachable',()=>{
 const env=start(),rows=['request','small','large'].map(id=>({id,title:id,school:'Example College',level:'bachelor',modalities:['online']}));
 env.api.setIndex({plans:{request:{start:{outside:90,total:120}},small:{start:{outside:45,total:120}},large:{start:{outside:60,total:120}}},subjects:{}});
 env.api.setOpen(['small','large']);
 assert.deepEqual(plain(env.api.sorted(rows)).map(p=>p.id),['large','small','request']);
 env.api.filters.sort='az';
 assert.deepEqual(plain(env.api.sorted(rows)).map(p=>p.id),['large','request','small']);
});
test('a conflicting filter has a removable chip and recovery keeps the school and sort order',()=>{
 const env=start();
 env.api.setRows([{id:'w1',title:'Business',school:'Western Governors University',level:'bachelor',modalities:['online']},
   {id:'s1',title:'Psychology',school:'Southern New Hampshire University',level:'bachelor',modalities:['online']}]);
 Object.assign(env.api.filters,{q:'WGU',format:'campus',confirm:false,sort:'cost'});env.api.renderDegree();
 const html=id=>env.elements.get(id).innerHTML;
 assert.match(html('start-active-filters'),/data-clear-filter="confirm"/);
 assert.match(html('start-results'),/id="start-keep-search"/);
 assert.match(env.elements.get('start-count').textContent,/hide 1 match for “WGU”/);
 env.events.click({target:{id:'start-keep-search'}});
 assert.match(html('start-results'),/Western Governors/);assert.doesNotMatch(html('start-results'),/Southern New Hampshire/);
 assert.equal(env.api.filters.confirm,true);assert.equal(env.location.assigned,'start.html?q=WGU&sort=cost');
});


test('compare only two reviewed options across searches, without sending search terms or saving a plan',()=>{
 const env=start(),get=id=>env.elements.get(id);
 const ids=['a','b','c','confirm','hold'],rows=ids.map(id=>({id,title:id+' Business',school:'College '+id,level:'bachelor',modalities:['online']}));
 env.api.setRows(rows);env.api.setOpen(ids.slice(0,4));env.api.setReviewed(ids.slice(0,3));
 env.api.setIndex({plans:{confirm:{tier:'confirmation'}},subjects:{}});
 env.api.filters.q='Business';env.api.renderDegree();
 const toggle=(id,remove=false)=>env.events.click({target:{closest:()=>({dataset:remove?{compareRemove:id}:{comparePlan:id}})}});
 const selection=()=>plain(env.context.history.state.compare);
 const result=get('start-results');
 assert.doesNotMatch(result.innerHTML,/data-compare-plan="(confirm|hold)"/);
 assert.match(result.innerHTML,/data-compare-plan="a"/);
 toggle('a');assert.equal(get('start-compare-link').hidden,true);
 env.api.filters.q='College b';env.api.renderDegree();
 toggle('b');assert.deepEqual(selection(),['a','b']);
 assert.equal(get('start-compare-link').href,'compare-plans.html?from=courses&degree=a&degree=b');
 toggle('c');assert.deepEqual(selection(),['a','b']);
 toggle('a',true);assert.deepEqual(selection(),['b']);
 toggle('confirm');toggle('hold');toggle('unknown');assert.deepEqual(selection(),['b']);
 toggle('b');assert.deepEqual(selection(),[]);assert.equal(get('start-compare').hidden,true);
 assert.equal(get('start-help-compare').href,'compare-plans.html?from=courses');
});

test('measure a successful degree search once without search terms, quiz visits or hidden results',()=>{
 const calls=[],setup=search=>{
   const env=start(search);env.context.window.DegreeGrowth={milestone:(...args)=>calls.push(args)};
   env.api.setRows([{id:'a',title:'Business',school:'College',level:'bachelor',modalities:['online']}]);
   return env;
 };
 const env=setup('');env.api.renderDegree();
 env.api.filters.q='absent';env.api.renderDegree();
 const quiz=setup('?from=quiz');quiz.api.filters.level='bachelor';quiz.api.renderDegree();
 env.api.filters.q='business';env.elements.get('start-step-degree').hidden=true;env.api.renderDegree();
 assert.deepEqual(calls,[]);
 env.elements.get('start-step-degree').hidden=false;env.api.renderDegree();env.api.renderDegree();
 assert.deepEqual(calls,[['search']]);
});

test('the credits step defers unanswered choices and names the action before submission',()=>{
 const env=start(),p={id:'a',title:'Business',school:'College',modalities:['online']};
 env.api.setIndex({plans:{a:{start:{outside:30,total:120}}},subjects:{}});
 env.context.FormData=class{constructor(form){this.get=()=>form.value;}};
 env.api.openCredits(p);
 const form=env.elements.get('start-credits-form');
 const submit=value=>{
   form.value=value;form.onchange({target:form});form.onsubmit({preventDefault(){},target:form});
   return [env.elements.get('start-credits-next').textContent,env.location.assigned];
 };
 assert.deepEqual(submit(null),['See my plan','portal.html?usePlan=a&then=later']);
 assert.deepEqual(submit('none'),['See my plan','portal.html?usePlan=a&then=none']);
 assert.deepEqual(submit('some'),['Enter my courses','portal.html?usePlan=a&then=some']);
 assert.deepEqual(submit('upload'),['Upload my courses','portal.html?usePlan=a&then=upload']);
});

test('a school list filters by the exact school name and keeps the count on each option',()=>{
 const env=start();
 const rows=[{id:'w1',title:'Business',school:'Western Governors University',level:'bachelor',modalities:['online']},{id:'s1',title:'Psychology',school:'Southern New Hampshire University',level:'bachelor',modalities:['online']},{id:'s2',title:'Business',school:'Southern New Hampshire University',level:'bachelor',modalities:['online']}];
 env.api.setRows(rows);env.api.renderDegree();
 const options=env.elements.get('start-school').innerHTML;
 assert.match(options,/All schools/);
 assert.match(options,/Southern New Hampshire University \(2\)/);
 assert.match(options,/Western Governors University \(1\)/);
 env.api.filters.school='Western Governors University';env.api.renderDegree();
 assert.match(env.elements.get('start-results').innerHTML,/data-plan="w1"/);
 assert.doesNotMatch(env.elements.get('start-results').innerHTML,/data-plan="s1"/);
 env.api.syncUrl();assert.match(env.location.assigned,/school=Western\+Governors\+University|school=Western%20Governors%20University/);
 env.api.filters.level='master';env.api.renderDegree();
 assert.match(env.elements.get('start-school').innerHTML,/Western Governors University \(0\)/);
});
