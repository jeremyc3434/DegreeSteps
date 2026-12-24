/* Three questions about public plans. Answers live only in this dialog.
 * The regular finder and the longer quiz remain usable without this enhancement. */
(function () {
  'use strict';
  const trigger = document.querySelector('[data-home-match]');
  if (!trigger || typeof window.HTMLDialogElement?.prototype.showModal !== 'function') return;
  const dialog = document.createElement('dialog');
  dialog.id = 'home-match';
  dialog.setAttribute('aria-labelledby','hm-title');
  document.body.append(dialog);
  trigger.setAttribute('aria-haspopup','dialog');
  trigger.setAttribute('aria-controls',dialog.id);
  const levels = {bachelor:'Bachelor’s',associate:'Associate'};
  const modes = {online:'Online',campus:'On campus',either:'Either'};
  const priorities = {
    cost:['Spend less','the higher price in each range','complete cost estimates','Browse more by starting cost'],
    time:['Finish sooner','the longer timeline in each range','time estimates','Browse more by earliest finish'],
    outside:['Transfer more','the share you could take outside the school','outside course options','Browse more by outside credit share']
  };
  const money = new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0});
  const range = (r,format=String) => format(r.min)+(r.max===r.min?'':'–'+format(r.max));
  const label = n => n+' '+(n===1?'plan':'plans');
  const defaults = {level:'bachelor',subject:'',modality:'either',priority:''};
  const state = {...defaults};
  let data,engine,step=0,attempt=0;
  const node = (tag,cls,text) => {
    const el=document.createElement(tag);
    if(cls)el.className=cls;
    if(text!==undefined)el.textContent=text;
    return el;
  };
  function button(text,cls,onClick){
    const el=node('button',cls,text);
    el.type='button';
    el.addEventListener('click',onClick);
    return el;
  }
  function link(text,href,cls='hm-link'){
    const el=node('a',cls,text);
    el.href=href;
    return el;
  }
  function measure(event){
    try {window.DegreeGrowth?.track(event,'home');}catch{/* Optional measurement. */}
  }
  function finder(){
    const query=new URLSearchParams({level:state.level,confirm:'0',fit:'0'});
    if(state.priority)query.set('sort',state.priority);
    if(state.subject)query.set('subject',state.subject);
    if(state.modality!=='either')query.set('format',state.modality);
    return link(priorities[state.priority]?.[3]||'See more in the degree finder','/start.html?'+query);
  }
  function frame(title,number){
    step=number;
    const bar=node('div','hm-bar');
    if(step>1)bar.append(button('‹ Back','hm-back',()=>render(step-1)));
    if(step>=1&&step<=3)bar.append(node('span','hm-count',step+' of 3'));
    const close=button('×','hm-close',()=>dialog.close());
    close.setAttribute('aria-label','Close degree matches');
    bar.append(close);
    const body=node('div','hm-body');
    const heading=node('h2','',title);
    heading.id='hm-title';
    heading.tabIndex=-1;
    body.append(heading);
    dialog.replaceChildren(bar,body);
    if(!dialog.open)dialog.showModal();
    heading.focus({preventScroll:true});
    dialog.scrollTop=0;
    body.scrollTop=0;
    return body;
  }
  function context(){
    return [levels[state.level],data.subjects[state.subject]||'All subjects',
      step>2&&state.modality!=='either'?modes[state.modality]:''].filter(Boolean).join(' · ');
  }
  function choose(group,value,title,note){
    const option=button(title,'hm-option',()=>{
      state[group]=value;
      if(group==='subject')state.modality='either';
      render(step+1);
    });
    option.dataset.choice=value;
    if(note)option.append(node('small','',note));
    return option;
  }
  function interests(body){
    const tabs=node('div','hm-level');
    tabs.setAttribute('role','group');
    tabs.setAttribute('aria-label','Degree level');
    for(const [key,name] of Object.entries(levels)){
      const choice=button(name,'',()=>{
        state.level=key;
        for(const tab of tabs.children)tab.setAttribute('aria-pressed',String(tab===choice));
      });
      choice.setAttribute('aria-pressed',String(state.level===key));
      tabs.append(choice);
    }
    const grid=node('div','hm-subjects');
    for(const [key,name] of Object.entries(data.subjects))grid.append(choose('subject',key,name));
    grid.append(choose('subject','','Open to anything'));
    body.append(tabs,grid,link('Explore graduate degrees or licensed careers',trigger.href));
  }
  function formatChoices(body){
    const options=node('div','hm-options');
    for(const [key,name] of Object.entries(modes)){
      const n=engine.assess(data,{...state,modality:key}).filter(p=>!p.reviewPending).length;
      options.append(choose('modality',key,name,n?label(n)+' to explore':'No reviewed matches yet'));
    }
    body.append(options);
  }
  function goals(body){
    const options=node('div','hm-options');
    for(const [key,[name,,basis]] of Object.entries(priorities)){
      const {total,rankable}=engine.shortlist(data,{...state,priority:key});
      if(!total){
        body.querySelector('h2').textContent='No exact match yet';
        body.append(node('p','','Try another format or subject. Your current plan stays the same.'),
          button('Change format','hm-main',()=>render(2)),button('Change subject','hm-back',()=>render(1)),finder());
        return;
      }
      const option=choose('priority',key,name,rankable?label(rankable)+' with '+basis:'No comparable '+basis+' yet');
      option.disabled=!rankable;
      options.append(option);
    }
    body.append(options,finder());
  }
  function stat(p){
    if(state.priority==='cost')return range(p.estimate,n=>money.format(n));
    if(state.priority==='time')return range(p.duration)+' months';
    return Math.floor(100*p.outside/p.total)+'% outside';
  }
  function card(p,i){
    const box=node('details','hm-plan');
    box.open=i===0;
    const summary=node('summary');
    const rank=node('span','hm-rank',i+1);
    const heading=node('span','hm-program');
    heading.append(node('strong','',p.title),node('span','',p.school+' · '+modes[p.modality]));
    summary.append(rank,heading,node('strong','hm-stat',stat(p)));
    box.append(summary);
    const meta=node('div','hm-facts');
    if(state.priority!=='cost'&&p.estimate?.partial===false)meta.append(node('span','',range(p.estimate,n=>money.format(n))+' before aid'));
    if(state.priority!=='time'&&p.duration)meta.append(node('span','',range(p.duration)+' months'));
    if(p.outside)meta.append(node('span','',p.outside+' of '+p.total+' '+p.unitLabel+' through outside courses'));
    box.append(meta);
    if(!p.estimate||p.estimate.partial)box.append(node('p','hm-check','Some prices are missing. Check costs before choosing.'));
    if(p.caveats?.length){
      const conditions=node('details','hm-check');
      conditions.append(node('summary','','Program conditions'));
      for(const note of p.caveats)conditions.append(node('p','',note));
      box.append(conditions);
    }
    const actions=node('div','hm-actions');
    actions.append(link('Open this plan',p.builder+'&then=review','hm-main'),link('Details and sources',p.page));
    box.append(actions);
    box.addEventListener('toggle',()=>{
      if(box.open)for(const other of dialog.querySelectorAll('.hm-plan'))if(other!==box)other.open=false;
    });
    return box;
  }
  function results(body){
    const {plans,rankable}=engine.shortlist(data,state);
    if(!plans.length){
      body.querySelector('h2').textContent='No comparable plans yet';
      body.append(button('Choose another priority','hm-main',()=>render(3)),finder());
      return;
    }
    const [,method,basis]=priorities[state.priority];
    body.append(node('p','hm-method',rankable===1?'One plan has '+basis+'.':
      'We ranked '+label(rankable)+' by '+method+'.'));
    const cards=node('div','hm-cards');
    plans.forEach((p,i)=>cards.append(card(p,i)));
    body.append(cards,node('p','hm-note','Estimates exclude financial aid and prior coursework. Each school decides what transfers.'),
      finder(),button('Start over','hm-back',()=>{Object.assign(state,defaults);render(1);}));
    measure('guided_results');
    try {window.DegreeGrowth?.milestone?.('search');}catch{/* Keep results available. */}
  }
  function render(target){
    if(target<4)state.priority='';
    const body=frame(['','What do you want to study?','Where do you want to study?','What matters most?','Your degree matches'][target],target);
    if(target>1)body.append(node('p','hm-context',context()));
    [null,interests,formatChoices,goals,results][target](body);
  }
  async function open(){
    Object.assign(state,defaults);
    const ticket=++attempt;
    measure('guided_quiz_started');
    if(data){render(1);return;}
    frame('Finding degree options…',0);
    try{
      const [,response]=await Promise.all([import('./savings-assessment-engine.js'),
        fetch('/data/savings-assessment.json',{credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal:AbortSignal.timeout(10000)})]);
      if(!response.ok)throw Error();
      const catalog=await response.json();
      if(ticket!==attempt||!dialog.open)return;
      engine=window.DegreeSavingsAssessment;
      if(!engine?.shortlist||!engine.assess(catalog).length)throw Error();
      data=catalog;
      render(1);
    }catch{
      if(ticket!==attempt||!dialog.open)return;
      const body=frame('Try the degree finder',0);
      body.append(node('p','','We couldn’t load the quick questions.'),link('Browse degrees','/start.html','hm-main'),
        button('Try again','hm-back',open));
    }
  }
  trigger.addEventListener('click',event=>{
    if(event.defaultPrevented||event.button!==0||event.ctrlKey||event.metaKey||event.altKey||event.shiftKey)return;
    event.preventDefault();
    void open();
  });
  dialog.addEventListener('close',()=>{++attempt;if(trigger.isConnected)trigger.focus({preventScroll:true});});
}());
