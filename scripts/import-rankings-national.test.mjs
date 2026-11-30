import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {unzipSync,strFromU8} from 'fflate';
import {parseCsv,codedValue} from './import-rankings-national.mjs';
const root=new URL('../',import.meta.url),data=JSON.parse(fs.readFileSync(new URL('content/rankings/national/national-facts.json',root)));for(const school of data.schools){school.military.facts=school.military.facts.map(f=>({...data.militaryFactDefinitions?.[f.definitionId],...f}));school.military.badges=school.military.badges.map(b=>({...data.militaryBadgeDefinitions?.[b.id],...b}));}
test('official CSV parsing preserves quoted commas, escaped quotes and blank cells',()=>{assert.deepEqual(parseCsv('\uFEFFUNITID,NAME,VALUE\r\n123,"College, \"\"Example\"\"",\r\n'),[{UNITID:'123',NAME:'College, "Example"',VALUE:''}]);assert.throws(()=>parseCsv('UNITID,NAME\n123,"unclosed'));});
test('dictionary codes keep sentinels and absent VET2/4 code tables unknown',()=>{const dict={codes:new Map([['DISTNCED',{'1':'Yes','2':'No','-2':'Not applicable'}],['VET1',{'1':'Yes','0':'Implied no','-2':'Not applicable'}]]),variables:new Map([['VET2',{}]]),descriptions:new Map([['VET2','Which of the following are available to veterans? Credit for military training']])};assert.equal(codedValue(dict,{DISTNCED:'2'},'DISTNCED'),false);for(const value of ['','-1','-2','-9'])assert.equal(codedValue(dict,{VET1:value},'VET1'),null);assert.equal(codedValue(dict,{VET1:'0'},'VET1'),false);assert.equal(codedValue(dict,{VET2:'1'},'VET2',{positiveCheckbox:true}),true);for(const value of ['0','2','-2',''])assert.equal(codedValue(dict,{VET2:value},'VET2',{positiveCheckbox:true}),null);});
test('explicit award-level negatives exclude degrees even when the directory reports broader offerings',()=>{
  // These real source conflicts caught certificate/other offerings being promoted to degrees.
  // Keep their expected eligibility independent of the importer fallback expression.
  const cases=[
    {unitid:456542,degree:'bachelor',fields:['LEVEL5']},
    ...[123165,125727,180692,193052,197674,247649,487977].map(unitid=>({unitid,degree:'graduate',fields:['LEVEL7','LEVEL17','LEVEL18','LEVEL19']}))
  ];
  const retainedRows=file=>{
    const source=new URL(`content/rankings/national/sources/${file}`,root);
    if(!fs.existsSync(source))return null;
    const archive=unzipSync(fs.readFileSync(source));
    const csvName=Object.keys(archive).find(name=>/\.csv$/i.test(name));
    assert(csvName,`${file} must retain its source CSV`);
    return new Map(parseCsv(strFromU8(archive[csvName])).map(row=>[Number(row.UNITID),row]));
  };
  const characteristics=retainedRows('IC2025.zip');
  const directory=retainedRows('HD2025.zip');
  for(const {unitid,degree,fields} of cases){
    const school=data.schools.find(row=>row.unitid===unitid);
    assert(school,`Regression institution ${unitid} must remain in the national directory`);
    assert(!school.levels.includes(degree),`${school.name}: a broader offering must not establish a ${degree} degree`);
    assert(school.programScopes.every(scope=>!scope.levels.includes(degree)),`${school.name}: unsupported degree must not leak into program scopes`);
    assert(school.military.facts.every(fact=>!fact.levels.includes(degree)),`${school.name}: unsupported degree must not leak into military comparisons`);
    for(const field of fields){
      assert.equal(data.fieldDefinitions.find(definition=>definition.field===field)?.codes['0'],'Implied no');
      if(characteristics)assert.equal(characteristics.get(unitid)?.[field],'0',`${school.name}: retain the explicit ${field} negative`);
    }
    if(directory){
      const row=directory.get(unitid);
      assert(row,`${school.name}: directory identity must still exist`);
      assert.equal(row[degree==='graduate'?'GROFFER':'UGOFFER'],'1',`${school.name}: source conflict must remain represented`);
    }
  }
});
test('retained national prices use one reported historical cohort and preserve legitimate reported zero',()=>{assert.equal(data.schools.length,4032);const priced=data.schools.filter(s=>s.tuition);assert.equal(priced.length,3351);assert(priced.every(s=>s.tuition.academicYear==='2024-25'&&s.tuition.year===2024));assert(priced.every(s=>s.tuition.reportedFlags.tuition==='R'&&s.tuition.reportedFlags.fees==='R'));assert(priced.every(s=>s.tuition.amount===s.tuition.tuitionAmount+s.tuition.requiredFees));assert.equal(priced.filter(s=>s.tuition.amount===0).length,3);assert(priced.every(s=>s.tuition.inputFields.includes('TUITION3')&&s.tuition.inputFields.includes('FEE3')));});
test('national military evidence never converts DoD membership into a tuition benefit or generic VA approval',()=>{assert(data.schools.some(s=>s.military.facts.some(f=>f.dimension==='militaryCredit')));assert(data.schools.every(s=>s.military.facts.every(f=>f.dimension!=='militaryTuition'&&!/VA.approv/i.test(f.label))));assert(data.schools.every(s=>s.military.facts.filter(f=>['militaryCredit','veteranOrganization'].includes(f.dimension)).every(f=>f.value===100&&f.reportingStatus==='reported')));});
test('reported campus and online options retain exact source definitions instead of inferring from addresses',()=>{assert(data.schools.filter(s=>s.campus.status==='reported').every(s=>s.delivery.exclusivelyDistance===false&&s.campus.inputFields.includes('DISTNCED')));assert(data.schools.filter(s=>s.campus.status==='online-only').every(s=>s.delivery.exclusivelyDistance===true));assert(data.schools.every(s=>s.programScopes.filter(p=>p.levels.includes('undergraduate')).every(p=>p.scope.includes('does not identify'))));});
test('committed source manifest and dictionary excerpts remain auditable without raw ZIPs',()=>{const manifest=JSON.parse(fs.readFileSync(new URL('content/rankings/national/source-manifest.json',root)));assert.equal(manifest.sourceCaptures.length,5);assert(manifest.sourceCaptures.every(s=>/^https:\/\/nces\.ed\.gov\/ipeds\/complete-data-files\//.test(s.url)&&/^[a-f0-9]{64}$/.test(s.sha256)&&s.bytes>0));assert(data.fieldDefinitions.find(f=>f.field==='VET5').title.includes('Memorandum'));assert.equal(data.fieldDefinitions.find(f=>f.field==='DISTNCED').codes['2'],'No');});
