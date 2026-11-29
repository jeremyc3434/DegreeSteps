/** Preserve historical institutional maps, including incompatible awards, without widening their catalog scope. */
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
const base=resolve(import.meta.dirname,'..');
const program=JSON.parse(await readFile(resolve(base,'content/pathway-kits/tiffin/programs/business-management-bba-campus-2026.json'),'utf8'));
const capture='content/source-captures/tiffin-campus-2026-11-29/47feb8474db3341d.txt';
const sourceId='tiffin-campus-tric-transfer-guide-2023-2024';
const text=await readFile(resolve(base,capture),'utf8');
const requirements=new Map(program.requirements.filter(row=>row.code).map(row=>[row.code,row]));
const rows=[];
for(const line of text.split('\n')){
 const match=line.match(/^([A-Z]{2,5}\s?\d{3,4}[A-Z]?) (.+?) (\d(?:\.\d+)?) ([A-Z]{2,4}\s?\d{3}[A-Z]?) (.+?) (\d(?:\.\d+)?)$/);
 if(!match)continue;
 const [,code,title,sourceQuantity,receivingCode,receivingTitle,quantity]=match;
 const requirement=requirements.get(receivingCode.replace(/\s/g,''));
 if(!requirement)continue;
 rows.push({id:'tric-'+code.toLowerCase().replace(/\s/g,'')+'-to-'+receivingCode.toLowerCase().replace(/\s/g,''),status:'candidate',provider:'Cuyahoga Community College',code,title,sourceCredits:Number(sourceQuantity),sourceCreditSystem:'semester',identitySourceIds:[sourceId],receivingCode:receivingCode.replace(/\s/g,''),receivingTitle,credits:Number(quantity),creditSystem:'semester',sourceIds:[sourceId],scope:{catalogs:['2023–2024'],receivingInstitution:'Tiffin University'},currentProgramCandidate:program.slug,currentRequirementId:requirement.id,currentRequirementCredits:requirement.credits,awardFitsCurrentRequirement:Number(quantity)<=requirement.credits,candidateReasons:['historical-catalog-scope-not-current-program-approval',...(Number(quantity)>requirement.credits?['award-exceeds-current-requirement-credits']:[])],quotes:[{sourceId,text:line}]});
}
const receipt={kind:'campus-institutional-transfer-candidate-review',version:1,checkedOn:'2026-11-29',schoolId:'tiffin',modelId:program.modelId,publicationAllowed:false,receivingAwardsApplied:0,sources:[{id:sourceId,title:'Cuyahoga Community College to Tiffin University Transfer Guide, 2023–2024',url:'https://www.tiffin.edu/wp-content/uploads/2024/02/Cuyahoga-Community-College-Transfer-Guide-2023-2024.pdf',checked:'2026-11-29',kind:'university',capture,catalogScope:'2023–2024; retrieval in 2026 does not advance the agreement catalog.'}],scopeQuote:{sourceId,text:'BASED ON THE 2023-2024 CUYAHOGA COMMUNITY COLLEGE CATALOG AND THE 2023-2024 TIFFIN UNIVERSITY ACADEMIC BULLETIN'},rows,olderDegreePath:{url:'https://go.tiffin.edu/wp-content/uploads/CCC-AA-BM-to-BBA-BM.pdf',capture:'content/source-captures/tiffin-campus-2026-11-29/a214589bae0b788f.txt',catalog:'2020–2021',updated:'December 2020',degreeCredits:121,printedRemainingTiffinCredits:61,appliesToCurrentModel:false,reason:'The historical degree map contains older DEC, digital literacy and business requirements and does not establish a current one-year campus finish.'}};
await mkdir(resolve(base,'content/pathway-kits/tiffin/research'),{recursive:true});
await writeFile(resolve(base,'content/pathway-kits/tiffin/research/tiffin-campus-institutional-candidates-2026-11-29.json'),JSON.stringify(receipt,null,2)+'\n');
console.log(JSON.stringify({candidateRows:rows.length,uniqueCurrentRequirements:new Set(rows.map(row=>row.currentRequirementId)).size,overAwards:rows.filter(row=>!row.awardFitsCurrentRequirement).map(row=>row.code),receivingAwardsApplied:0}));
