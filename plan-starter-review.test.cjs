const test=require('node:test'),assert=require('node:assert/strict'),{readFileSync}=require('node:fs');
const Review=require('./dist/plan-starter-review.js');
function fixture(handler){
 const nodes=new Map(),calls=[];
 function node(id){if(nodes.has(id))return nodes.get(id);const value={id,hidden:false,disabled:false,open:false,value:'',textContent:'',innerHTML:'',attributes:{},listeners:{},setAttribute(k,v){this.attributes[k]=v;},addEventListener(k,fn){this.listeners[k]=fn;},showModal(){this.open=true;},close(){this.open=false;},focus(){document.activeElement=this;}};nodes.set(id,value);return value;}
 const document={activeElement:{focus(){}},getElementById:node},fetch=async(path,options)=>{calls.push({path,options});return handler(path,options);};
 const controller=Review.createController({document,fetch});return{controller,nodes,calls,get:name=>node('starter-review-'+name)};
}
const metadata={id:'starter-example',revision:2,schoolName:'Example University',programName:'Business BS',creditSystem:'semester',totalCredits:120,outlinedCredits:9,unallocatedCredits:111,author:{alias:'Student'},createdAt:1795968000000,hidden:false};
const item={...metadata,snapshot:{schoolName:'Example University',programName:'Business BS',catalogYear:'2026-2027',modality:'campus',creditSystem:'semester',sourceUrl:'https://college.example.edu/catalog',requirements:[{id:'eng',title:'English composition',code:'ENG101',section:'General education',credits:3}],choices:[],policies:{}}};

test('review view escapes submitted text and restricts source links without creating academic approval controls',()=>{
 const list=Review.renderList([{id:'report',starter:{...metadata,programName:'<img src=x onerror=alert(1)>'},reason:'<script>private</script>',author:{alias:'A&B'},createdAt:1795968000000}], 'reports');assert(!list.includes('<img'));assert(!list.includes('<script>'));assert(list.includes('&lt;img'));assert(list.includes('A&amp;B'));
 const detail=Review.renderSnapshot({...item,snapshot:{...item.snapshot,sourceUrl:'javascript:alert(1)',details:'<iframe>text</iframe>',requirements:[{...item.snapshot.requirements[0],details:'<script>text</script>'}]}});assert(!detail.includes('href="javascript:'));assert(!detail.includes('<script>'));assert(detail.includes('&lt;iframe&gt;'));assert(detail.includes('No courses selected.'));
 const html=readFileSync('dist/plan-starter-review.html','utf8');assert.match(html,/noindex,nofollow/);assert.match(html,/role="status"/);assert.match(html,/minlength="3"/);assert(!/<button[^>]*>[^<]*(?:verify|approve transfer)/i.test(html));
 const owner=readFileSync('dist/owner-console.js','utf8');assert(owner.includes("['starting-plans','Starting plans']"));assert(owner.includes("'starting-plans':'/plan-starter-review.html?ownerEmbed=1'"));
});

test('the protected queue shows a clear sign-in or access gate and cannot issue a moderation action',async()=>{
 for(const status of[401,403]){const f=fixture(()=>Promise.resolve(Response.json({error:status===401?'Sign in first.':'Moderator access required.'},{status})));await f.controller.load();assert.equal(f.get('workspace').hidden,true);assert.equal(f.get('gate').hidden,false);assert.equal(f.get('sign-in').hidden,status!==401);await f.controller.moderate('Should not run');assert.equal(f.calls.length,1);assert.equal(f.calls[0].options.credentials,'same-origin');assert.equal(f.calls[0].options.cache,'no-store');}
});

test('an owner inspects the public snapshot before a revision-bound visibility action and queue refresh',async()=>{
 let hidden=false;
 const f=fixture((path,options)=>{
  if(options.method==='PATCH'){const body=JSON.parse(options.body);assert.deepEqual(body,{hidden:true,reason:'Outdated curriculum needs correction.',expectedRevision:2});assert.equal(options.headers['X-Community-Request'],'1');assert.equal(options.headers['Content-Type'],'application/json');hidden=true;return Promise.resolve(Response.json({moderated:true,hidden:true}));}
  if(path.includes('/moderation?'))return Promise.resolve(Response.json({items:hidden?[]:[{id:'report',starterId:metadata.id,starter:metadata,reason:'Please review.',author:{alias:'Reporter'},createdAt:metadata.createdAt}],cursor:null}));
  return Promise.resolve(Response.json({item}));
 });
 await f.controller.load();assert(f.get('items').innerHTML.includes('Business BS'));await f.controller.inspect(metadata.id);assert.equal(f.get('dialog').open,true);assert(f.get('detail').innerHTML.includes('English composition'));assert.equal(f.get('submit').textContent,'Hide this plan');await f.controller.moderate('Outdated curriculum needs correction.');assert.equal(f.get('dialog').open,false);assert(f.get('items').innerHTML.includes('No reported starting plans.'));assert.equal(f.get('status').textContent,'Starting plan hidden.');
});

test('hidden plans can be inspected and restored only through the protected moderation endpoint',async()=>{
 const f=fixture((path,options)=>options.method==='PATCH'?Promise.resolve(Response.json({moderated:true,hidden:false})):Promise.resolve(Response.json(path.includes('/moderation?')?{items:[{...metadata,hidden:true}],cursor:null}:{item:{...item,hidden:true}})));
 await f.controller.setView('hidden');assert(f.calls[0].path.includes('status=hidden'));assert.equal(f.get('hidden').attributes['aria-pressed'],'true');await f.controller.inspect(metadata.id);assert.equal(f.get('submit').textContent,'Restore this plan');await f.controller.moderate('The reported problem is resolved.');const call=f.calls.find(c=>c.options.method==='PATCH');assert.equal(JSON.parse(call.options.body).hidden,false);assert.equal(JSON.parse(call.options.body).expectedRevision,2);assert.equal(f.get('status').textContent,'Starting plan restored as a community plan.');
});

test('an author-withdrawn plan stays private and cannot be restored through the moderation view',async()=>{
 const f=fixture((path,options)=>Promise.resolve(Response.json({item:{...item,hidden:true,hiddenReason:'author'}})));
 await f.controller.inspect(metadata.id);assert.equal(f.get('submit').disabled,true);assert.equal(f.get('submit').textContent,'Withdrawn by author');await f.controller.moderate('Cannot restore revoked sharing consent.');assert.equal(f.calls.filter(c=>c.options.method==='PATCH').length,0);
});

test('a conflicting revision or expired session preserves the failed action and never hides another version',async()=>{
 let status=409;const f=fixture((path,options)=>Promise.resolve(options.method==='PATCH'?Response.json({error:'A newer revision was shared.'},{status}):Response.json({item})));
 await f.controller.inspect(metadata.id);await f.controller.moderate('Review this version.');assert.equal(f.get('dialog').open,true);assert.equal(f.get('action-error').hidden,false);assert.equal(f.get('submit').disabled,false);assert.equal(f.get('close').disabled,false);
 status=401;await f.controller.moderate('Review this version.');assert.equal(f.get('dialog').open,false);assert.equal(f.get('workspace').hidden,true);assert.equal(f.get('gate').hidden,false);
});

test('empty reasons and repeated clicks cannot send unintended visibility changes',async()=>{
 let resolve;const pending=new Promise(done=>resolve=done),f=fixture((path,options)=>options.method==='PATCH'?pending:Promise.resolve(Response.json(path.includes('/moderation?')?{items:[],cursor:null}:{item})));
 await f.controller.inspect(metadata.id);await f.controller.moderate('x');assert.equal(f.calls.filter(c=>c.options.method==='PATCH').length,0);const running=f.controller.moderate('Clear reason.');await f.controller.moderate('Another reason.');assert.equal(f.calls.filter(c=>c.options.method==='PATCH').length,1);assert.equal(f.get('submit').disabled,true);assert.equal(f.get('close').disabled,true);resolve(Response.json({moderated:true}));await running;assert.equal(f.get('submit').disabled,false);
});
