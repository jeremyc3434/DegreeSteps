/* A source-confirmed conditional outline must never replace the default degree or a student's saved work. */
const test=require('node:test'),assert=require('node:assert/strict');
const Starter=require('./dist/plan-starter.js'),Discovery=require('./dist/plan-starter-discovery.js');
const Workspace=require('./dist/plan-starter-workspace.js'),Audit=require('./dist/audit-curriculum.js'),Sheet=require('./dist/sheet-state.js');
const copy=value=>JSON.parse(JSON.stringify(value));
const itemsPromise=import('./scripts/liberty-aa-starter-scenarios.mjs').then(async module=>(await module.buildLibertyAAStarterScenarios()).map(item=>({...item,revision:1})));
const params=(id,variant,revision=1)=>new URLSearchParams({starterSeed:id,...(variant===undefined?{}:{starterVariant:variant}),revision:String(revision)});
async function withSeeds(items,run){const previous=global.fetch,calls=[];global.fetch=async(url,options)=>{calls.push({url,options});return{ok:true,json:async()=>({items})};};try{return await run(calls);}finally{global.fetch=previous;}}

test('each Liberty degree keeps one default 63-credit finder card with an explicitly conditional 60-credit link',async()=>{
 const items=await itemsPromise;
 for(const source of items){
  const before=JSON.stringify(source),item=Discovery.normalizeItem(source,{seed:true}),html=Discovery.cardHTML(item);
  assert.equal(item.totalCredits,63);assert.equal(item.outlinedCredits,63);assert.equal(item.variants.length,1);
  assert.equal((html.match(/<article /g)||[]).length,1);assert.match(html,/<strong>63<\/strong> of 63 credits outlined/);
  assert.match(html,/All degree credits outlined/);assert.match(html,/Liberty confirmed my UNIV104 waiver: 60-credit outline/);
  assert(html.includes('href="plan.html?starterSeed='+source.id+'&revision=1"'));
  assert(html.includes('href="plan.html?starterSeed='+source.id+'&starterVariant=univ104-waived&revision=1"'));
  assert.doesNotMatch(html,/Reviewed plan|ready-to-use|waiver verified|waiver approved/i);assert.equal(JSON.stringify(source),before);
 }
 const legacy=copy(items[0]);delete legacy.variants;
 const normalized=Discovery.normalizeItem(legacy,{seed:true});assert.equal(Object.hasOwn(normalized,'variants'),false);assert.doesNotMatch(Discovery.cardHTML(normalized),/starterVariant=/);
 const community=Discovery.normalizeItem({id:'community-copy',revision:1,...Starter.summary(items[0].snapshot),variants:items[0].variants});
 assert.equal(Object.hasOwn(community,'variants'),false);assert.doesNotMatch(Discovery.cardHTML(community),/starterVariant=/);
});

test('the normal seed URL is unchanged; only an exact known seed variant loads its normalized conditional snapshot',async()=>{
 const items=await itemsPromise,base=items[0],before=JSON.stringify(items);
 await withSeeds(items,async calls=>{
  const normal=await Workspace.load(params(base.id));assert.equal(normal.item,base);assert.equal(normal.seed,true);assert.equal(normal.item.snapshot.totalCredits,63);
  const selected=await Workspace.load(params(base.id,'univ104-waived'));
  assert.equal(selected.item.id,base.id+'--univ104-waived');assert.equal(selected.item.seedBaseId,base.id);
  assert.equal(selected.item.seedVariantId,'univ104-waived');assert.equal(selected.item.seedVariantLabel,'Liberty confirmed my UNIV104 waiver');
  assert.equal(selected.item.snapshot.totalCredits,60);assert.equal(selected.item.totalCredits,60);
  assert.deepEqual(selected.item.snapshot,Starter.normalize(base.variants[0].snapshot));
  assert(selected.item.snapshot.details.includes('use only after Liberty has confirmed your UNIV 104 waiver'));
  assert(calls.every(call=>call.url==='data/plan-starters.json'&&call.options.credentials==='same-origin'));
 });assert.equal(JSON.stringify(items),before);
});

test('unknown, community, duplicated, mismatched and colliding variants fail before creating private work',async()=>{
 const items=await itemsPromise,base=items[0];
 await withSeeds(items,async calls=>{
  for(const bad of [new URLSearchParams({starter:'public-community',starterVariant:'univ104-waived'}),new URLSearchParams({starterSeed:base.id,starter:'public-community',starterVariant:'univ104-waived'}),new URLSearchParams('starterSeed='+base.id+'&starterVariant=univ104-waived&starterVariant=univ104-waived'),params(base.id,'../waiver')])await assert.rejects(Workspace.load(bad),/known DegreeSteps/);
  assert.equal(calls.length,0,'Community and malformed variant requests never fetch a seed or private API.');
  await assert.rejects(Workspace.load(params(base.id,'other-waiver')),/not found/);
  await assert.rejects(Workspace.load(params(base.id,'univ104-waived',2)),/version was not found/);
 });
 const mutations=[
  value=>value.variants.push(copy(value.variants[0])),
  value=>value.variants[0].snapshot.schoolId='another-school',
  value=>value.variants[0].snapshot.programName='Another degree',
  value=>value.variants[0].snapshot.creditSystem='quarter',
  value=>value.variants[0].snapshot.profile={email:'private@example.edu'},
  value=>value.variants[0].label='Invalid\ncondition',
  value=>value.variants[0].verified=true,
  value=>value.variants[0].id='x'.repeat(120)
 ];
 for(const mutate of mutations){const bad=copy(base);mutate(bad);assert.equal(Discovery.normalizeItem(bad,{seed:true}),null);await withSeeds([bad],()=>assert.rejects(Workspace.load(params(bad.id,'univ104-waived'))));}
 await withSeeds([base,{...copy(base),id:base.id+'--univ104-waived'}],()=>assert.rejects(Workspace.load(params(base.id,'univ104-waived')),/not found/));
 const first={...copy(base),id:'a--b'},second={...copy(base),id:'a'};first.variants[0].id='c';second.variants[0].id='b--c';
 await withSeeds([first,second],async()=>{
  await assert.rejects(Workspace.load(params('a--b','c')),/not found/);
  await assert.rejects(Workspace.load(params('a','b--c')),/not found/);
 });
});

test('default and waived private plans reopen their own edits while preserving old credits, earlier choices and history',async()=>{
 const items=await itemsPromise,base=items[0];
 await withSeeds(items,async()=>{
  const initial=Sheet.initialize(null,null,{pathways:[]});
  initial.learning=[{id:'old-college-record',provider:'Former RA College',code:'ENG 101',title:'English Composition',credits:4.5,creditSystem:'quarter',status:'earned',grade:'B',completedOn:'1999-05-14',notes:'Original transcript record',evaluations:[]}];
  initial.sheet.notes={private:'Advisor notes remain private'};
  const historical=Starter.createEntry({...copy(base.snapshot),programName:'My earlier degree'},{id:'student-audit-prior-plan'});
  let state=Audit.commit(initial,historical,{catalog:{pathways:[]}});state.scenarios[historical.model.id]={optionSelections:{old:'preserved'}};
  const originalLearning=copy(state.learning),originalHistory=copy(state.scenarios[historical.model.id]);
  const defaultItem=(await Workspace.load(params(base.id))).item,waivedItem=(await Workspace.load(params(base.id,'univ104-waived'))).item;
  let selected=Workspace.prepareItem(state,defaultItem,{seed:true,catalog:Audit.attach({pathways:[]},state)});state=selected.state;
  const defaultId=selected.entry.model.id,row=Starter.exportSnapshot(selected.entry).requirements[0];
  state=Workspace.updateRequirement(state,selected.entry,row.id,{...row,title:'My default-plan note'});
  selected=Workspace.prepareItem(state,waivedItem,{seed:true,catalog:Audit.attach({pathways:[]},state)});state=selected.state;
  const waivedId=selected.entry.model.id;assert.notEqual(waivedId,defaultId);assert.equal(selected.reused,false);assert.equal(selected.entry.model.totalCredits,60);
  assert.equal(selected.entry.model.completeExecutablePathway,false);assert.equal(selected.entry.model.auditProvenance.independentlyVerified,false);
  const waivedRow=Starter.exportSnapshot(selected.entry).requirements[0];state=Workspace.updateRequirement(state,selected.entry,waivedRow.id,{...waivedRow,title:'My conditional-plan note'});
  const persisted=Sheet.initialize(JSON.stringify(state),null,Audit.attach({pathways:[]},state));assert.equal(Audit.validatePrivateWork(persisted),true);
  selected=Workspace.prepareItem(persisted,defaultItem,{seed:true,catalog:Audit.attach({pathways:[]},persisted)});
  assert.equal(selected.reused,true);assert.equal(selected.entry.model.id,defaultId);assert.equal(selected.entry.model.totalCredits,63);assert.equal(selected.entry.model.requirements[0].title,'My default-plan note');
  selected=Workspace.prepareItem(selected.state,waivedItem,{seed:true,catalog:Audit.attach({pathways:[]},selected.state)});
  assert.equal(selected.reused,true);assert.equal(selected.entry.model.id,waivedId);assert.equal(selected.entry.model.requirements[0].title,'My conditional-plan note');
  assert.deepEqual(selected.state.learning,originalLearning);assert.deepEqual(selected.state.scenarios[historical.model.id],originalHistory);
  assert.deepEqual(selected.state.customCurricula.find(item=>item.model.id===historical.model.id),historical);assert.equal(selected.state.sheet.notes.private,'Advisor notes remain private');
 });
});

test('a conditional community copy retains its waiver condition and canonical seed lineage without claiming review',async()=>{
 const items=await itemsPromise,base=items[0];
 await withSeeds(items,async()=>{
  const selected=await Workspace.load(params(base.id,'univ104-waived')),prepared=Workspace.prepareItem(Sheet.initialize(null,null,{pathways:[]}),selected.item,{seed:true,catalog:{pathways:[]}}),origin=prepared.state.templateOrigin;
  assert.equal(origin.id,base.id+'--univ104-waived');assert.deepEqual(Workspace.publicationParent(origin),{id:base.id,revision:1});
  assert.deepEqual(Workspace.publicationParent({kind:'community-starter',id:'community-original',revision:2,seed:false}),{id:'community-original',revision:2});
  assert.deepEqual(Workspace.publicationParent({kind:'community-starter',id:base.id,revision:1,seed:true}),{id:base.id,revision:1});
  assert.equal(Workspace.publicationParent({kind:'private-starter'}),null);
  assert.throws(()=>Workspace.publicationParent({...origin,seedBaseId:'../private'}),/source|version is invalid/);
  const publicCopy=Workspace.publicSnapshot(prepared.state,prepared.entry);assert.equal(publicCopy.totalCredits,60);assert(publicCopy.details.includes('Liberty has confirmed your UNIV 104 waiver'));
  assert.equal(publicCopy.choices.length,0);assert.doesNotMatch(JSON.stringify(publicCopy),/independentlyVerified|seedBaseId|old-college-record/);
  const normal=Workspace.prepareItem(prepared.state,base,{seed:true,catalog:Audit.attach({pathways:[]},prepared.state)});
  assert.deepEqual(Object.keys(normal.state.templateOrigin),['kind','id','revision','seed','author','isYou','title','pathwayId'],'Legacy origin shape stays unchanged.');
 });
});

test('the editable conditional worksheet labels the waiver and leaves account save available',async()=>{
 const items=await itemsPromise,base=items[0],previous=global.document,nodes=new Map(),element=()=>({hidden:false,innerHTML:'',classList:{add(){},remove(){}},closest(){return null;}});
 global.document={body:element(),getElementById(id){if(!nodes.has(id))nodes.set(id,element());return nodes.get(id);},addEventListener(){}};
 try{await withSeeds(items,async()=>{
  const loaded=await Workspace.load(params(base.id,'univ104-waived')),prepared=Workspace.prepareItem(Sheet.initialize(null,null,{pathways:[]}),loaded.item,{seed:true,catalog:{pathways:[]}});
  Workspace.render({...prepared,saved:true});const header=nodes.get('sheet-titlebar').innerHTML;
  assert.match(header,/Conditional outline: Liberty confirmed my UNIV104 waiver/);assert.match(header,/DegreeSteps has not verified this waiver/);assert.match(header,/data-action="save-plan">Save to my account/);
  assert.match(nodes.get('sheet-summary').innerHTML,/60 of 60 credits outlined/);assert.match(nodes.get('sheet-summary').innerHTML,/All degree credits outlined/);
  assert.doesNotMatch(nodes.get('sheet-grid').innerHTML,/UNIV 104/);
 });}finally{global.document=previous;}
});
