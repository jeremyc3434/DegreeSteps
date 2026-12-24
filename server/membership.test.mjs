import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createTrustedDatabase} from '../scripts/d1-snapshot.mjs';
import {selectClepExams} from '../scripts/clep-frequency.mjs';
import {scoreDiagnostic,scorePracticeExam,buildStudyPlan} from '../scripts/clep-prep-engine.mjs';
import {exportPlaPacket,plaGaps} from '../scripts/pla-packet.mjs';
import {handleMembership,membershipCheckoutConfigured,membershipCheckoutPayload,membershipTestMode} from './membership.mjs';
import {loadPublicPlans} from '../scripts/public-plan-pages.mjs';

const origin='https://degreesteps.com',owner='sb-11111111-1111-4111-8111-111111111111';
const course=JSON.parse(readFileSync(new URL('../content/membership/clep-college-composition-modular.json',import.meta.url),'utf8'));
const practice=JSON.parse(readFileSync(new URL('../content/membership/clep-ccm-practice.json',import.meta.url),'utf8'));
course.practiceExam=practice;
const pla=JSON.parse(readFileSync(new URL('../content/membership/pla-umpi.json',import.meta.url),'utf8'));

function db(){
  const sqlite=createTrustedDatabase();
  return{sqlite,DB:{prepare(sql){const statement=sqlite.prepare(sql);return{bind(...values){return{first:async()=>statement.get(...values)||null,all:async()=>({results:statement.all(...values)}),run:async()=>({meta:{changes:Number(statement.run(...values).changes)}})};}};}}};
}

test('verified CLEP frequency selects College Composition Modular and two follow-on exams',async()=>{
  const plans=await loadPublicPlans();
  const selection=selectClepExams(plans);
  assert.equal(selection.planCount,174);
  assert.equal(selection.first.code,'CLEP-0041');
  assert.equal(selection.first.title,'College Composition Modular');
  assert.equal(selection.first.plans,66);
  assert.deepEqual(selection.followOns.map(item=>[item.code,item.plans]),[['CLEP-0020',59],['CLEP-0030',45]]);
});

test('diagnostic scoring builds a study plan that highlights weak topics',()=>{
  const answers=Object.fromEntries(course.diagnostic.map(question=>[question.id,question.topic==='revision'?((question.answer+1)%4):question.answer]));
  const scored=scoreDiagnostic(course,answers);
  assert.equal(scored.total,12);
  assert(scored.topics.find(topic=>topic.id==='revision').weak);
  assert(scored.studyPlan.weakTopics.includes('revision'));
  assert.match(scored.studyPlan.headline,/focused review/);
  const strong=scoreDiagnostic(course,Object.fromEntries(course.diagnostic.map(question=>[question.id,question.answer])));
  assert.equal(strong.percent,100);
  assert.equal(buildStudyPlan(course,strong).weakTopics.length,0);
});

test('practice exam scoring reports topic breakdown and readiness without inventing a CLEP scaled score',()=>{
  assert.equal(practice.questions.length,90);
  assert.equal(practice.minutes,95);
  const perfect=Object.fromEntries(practice.questions.map(question=>[question.id,question.answer]));
  const ready=scorePracticeExam(course,perfect,{elapsedSeconds:1200});
  assert.equal(ready.percent,100);
  assert.equal(ready.qualifyingReady,true);
  assert.match(ready.readinessNote,/not an official CLEP score/);
  const weak=scorePracticeExam(course,{},{elapsedSeconds:6000});
  assert.equal(weak.percent,0);
  assert.equal(weak.qualifyingReady,false);
  assert.equal(weak.timedOut,true);
});

test('PLA packet export lists verified UMPI facts and flags gaps before fees',()=>{
  const empty=exportPlaPacket({},pla);
  assert(empty.gaps.length>=4);
  assert.match(empty.markdown,/\$50 per credit hour/);
  assert.match(empty.html,/school determines eligibility/);
  const complete=exportPlaPacket({studentName:'Alex Rivera',program:'B.A. Psychology',matriculated:true,enrolled:true,examOptionChecked:true,evidence:[{title:'Shift lead',kind:'Work',outcome:'ENG 101 written communication',description:'Wrote weekly incident reports and revised them after supervisor review.',dates:'2022-2024'}]},pla);
  assert.equal(complete.ready,true);
  assert.equal(plaGaps({studentName:'Alex Rivera',program:'B.A. Psychology',matriculated:true,enrolled:true,examOptionChecked:true,evidence:[{title:'Shift lead',kind:'Work',outcome:'ENG 101 written communication',description:'Wrote weekly incident reports and revised them after supervisor review.',dates:'2022-2024'}]}).length,0);
  assert.match(complete.markdown,/Shift lead/);
});

test('membership status stays 200 and unsigned when nobody is signed in and Stripe keys are unset',async()=>{
  const closed=await handleMembership(new Request(origin+'/api/membership/status'),{});
  assert.equal(closed.status,200);
  const payload=await closed.json();
  assert.equal(payload.authenticated,false);
  assert.equal(payload.signedIn,false);
  assert.equal(payload.active,false);
  assert.equal(payload.entitled,false);
  assert.equal(payload.paymentsEnabled,false);
  assert.equal(payload.paymentsConfigured,false);
  assert.equal(payload.checkoutAvailable,false);
  const flagged=await handleMembership(new Request(origin+'/api/membership/status'),{LEARNING_PAYMENTS_ENABLED:'0'});
  assert.equal(flagged.status,200);
  const closedPayload=await flagged.json();
  assert.equal(closedPayload.authenticated,false);
  assert.equal(closedPayload.paymentsEnabled,false);
  assert.equal(closedPayload.checkoutAvailable,false);
});

test('membership checkout stays closed without Stripe keys and builds a $9.99 subscription payload when configured',async t=>{
  const f=db();t.after(()=>f.sqlite.close());
  const env={DB:f.DB,PORTAL_USER:{id:owner},LEARNING_PAYMENTS_ENABLED:'0'};
  assert.equal(membershipCheckoutConfigured(env),false);
  assert.equal(membershipTestMode({...env,MEMBERSHIP_TEST_MODE:'1'}),true);
  const closed=await handleMembership(new Request(origin+'/api/membership/checkout',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json','X-Membership-Request':'1'},body:JSON.stringify({productId:'degreesteps-membership',requestId:crypto.randomUUID()})}),env);
  assert.equal(closed.status,503);
  assert.equal((await closed.json()).code,'payments_unavailable');
  const configured={...env,LEARNING_PAYMENTS_ENABLED:'1',LEARNING_STRIPE_MODE:'test',LEARNING_STRIPE_SECRET_KEY:'rk_test_'+'synthetic'.repeat(4),LEARNING_STRIPE_WEBHOOK_SECRET:'whsec_'+'synthetic'.repeat(4),MEMBERSHIP_STRIPE_PRICE_ID:'price_member999'};
  assert.equal(membershipCheckoutConfigured(configured),true);
  const payload=membershipCheckoutPayload(configured,owner,'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
  assert.equal(payload.price,'price_member999');
  assert.equal(payload.priceCents,999);
  assert.equal(payload.mode,'subscription');
  const calls=[];
  configured.LEARNING_STRIPE_FETCH=async(url,options)=>{calls.push({url,form:options.body?new URLSearchParams(options.body):null});return Response.json({id:'cs_test_member001',object:'checkout.session',mode:'subscription',livemode:false,status:'open',client_reference_id:owner,url:'https://checkout.stripe.com/c/pay/cs_test_member001',metadata:{application:'degreesteps-membership',membership_user_id:owner}});};
  const started=await handleMembership(new Request(origin+'/api/membership/checkout',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json','X-Membership-Request':'1'},body:JSON.stringify({productId:'degreesteps-membership',requestId:crypto.randomUUID()})}),configured);
  assert.equal(started.status,201);
  assert.equal(calls[0].form.get('mode'),'subscription');
  assert.equal(calls[0].form.get('line_items[0][price]'),'price_member999');
  assert.equal(calls[0].form.get('metadata[application]'),'degreesteps-membership');
});

test('signed-in progress sync and gated PLA export use D1 without seeding rows in the migration',async t=>{
  const f=db();t.after(()=>f.sqlite.close());
  const env={DB:f.DB,PORTAL_USER:{id:owner},MEMBERSHIP_TEST_MODE:'1'};
  const saved=await handleMembership(new Request(origin+'/api/membership/progress',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json','X-Membership-Request':'1'},body:JSON.stringify({exam:'CLEP-0041',progress:{percent:80}})}),env);
  assert.equal(saved.status,200);
  const read=await handleMembership(new Request(origin+'/api/membership/progress?exam=CLEP-0041'),env);
  assert.equal((await read.json()).progress.percent,80);
  const exported=await handleMembership(new Request(origin+'/api/membership/pla/export',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json','X-Membership-Request':'1'},body:'{}'}),env);
  assert.equal(exported.status,200);
  const denied=await handleMembership(new Request(origin+'/api/membership/pla/export',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json','X-Membership-Request':'1'},body:'{}'}),{DB:f.DB,PORTAL_USER:{id:owner}});
  assert.equal(denied.status,402);
  assert.equal(f.sqlite.prepare('SELECT COUNT(*) AS n FROM membership_subscriptions').get().n,0);
});
