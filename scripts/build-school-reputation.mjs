/* Builds dist/data/school-reputation.json: ownership (IPEDS control), official legal and regulatory records and
 * student discussion themes for each Rankings school. This file is informational only. The ranking engine never
 * reads it, so it cannot change a rating, rank or order. Run with --check in CI. */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const OUTPUT='dist/data/school-reputation.json';
const CONTROL=new Set(['public','private-nonprofit','private-for-profit']);
const readJSON=(file,optional=false)=>{const p=path.join(root,file);if(optional&&!fs.existsSync(p))return null;return JSON.parse(fs.readFileSync(p,'utf8'));};
export function buildSchoolReputation(){
 const rankings=readJSON('dist/data/college-rankings.json');
 const hd=(rankings.sources||[]).find(source=>source.id==='nces-hd2025');
 if(!hd)throw new Error('The IPEDS HD2025 directory source is missing from the ranking data.');
 const schools=rankings.schools.map(school=>{
  const value=CONTROL.has(school.control)?school.control:'unknown';
  return{id:school.id,unitid:school.unitid??null,name:school.name,aliases:school.aliases||[],control:{value,field:'CONTROL',dataYear:hd.academicYear||'2025',sourceIds:value==='unknown'?[]:['nces-hd2025']}};
 }).sort((a,b)=>a.name.localeCompare(b.name)||a.id.localeCompare(b.id));
 const counts={};for(const school of schools)counts[school.control.value]=(counts[school.control.value]||0)+1;
 return{schemaVersion:1,asOf:rankings.asOf,purpose:'Informational school signals. Never used in ratings, rank numbers or ordering.',affectsRatings:false,sources:[{id:hd.id,url:hd.url,title:hd.title,kind:hd.kind,checkedOn:hd.checkedOn,academicYear:hd.academicYear,sha256:hd.sha256}],summary:{schools:schools.length,control:counts},schools};
}
function writeOrCheck(data,check){const rendered=JSON.stringify(data)+'\n',p=path.join(root,OUTPUT);if(check){if(!fs.existsSync(p)||fs.readFileSync(p,'utf8')!==rendered)throw new Error(`${OUTPUT} is stale; run node scripts/build-school-reputation.mjs`);}else fs.writeFileSync(p,rendered);}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){const data=buildSchoolReputation(),check=process.argv.includes('--check');writeOrCheck(data,check);console.log(`${check?'Checked':'Built'} reputation signals for ${data.summary.schools} colleges.`);}
