/** Crawl and citation assets generated with the public site. Counts come from published plans. */
import {isExcludedSchool} from './build-school-transfer-maps.mjs';

export const BENCHMARK_PATH='/transfer-credit-benchmark/';
export const BENCHMARK_DATA_PATH='/data/transfer-credit-benchmark.json';

export const AI_CITATION_CRAWLERS=[
  'OAI-SearchBot',
  'ChatGPT-User',
  'GPTBot',
  'PerplexityBot',
  'ClaudeBot',
  'Claude-User',
  'anthropic-ai',
  'Google-Extended',
  'Googlebot',
  'Bingbot',
  'Applebot-Extended'
];

const PRIVATE_DISALLOWS=[
  '/portal.html','/plan.html','/account.html','/saved.html','/guided.html','/audit.html',
  '/start.html','/request-plan.html','/admin.html','/coverage.html','/ui-demo.html','/api/','/auth/'
];

export function robotsTxt(origin){
  const rules=['Allow: /','Allow: /llms.txt',...PRIVATE_DISALLOWS.map(path=>'Disallow: '+path)].join('\n');
  const groups=['User-agent: *',rules];
  for(const agent of AI_CITATION_CRAWLERS)groups.push('User-agent: '+agent,rules);
  return groups.join('\n\n')+'\n\nSitemap: '+origin+'/sitemap.xml\n';
}

export const FOUNDER_PATH='/authors/jeremy-collins/';
export const FOUNDER_BIO='Jeremy Collins founded DegreeSteps. He earned his Doctor of Business Administration (DBA) from South College in 12 months. He built DegreeSteps to map verified transfer-credit paths from CLEP, Sophia, Study.com, StraighterLine, and accredited competency-based and online programs into clear, step-by-step degree plans.';

export function founderPersonSchema(origin){
  return {
    '@context':'https://schema.org',
    '@type':'Person',
    '@id':origin+FOUNDER_PATH+'#person',
    name:'Jeremy Collins',
    jobTitle:'Founder',
    url:origin+FOUNDER_PATH,
    description:FOUNDER_BIO,
    alumniOf:{'@type':'CollegeOrUniversity',name:'South College'},
    worksFor:{'@id':origin+'/#organization'}
  };
}

export function organizationSchema(origin){
  return {
    '@context':'https://schema.org',
    '@type':'Organization',
    '@id':origin+'/#organization',
    name:'DegreeSteps',
    url:origin+'/',
    logo:origin+'/apple-touch-icon.png',
    email:'hello@degreesteps.com',
    founder:{'@type':'Person','@id':origin+FOUNDER_PATH+'#person',name:'Jeremy Collins',url:origin+FOUNDER_PATH},
    description:'DegreeSteps helps students compare affordable courses, potential transfer credit, and flexible college plans. A receiving school decides each credit award.'
  };
}

export function websiteSchema(origin){
  return {
    '@context':'https://schema.org',
    '@type':'WebSite',
    '@id':origin+'/#website',
    name:'DegreeSteps',
    url:origin+'/',
    publisher:{'@id':origin+'/#organization'},
    inLanguage:'en'
  };
}

export function faqSchema(items){
  return {
    '@context':'https://schema.org',
    '@type':'FAQPage',
    mainEntity:items.map(([question,answer])=>({'@type':'Question',name:question,acceptedAnswer:{'@type':'Answer',text:String(answer).replace(/<[^>]+>/g,'').replace(/\s+/g,' ').trim()}}))
  };
}

export function educationalProgramSchema(plan,origin){
  const mode=plan.format==='On campus'?'onsite':'online';
  return {
    '@context':'https://schema.org',
    '@type':'EducationalOccupationalProgram',
    name:plan.degree||plan.shortTitle||plan.title,
    description:plan.seoDescription||plan.description,
    url:origin+plan.path,
    educationalProgramMode:mode,
    provider:{'@type':'CollegeOrUniversity',name:plan.school}
  };
}

export function collegeSchema({name,url,description}){
  return {
    '@context':'https://schema.org',
    '@type':'CollegeOrUniversity',
    name,
    ...(url?{url}:{}),
    ...(description?{description}:{})
  };
}

const schoolSlug=value=>String(value||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/&/g,'and').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');

export function schoolPublicPath(school,landings){
  for(const landing of landings?.values?.()||[]){
    if(landing.school===school||landing.planSchool===school)return '/schools/'+landing.slug+'/';
  }
  return '/schools/'+schoolSlug(school)+'/';
}

function uniqueNumbers(values){
  return [...new Set(values.filter(value=>Number.isFinite(value)))].sort((a,b)=>a-b);
}

function rangeLabel(values,unit){
  const nums=uniqueNumbers(values);
  if(!nums.length)return 'Not published on these plans';
  if(nums.length===1)return nums[0]+' '+unit;
  return nums[0]+'–'+nums[nums.length-1]+' '+unit;
}

function collectProviders(plan){
  const collect=section=>[...(section.entries||[]),...(section.children||[]).flatMap(collect)];
  return (plan.view?.sections||[]).flatMap(collect).filter(entry=>entry.provider&&entry.provider!=='University').map(entry=>entry.provider);
}

export function buildTransferCreditBenchmark({publicPlans,transferIndex,schoolLandings,schoolPages=new Set()}){
  const maps=new Map((transferIndex?.schools||[]).map(school=>[school.schoolName,school]));
  const bySchool=new Map();
  for(const plan of publicPlans){
    if(isExcludedSchool(plan.school))continue;
    if(!bySchool.has(plan.school))bySchool.set(plan.school,[]);
    bySchool.get(plan.school).push(plan);
  }
  const schools=[...bySchool.entries()].map(([school,plans])=>{
    const map=maps.get(school);
    const units=[...new Set(plans.map(plan=>plan.unit))];
    const unit=units.length===1?units[0]:units.join(' / ');
    const landing=[...(schoolLandings?.values?.()||[])].find(item=>item.school===school||item.planSchool===school);
    const hub=schoolPublicPath(school,schoolLandings);
    const hubExists=schoolPages.has(hub)||Boolean(landing);
    const mapProviders=Object.keys(map?.providers||{}).sort((a,b)=>a.localeCompare(b));
    const planProviders=[...new Set(plans.flatMap(collectProviders))].sort((a,b)=>a.localeCompare(b));
    const providers=mapProviders.length?mapProviders:planProviders;
    const checked=[map?.latestCheckedOn,...plans.map(plan=>plan.checkedOn)].filter(Boolean).sort().at(-1)||null;
    return {
      school,
      shortName:landing?.shortName||school,
      schoolPath:hubExists?hub:null,
      plansPath:'/programs.html?school='+encodeURIComponent(school),
      publishedPlanCount:plans.length,
      unit,
      outsideMin:Math.min(...plans.map(plan=>plan.outside)),
      outsideMax:Math.max(...plans.map(plan=>plan.outside)),
      universityMin:Math.min(...plans.map(plan=>plan.university)),
      universityMax:Math.max(...plans.map(plan=>plan.university)),
      residency:uniqueNumbers(plans.map(plan=>plan.model?.institutionMinCredits)),
      residencyLabel:rangeLabel(plans.map(plan=>plan.model?.institutionMinCredits),unit),
      transferCeiling:uniqueNumbers(plans.map(plan=>plan.model?.externalMaxCredits)),
      transferCeilingLabel:rangeLabel(plans.map(plan=>plan.model?.externalMaxCredits),unit),
      equivalencyCount:map?.equivalencyCount??0,
      providers,
      checkedOn:checked,
      plans:plans.map(plan=>({title:plan.shortTitle||plan.degree,path:plan.path,outside:plan.outside,university:plan.university,total:plan.total,unit:plan.unit,format:plan.format})).sort((a,b)=>a.title.localeCompare(b.title))
    };
  }).sort((a,b)=>b.publishedPlanCount-a.publishedPlanCount||a.school.localeCompare(b.school));

  const providers=[...new Set(schools.flatMap(school=>school.providers))].sort((a,b)=>a.localeCompare(b));
  const dates=schools.map(school=>school.checkedOn).filter(Boolean).sort();
  return {
    kind:'degreesteps-transfer-credit-benchmark',
    version:1,
    path:BENCHMARK_PATH,
    dataPath:BENCHMARK_DATA_PATH,
    schoolCount:schools.length,
    publishedPlanCount:schools.reduce((sum,school)=>sum+school.publishedPlanCount,0),
    equivalencyCount:schools.reduce((sum,school)=>sum+school.equivalencyCount,0),
    providers,
    checkedOn:dates.at(-1)||null,
    excludedSchools:['Lone Star College','University of New Hampshire College of Professional Studies'],
    schools
  };
}

export function renderLlmsTxt({origin,benchmark,guides=[]}){
  const schoolLines=benchmark.schools.map(school=>{
    const href=origin+(school.schoolPath||school.plansPath);
    const outside=school.outsideMin===school.outsideMax?school.outsideMin+' '+school.unit:school.outsideMin+'–'+school.outsideMax+' '+school.unit;
    return '- ['+school.school+']('+href+'): '+school.publishedPlanCount+' published plan'+(school.publishedPlanCount===1?'':'s')+'; proposed outside credit '+outside+'.';
  }).join('\n');
  const guideLines=guides.slice(0,8).map(guide=>'- ['+guide.title+']('+origin+'/guides/'+guide.slug+'/)'+(guide.description?': '+guide.description:'')).join('\n');
  return [
    '# DegreeSteps',
    '',
    '> DegreeSteps ('+origin+') publishes source-linked degree plans that show proposed outside courses, remaining university work, and the school rules behind each route. A receiving school decides admission and credit.',
    '',
    'DegreeSteps currently covers '+benchmark.schoolCount+' schools with '+benchmark.publishedPlanCount+' published degree plans. Verified transfer-map equivalencies: '+benchmark.equivalencyCount+'. Credit providers that appear in those maps include '+benchmark.providers.join(', ')+'.',
    '',
    'Lone Star College and the University of New Hampshire College of Professional Studies are outside this published-plan set.',
    '',
    '## Catalog',
    '',
    '- [Degree plan catalog]('+origin+'/degree-plans/): '+benchmark.publishedPlanCount+' published plans at '+benchmark.schoolCount+' schools.',
    '- [Plan finder]('+origin+'/programs.html): available degree templates.',
    '- [Transfer Credit Benchmark]('+origin+BENCHMARK_PATH+'): school-by-school comparison of published plans, outside-credit ranges, residency, and verified providers.',
    '- [Credits you already have]('+origin+'/credit-matcher/): match Sophia, Study.com, CLEP, StraighterLine, and other listed credits to published degree plans.',
    '- [Benchmark data]('+origin+BENCHMARK_DATA_PATH+'): machine-readable copy of the same figures.',
    '- [School resources]('+origin+'/schools/): school hubs and transfer notes.',
    '- [Transfer course directory]('+origin+'/transfer/): outside courses and the published plans that list them.',
    '- [Credit sources]('+origin+'/credit-sources/): provider profiles.',
    '',
    '## Schools with published plans',
    '',
    schoolLines,
    '',
    '## Guides',
    '',
    guideLines||('- [How transfer credit works]('+origin+'/guides/how-transfer-credit-works/)\n- [ACE, NCCRS and accreditation]('+origin+'/guides/ace-nccrs-and-accreditation/)\n- [Compare transfer credit sources]('+origin+'/guides/compare-transfer-credit-sources/)'),
    '- [Research]('+origin+'/research/)',
    '- [Common questions]('+origin+'/faq/)',
    '',
    '## Optional',
    '',
    '- [Sitemap]('+origin+'/sitemap.xml)',
    '- [About]('+origin+'/about/)',
    ''
  ].filter((line,index,all)=>line!==''||all[index-1]!=='').join('\n');
}
