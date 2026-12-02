"""Research helper for content/rankings/reputation/legal-actions.json (not run in CI).
Raw downloads (DAPIP export, FSA heightened cash monitoring lists, CFPB search pages, official documents) are kept
outside the repository in LEGAL_RESEARCH_DIR because of their size. See content/rankings/reputation/README.md."""
import os, sys
RESEARCH = os.environ.get('LEGAL_RESEARCH_DIR', os.path.join(os.path.dirname(__file__), '..', '..', '.legal-research')).rstrip('/') + '/'
REPO = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')) + '/'
import json,glob,os,re,hashlib,openpyxl
try: import xlrd
except: xlrd=None
d=json.load(open(REPO+'dist/data/college-rankings.json'))
ope={}
for s in d['schools']:
    for a in s['accreditation']['agencies']:
        if a.get('sourceOpeId'): ope.setdefault(s['id'],set()).add(a['sourceOpeId'])
op8={o:sid for sid,os_ in ope.items() for o in os_}
op6={o[:6]:sid for o,sid in op8.items()}
res={}
files=sorted(glob.glob(RESEARCH+'raw/hcm/*.xls*'))
summary={}
for f in files:
    rows=[]
    try:
        if f.endswith('.xlsx'):
            wb=openpyxl.load_workbook(f,read_only=True); ws=wb.worksheets[0]; rows=[list(r) for r in ws.iter_rows(values_only=True)]
        else:
            if not xlrd: continue
            wb=xlrd.open_workbook(f); ws=wb.sheet_by_index(0); rows=[ws.row_values(i) for i in range(ws.nrows)]
    except Exception as e:
        print('ERR',f,e); continue
    hdr=None
    for i,r in enumerate(rows):
        if r and any(str(c).strip().upper() in ('OPEID','OPE ID') for c in r if c): hdr=i;break
    if hdr is None: print('NOHDR',f); continue
    H=[str(c).strip() if c else '' for c in rows[hdr]]
    oi=[i for i,h in enumerate(H) if h.upper() in ('OPEID','OPE ID')][0]
    title=str(rows[0][0]) if rows and rows[0] else ''
    summary[os.path.basename(f)]={'title':title,'rows':len(rows)-hdr-1,'sha256':hashlib.sha256(open(f,'rb').read()).hexdigest()}
    for r in rows[hdr+1:]:
        if not r or r[oi] in (None,''): continue
        o=str(r[oi]).strip()
        if re.fullmatch(r'\d+(\.0)?',o): o=str(int(float(o))).zfill(8)
        sid=op8.get(o) or (op6.get(o[:6]) if o.endswith('00') else None)
        if sid:
            rec=dict(zip(H,[str(c) if c is not None else '' for c in r]))
            res.setdefault(sid,[]).append({'file':os.path.basename(f),'title':title,'opeid':o,'row':rec})
json.dump({'files':summary,'matches':res},open(RESEARCH+'work/hcm.json','w'),indent=1)
print(len(summary),'files parsed')
for sid,v in res.items():
    print(sid, [ (x['file'], x['row'].get('Institution Name') or x['row'].get('Institution Name '), x['row'].get('Monitor Method') or x['row'].get('Method'), [val for k,val in x['row'].items() if 'Reason' in k]) for x in v][:30])
