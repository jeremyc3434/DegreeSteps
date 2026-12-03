/* This week pace planner. Deterministic: no AI, network access, saved-state writes or credit awards.
   Every date and hour figure is a planning estimate from the student's own hours; a study format is an
   opportunity, not a pace prediction. */
(function(root,factory){
 'use strict';
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;else root.DegreePace=api;
}(typeof globalThis!=='undefined'?globalThis:this,function(){
 'use strict';
 const DAY=86400000,WEEK=7*DAY;
 // Typical total study hours per unit (US Carnegie convention: about 45 hours per semester credit,
 // two-thirds of that per quarter credit). Competency units are treated like semester credits.
 const HOURS_PER_UNIT=Object.freeze({semester:45,quarter:30,'competency-unit':45});
 const UNITS=Object.keys(HOURS_PER_UNIT),STATUSES=['in-progress','planned'];
 const LIMITS=Object.freeze({minHours:1,maxHours:80,maxTermWeeks:52,maxCourses:200,maxCredits:20});
 const finite=value=>typeof value==='number'&&Number.isFinite(value);
 const text=value=>typeof value==='string'?value.trim():'';
 const round1=value=>Math.round(value*10)/10;
 function validDate(value){if(!/^20\d{2}-\d{2}-\d{2}$/.test(value||''))return false;const date=new Date(value+'T00:00:00Z');return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===value;}
 const toTime=value=>Date.parse(value+'T00:00:00Z');
 const toDate=time=>new Date(time).toISOString().slice(0,10);
 const startOfDay=time=>Math.floor(time/DAY)*DAY;

 /* Saved settings live at plan state.pace. Returns a clean copy or throws one plain-language error. */
 function validatePace(value){
  if(value===undefined||value===null)return null;
  if(typeof value!=='object'||Array.isArray(value))throw Error('Pace settings must be an object.');
  const allowed=['hoursPerWeek','termStart','termWeeks','goalDate','format','updatedAt'];
  if(Object.keys(value).some(key=>!allowed.includes(key)))throw Error('Pace settings contain an unsupported field.');
  const {hoursPerWeek,termStart=null,termWeeks=null,goalDate=null,format='term',updatedAt=null}=value;
  if(!Number.isInteger(hoursPerWeek)||hoursPerWeek<LIMITS.minHours||hoursPerWeek>LIMITS.maxHours)throw Error('Choose between 1 and 80 study hours a week.');
  if(termStart!==null&&!validDate(termStart))throw Error('Use a real term start date.');
  if(termWeeks!==null&&(!Number.isInteger(termWeeks)||termWeeks<1||termWeeks>LIMITS.maxTermWeeks))throw Error('A term must be 1 to 52 weeks long.');
  if((termStart===null)!==(termWeeks===null))throw Error('Add both the term start date and the term length, or neither.');
  if(goalDate!==null&&!validDate(goalDate))throw Error('Use a real goal date.');
  if(!['term','self-paced'].includes(format))throw Error('Choose a term-based or self-paced format.');
  if(updatedAt!==null&&(!Number.isSafeInteger(updatedAt)||updatedAt<0))throw Error('The pace update time is invalid.');
  return {hoursPerWeek,termStart,termWeeks,goalDate,format,updatedAt};
 }

 function normalizeCourses(courses){
  if(!Array.isArray(courses))throw Error('Courses must be a list.');
  if(courses.length>LIMITS.maxCourses)throw Error('A plan can include at most 200 courses here.');
  const seen=new Set();
  return courses.map(course=>{
   const id=text(course?.id),title=text(course?.title)||id,credits=course?.credits,unit=course?.unit,status=course?.status;
   const progress=course?.progress===undefined?0:course.progress;
   if(!id||seen.has(id))throw Error('Every course needs a unique identity.');seen.add(id);
   if(!finite(credits)||credits<=0||credits>LIMITS.maxCredits)throw Error('Every course needs a positive credit amount.');
   if(!UNITS.includes(unit))throw Error('Every course needs its own unit: semester, quarter or competency unit.');
   if(!STATUSES.includes(status))throw Error('Only Taking now or Planned courses belong in a pace plan.');
   if(!finite(progress)||progress<0||progress>1)throw Error('Course progress must be between 0 and 1.');
   const hours=credits*HOURS_PER_UNIT[unit];
   return {id,title,credits,unit,status,progress,hours,remainingHours:hours*(1-progress)};
  });
 }

 // Fits the student's weekly hours to the remaining work and returns the finishing week count (fractional).
 function weeksNeeded(hours,hoursPerWeek){return hours<=0?0:hours/hoursPerWeek;}

 /* Term schools: courses are finished inside terms, so the finish date is the end of the last term used.
    Courses keep the plan's order (the plan already respects prerequisites); a course is never split across terms. */
 function packTerms(courses,pace,termEnd){
  const capacity=pace.hoursPerWeek*pace.termWeeks,terms=[];
  let current={end:termEnd,hours:0,courses:[]};terms.push(current);
  const taking=courses.filter(course=>course.status==='in-progress'),planned=courses.filter(course=>course.status==='planned');
  for(const course of taking){current.hours+=course.remainingHours;current.courses.push(course.id);}
  for(const course of planned){
   if(current.courses.length&&current.hours+course.remainingHours>capacity){current={end:current.end+pace.termWeeks*WEEK,hours:0,courses:[]};terms.push(current);}
   current.hours+=course.remainingHours;current.courses.push(course.id);
  }
  return terms;
 }

 function status(requiredPerWeek,hoursPerWeek){
  if(requiredPerWeek<=hoursPerWeek)return 'on-track';
  if(requiredPerWeek<=hoursPerWeek*1.25)return 'tight';
  return 'behind';
 }

 /* plan({courses,pace,today}) -> weekly targets, state, projected finish and two re-plan options.
    today is 'YYYY-MM-DD' (the student's local date). */
 function plan(input){
  const pace=validatePace(input?.pace);if(!pace)throw Error('Add your weekly study hours first.');
  if(!validDate(input?.today))throw Error('A current date is required.');
  const courses=normalizeCourses(input.courses||[]),today=toTime(input.today);
  const taking=courses.filter(course=>course.status==='in-progress');
  const remainingHours=courses.reduce((sum,course)=>sum+course.remainingHours,0);
  const goal=pace.goalDate?toTime(pace.goalDate):null;
  const result={format:pace.format,hoursPerWeek:pace.hoursPerWeek,estimate:true,remainingHours:Math.round(remainingHours),courses:[],state:'on-track',reasons:[],finishDate:null,term:null,options:[]};
  if(!courses.length){result.state='no-courses';result.reasons.push('Mark a course in your plan as Taking now to get a weekly target.');return result;}

  // Current term window. Term schools: a deadline for Taking now courses. Self-paced terms (WGU-style
  // flat-rate terms): no course deadline, but we show how many units the student's hours could cover this term.
  let termEnd=null,weeksLeft=null;
  if(pace.termStart){
   const start=toTime(pace.termStart);let end=start+pace.termWeeks*WEEK;
   while(end<=today)end+=pace.termWeeks*WEEK; // rolls forward to the term in progress
   termEnd=end;weeksLeft=Math.max(1,Math.ceil((end-today)/WEEK));
   result.term={endDate:toDate(end-DAY),weeksLeft};
   if(pace.format==='self-paced'){
    let budget=pace.hoursPerWeek*Math.max(0,(end-today)/WEEK),units=0,unit=null;
    for(const course of courses){if(course.remainingHours>budget)break;budget-=course.remainingHours;units+=course.credits;unit=course.unit;}
    result.term.unitsWithinHours=round1(units);result.term.unit=unit||courses[0].unit;
    termEnd=null;weeksLeft=null; // self-paced courses have no term deadline
   }
  }

  // Weekly hours per Taking now course.
  const takingHours=taking.reduce((sum,course)=>sum+course.remainingHours,0);
  for(const course of courses){
   let target=null;
   if(course.status==='in-progress'){
    target=weeksLeft?course.remainingHours/weeksLeft:takingHours?pace.hoursPerWeek*course.remainingHours/takingHours:0;
   }
   result.courses.push({id:course.id,title:course.title,status:course.status,credits:course.credits,unit:course.unit,remainingHours:Math.round(course.remainingHours),weeklyHours:target===null?null:round1(target)});
  }

  // This term: can the Taking now courses be finished by the term end?
  let required=0;
  if(weeksLeft){
   required=takingHours/weeksLeft;
   const termState=status(required,pace.hoursPerWeek);
   if(termState!=='on-track')result.reasons.push('Your Taking now courses need about '+round1(required)+' hours a week to finish by '+result.term.endDate+'.');
   result.state=termState;
  }

  // Projected finish (an estimate).
  let finish;
  if(pace.format==='term'&&termEnd){
   const terms=packTerms(courses,pace,termEnd);finish=terms[terms.length-1].end-DAY;
  }else{
   finish=today+Math.ceil(weeksNeeded(remainingHours,pace.hoursPerWeek))*WEEK;
  }
  result.finishDate=toDate(finish);

  // Goal check and the hours a week that would meet it.
  if(goal!==null){
   const weeksToGoal=Math.max(0,(goal-today)/WEEK);
   const needed=weeksToGoal>0?Math.ceil(remainingHours/weeksToGoal):null;
   if(finish>goal){
    const goalState=needed!==null&&needed<=pace.hoursPerWeek*1.25?'tight':'behind';
    if(rank(goalState)>rank(result.state))result.state=goalState;
    result.reasons.push('At '+pace.hoursPerWeek+' hours a week, the estimate passes your goal date of '+pace.goalDate+'.');
   }
   if(needed!==null&&needed>LIMITS.maxHours&&finish>goal)result.reasons.push('Reaching that goal would take about '+needed+' hours a week, so a later goal is more realistic.');
   if(needed!==null&&needed<=LIMITS.maxHours&&needed!==pace.hoursPerWeek&&finish>goal)result.options.push({type:'more-hours',hoursPerWeek:needed,goalDate:pace.goalDate});
   if(finish>goal)result.options.push({type:'move-goal',hoursPerWeek:pace.hoursPerWeek,goalDate:result.finishDate});
  }
  if(result.options.length<2){
   // When on track, offer what a little more or less time would do, so the student can choose.
   const extra=Math.min(LIMITS.maxHours,pace.hoursPerWeek+Math.max(2,Math.round(pace.hoursPerWeek*.25)));
   if(extra>pace.hoursPerWeek&&!result.options.some(option=>option.type==='more-hours')){
    const faster=pace.format==='term'&&termEnd?packTerms(courses,{...pace,hoursPerWeek:extra},termEnd).pop().end-DAY:today+Math.ceil(weeksNeeded(remainingHours,extra))*WEEK;
    if(faster<finish)result.options.push({type:'more-hours',hoursPerWeek:extra,finishDate:toDate(faster)});
   }
   const fewer=Math.max(LIMITS.minHours,pace.hoursPerWeek-Math.max(2,Math.round(pace.hoursPerWeek*.25)));
   if(result.options.length<2&&fewer<pace.hoursPerWeek&&required<=fewer){
    const slower=pace.format==='term'&&termEnd?packTerms(courses,{...pace,hoursPerWeek:fewer},termEnd).pop().end-DAY:today+Math.ceil(weeksNeeded(remainingHours,fewer))*WEEK;
    result.options.push({type:'fewer-hours',hoursPerWeek:fewer,finishDate:toDate(slower)});
   }
  }
  result.options=result.options.slice(0,2);
  return result;
 }
 function rank(state){return ['on-track','tight','behind'].indexOf(state);}

 /* Assignments due in the 7 days starting today, soonest first. dueAt is epoch ms. */
 function dueThisWeek(assignments,today){
  if(!validDate(today))throw Error('A current date is required.');
  const start=toTime(today),end=start+WEEK;
  return (Array.isArray(assignments)?assignments:[]).filter(item=>Number.isSafeInteger(item?.dueAt)&&startOfDay(item.dueAt)>=start&&item.dueAt<end).sort((a,b)=>a.dueAt-b.dueAt);
 }

 /* An iCalendar file (RFC 5545) built on the device: one all-day event per due date and, optionally, one
    weekly all-day study reminder until the goal or estimated finish date. Dates are the student's local dates. */
 const icsText=value=>String(value??'').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g,'').replace(/\\/g,'\\\\').replace(/;/g,'\\;').replace(/,/g,'\\,').replace(/\r?\n/g,'\\n');
 const icsDate=value=>value.replace(/-/g,'');
 function icsFold(line){
  const parts=[];let current='',size=0;
  for(const char of line){const bytes=new TextEncoder().encode(char).length;if(size+bytes>(parts.length?74:75)){parts.push(current);current='';size=0;}current+=char;size+=bytes;}
  parts.push(current);return parts.join('\r\n ');
 }
 function calendarFile({items=[],study=null,stamp,origin='https://degreesteps.com'}={}){
  if(!Number.isSafeInteger(stamp)||stamp<0)throw Error('A creation time is required.');
  const dtstamp=new Date(stamp).toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'');
  const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//DegreeSteps//This week//EN','CALSCALE:GREGORIAN','METHOD:PUBLISH','X-WR-CALNAME:DegreeSteps'];
  const event=(uid,date,summary,description,extra=[])=>{const next=toDate(toTime(date)+DAY);lines.push('BEGIN:VEVENT','UID:'+uid+'@degreesteps.com','DTSTAMP:'+dtstamp,'DTSTART;VALUE=DATE:'+icsDate(date),'DTEND;VALUE=DATE:'+icsDate(next),...extra,'SUMMARY:'+icsText(summary),...(description?['DESCRIPTION:'+icsText(description)]:[]),'TRANSP:TRANSPARENT','END:VEVENT');};
  for(const item of (Array.isArray(items)?items:[]).slice(0,200)){
   if(!item||!validDate(item.date)||typeof item.id!=='string'||!/^[a-z0-9-]{1,64}$/i.test(item.id))continue;
   const title=text(item.title).slice(0,160)||'Assignment';
   event('due-'+item.id,item.date,'Due: '+title,[text(item.course).slice(0,160),'Due date you entered in DegreeSteps.',origin+'/assignment.html?id='+item.id].filter(Boolean).join('\n'));
  }
  if(study&&validDate(study.start)&&Number.isInteger(study.hoursPerWeek)&&study.hoursPerWeek>=LIMITS.minHours&&study.hoursPerWeek<=LIMITS.maxHours){
   const until=validDate(study.until)&&study.until>study.start?study.until:toDate(toTime(study.start)+51*WEEK);
   const last=Math.min(toTime(until),toTime(study.start)+103*WEEK);
   event('study-'+icsDate(study.start),study.start,'Study target: '+study.hoursPerWeek+' hours this week','Planning estimate from the hours you entered in DegreeSteps.\n'+origin+'/week.html',['RRULE:FREQ=WEEKLY;UNTIL='+icsDate(toDate(last))]);
  }
  lines.push('END:VCALENDAR');
  return lines.map(icsFold).join('\r\n')+'\r\n';
 }

 return Object.freeze({HOURS_PER_UNIT,LIMITS,validatePace,plan,dueThisWeek,calendarFile});
}));
