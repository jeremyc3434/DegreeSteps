const test=require('node:test');
const assert=require('node:assert/strict');
const Suggestions=require('./dist/starter-course-suggestions.js');
const catalog=require('./dist/data/course-catalog.json');
const clone=value=>JSON.parse(JSON.stringify(value));
const base=()=>({program:{creditSystem:'semester',requirements:[]},requirement:{id:'writing',title:'English Composition I',credits:3},catalog,capacity:{remainingCapacity:30,alternative:{remaining:30}},asOf:'2026-11-29'});
const fake=(changes={})=>({id:'actual-listing',provider:'Sophia',title:'English Composition I',url:'https://www.sophia.org/english-composition-i',code:'SOPH-1001',credits:3,creditSystem:'semester',subject:'English',sourceUpper:false,...changes});

test('real catalog suggestions preserve identities and never inherit another university’s transfer approval or pricing',()=>{
 const value=base(),result=Suggestions.suggest(value);assert.ok(result.length>0&&result.length<=6);
 for(const candidate of result){
  const original=catalog.courses.find(row=>row.id===candidate.id);assert.ok(original);assert.equal(candidate.title,original.title);assert.equal(candidate.provider,original.provider);assert.equal(candidate.sourceUrl,new URL(original.url).href);
  assert.equal(candidate.status,'proposed');assert.equal(candidate.matchStatus,'possible');assert.equal(candidate.universityAcceptanceVerified,false);assert.ok(!Object.hasOwn(candidate,'confidence'));assert.ok(!Object.hasOwn(candidate,'price'));assert.ok(!Object.hasOwn(candidate,'receivingCode'));assert.match(candidate.why,/composition.*3 semester credits/i);
  assert.ok(!/\bII\b/.test(candidate.title));
 }
 value.program.school='An entirely different university';assert.deepEqual(Suggestions.suggest(value),result,'mappedCourseIds for another school cannot change the acceptance claim');
});
test('subject evidence excludes course-code coincidences, advanced subfields and materially different requirement topics',()=>{
 const value=base();value.catalog={courses:[fake({title:'Introduction to Criminal Justice',code:'ENGL101'}),fake({title:'College Algebra',code:'ENG101'}),fake()]};
 assert.deepEqual(Suggestions.suggest(value).map(row=>row.id),['actual-listing']);
 for(const level of ['master','doctorate','specialist'])assert.deepEqual(Suggestions.suggest({...base(),program:{creditSystem:'semester',level}}),[],'undergraduate course listings must not be proposed as graduate coursework');
 const criminal={...base(),requirement:{id:'cj',title:'Introduction to Criminal Justice',credits:3}};
 const matches=Suggestions.suggest(criminal);assert.ok(matches.length);assert.ok(matches.every(row=>!/juvenile|research methods/i.test(row.title)));
 const theology={...base(),requirement:{id:'bible',title:'Old Testament Theology',credits:3}};
 assert.ok(Suggestions.suggest(theology).some(row=>row.provider==='Christian Leaders Institute'));assert.ok(Suggestions.suggest(theology).every(row=>/theology/i.test(row.title)));
});
test('Accounting Principles I excludes advanced and intermediate topics while preserving genuine introductory courses with different provider numbering',()=>{
 const value={...base(),requirement:{id:'acct-201',code:'ACCT 201',title:'Accounting Principles I',credits:3}};
 const current=Suggestions.suggest(value);assert.ok(current.length);assert.ok(current.every(course=>! /advanced|intermediate|cost|managerial|\bII\b/i.test(course.title)));assert.ok(current.some(course=>course.title==='Financial Accounting'));
 value.catalog={courses:[fake({id:'different-provider-number',provider:'Study.com',code:'SDCM-9991',title:'Accounting 101: Financial Accounting'}),fake({id:'same-number-wrong-subject',provider:'Study.com',code:'ACCT201',title:'Accounting 201: Intermediate Accounting I'}),fake({id:'advanced',title:'Advanced Accounting'}),fake({id:'next-course',title:'Accounting II'})]};
 assert.deepEqual(Suggestions.suggest(value).map(course=>course.id),['different-provider-number']);
});
test('plain foundational titles do not inherit specialized subjects from a provider’s numbered prefix',()=>{
 const psychology={...base(),requirement:{id:'psych',title:'Psychology',credits:3}};const matches=Suggestions.suggest(psychology);assert.ok(matches.length);assert.ok(matches.every(course=>/introduction|intro|principles/i.test(course.title)));assert.ok(matches.every(course=>! /physiological|learning/i.test(course.title)));
 const marketing={...base(),requirement:{id:'marketing',title:'Marketing',credits:3},catalog:{courses:[fake({id:'basic-marketing',title:'Business 102: Principles of Marketing'}),fake({id:'specialized',code:'SOPH-1002',title:'Marketing 308: Applied Marketing'})]}};
 assert.deepEqual(Suggestions.suggest(marketing).map(course=>course.id),['basic-marketing']);
 marketing.requirement={id:'marketing-electives',title:'Marketing electives',credits:6};assert.equal(Suggestions.suggest(marketing).length,2,'a subject-specific elective block may consider specialized courses without claiming a named equivalent');
 psychology.requirement.title='Psychology of Learning';assert.ok(Suggestions.suggest(psychology).every(course=>/learning/i.test(course.title)));
});
test('broad untyped elective pools do not get random recommendations, but a subject-specific block may get a partial course',()=>{
 for(const title of ['Free electives','General education','Major electives','Business electives'])assert.deepEqual(Suggestions.suggest({...base(),requirement:{id:'broad',title,credits:24}}),[],title);
 const value=base();value.requirement={id:'accounting',title:'Accounting electives',credits:6};value.catalog={courses:[fake({title:'Financial Accounting'})]};
 const [candidate]=Suggestions.suggest(value);assert.ok(candidate);assert.equal(candidate.credits,3);assert.match(candidate.why,/toward this block/);assert.ok(candidate.checks.some(check=>/not the entire block/.test(check)));
 const choice={requirementId:'accounting',provider:'Study.com',code:'OTHER',credits:3,creditSystem:'semester'};value.program.starterSnapshot={choices:[choice]};value.requirement.starterChoices=[clone(choice)];
 assert.equal(Suggestions.suggest(value).length,1,'the same saved choice present in the snapshot and row reserves only its actual three credits');
});
test('known source restrictions and exhausted budgets exclude candidates while unknown eligibility stays explicitly proposed',()=>{
 const value=base();value.catalog={courses:[fake()]};
 for(const capacity of [{remainingCapacity:0},{remainingCapacity:2},{remainingCapacity:30,alternative:{remaining:0}},{remainingCapacity:30,providers:{Sophia:{remaining:0}}},{remainingCapacity:30,additionalTransferCurrentlyAllowed:false}])assert.deepEqual(Suggestions.suggest({...value,capacity}),[]);
 assert.deepEqual(Suggestions.suggest({...value,program:{...value.program,excludedProviders:['Sophia Learning']}}),[]);
 assert.deepEqual(Suggestions.suggest({...value,program:{...value.program,providerEligibility:{Sophia:{status:'ineligible'}}}}),[]);
 assert.deepEqual(Suggestions.suggest({...value,requirement:{...value.requirement,institutionalOnly:true}}),[]);
 const [unknown]=Suggestions.suggest({...value,capacity:{remainingCapacity:null}});assert.ok(unknown);assert.equal(unknown.universityAcceptanceVerified,false);assert.ok(unknown.checks.some(check=>/transfer limit/.test(check)));
 const cli={...value,requirement:{id:'bible',title:'Old Testament Theology',credits:3},catalog};const example=Suggestions.suggest(cli).find(row=>row.provider==='Christian Leaders Institute');assert.ok(example.checks.some(check=>/academic-credit route/.test(check)));
});
test('expired or future recommendations and unsupported upper-only levels are excluded without inferring level from a code',()=>{
 const value=base();value.catalog={courses:[fake({id:'expired',recommendationEnd:'2025-12-31'}),fake({id:'future',recommendationStart:'2027-01-01'}),fake({id:'unresolved',eligibilityStatus:'unresolved'})]};
 assert.deepEqual(Suggestions.suggest(value).map(row=>row.id),['unresolved']);
 value.requirement.upperOnly=true;assert.deepEqual(Suggestions.suggest(value),[]);
 value.catalog={courses:[fake({code:'WRIT 400',sourceUpper:null})]};assert.deepEqual(Suggestions.suggest(value),[]);
 value.catalog.courses[0].sourceUpper=true;assert.equal(Suggestions.suggest(value).length,1);
});
test('already used original aliases and receiving courses are not offered again',()=>{
 const value=base();value.catalog={courses:[fake({codeAliases:['WRIT100']})]};
 value.program.starterSnapshot={choices:[{requirementId:'other',provider:'Sophia Learning',code:'WRIT100',credits:3}]};assert.deepEqual(Suggestions.suggest(value),[]);
 delete value.program.starterSnapshot;value.requirement.code='ENG 101';value.input={rows:[{option:{provider:'Other Provider',code:'OTHER',receivingCode:'ENG101'}}]};assert.deepEqual(Suggestions.suggest(value),[]);
});
test('unknown amounts, incompatible credit units and missing source links never become quantified suggestions',()=>{
 const value=base();value.catalog={courses:[fake({id:'unknown',credits:null}),fake({id:'quarter',credits:4.5,creditSystem:'quarter'}),fake({id:'no-url',url:null}),fake({id:'script',url:'javascript:alert(1)'})]};assert.deepEqual(Suggestions.suggest(value),[]);
 value.catalog={courses:[fake({id:'official-source-quantity',credits:null,sourceCredits:3,sourceCreditSystem:'semester'})]};assert.equal(Suggestions.suggest(value)[0].credits,3);
 value.catalog={courses:[fake({id:'uncoded-real-course',code:null})]};const [uncoded]=Suggestions.suggest(value);assert.equal(uncoded.code,null);assert.equal(uncoded.catalogId,'uncoded-real-course');
 value.program.starterSnapshot={choices:[{requirementId:'other',provider:'Sophia',catalogId:'uncoded-real-course',code:'',credits:3}]};assert.deepEqual(Suggestions.suggest(value),[]);
});
test('lecture/lab and course sequence stay distinct and evaluation leaves all inputs unchanged',()=>{
 const value=base();value.requirement={id:'bio',title:'Introduction to Biology',credits:3};value.catalog={courses:[fake({id:'lecture',title:'Introduction to Biology'}),fake({id:'lab',title:'Introduction to Biology Lab',credits:1})]};
 const before=JSON.stringify(value);assert.deepEqual(Suggestions.suggest(value).map(row=>row.id),['lecture']);assert.equal(JSON.stringify(value),before);
 const history={...base(),requirement:{id:'history',title:'American History to 1877',credits:3}};const matches=Suggestions.suggest(history);assert.ok(matches.length);assert.ok(matches.every(row=>! /\bII\b/.test(row.title)));
});
