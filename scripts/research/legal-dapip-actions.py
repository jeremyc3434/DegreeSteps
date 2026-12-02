"""Research helper for content/rankings/reputation/legal-actions.json (not run in CI).
Raw downloads (DAPIP export, FSA heightened cash monitoring lists, CFPB search pages, official documents) are kept
outside the repository in LEGAL_RESEARCH_DIR because of their size. See content/rankings/reputation/README.md."""
import os, sys
RESEARCH = os.environ.get('LEGAL_RESEARCH_DIR', os.path.join(os.path.dirname(__file__), '..', '..', '.legal-research')).rstrip('/') + '/'
REPO = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')) + '/'
import csv, json, hashlib, datetime, collections
R=RESEARCH+'raw/'
d=json.load(open(REPO+'dist/data/college-rankings.json'))
zipsha=hashlib.sha256(open(R+'dapip.zip','rb').read()).hexdigest()
SANCTION=('Probation or Equivalent','Show Cause','Warning or Equivalent','Adverse Action Initiated','Loss of Accreditation or Preaccreditation: Other','Loss of Accreditation or Preaccreditation: Denial','Loss of Accreditation or Preaccreditation: Lapse','Accreditation Reinstated')
REMOVAL=('Probation Removed','Warning Removed','Removal of Show Cause','Removal of Monitoring Status')
want={}
for s in d['schools']:
    for a in s['accreditation']['agencies']:
        want.setdefault((a['dapipId'],a['agencyId']),[]).append((s['id'],s['name'],a['code']))
rows=collections.defaultdict(list)
for r in csv.DictReader(open(R+'AccreditationActions.csv',encoding='utf-8-sig')):
    key=(r['DapipId'],r['AgencyId'])
    if key in want: rows[key].append(r)
def dt(x):
    try: return datetime.datetime.strptime(x.split(' ')[0],'%m/%d/%Y').date().isoformat()
    except: return None
out={}
for key,schools in want.items():
    acts=sorted(rows.get(key,[]),key=lambda r:(dt(r['ActionDate']) or '',int(r['SequentialId'] or 0)))
    rel=[]
    for r in acts:
        desc=r['ActionDescription']
        if any(t in desc for t in SANCTION) or any(t in desc for t in REMOVAL) or desc=='Heightened Monitoring or Focused Review':
            rel.append({'date':dt(r['ActionDate']),'agency':r['AgencyName'],'program':r['ProgramName'],'description':desc,'justification':r['JustificationDescription'],'other':r['JustificationOther'],'end':dt(r['EndDate']) if r['EndDate'] else None,'seq':r['SequentialId']})
    for sid,name,code in schools:
        out.setdefault(sid,{'name':name,'records':[]})['records'].append({'dapipId':key[0],'agencyId':key[1],'code':code,'totalActions':len(acts),'relevant':rel})
json.dump({'zipSha256':zipsha,'schools':out},open(RESEARCH+'work/dapip-actions.json','w'),indent=1)
for sid,v in out.items():
    for rec in v['records']:
        for x in rec['relevant']:
            if x['date'] and x['date']>='2014-01-01': print(sid,'|',rec['code'],'|',x['date'],'|',x['description'],'|',(x['justification'] or '')[:60],'|',(x['other'] or '')[:100],'| end',x['end'])
