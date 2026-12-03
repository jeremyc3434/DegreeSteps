/* Build my plan search: school short names match as whole words, and an empty search offers to request the degree. */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const Journey=require('./dist/journey-engine.js'),Sheet=require('./dist/sheet-state.js'),Guide=require('./dist/guide-engine.js'),Catalog=require('./dist/program-catalog.js');
const library=require('./dist/data/plan-library-index.json');
const registry=require('./dist/data/curriculum-registry.json');
const catalog=Catalog.attachRegistry(Catalog.merge(require('./dist/data/pathways.json'),require('./dist/data/program-catalog.json')),registry);
const plain=value=>JSON.parse(JSON.stringify(value));
function environment(search=''){
 const elements=new Map(),events={};
 const element=id=>{if(!elements.has(id))elements.set(id,{id,innerHTML:'',textContent:'',hidden:false,value:'',checked:false,addEventListener(){},setAttribute(){},removeAttribute(){},closest(){return null;},querySelectorAll(){return[];},querySelector(){return {outerHTML:'<legend>Filter</legend>'};},focus(){}});return elements.get(id);};
 const location={search,pathname:'/portal.html',assigned:'',assign(value){this.assigned=value;}};
 const document={getElementById:element,addEventListener(name,callback){events[name]=callback;},querySelector(){return null;},body:{},activeElement:null};
 const window={document,location,DegreeJourney:Journey,DegreeSheet:Sheet,DegreeGuide:Guide,DegreeProgramOpportunities:require('./dist/program-opportunities.js'),addEventListener(){},scrollTo(){}};
 const context={window,document,location,URLSearchParams,URL,console,Intl,Map,Set,WeakMap,CSS:{escape:value=>value},history:{replaceState(_a,_b,value){location.assigned=value;}},localStorage:{getItem(){return null;},setItem(){}},DegreeProgramCatalog:Catalog,DegreeGuide:Guide,fetch:async()=>{throw Error('No network in this test');}};
 return {context,elements,events,location};
}
function start(search=''){
 const env=environment(search),source=fs.readFileSync('dist/start.js','utf8');
 const exposed='globalThis.frontDoor={setIndex:value=>index=value,setRows:value=>rows=value,filters,answers,sorted,card,openCredits,finishQuiz,planUrl,creditsUrl,syncUrl,renderDegree,renderQuiz,quizItem,goTo:value=>quizAt=value};';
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
