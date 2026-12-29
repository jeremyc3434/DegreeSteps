/* Display planning ranges without changing a student's course or cost records. */
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.DegreePlanEstimateView=api;
}(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const list=value=>Array.isArray(value)?value:[];
  const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const finite=value=>typeof value==='number'&&Number.isFinite(value)&&value>=0;
  const textish=value=>typeof value==='string'&&value.trim();
  const valid=value=>value&&finite(value.min)&&finite(value.max)&&value.max>=value.min;
  const money=value=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0}).format(value);
  const number=value=>new Intl.NumberFormat('en-US',{maximumFractionDigits:1}).format(value);
  const range=(value,format)=>value.min===value.max?format(value.min):format(value.min)+'–'+format(value.max);
  function safeURL(value){try{const url=new URL(value);return url.protocol==='https:'&&!url.username&&!url.password?url.href:'';}catch{return '';}}
  function available(value){return value?.available===true&&['planning-range','partial-range'].includes(value.status)&&value.costs?.currency==='USD'&&value.costs.complete===false&&value.costs.scope==='known-remaining-course-charges-before-aid'&&valid(value.costs.knownRange)&&valid(value.timing?.outsideMonths)&&valid(value.timing?.universityTerms);}
  function hasPersonalAssumptions(settings){
    if(!settings||typeof settings!=='object')return false;
    const defaults={sophiaMonths:1,studyMonths:1,concurrency:1};
    const keys=['universityRate','universitySubscriptionTerms','fees','feesConfirmed','outsideBudget','unitsPerTerm','sophiaMonths','studyMonths','sophiaWeeks','studyWeeks','clepWeeks','concurrency','termWeeks','termCredits','modernStates','voucherConfirmed'];
    return keys.some(key=>Object.hasOwn(settings,key)&&settings[key]!==''&&settings[key]!==null&&settings[key]!==undefined&&settings[key]!==false&&(!Object.hasOwn(defaults,key)||Number(settings[key])!==defaults[key]))||['providerQuotes','providerMonths','providerWeeks'].some(key=>settings[key]&&typeof settings[key]==='object'&&Object.values(settings[key]).some(value=>value!==''&&value!==null&&value!==undefined));
  }
  // "How fast will you go?" Three finish times shown side by side, selectable without scripts.
  const unitWord=(system,count)=>(system==='competency-unit'?'competency unit':system==='quarter'?'quarter credit':'credit')+(count===1?'':'s');
  function termWord(label,months,count){
    const words=['zero','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve','thirteen','fourteen','fifteen','sixteen','seventeen','eighteen','nineteen','twenty'];
    // "3 eight-week sessions" reads more clearly than "3 8-week sessions".
    const base=months===6?'six-month term':/^(semester|trimester|quarter|term)$/i.test(label)?label.toLowerCase():String(label||'study period').replace(/^(\d{1,2})-(week|month)\b/,(match,count,unit)=>Number(count)<=20?words[Number(count)]+'-'+unit:match);
    return count===1?base:base+'s';
  }
  function paceChoices(value,studyNote=''){
    const pace=value.paceChoices,choices=list(pace?.choices);
    if(!pace||choices.length!==3||!choices.every(item=>finite(item?.months)))return '';
    const id='plan-pace-'+String(value.programId||'plan').toLowerCase().replace(/[^a-z0-9-]+/g,'-').slice(0,80);
    const term=count=>termWord(pace.termLabel,pace.termMonths,count),units=count=>unitWord(pace.creditSystem,count);
    const realistic=choices.filter(item=>item.realistic&&finite(item.total)&&finite(item.university?.total)&&finite(item.outside?.months));
    const months=count=>number(count)+' month'+(count===1?'':'s');
    const fastest=Math.max(...choices.map(item=>finite(item.fastestUniversityMonths)?item.fastestUniversityMonths:0));
    const assumed='<p class="plan-estimate-note">Time enrolled at the university, where tuition is billed. Outside courses come first.</p>';
    const notes=[];
    if(pace.billing==='paid-term')notes.push(pace.termMonths===6?'A started term is billed in full: finishing 4 months into a 6-month term costs the same as finishing in 6.':'A started '+term(1)+' is billed in full, so finishing partway through one costs the same as using all of it.');
    if(pace.billing==='per-credit')notes.push('Tuition is charged per credit, so pace mostly changes how long you study and any per-term fees, not tuition.');
    const subscriptions=list(pace.subscriptionProviders);
    if(subscriptions.length)notes.push(subscriptions.join(' and ')+(subscriptions.length===1?' bills':' bill')+' by the month, so finishing outside courses sooner costs less.');
    notes.push('Planning estimate, not a promise. Your real pace, start dates and course availability decide the timeline.');
    if(studyNote)notes.push(studyNote);
    // One closed disclosure keeps every caveat available without five repeated lines under the numbers.
    const notesHTML='<details class="plan-pace-notes"><summary>How this estimate works</summary>'+notes.map(item=>'<p class="plan-estimate-note">'+esc(item)+'</p>').join('')+'</details>';
    const time=pace.publishedTime,timeURL=time?safeURL(time.url):'';
    const publishedHTML=time&&timeURL&&finite(time.months)?'<p class="plan-estimate-note plan-pace-published">'+esc((time.school||'This school')+(time.statistic==='median'?' reports a median of '+time.months+' months to finish a '+(time.level==='master'?'master’s':'bachelor’s')+' degree':' says '+(time.level==='master'?'master’s':'bachelor’s')+' students finish in '+time.months+' months'+(time.qualifier==='or-less'?' or less':'')+' on average')+' (whole degree, all graduates, not only transfer students). ')+'<a href="'+esc(timeURL)+'" target="_blank" rel="noopener noreferrer">Source</a>'+(time.accessedOn?' <span>checked '+esc(time.accessedOn)+'</span>':'')+'</p>':'';
    if(!realistic.length)return '<section class="plan-pace" aria-label="How fast will you go?"><h3 class="plan-pace-title">How fast will you go?</h3><p class="plan-pace-none">6, 12 and 18 months at the university are not realistic at this school’s limits.</p>'+(fastest>0?'<p class="plan-estimate-note">At the highest load this estimate uses for this school, the university coursework takes about '+esc(months(Math.ceil(fastest-.000001)))+'.</p>':'')+publishedHTML+(studyNote?'<p class="plan-estimate-note">'+esc(studyNote)+'</p>':'')+'</section>';
    const selected=choices.some(item=>item.months===pace.defaultMonths&&item.realistic)?pace.defaultMonths:realistic[0].months;
    const label=item=>item.complete===false?'Known charges':'Planning estimate';
    const inputs=choices.map(item=>'<input type="radio" class="plan-pace-input plan-pace-input-'+item.months+'" name="'+id+'" id="'+id+'-'+item.months+'" value="'+item.months+'"'+(item.months===selected?' checked':'')+'>').join('');
    const options='<div class="plan-pace-options">'+choices.map(item=>'<label class="plan-pace-option plan-pace-option-'+item.months+'" for="'+id+'-'+item.months+'"><span>'+esc(months(item.months))+'</span><small>'+esc(realistic.includes(item)?(item.complete===false?'Known ':'')+money(item.total):'Not realistic')+'</small></label>').join('')+'</div>';
    const panels=choices.map(item=>{
      let body;
      if(realistic.includes(item)){
        const u=item.university,o=item.outside,uni=u.terms>0?number(u.terms)+' '+term(u.terms)+' · '+(u.terms===1?'':'about ')+number(u.unitsPerTerm)+' '+units(u.unitsPerTerm)+(u.terms===1?'':' each'):'No university coursework left';
        const outsideRow=o.months>0?'<div><dt>Outside courses first<small>'+esc(months(o.months)+' · about '+number(o.coursesPerMonth)+' course'+(o.coursesPerMonth===1?'':'s')+' a month')+'</small></dt><dd>'+esc(finite(o.cost)?money(o.cost):'Not all included')+'</dd></div>':'';
        body='<div class="plan-estimate-heading plan-pace-total"><span>'+esc(label(item)+' · '+months(item.months)+' at the university')+'</span><strong>'+esc(money(item.total))+'</strong></div><dl class="plan-estimate-breakdown plan-pace-breakdown"><div><dt>University tuition &amp; fees<small>'+esc(uni)+'</small></dt><dd>'+esc(money(u.total))+'</dd></div>'+outsideRow+'</dl><p class="plan-estimate-note">'+esc(o.months>0&&u.terms>0?'About '+months(Math.round(item.elapsedMonths))+' in total: '+months(o.months)+' of outside courses, then about '+months(Math.round(item.universityMonths))+' at the university':'About '+months(Math.round(item.elapsedMonths))+' in total')+(item.complete===false?'. Some outside course prices are not included':'')+'.</p>';
      }else{
        const reason=finite(item.fastestUniversityMonths)?'Finishing the university coursework in '+months(item.months)+' would need more than '+number(pace.unitMax)+' '+units(pace.unitMax)+' per '+term(1)+', the highest load this estimate uses for this school. The fastest is about '+months(Math.ceil(item.fastestUniversityMonths-.000001))+'.':'The university coursework does not fit in this time at this school’s limits.';
        body='<p class="plan-pace-none">Not realistic at this school’s limits</p><p class="plan-estimate-note">'+esc(reason)+'</p>';
      }
      return '<div class="plan-pace-panel plan-pace-panel-'+item.months+'">'+body+'</div>';
    }).join('');
    return '<fieldset class="plan-pace"><legend class="plan-pace-title">How fast will you go?</legend>'+assumed+inputs+options+panels+publishedHTML+notesHTML+'</fieldset>';
  }
  function render(value,{compact=false}={}){
    if(!available(value))return '';
    const costs=value.costs,timing=value.timing,known=range(costs.knownRange,money),outside=range(timing.outsideMonths,number)+' months';
    const terms=range(timing.universityTerms,number)+' '+(timing.universityTermMonths===6?'six-month terms':timing.termLabel==='semester'?'semesters':timing.termLabel==='trimester'?'trimesters':timing.termLabel==='term'?'terms':'study periods');
    // The compact (worksheet) view uses the same name and definition as plan pages, the finder and the planner.
    const heading=value.status==='partial-range'?'Known charges so far':compact?'Planning estimate':'Tuition, courses & listed fees';
    const basis=compact?'Before aid · covers tuition, listed fees and '+(value.status==='partial-range'?'priced ':'')+'outside courses':'Published-price planning range · Before aid';
    const studyNote='Study pace is an assumption. Scheduling and transcript processing can add time; living costs are separate.';
    const schedule=value.rateSchedule,scheduleHTML=schedule&&textish(schedule.callout)?'<p class="plan-estimate-callout">'+esc(schedule.callout)+'</p>':'';
    const alternates=list(value.alternateRates).filter(item=>item&&textish(item.label)&&valid(item.knownRange));
    const alternateHTML=alternates.length?'<div class="plan-estimate-alternates">'+alternates.map(item=>'<p class="plan-estimate-note"><strong>'+esc(item.label)+'</strong> '+esc(range(item.knownRange,money))+'. '+esc(item.summary||'')+' '+esc(item.caveat||'')+'</p>').join('')+'</div>':'';
    const overview='<div class="plan-estimate-heading"><span>'+esc(heading)+'</span><strong>'+esc(known)+'</strong></div><p class="plan-estimate-basis">'+esc(basis)+'</p>'+scheduleHTML+alternateHTML+(value.rateScope?'<p class="plan-estimate-note">'+esc(value.rateScope)+'</p>':'')+(value.status==='partial-range'?'<p class="plan-estimate-note">'+(compact?'Known charges so far. Some selected course prices are not included'+(list(costs.providerBreakdown).some(item=>!valid(item.cost))?': '+esc(list(costs.providerBreakdown).filter(item=>!valid(item.cost)).map(item=>item.provider).join(', ')):'')+'.':'Some selected course prices are not included.')+'</p>':'')+'<dl class="plan-estimate-times"><div><dt>Outside coursework</dt><dd>'+esc(outside)+'</dd></div><div><dt>University coursework</dt><dd>'+esc(terms)+'</dd></div></dl>'+(compact?'<p class="plan-estimate-note">'+studyNote+'</p>':'');
    const paceHTML=compact?'':paceChoices(value,studyNote)||'<p class="plan-estimate-note">'+esc(studyNote)+'</p>';
    if(compact)return '<section class="plan-estimate plan-estimate-compact" aria-label="Your remaining cost and study range">'+overview+'<button type="button" class="button ghost small" data-action="cost-time">See cost & timing</button></section>';
    const breakdown=[['University tuition',costs.universityTuition],['Listed university fees',costs.universityFees],['Outside courses',costs.outsideCourses]].filter(([,amount])=>valid(amount));
    const providers=list(costs.providerBreakdown).map(item=>'<tr><th scope="row">'+esc(item.provider)+(item.provider==='UPI Study'&&item.priceLabel?'<small class="plan-estimate-provider-basis">'+esc(item.priceLabel)+'</small>':'')+'</th><td>'+esc(item.courses)+'</td><td>'+esc(valid(item.cost)?range(item.cost,money):'Not included')+'</td></tr>').join('');
    const sources=list(value.sources).slice(0,25).map(source=>{const url=safeURL(source.url);return url?'<li><a href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">'+esc(source.title)+'</a>'+(source.checkedOn?' <span>Reviewed '+esc(source.checkedOn)+'</span>':'')+'</li>':'';}).join('');
    return '<section class="plan-estimate" aria-label="Your remaining cost and study range">'+overview+paceHTML+'<details class="plan-estimate-details"><summary>Rates, pace assumptions &amp; exclusions</summary><dl class="plan-estimate-breakdown">'+breakdown.map(([label,amount])=>'<div><dt>'+esc(label)+'</dt><dd>'+esc(range(amount,money))+'</dd></div>').join('')+'</dl>'+(providers?'<table><caption>Selected outside courses still to take</caption><thead><tr><th scope="col">Provider</th><th scope="col">Courses</th><th scope="col">Cost range</th></tr></thead><tbody>'+providers+'</tbody></table>':'')+'<h3>Pace used in this example</h3><ul>'+list(timing.assumptions).map(item=>'<li>'+esc(item)+'</li>').join('')+'</ul><h3>What this range leaves out</h3><ul>'+list(costs.missing).map(item=>'<li>'+esc(item)+'</li>').join('')+'</ul><ul>'+list(value.notes).map(item=>'<li>'+esc(item)+'</li>').join('')+'</ul>'+(sources?'<h3>Published rates and sources</h3><ul class="plan-estimate-sources">'+sources+'</ul>':'')+'</details></section>';
  }
  return Object.freeze({render,available,hasPersonalAssumptions});
}));
