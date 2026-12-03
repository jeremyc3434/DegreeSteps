'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const Pace=require('./dist/pace-engine.js');
const course=(id,credits,status,extra={})=>({id,title:id,credits,unit:'semester',status,...extra});

test('validatePace accepts bounded settings and rejects bad ones',()=>{
 assert.deepEqual(Pace.validatePace({hoursPerWeek:10}),{hoursPerWeek:10,termStart:null,termWeeks:null,goalDate:null,format:'term',updatedAt:null});
 assert.equal(Pace.validatePace(undefined),null);
 for(const bad of [{hoursPerWeek:0},{hoursPerWeek:81},{hoursPerWeek:2.5},{hoursPerWeek:10,termStart:'2026-02-30',termWeeks:8},{hoursPerWeek:10,termStart:'2026-01-05'},{hoursPerWeek:10,termWeeks:8},{hoursPerWeek:10,goalDate:'soon'},{hoursPerWeek:10,format:'fast'},{hoursPerWeek:10,extra:1},[]])
  assert.throws(()=>Pace.validatePace(bad));
});

test('term school on track: two 3-credit courses, 8-week term, 20 h/week',()=>{
 const r=Pace.plan({today:'2026-12-01',pace:{hoursPerWeek:20,termStart:'2026-11-02',termWeeks:8},courses:[course('A',3,'in-progress'),course('B',3,'in-progress'),course('C',3,'planned')]});
 // term ends 2026-12-28 (exclusive) -> 4 weeks left; 270 h / 4 = 67.5 h a week needed -> behind
 assert.equal(r.term.endDate,'2026-12-27');assert.equal(r.term.weeksLeft,4);
 assert.equal(r.state,'behind');assert.match(r.reasons[0],/67\.5 hours a week/);
 assert.equal(r.courses[0].weeklyHours,33.8);assert.equal(r.courses[2].weeklyHours,null);
 assert.ok(r.estimate);
});

test('progress lowers remaining hours and can make a term on track',()=>{
 const r=Pace.plan({today:'2026-12-01',pace:{hoursPerWeek:20,termStart:'2026-11-02',termWeeks:8},courses:[course('A',3,'in-progress',{progress:.65}),course('B',3,'in-progress',{progress:.65})]});
 assert.equal(r.remainingHours,95);assert.equal(r.state,'tight'); // 23.6 h a week needed vs 20 (up to 25 is tight)
});

test('quarter credits use their own hours and are not converted',()=>{
 const r=Pace.plan({today:'2026-12-01',pace:{hoursPerWeek:15},courses:[{id:'Q',credits:4.5,unit:'quarter',status:'in-progress'}]});
 assert.equal(r.remainingHours,135);assert.equal(r.courses[0].unit,'quarter');assert.equal(r.courses[0].credits,4.5);
 assert.equal(r.finishDate,'2027-02-02'); // 9 weeks
});

test('self-paced format reports units within the student hours this term, not a deadline',()=>{
 const courses=['C1','C2','C3','C4','C5','C6'].map(id=>({id,credits:3,unit:'competency-unit',status:'planned'}));
 courses[0].status='in-progress';
 const r=Pace.plan({today:'2026-12-01',pace:{hoursPerWeek:20,termStart:'2026-11-01',termWeeks:26,format:'self-paced'},courses});
 assert.equal(r.term.endDate,'2027-05-01');
 assert.equal(r.term.unit,'competency-unit');
 assert.equal(r.term.unitsWithinHours,9); // 21.7 weeks * 20 h = 434 h -> 3 courses at 135 h = 405 h
 assert.equal(r.state,'on-track');assert.equal(r.courses[0].weeklyHours,20);
});

test('goal date behind gives two re-plan options: more hours or a later goal',()=>{
 const r=Pace.plan({today:'2026-12-01',pace:{hoursPerWeek:10,goalDate:'2027-06-01'},courses:Array.from({length:8},(_,i)=>course('K'+i,3,i?'planned':'in-progress'))});
 assert.equal(r.state,'behind');
 assert.deepEqual(r.options.map(o=>o.type),['more-hours','move-goal']);
 assert.equal(r.options[0].hoursPerWeek,42); // 1080 h over 26 weeks
 assert.equal(r.options[1].goalDate,r.finishDate);
});

test('an unreachable goal explains why and offers a later goal',()=>{
 const r=Pace.plan({today:'2026-12-01',pace:{hoursPerWeek:10,goalDate:'2027-01-01'},courses:Array.from({length:10},(_,i)=>course('U'+i,3,'planned'))});
 assert.equal(r.state,'behind');assert.match(r.reasons[1],/about 305 hours a week/);
 assert.deepEqual(r.options.map(o=>o.type),['move-goal','more-hours']);
});

test('on track offers a faster and a lighter option',()=>{
 const r=Pace.plan({today:'2026-12-01',pace:{hoursPerWeek:12},courses:[course('A',3,'in-progress'),course('B',3,'planned')]});
 assert.equal(r.state,'on-track');assert.deepEqual(r.options.map(o=>o.type),['more-hours','fewer-hours']);
 assert.ok(r.options[0].finishDate<r.finishDate);assert.ok(r.options[1].finishDate>r.finishDate);
});

test('term packing never splits a course and finishes at a term end',()=>{
 const r=Pace.plan({today:'2026-12-01',pace:{hoursPerWeek:20,termStart:'2026-11-30',termWeeks:8},courses:[course('A',3,'in-progress'),course('B',3,'planned'),course('C',3,'planned'),course('D',3,'planned'),course('E',3,'planned')]});
 // term capacity 160 h; A (135) this term; B; C; D; E each next terms -> 5 terms -> last ends 2027-09-05
 assert.equal(r.finishDate,'2027-09-05');
});

test('no courses and bad course input are explained',()=>{
 assert.equal(Pace.plan({today:'2026-12-01',pace:{hoursPerWeek:10},courses:[]}).state,'no-courses');
 assert.throws(()=>Pace.plan({today:'2026-12-01',pace:{hoursPerWeek:10},courses:[{id:'X',credits:3,unit:'semester',status:'completed'}]}),/Taking now or Planned/);
 assert.throws(()=>Pace.plan({today:'2026-12-01',pace:{hoursPerWeek:10},courses:[{id:'X',credits:3,status:'planned'}]}),/own unit/);
 assert.throws(()=>Pace.plan({today:'2026-12-01',courses:[]}),/weekly study hours/);
});

test('dueThisWeek returns the next seven days in order',()=>{
 const t=d=>Date.parse(d+'T15:00:00Z');
 const due=Pace.dueThisWeek([{id:3,dueAt:t('2026-12-07')},{id:1,dueAt:t('2026-12-01')},{id:9,dueAt:t('2026-12-08')},{id:0,dueAt:t('2026-11-30')}],'2026-12-01');
 assert.deepEqual(due.map(x=>x.id),[1,3]);
});

test('the calendar file has one all-day event per due date and a weekly study reminder, escaped and folded',()=>{
 const id='3f2b1c4d-0000-4000-8000-000000000001';
 const file=Pace.calendarFile({stamp:Date.UTC(2026,11,2,12),items:[{id,title:'Case analysis; part 1, draft',course:'BUS 210',date:'2026-12-09'},{id:'bad id!',title:'x',date:'2026-12-10'},{id,title:'y',date:'2026-02-30'}],study:{hoursPerWeek:12,start:'2026-12-07',until:'2027-06-01'}});
 assert(file.endsWith('\r\n'));assert(!/[^\r]\n/.test(file),'CRLF line endings only');
 const unfolded=file.replace(/\r\n /g,''),lines=unfolded.split('\r\n');
 assert.equal(lines.filter(line=>line==='BEGIN:VEVENT').length,2,'Invalid ids and dates are skipped');
 assert(lines.includes('DTSTART;VALUE=DATE:20261209'));assert(lines.includes('DTEND;VALUE=DATE:20261210'));
 assert(lines.includes('SUMMARY:Due: Case analysis\\; part 1\\, draft'));
 assert(lines.includes('UID:due-'+id+'@degreesteps.com'));assert(lines.includes('DTSTAMP:20261202T120000Z'));
 assert(lines.includes('RRULE:FREQ=WEEKLY;UNTIL=20270601'));assert(lines.includes('SUMMARY:Study target: 12 hours this week'));
 assert(file.split('\r\n').every(line=>new TextEncoder().encode(line).length<=75),'Lines fold at 75 octets');
 const capped=Pace.calendarFile({stamp:0,study:{hoursPerWeek:5,start:'2026-12-07',until:'2031-01-01'}}).replace(/\r\n /g,'');
 assert.match(capped,/UNTIL=20281127/,'A weekly reminder stops after about two years');
 assert.throws(()=>Pace.calendarFile({}),/creation time/);
});
