"""Research helper for content/rankings/reputation/legal-actions.json (not run in CI).
Raw downloads (DAPIP export, FSA heightened cash monitoring lists, CFPB search pages, official documents) are kept
outside the repository in LEGAL_RESEARCH_DIR because of their size. See content/rankings/reputation/README.md."""
import os, sys
RESEARCH = os.environ.get('LEGAL_RESEARCH_DIR', os.path.join(os.path.dirname(__file__), '..', '..', '.legal-research')).rstrip('/') + '/'
REPO = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')) + '/'
import json,subprocess,re,time,urllib.parse,hashlib,datetime
d=json.load(open(REPO+'dist/data/college-rankings.json'))
extra={'apus':['American Public Education'],'university-of-phoenix':['Apollo Education','University of Phoenix'],'uagc':['Bridgepoint','Ashford','Zovio'],'purdue-global':['Kaplan'],'walden-university':['Laureate','Adtalem','Walden'],'capella':['Capella','Strategic Education'],'gcu':['Grand Canyon'],'national-university':['National University'],'south-college':['South College'],'post':['Post University'],'strayer':['Strayer','Strategic Education'],'ipeds-126827':['Colorado Technical University','Perdoceo','Career Education Corporation'],'ipeds-454227':['Chamberlain','Adtalem'],'herzing':['Herzing'],'ipeds-426314':['Embry-Riddle'],'ipeds-488679':['Indiana Wesleyan'],'ipeds-483124':['Arizona State University'],'csu-global':['Colorado State University']}
out={}
queries=[]
for s in d['schools']:
    queries.append((s['id'],s['name'],s['name'].replace('-Arizona','')))
    for q in extra.get(s['id'],[]): queries.append((s['id']+'#'+q,s['name'],q))
class S(dict): pass
for sid,nm,name in queries:
    s={'id':sid,'name':nm}
    q=urllib.parse.quote(name)
    url=f'https://www.consumerfinance.gov/enforcement/actions/?title={q}'
    html=subprocess.run(['curl','-sS','-A','Mozilla/5.0 (DegreeSteps research)','--max-time','40',url],capture_output=True,text=True).stdout
    links=sorted(set(re.findall(r'href="(/enforcement/actions/[a-z0-9-]+/)"',html))-{'/enforcement/actions/enforcement-action-definitions/'})
    m=re.search(r'Showing\s+(\d+)\s+(?:filtered\s+)?results?',html) or re.search(r'(\d+)\s+results',html)
    out[s['id']]={'name':s['name'],'query':name,'url':url,'links':links,'resultText':m.group(0) if m else None,'bytes':len(html),'noResults':'there were no results based on your filter' in html,'sha256':hashlib.sha256(html.encode()).hexdigest(),'accessed':datetime.date.today().isoformat()}
    print(s['id'],len(links),links[:4],'NORESULT' if 'there were no results' in html else 'HAS',flush=True)
    time.sleep(1.5)
json.dump(out,open(RESEARCH+'work/cfpb.json','w'),indent=1)
