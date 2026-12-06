/** Requirements-only editorial starters. This never publishes an approved academic pathway or recommends a course. */
import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import Starter from '../dist/plan-starter.js';
import {buildLibertyAAStarterScenarios} from './liberty-aa-starter-scenarios.mjs';
import {loadOutlineStarters} from './pathway-factory/outline-starters.mjs';

const root=resolve(import.meta.dirname,'..');
const read=async path=>JSON.parse(await readFile(resolve(root,path),'utf8'));
const list=value=>Array.isArray(value)?value:[];
const policy=(value,sourceUrl)=>({value,sourceUrl,status:'published'});
const reviewedReplacements=new Map([
  ['seed-liberty-accounting-aa-online','curriculum-liberty-accounting-aa-online-univ104'],
  ['seed-liberty-apologetics-aa-online','curriculum-liberty-apologetics-aa-online-univ104'],
  ['seed-liberty-religion-aa-online','curriculum-liberty-religion-aa-online-univ104']
]);

/** The catalog calls its GEC courses featured choices. Keep those choices in
 * source notes instead of turning every featured course into a requirement. */
export async function buildTESUInternationalBusinessStarter(){
  const [program,review,school]=await Promise.all([
    read('content/pathway-kits/tesu/programs/bs-international-business.json'),
    read('content/pathway-kits/tesu/international-business-review-2026-12-05.json'),
    read('content/pathway-kits/tesu/school.json')
  ]);
  assert.equal(program.totalCredits,120);
  const source=review.sources.find(item=>item.id===review.degreeSourceId),sourceUrl=source.url;
  const references=new Map([...school.sources,...list(program.sources)].map(item=>[item.id,item]));
  const row=(id,title,credits,section,details,extra={})=>({id,title,credits,section,upperLevel:false,requiredAtUniversity:false,sourceUrl,...(details?{details}:{}),...extra});
  const requirements=[
    row('sos1100','Fact, Fiction, or Fake? Information Literacy Today',3,'General education: Intellectual and practical skills','This named TESU requirement remains distinct from the other featured general-education choices.',{code:'SOS-1100',requiredAtUniversity:true}),
    row('intellectual-practical-choices','Other intellectual and practical skills',12,'General education: Intellectual and practical skills','The published area totals 15 credits, including SOS-1100 above. Its other featured courses are ENC-1010, ENC-1020, COM-2090 and MAT-1210. Other approved courses may satisfy the area; the four featured courses have not been selected. Composition and business prerequisites still apply.'),
    row('civic-global-choices','Civic and global leadership',9,'General education: Civic and global leadership','The catalog features SOC-1010, ETH-2200 and POS-1100 as a guide. Choose courses that meet the published area rules; these are not three mandatory course recommendations.'),
    row('human-cultures-choices','Knowledge of human cultures',15,'General education: Knowledge of human cultures','The catalog features SOC-2100, HIS-1130 and FIL-1100 plus two choices from SOC-2910, HIS-1140, HIS-1210, HUM-1030 and PHI-1300. Other approved humanities and social-science courses may also apply. Do not count a course twice.'),
    row('scientific-knowledge-choices','Scientific knowledge',6,'General education: Scientific knowledge','EAS-1010 and BIO-2080 are featured choices, not required recommendations. Choose courses that satisfy the published Scientific Knowledge area.')
  ];
  const core=program.requirements.filter(item=>item.group==='business-core');
  assert.equal(core.length,14);assert.equal(core.reduce((n,item)=>n+item.credits,0),42);
  for(const item of core)requirements.push(row(item.id,item.title,item.credits,'Professional business requirements',list(item.notes?[item.notes]:[]).join(' '),{code:item.code,upperLevel:item.upper===true,requiredAtUniversity:item.institutionalOnly===true}));
  requirements.push(row('international-business-introduction','Introduction to International Business',3,'International Business area of study','The official requirement is marked “-TRSFR REQ.” No TESU course or receiving-course code is invented. A course from another college or provider must satisfy the requirement.',{transferRequired:true}));
  for(const code of ['ECO-4900','FIN-3340']){
    const item=program.requirements.find(item=>item.code===code);assert(item);
    requirements.push(row(item.id,item.title,item.credits,'International Business area of study','The area requires at least 12 upper-level credits in total. Named courses and transferred electives must satisfy that rule together.',{code:item.code,upperLevel:true,requiredAtUniversity:item.institutionalOnly===true}));
  }
  requirements.push(row('international-business-electives','International Business electives',9,'International Business area of study','These nine credits are marked “-TRSFR REQ.” in the catalog. Choose applicable outside courses; no university course is recommended. At least 12 of the 18 area-of-study credits must be upper level. The two named area courses account for six upper-level credits.',{transferRequired:true}));
  requirements.push(row('free-electives','Free electives',15,'Electives','Use applicable, nonduplicative credit while meeting the degree’s grade, upper-level and residency requirements. No elective course has been selected.'));
  const policies={};
  for(const field of ['externalMaxCredits','institutionMinCredits','alternativeMaxCredits','upperMinCredits']){
    const fact=program.modelFields.policyEvidence[field];assert(Number.isFinite(fact?.value));
    const address=list(fact.sourceIds).map(id=>references.get(id)?.url).find(Boolean);assert(address);
    policies[field]=policy(fact.value,address);
  }
  const snapshot=Starter.normalize({kind:'degree-plan-starter',version:1,schoolId:'tesu',schoolName:school.name,programId:program.modelId,programName:program.title,catalogYear:program.catalog,modality:'online',level:'bachelor',creditSystem:'semester',totalCredits:120,sourceUrl,
    details:'Official 120-credit requirements outline. Twelve area-of-study credits require transfer courses and remain unselected. The area needs 12 upper-level credits, the professional business block at least three, and the combined blocks at least 18. This uses the standard nonmilitary 15-credit TESU residency route: 105 overall outside credits and a separate 90-credit combined noncollegiate ceiling. Edison Accelerate and military alternatives are separate scenarios. Featured general-education courses remain choices; no course selections or student awards are implied.',
    requirements,policies,choices:[]});
  assert.equal(snapshot.requirements.reduce((n,item)=>n+item.credits,0),120);
  assert.equal(snapshot.requirements.filter(item=>item.transferRequired).reduce((n,item)=>n+item.credits,0),12);
  return{id:'seed-tesu-international-business',snapshot};
}

export async function buildPlanStarters(){
  const [uiu,uiuSchool,cumberlands,cumberlandsSchool]=await Promise.all([
    read('content/pathway-kits/upper-iowa/programs/bsba-general-business-120-fayette.json'),
    read('content/pathway-kits/upper-iowa/school.json'),
    read('content/pathway-kits/cumberlands/reviews/cumberlands-campus-business-components-2026-11-29.json'),
    read('content/pathway-kits/cumberlands/school.json')
  ]);
  const uiuSources=new Map([...uiuSchool.sources,...list(uiu.sources)].map(source=>[source.id,source]));
  const ucSources=new Map(cumberlandsSchool.sources.map(source=>[source.id,source]));
  const source=(index,ids,fallback)=>list(ids).map(id=>index.get(id)?.url).find(Boolean)||fallback;
  const uiuUrl='https://uiu.edu/academics/programs/business-administration/';
  const ucUrl='https://www.ucumberlands.edu/academics/undergraduate/business-administration';
  const categoryTitles={
    'human-values-cultural-perspectives':'Human Values and Cultural Perspectives',
    'quantitative-reasoning':'Quantitative Reasoning',science:'Science',
    'social-science':'Social Science','civics-ethics-citizenship':'Civics, Ethics and Citizenship',
    'creative-expression':'Creative Expression'
  };
  const uiuRequirements=uiu.requirements.filter(row=>!['additional-electives','general-business-emphasis'].includes(row.group)).map(row=>{
    const category=categoryTitles[row.group],statistics=row.id==='math-220';
    return {
      id:row.id,
      ...(!category&&!statistics&&row.code?{code:row.code}:{}),
      title:category||(statistics?'Business statistics requirement':row.title),credits:row.credits,
      section:row.category==='general'?'General education':row.group==='bsba-core'?'Business Administration core':'Business core',
      upperLevel:row.upper===true,requiredAtUniversity:row.institutionalOnly===true,
      sourceUrl:source(uiuSources,row.sourceIds,uiuUrl),
      ...((category||statistics||row.notes)?{details:category?'Choose an eligible course from this published general education category. Major prerequisites must also be satisfied.':statistics?'The published business core permits BA 256 or MATH 220. No course has been selected.':row.notes}:{})
    };
  });
  uiuRequirements.push({id:'general-business-emphasis',title:'General Business emphasis',credits:12,section:'General Business emphasis',upperLevel:true,requiredAtUniversity:false,sourceUrl:uiuUrl,details:'Choose four 300- or 400-level courses in ACCT, BA, ECON, FIN, HSA, MKT, SA or SCM; at least two must be at the 400 level. Choices must be distinct from courses already used in the degree. No course has been selected.'});
  uiuRequirements.push({id:'additional-electives',title:'Additional elective credits',credits:30,section:'Electives',upperLevel:false,requiredAtUniversity:false,sourceUrl:source(uiuSources,['upper-iowa-campus-dmacc120-guide-2026'],uiuUrl),details:'This is the published 30-credit balance in the traditional 120-credit General Business guide. Choose applicable, nonduplicative electives while meeting the degree’s upper-level and residency rules. No course has been selected.'});
  assert.equal(uiuRequirements.reduce((sum,row)=>sum+row.credits,0),120);
  const uiuPolicies=Object.fromEntries(Object.entries(uiu.modelFields.policyEvidence).filter(([name,fact])=>['externalMaxCredits','institutionMinCredits','upperMinCredits','alternativeMaxCredits','lowerDivisionTransferMaxCredits','upperDivisionTransferMaxCredits'].includes(name)&&Number.isFinite(fact.value)).map(([name,fact])=>[name,policy(fact.value,source(uiuSources,fact.sourceIds,uiuUrl))]));
  uiuPolicies.majorMinInstitutionCredits={value:null,status:'unknown'};
  const upperIowa=Starter.normalize({
    kind:'degree-plan-starter',version:1,schoolId:'upper-iowa',schoolName:'Upper Iowa University',
    programId:'upper-iowa-bsba-general-business-120-fayette',programName:'Business Administration, B.S. — General Business',
    catalogYear:'2025–2026 catalog / March 2026 traditional guide',modality:'campus',level:'bachelor',creditSystem:'semester',totalCredits:120,sourceUrl:uiuUrl,
    details:'Traditional 120-credit Fayette campus outline, separate from the 90-credit Express degree. Sources disagree on BA 302/203 and BA 374/274; the published requirement numbers are retained without assuming equivalent transfer awards. Current degree-policy and registration questions remain open. A one-year finish is not established.',
    requirements:uiuRequirements,policies:uiuPolicies,choices:[]
  });

  const ucRequirements=cumberlands.components.map(component=>{
    const descriptions=[component.constraintQuote];
    if(component.requiredCourses)descriptions.push('Published required courses: '+component.requiredCourses.map(course=>course.code+' '+course.title).join('; ')+'. Individual course quantities have not been assigned from the block total.');
    if(component.requiredChoice)descriptions.push('At least '+component.requiredChoice.minimumCredits+' credits must be from '+component.requiredChoice.codes.join(' or ')+'.');
    if(component.eligibleCodes)descriptions.push('Published eligible course list: '+component.eligibleCodes.join(', ')+'.');
    if(component.differentDepartments)descriptions.push('Credit must come from '+component.differentDepartments+' different departments.');
    return {id:component.id,title:component.title==='Electives'?'Upper-level business electives':component.title,credits:component.credits,section:component.category==='general-education'?'General education':'Business major',upperLevel:component.id==='major-upper-electives',requiredAtUniversity:false,sourceUrl:source(ucSources,component.sourceIds,ucUrl),...(descriptions.filter(Boolean).length?{details:[...new Set(descriptions.filter(Boolean))].join(' ')}:{})};
  });
  assert.equal(ucRequirements.reduce((sum,row)=>sum+row.credits,0),76);
  const transferUrl=source(ucSources,['cumberlands-campus-transfer-2026-11-29'],ucUrl);
  const uc=Starter.normalize({
    kind:'degree-plan-starter',version:1,schoolId:'cumberlands',schoolName:'University of the Cumberlands',programName:'Business Administration, B.S.',
    catalogYear:'',modality:'campus',level:'bachelor',creditSystem:'semester',totalCredits:120,sourceUrl:ucUrl,
    details:'Partial campus outline from the public degree and general education pages: 37 general education and 39 business credits are identified; 44 credits still need their exact requirement allocation. Those credits are not assumed to be electives. The applicable catalog year needs confirmation. Campus community-service and UC Engage requirements also apply. No transfer-course choices or completion timeline are proposed.',
    requirements:ucRequirements,
    policies:{externalMaxCredits:policy(90,transferUrl),institutionMinCredits:policy(30,transferUrl),alternativeMaxCredits:{value:null,status:'unknown'},upperMinCredits:{value:null,status:'unknown'},majorMinInstitutionCredits:{value:null,status:'unknown'}},choices:[]
  });
  const wrap=(id,snapshot)=>{
    const outlinedCredits=snapshot.requirements.reduce((sum,row)=>sum+row.credits,0);
    return {id,revision:1,origin:'degreesteps-research',author:{alias:'DegreeSteps Research',kind:'degreesteps-research'},schoolId:snapshot.schoolId,schoolName:snapshot.schoolName,programName:snapshot.programName,modality:snapshot.modality,catalogYear:snapshot.catalogYear,creditSystem:snapshot.creditSystem,totalCredits:snapshot.totalCredits,outlinedCredits,unallocatedCredits:snapshot.totalCredits-outlinedCredits,requirementCount:snapshot.requirements.length,choiceCount:0,openChoiceCount:snapshot.requirements.length,reviewStatus:'community',snapshot};
  };
  const additions=await loadOutlineStarters();
  const priority=[...await buildLibertyAAStarterScenarios(),await buildTESUInternationalBusinessStarter(),...additions];
  const items=[wrap('seed-uiu-business-campus-120',upperIowa),wrap('seed-cumberlands-business-campus',uc),...priority.map(item=>({...wrap(item.id,item.snapshot),...(item.variants?{variants:item.variants}:{})}))];
  assert.equal(new Set(items.map(item=>item.id)).size,items.length,'Starting outline identities must remain unique across authoring pipelines.');
  const publication=await read('dist/data/publication-index.json');
  const ready=new Set(list(publication.plans).filter(plan=>plan.publicationReady===true&&list(plan.routeIds).length).map(plan=>plan.modelId));
  // Keep historical seeds available by ID for existing drafts and links.
  const archivedSeedIds=items.filter(item=>ready.has(reviewedReplacements.get(item.id))).map(item=>item.id);
  return {version:1,checkedOn:['2026-12-05',...additions.map(item=>item.reviewedOn)].sort().at(-1),items,archivedSeedIds};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const output=resolve(root,'dist/data/plan-starters.json'),value=await buildPlanStarters(),bytes=JSON.stringify(value,null,2)+'\n';
  if(process.argv.includes('--check'))assert.equal(await readFile(output,'utf8'),bytes,'Starter seed data is stale; run node scripts/build-plan-starters.mjs.');
  else await writeFile(output,bytes);
  console.log(JSON.stringify({startingTemplates:value.items.length-value.archivedSeedIds.length,archivedTemplates:value.archivedSeedIds.length,readyPathwaysPromoted:0,recommendedCourses:0,requirementsOutlined:value.items.map(item=>({id:item.id,credits:item.outlinedCredits,total:item.totalCredits}))}));
}
