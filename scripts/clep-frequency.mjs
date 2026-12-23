/** Count verified CLEP matches on publication-ready degree plans. */
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';

const root=resolve(import.meta.dirname,'..');
const list=value=>Array.isArray(value)?value:[];

export function loadClepTitles(kit=JSON.parse(readFileSync(resolve(root,'content/pathway-kits/providers/clep.json'),'utf8'))){
  return Object.fromEntries(list(kit.courses).map(course=>[course.code,course.title]));
}

export function verifiedClepOptions(plan){
  const rows=[];
  for(const requirement of list(plan?.model?.requirements)){
    for(const option of list(requirement.options)){
      if(option?.provider==='CLEP'&&option.evidence==='published'&&typeof option.code==='string')rows.push({requirement,option});
    }
  }
  return rows;
}

export function selectClepExams(plans,titles=loadClepTitles()){
  const planFreq=new Map(),occurrences=new Map(),planSets=new Map();
  for(const plan of list(plans)){
    const exams=new Set();
    for(const {option} of verifiedClepOptions(plan)){
      occurrences.set(option.code,(occurrences.get(option.code)||0)+1);
      if(!planFreq.has(option.code))planFreq.set(option.code,new Set());
      planFreq.get(option.code).add(plan.id);
      exams.add(option.code);
    }
    planSets.set(plan.id,exams);
  }
  const ranked=[...planFreq.entries()].map(([code,ids])=>({
    code,title:titles[code]||code,plans:ids.size,occurrences:occurrences.get(code)||0
  })).sort((a,b)=>b.plans-a.plans||b.occurrences-a.occurrences||a.code.localeCompare(b.code));
  const first=ranked[0]||null;
  const co=new Map();
  if(first){
    for(const exams of planSets.values()){
      if(!exams.has(first.code))continue;
      for(const code of exams)if(code!==first.code)co.set(code,(co.get(code)||0)+1);
    }
  }
  const followOns=[...co.entries()].map(([code,plansWith])=>({
    code,title:titles[code]||code,plans:plansWith
  })).sort((a,b)=>b.plans-a.plans||a.code.localeCompare(b.code)).slice(0,2);
  return{
    planCount:list(plans).length,
    plansWithVerifiedClep:[...planSets.values()].filter(set=>set.size).length,
    verifiedOccurrences:[...occurrences.values()].reduce((sum,n)=>sum+n,0),
    ranked,first,followOns
  };
}

export function publishedClepMatch(plan,entry){
  if(entry?.provider!=='CLEP'||typeof entry.code!=='string')return null;
  const requirementIds=new Set(list(entry.requirementIds).concat(entry.requirementId?[entry.requirementId]:[]));
  for(const requirement of list(plan?.model?.requirements)){
    if(requirementIds.size&&!requirementIds.has(requirement.id))continue;
    const option=list(requirement.options).find(item=>item.provider==='CLEP'&&item.code===entry.code&&item.evidence==='published');
    if(option)return{requirement,option};
  }
  return null;
}
