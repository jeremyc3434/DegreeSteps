/** Requirements-only editorial starters. This never publishes an approved academic pathway or recommends a course. */
import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import Starter from '../dist/plan-starter.js';

const root=resolve(import.meta.dirname,'..');
const read=async path=>JSON.parse(await readFile(resolve(root,path),'utf8'));
const list=value=>Array.isArray(value)?value:[];
const policy=(value,sourceUrl)=>({value,sourceUrl,status:'published'});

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
  return {version:1,checkedOn:'2026-11-29',items:[wrap('seed-uiu-business-campus-120',upperIowa),wrap('seed-cumberlands-business-campus',uc)]};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const output=resolve(root,'dist/data/plan-starters.json'),value=await buildPlanStarters(),bytes=JSON.stringify(value,null,2)+'\n';
  if(process.argv.includes('--check'))assert.equal(await readFile(output,'utf8'),bytes,'Starter seed data is stale; run node scripts/build-plan-starters.mjs.');
  else await writeFile(output,bytes);
  console.log(JSON.stringify({startingTemplates:value.items.length,readyPathwaysPromoted:0,recommendedCourses:0,requirementsOutlined:value.items.map(item=>({id:item.id,credits:item.outlinedCredits,total:item.totalCredits}))}));
}
