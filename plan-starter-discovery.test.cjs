/* Finder copy and filtering must not turn an unfinished outline into a reviewed pathway. */
const test=require('node:test'),assert=require('node:assert/strict');
const Starter=require('./dist/plan-starter.js'),Discovery=require('./dist/plan-starter-discovery.js');
function snapshot(overrides={}){return{kind:'degree-plan-starter',version:1,schoolId:'example',schoolName:'Example University',programName:'Business Administration',catalogYear:'2026–2027',modality:'campus',level:'bachelor',creditSystem:'semester',totalCredits:120,sourceUrl:'https://college.example/business/',requirements:[{id:'writing',code:'ENG 101',title:'Written Communication',credits:3,section:'General education',sourceUrl:'https://college.example/business/'}],policies:{},choices:[],...overrides};}
function metadata(overrides={}){return{id:'community-example',revision:2,...Starter.summary(snapshot()),author:{alias:'A student'},...overrides};}

test('partial starters show the actual outline and no invented courses, prices or reviewed badge',()=>{
 const source=snapshot(),before=JSON.stringify(source),item=Discovery.normalizeItem({id:'editorial-example',revision:1,snapshot:source},{seed:true});
 assert.equal(item.outlinedCredits,3);assert.equal(item.unallocatedCredits,117);assert.equal(item.choiceCount,0);assert.equal(JSON.stringify(source),before);
 const html=Discovery.cardHTML(item);assert.match(html,/3<\/strong> of 120 credits outlined/);assert.match(html,/117 credits of requirements to add/);assert.match(html,/1 requirement needs course choices/);assert.match(html,/DegreeSteps starter/);assert.match(html,/Customize this plan/);
 assert.match(html,/starterSeed=editorial-example&revision=1/);assert.doesNotMatch(html,/Reviewed plan|ready-to-use|Planning estimate|\$|%|university credits remaining|Sophia/i);
});

test('public metadata cannot assign itself a reviewed label or editorial author',()=>{
 const item=Discovery.normalizeItem(metadata({origin:'degreesteps-starter',reviewStatus:'reviewed',author:{alias:'DegreeSteps'}})),html=Discovery.cardHTML(item);
 assert.equal(item.seed,false);assert.match(html,/Community starter/);assert.match(html,/Shared by DegreeSteps/);assert.doesNotMatch(html,/DegreeSteps starter|Reviewed plan/);assert.match(html,/starter=community-example&revision=2/);
});

test('multiple courses can fill one requirement without inventing an open-choice count',()=>{
 const item=Discovery.normalizeItem(metadata({requirementCount:1,choiceCount:3,openChoiceCount:0,outlinedCredits:6,unallocatedCredits:114}));
 assert.ok(item);assert.equal(item.openChoiceCount,0);assert.doesNotMatch(Discovery.cardHTML(item),/needs course choices/);
 assert.equal(Discovery.normalizeItem(metadata({requirementCount:1,choiceCount:3,openChoiceCount:undefined})),null,'an absent open count is not inferred from a course count');
});

test('malformed summaries never become clickable starting plans',()=>{
 for(const overrides of[{id:'../private'},{revision:0},{totalCredits:0},{outlinedCredits:121},{unallocatedCredits:0},{requirementCount:0},{choiceCount:-1},{openChoiceCount:4},{modality:'unknown'},{creditSystem:'hours'},{level:'certificate'}])assert.equal(Discovery.normalizeItem(metadata(overrides)),null,JSON.stringify(overrides));
 assert.equal(Discovery.normalizeItem({id:'seed',revision:1,snapshot:{...snapshot(),profile:{email:'private@example.edu'}}},{seed:true}),null);
});

test('shared finder identity filters match starters without inferring academic transfer facts',()=>{
 const item=Discovery.normalizeItem(metadata());
 for(const filters of[{}, {q:'business'}, {q:'Example University'}, {school:'example university'}, {subject:'business'}, {format:'campus',level:'bachelor'}])assert.equal(Discovery.matches(item,filters),true,JSON.stringify(filters));
 for(const filters of[{q:'nursing'},{school:'Other University'},{format:'online'},{level:'master'},{subject:'technology'},{planType:'ready'}])assert.equal(Discovery.matches(item,filters),false,JSON.stringify(filters));
});

test('artificial intelligence starters match the technology subject without becoming ready plans',()=>{
 const source=snapshot({programName:'Bachelor of Science in Artificial Intelligence',modality:'online'});
 const item=Discovery.normalizeItem({id:'ai-starter',revision:1,snapshot:source},{seed:true});
 const filters={q:'artificial intelligence',subject:'technology',format:'online',level:'bachelor'};
 assert.equal(Discovery.matches(item,{...filters,planType:'starters'}),true);
 assert.equal(Discovery.matches(item,{...filters,planType:'ready'}),false);
});

test('unknown price, transfer and pace facts do not satisfy positive filters or cheapest-plan comparisons',()=>{
 const item=Discovery.normalizeItem(metadata());
 for(const filters of[{cbe:true},{pace:'self-paced'},{pace:'scheduled'},{billing:'subscription'},{share:'50'},{credit:'ace'},{credit:'institutional'},{budget:'40000'}])assert.equal(Discovery.matches(item,filters),false,JSON.stringify(filters));
 assert.equal(Discovery.matches(item,{planType:'starters',q:'business'}),true);
});

test('titles and aliases render as text and only versioned local import links are created',()=>{
 const item=Discovery.normalizeItem(metadata({schoolName:'College <img src=x onerror=alert(1)>',programName:'Business & <script>unsafe</script>',author:{alias:'"<img src=x>'}})),html=Discovery.cardHTML(item);
 assert.ok(item);assert.match(html,/&lt;script&gt;unsafe&lt;\/script&gt;/);assert.match(html,/Shared by &quot;&lt;img src=x&gt;/);assert.doesNotMatch(html,/<script>|<img /);assert.match(html,/href="plan.html\?starter=community-example&revision=2"/);
});
