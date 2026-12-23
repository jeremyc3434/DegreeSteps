/** Build-time markup for school votes and Phase 1 credit-posting signals. */
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const slug=value=>String(value||'').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,80);

export function creditPostCourseKey(provider,code){
  const key=slug(provider)+':'+String(code||'').toLowerCase().replace(/[^a-z0-9]/g,'').slice(0,40);
  return /^[a-z0-9][a-z0-9-]{0,79}:[a-z0-9]{1,40}$/.test(key)?key:'';
}

export function schoolVoteMarkup(schoolId){
  if(!schoolId||!/^[a-z0-9][a-z0-9-]{0,79}$/.test(schoolId))return '';
  return '<div class="school-vote" data-school-vote data-vote-school="'+esc(schoolId)+'">'+
    '<p class="school-vote-summary" data-school-vote-summary>Be the first student to rate this school</p>'+
    '<div class="school-vote-actions">'+
    '<button type="button" class="school-vote-btn" data-vote="up" aria-pressed="false">Recommend</button>'+
    '<button type="button" class="school-vote-btn" data-vote="down" aria-pressed="false">Flag concern</button>'+
    '</div>'+
    '<details class="school-vote-about"><summary>How student votes work</summary>'+
    '<p>One vote per browser. You can change or clear it. Votes never change a college rating, and no account is required.</p>'+
    '</details><p class="school-vote-status" role="status"></p></div>';
}

export function creditPostSignalMarkup(schoolId,courseKeys=[]){
  if(!schoolId||!/^[a-z0-9][a-z0-9-]{0,79}$/.test(schoolId))return '';
  const keys=[...new Set((courseKeys||[]).filter(Boolean))];
  return '<p class="credit-post-signal" data-credit-post-signal data-school-id="'+esc(schoolId)+'"'+(keys.length?' data-course-keys="'+esc(keys.join(','))+'"':'')+' hidden></p>';
}

export function planCourseKeys(plan){
  const collect=section=>[...(section?.entries||[]),...(section?.children||[]).flatMap(collect)];
  return [...new Set((plan?.view?.sections||[]).flatMap(collect).filter(entry=>entry.provider&&entry.provider!=='University'&&entry.code).map(entry=>creditPostCourseKey(entry.provider,entry.code)).filter(Boolean))];
}

export function schoolIdForName(rankings,name){
  const schools=rankings?.schools||[];
  const exact=schools.find(school=>school.name===name||school.displayName===name);
  if(exact?.id)return exact.id;
  const alias=schools.find(school=>(school.aliases||[]).includes(name));
  return alias?.id||'';
}

export function schoolIdForPath(schoolPages,path,rankings){
  const ids=schoolPages?.ids||schoolPages||{};
  const rankingIds=new Set((rankings?.schools||[]).map(school=>school.id));
  const matches=Object.entries(ids).filter(([id,href])=>href===path&&rankingIds.has(id)).map(([id])=>id);
  return matches.sort((a,b)=>a.length-b.length||a.localeCompare(b))[0]||'';
}

export function schoolIdForLanding(rankings,schoolPages,path,name){
  return schoolIdForName(rankings,name)||schoolIdForPath(schoolPages,path,rankings);
}
