"""Research helper for content/rankings/reputation/legal-actions.json (not run in CI).
Raw downloads (DAPIP export, FSA heightened cash monitoring lists, CFPB search pages, official documents) are kept
outside the repository in LEGAL_RESEARCH_DIR because of their size. See content/rankings/reputation/README.md."""
import os, sys
RESEARCH = os.environ.get('LEGAL_RESEARCH_DIR', os.path.join(os.path.dirname(__file__), '..', '..', '.legal-research')).rstrip('/') + '/'
REPO = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')) + '/'
import json, re, hashlib, datetime, collections, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import accreditor_lists as AL
CAPDIR=str(AL.CAP)+'/'
W=RESEARCH+'work/'; R=RESEARCH+'raw/'; D=R+'docs/'
CHECKED='2026-12-01'
rank=json.load(open(REPO+'dist/data/college-rankings.json'))
schools={s['id']:s for s in rank['schools']}
def sha(p): return hashlib.sha256(open(p,'rb').read()).hexdigest()
def textsha(t): return hashlib.sha256(t.encode()).hexdigest()

SOURCES={
 'dapip':{'title':'Database of Accredited Postsecondary Institutions and Programs (DAPIP): accreditation actions export','publisher':'U.S. Department of Education','url':'https://ope.ed.gov/dapip/#/download-data-files','accessed':CHECKED,'sha256':sha(R+'dapip.zip'),'hashBasis':'Downloaded export file (dapip.zip)','note':'All institutional accreditation actions reported to the Department. Routine monitoring and focused reviews are not listed here because they are not sanctions.'},
 'hcm':{'title':'Schools on Heightened Cash Monitoring, quarterly lists from March 1, 2015 to June 1, 2026 (46 lists)','publisher':'Federal Student Aid, U.S. Department of Education','url':'https://studentaid.gov/data-center/school/hcm','accessed':CHECKED,'sha256':sha(R+'hcm.json'),'hashBasis':'Page data listing the quarterly files; each file hash is kept with its entry','note':'Matched by 8-digit OPE ID.'},
 'cfpb':{'title':'Enforcement actions search','publisher':'Consumer Financial Protection Bureau','url':'https://www.consumerfinance.gov/enforcement/actions/','accessed':CHECKED,'sha256':None,'hashBasis':'Each search results page is hashed in the research log','note':'Searched by college name, former names and parent-company names.'},
 'sweet':{'title':'Sweet v. Cardona settlement agreement (Exhibit C) and order granting final approval','publisher':'U.S. Department of Education / U.S. District Court, N.D. Cal.','url':'https://studentaid.gov/sites/default/files/sweet-v-cardona-settlement-agreement.pdf','accessed':CHECKED,'sha256':sha(R+'sweet.pdf'),'hashBasis':'Downloaded PDF','note':'Exhibit C lists the schools whose borrowers received automatic loan relief under the settlement.'},
 'bd':{'title':'Borrower defense updates and group discharge announcements','publisher':'Federal Student Aid, U.S. Department of Education','url':'https://studentaid.gov/announcements-events/borrower-defense-update','accessed':CHECKED,'sha256':sha(D+'fsa-bd-update.json'),'hashBasis':'Page data (borrower-defense-update.json)','note':'Lists group discharges and borrower-defense approvals by school.'},
 'accreditor':{'title':'Institutional accreditors’ own public lists of institutions on warning, probation, notice or show cause','publisher':'SACSCOC, HLC, MSCHE, NECHE, NWCCU, WSCUC and ACCJC','url':'https://www.neche.org/institutions-on-warning-probation-or-show-cause/','accessed':'2026-12-02','sha256':None,'hashBasis':'Each capture is kept in content/rankings/reputation/accreditor-captures/ with its URL, accessed date and SHA-256 (manifest.json)','note':'Every Rankings college was checked against its own accreditor’s current list, because the Department’s export can lag or label a warning as heightened monitoring. SACSCOC roll current as of October 29, 2026; HLC (current Public Disclosure Notices, page updated November 11, 2026), NECHE, MSCHE, WSCUC and NWCCU pages as of December 2, 2026; ACCJC lists no college in Rankings.','captures':[{k:c[k] for k in ('file','agency','title','url','accessed','asOf','textSha256','originalSha256','hashBasis')} for c in AL.load_manifest()['captures']]},
 'targeted':{'title':'Targeted searches for FTC, state attorney general, Department of Education fine and court records','publisher':'DegreeSteps research','url':None,'accessed':CHECKED,'sha256':None,'hashBasis':None,'note':'Run for for-profit colleges and colleges with large online enrollment. Only official agency or court documents are recorded.'},
}
TARGETED={'ipeds-449889','apus','capella','ipeds-211477','columbia-southern','ipeds-454856','ipeds-193308','post','south-college','ipeds-157793','university-of-phoenix','walden-university','ipeds-490133','gcu','liberty','wgu','snhu','national-university','purdue-global','uagc','strayer','ipeds-126827','ipeds-454227','ipeds-445027','ipeds-219204','ipeds-127945','ipeds-126669','ipeds-150677','ipeds-173328','ipeds-165167','ipeds-164173','ipeds-150987','ipeds-161518'}

def recheck(status, kind):
    if status=='open': return '2027-01-15' if kind=='hcm' else '2027-03-01'
    return '2027-12-01'

entries=collections.defaultdict(list)
def add(sid, **e):
    assert sid in schools, sid
    e.setdefault('accessed', CHECKED)
    e['recheckBy']=e.get('recheckBy') or recheck(e['status'], e.get('kind'))
    entries[sid].append(e)

# ---------- Accreditor sanctions from DAPIP ----------
dap=json.load(open(W+'dapip-actions.json'))
zipsha=dap['zipSha256']
AGENCY_HLC='Higher Learning Commission (HLC)'
AGENCY_WSCUC='WASC Senior College and University Commission (WSCUC)'
AGENCY={'WSCUC':'WASC Senior College and University Commission (WSCUC)','NWCCU':'Northwest Commission on Colleges and Universities (NWCCU)','MSCHE':'Middle States Commission on Higher Education (MSCHE)','HLC':'Higher Learning Commission (HLC)','SACSCOC':'Southern Association of Colleges and Schools Commission on Colleges (SACSCOC)','NECHE':'New England Commission of Higher Education (NECHE)'}
def kindof(desc):
    tail=desc.split(':')[-1] if ':' in desc else desc
    for k in ('Show Cause','Probation','Warning'):
        if k in tail: return k
    for k in ('Show Cause','Probation','Warning'):
        if k in desc: return k
    return None
for sid,s in dap['schools'].items():
    seen=set()
    for rec in s['records']:
        acts=[a for a in rec['relevant'] if a['date'] and a['date']>='2012-01-01']
        sanctions=[a for a in acts if a['description'].startswith('Probation or Equivalent') or a['description'].startswith('Warning or Equivalent')]
        removals=[a for a in acts if 'Removed' in a['description'] or 'Removal of Show Cause' in a['description']]
        later=[a for a in rec['relevant'] if a['date'] and a['description'].startswith(('Renewal of Accreditation','Accreditation Reaffirmed'))]
        url=f"https://ope.ed.gov/dapip/#/institution-profile/{rec['dapipId']}"
        for a in sanctions:
            k=kindof(a['description']); key=(k,a['date'][:7])
            if key in seen: continue
            seen.add(key)
            label={'Show Cause':'show-cause order','Probation':'probation','Warning':'warning'}[k]
            rem=[r for r in removals if r['date']>=a['date']]
            # continued sanctions of the same kind are folded into the first one
            if any(x for x in sanctions if x is not a and kindof(x['description'])==k and x['date']<a['date'] and not [r for r in removals if x['date']<=r['date']<a['date']]):
                continue
            just=a['justification'] + (f" ({a['other']})" if a['other'] else '')
            quote=f"{a['description']}. Justification: {just}"
            resolved_on=None
            if rem:
                r=rem[0]; status='resolved'; resolved_on=r['date']
                detail=f"{rec['code']} removed the {label} on {r['date']}: “{r['justification']}”."
            elif later:
                r=sorted(later,key=lambda x:x['date'])[-1]
                status='resolved'; resolved_on=r['date']
                detail=f"{rec['code']} later renewed accreditation on {r['date']}: “{r['justification']}”."
            else:
                status='open'; detail=f"No removal is recorded in the Department’s export as of {CHECKED}."
            add(sid, kind='accreditor', date=a['date'], agency=AGENCY.get(rec['code'],a['agency']),
                title=f"Accreditor {label}",
                summary=f"The college’s institutional accreditor placed it on {label}. The college stayed accredited while it was on {label}." if k!='Show Cause' else "The college’s institutional accreditor ordered it to show cause why its accreditation should not be withdrawn. The college stayed accredited while the order was in place.",
                status=status, statusDetail=detail, amount=None,
                url=url, sourceTitle='DAPIP accreditation actions export (U.S. Department of Education)',
                quote=quote, sha256=zipsha, hashBasis='DAPIP export file', noAdmission=False, resolvedOn=resolved_on)

# Accreditor pages that add current status (official accreditor pages)
apu=[e for e in entries['azusa-pacific']]
for e in apu:
    if e['status']=='open':
        e['status']='resolved'
        e['resolvedOn']='2024-06-28'
        e['statusDetail']='WSCUC lists Azusa Pacific as “Accredited” (most recent Commission action June 26, 2026). In 2024 the Department’s export records focused monitoring in place of the warning.'
        e['statusUrl']='https://www.wscuc.org/institutions/azusa-pacific-university/'
        e['statusSha256']=sha(D+'wscuc-apu.html')
for e in entries['university-of-phoenix']:
    if e['kind']=='accreditor':
        e['title']='Accreditor notice'
        e['summary']='The Higher Learning Commission kept the university accredited and placed it “on Notice.” The Department’s export records this as a warning-level action.'
        e['status']='resolved'
        e['resolvedOn']='2023-01-09'
        e['statusDetail']='HLC renewed the university’s accreditation on 2023-01-09: “Is in compliance with all of the agency’s accreditation standards.”'
for e in entries['ipeds-495916']:
    e['statusDetail']='WSCUC lists Pathways College as “Accredited on Show Cause” (most recent Commission action February 13, 2026).'
    e['statusUrl']='https://www.wscuc.org/institutions/pathways-college/'; e['statusSha256']=sha(D+'wscuc-pathways.html')
for e in entries['ipeds-210146']:
    e['statusDetail']='NWCCU’s August 5, 2026 letter issues the sanction of probation because of “significant financial issues” and sets an ad hoc review with a visit in fall 2027.'
    e['statusUrl']='https://institutionalresearch.sou.edu/wp-content/uploads/2026/08/Commission_Letter-Southern-Oregon-University-2026-07-09-2.pdf'; e['statusSha256']=sha(D+'nwccu-sou-letter.pdf')
# Removal-only rows (sanction date predates the export window)
for sid,code,date,just in [('ipeds-193308','MSCHE','2016-11-17',"Is in compliance with all of the agency's accreditation standards"),('ipeds-210438','NWCCU','2018-02-01','Has satisfactorily addressed all compliance concerns from previous actions')]:
    rec=[r for r in dap['schools'][sid]['records'] if r['code']==code][0]
    add(sid, kind='accreditor', date=date, agency=AGENCY[code], title='Accreditor warning removed',
        summary='The accreditor removed an earlier warning. The export does not include the date the warning began.',
        status='resolved', statusDetail=f'Warning removed on {date}.', amount=None,
        url=f"https://ope.ed.gov/dapip/#/institution-profile/{rec['dapipId']}", sourceTitle='DAPIP accreditation actions export (U.S. Department of Education)',
        quote=f'Accreditation Reaffirmed: Warning Removed. Justification: {just}', sha256=zipsha, hashBasis='DAPIP export file', noAdmission=False)

# ---------- Heightened Cash Monitoring ----------
HCM_PLAIN=('Heightened Cash Monitoring (HCM) is extra oversight of how a college receives federal student aid. '
  'Under HCM1, the college pays aid to students from its own money first and then draws the funds from the Department, instead of receiving them in advance.')
HCM2_PLAIN=('Heightened Cash Monitoring (HCM) is extra oversight of how a college receives federal student aid. '
  'Under HCM2, the college no longer receives aid in advance; after it pays students from its own money, it must send the Department a reimbursement request for those funds.')
hcm=json.load(open(W+'hcm.json')); page=open(R+'hcm.json').read()
href={}
for h,v in re.findall(r'"href": "([^"]+)", "id": null, "target": null, "value": "([^"]+)"',page):
    href[os.path.basename(h).lower().replace(' ','_')]=('https://studentaid.gov'+h.replace(' ','%20') if h.startswith('/') else h.replace(' ','%20'))
def asof(title):
    m=re.search(r'as of (\d{1,2})[-/](\d{1,2})[-/](\d{4})',title)
    return datetime.date(int(m[3]),int(m[1]),1).isoformat()
files=sorted(hcm['files'].items(), key=lambda kv: asof(kv[1]['title']))
latest=asof(files[-1][1]['title']); nfiles=len(files)
REASON={}
import subprocess
reasons=json.loads(subprocess.check_output([sys.executable,'-c','''
import openpyxl,json,sys
wb=openpyxl.load_workbook(sys.argv[1]+"raw/hcm/Schools-on-hcm-jun-2026.xlsx",read_only=True)
print(json.dumps({r[0]:r[1].strip() for r in wb["Description of Reasons"].iter_rows(values_only=True) if r[0] and r[1] and r[0]!="Reason"}))''',RESEARCH]))
def reasonof(row):
    for k,v in row.items():
        if 'Reason' in k and v: return v.strip()
    return ''
for sid,ms in hcm['matches'].items():
    rows=sorted(((asof(m['title']),m) for m in ms), key=lambda x:x[0])
    dates=[d for d,_ in rows]; first,last=dates[0],dates[-1]
    lastm=rows[-1][1]; reason=reasonof(lastm['row']); method=(lastm['row'].get('Stop Pay/Monitor Method') or lastm['row'].get('Monitor Method') or '').strip()
    names=sorted({m['row'].get('Institution Name','').strip() for _,m in rows})
    fname=lastm['file']; url=href.get(fname.lower().replace(' ','_'))
    assert url, fname
    status='open' if last==latest else 'resolved'
    assert 'Monitoring 1' in method or 'Monitoring 2' in method, (sid, method)
    plain=HCM_PLAIN if 'Monitoring 1' in method else HCM2_PLAIN
    lvl='Heightened Cash Monitoring 1 (HCM1)' if 'Monitoring 1' in method else ('Heightened Cash Monitoring 2 (HCM2)' if 'Monitoring 2' in method else method)
    allreasons=sorted({reasonof(m['row']) for _,m in rows})
    span=f"Listed on {len(dates)} of the {nfiles} quarterly lists checked, from the {datetime.date.fromisoformat(first).strftime('%B %Y')} list to the {datetime.date.fromisoformat(last).strftime('%B %Y')} list."
    add(sid, kind='hcm', date=first, agency='Federal Student Aid, U.S. Department of Education',
        title=f'Federal student aid: {lvl}',
        summary=f'{plain} Listed reason: {reason}.' if len(allreasons)==1 else f'{plain} Listed reasons: {", ".join(allreasons)}.',
        status=status,
        statusDetail=(f'On the June 1, 2026 list, the latest published. {span}' if status=='open' else f'Not on the June 1, 2026 list. {span}'),
        amount=None, url=url, sourceTitle=lastm['title'].split('\n')[0],
        quote=f"{lastm['row'].get('Institution Name','').strip()}: {method}; reason: {reason}",
        reasonDescription=reasons.get(reason), namesOnList=names,
        context='Federal Student Aid: “Heightened Cash Monitoring is a step that FSA can take with institutions to provide additional oversight for a number of financial or federal compliance issues, some of which may be serious and others that may be less troublesome.”',
        sha256=hcm['files'][fname]['sha256'], hashBasis='Downloaded quarterly list file', noAdmission=False, lastListed=last)

# ---------- Sweet v. Cardona Exhibit C ----------
SWEET={'university-of-phoenix':'University of Phoenix','uagc':'Ashford University (now The University of Arizona Global Campus)','capella':'Capella University','purdue-global':'Purdue University Global','gcu':'Grand Canyon University','walden-university':'Walden University','ipeds-126827':'Colorado Technical University','ipeds-454227':'Chamberlain University','ipeds-445027':'American InterContinental University'}
for sid,nm in SWEET.items():
    add(sid, kind='court', date='2022-11-16', agency='U.S. District Court, N.D. Cal. (settlement with the U.S. Department of Education)',
        title='Named on a student-loan settlement list (Sweet v. Cardona)',
        summary=f'Students sued the Department of Education over slow borrower-defense decisions. In the settlement, the Department cancelled the federal loans of class members who attended schools on a list. That list includes {nm}. The college was not a party to the case.',
        status='settled', statusDetail='The court approved the settlement on November 16, 2022.', amount=None,
        url='https://studentaid.gov/sites/default/files/sweet-order-granting-final-settlement-approval.pdf', sourceTitle='Order granting final approval of settlement, Sweet v. Cardona, No. 19-cv-03674 (N.D. Cal.)',
        quote='Here, there is no binding or official determination of misconduct against the schools.',
        sha256=sha(R+'sweet-order.pdf'), hashBasis='Downloaded PDF', noAdmission=True,
        admission='None. The college was not a party, and the court said there is no binding or official finding of misconduct against the schools on the list.',
        relatedUrl='https://studentaid.gov/sites/default/files/sweet-v-cardona-settlement-agreement.pdf')

# ---------- Individually reviewed official records ----------
M=[
 ('ipeds-126827', dict(kind='regulator', date='2019-08-27', agency='Federal Trade Commission (FTC)', title='FTC settlement over lead-generator marketing',
   admission='None. The university and its parent company neither admitted nor denied the FTC’s allegations.',
   summary='The FTC alleged that companies generating sales leads for the university’s then parent company, Career Education Corporation, used misleading marketing, such as implying ties to the military. The parent company and the university settled.',
   status='settled', statusDetail='Stipulated court order filed August 27, 2019, with a $30 million monetary judgment.', amount='$30,000,000',
   url='https://www.ftc.gov/system/files/documents/cases/career_education_corporation_proposed_stipulated_order_for_permanent_injunction_8-27-19.pdf', sourceTitle='Stipulated order for permanent injunction and monetary judgment, FTC v. Career Education Corporation et al. (N.D. Ill.)',
   quote='Defendants neither admit nor deny any of the allegations in the Complaint, except as specifically stated in this Order.', file=D+'ftc-cec-order.pdf', noAdmission=True)),
 ('ipeds-126827', dict(kind='state', date='2019-01-03', agency='49 state attorneys general (multistate agreement)', title='Multistate attorney general settlement over recruiting',
   admission='None. The parent company denied the allegations.',
   summary='Attorneys general alleged that the university’s then parent company, Career Education Corporation, used unfair recruiting and enrollment practices at its schools, including Colorado Technical University. The company agreed to change its practices, stop collecting certain student debts and pay the states.',
   status='settled', statusDetail='Agreement signed January 3, 2019; $5 million to the states and about $493.7 million in student debts no longer collected.', amount='$5 million to the states; about $493.7 million in debts not collected',
   url='https://www.tn.gov/attorneygeneral/news/2019/1/3/pr19-01.html', sourceTitle='Tennessee Attorney General press release, January 3, 2019 (one of the 49 participating states)',
   quote='CEC denied the allegations of the attorneys general but agreed to resolve the claims through this multi-state settlement.', file=D+'tn-cec-2019.html', noAdmission=True)),
 ('ipeds-445027', dict(kind='regulator', date='2019-08-27', agency='Federal Trade Commission (FTC)', title='FTC settlement over lead-generator marketing',
   admission='None. The university and its parent company neither admitted nor denied the FTC’s allegations.',
   summary='The FTC alleged that companies generating sales leads for the university’s parent company, Career Education Corporation, used misleading marketing, such as implying ties to the military. The parent company and its two American InterContinental University companies (American InterContinental University, Inc. and AIU Online, LLC) settled.',
   status='settled', statusDetail='Stipulated court order filed August 27, 2019, with a $30 million monetary judgment.', amount='$30,000,000',
   url='https://www.ftc.gov/system/files/documents/cases/career_education_corporation_proposed_stipulated_order_for_permanent_injunction_8-27-19.pdf', sourceTitle='Stipulated order for permanent injunction and monetary judgment, FTC v. Career Education Corporation et al. (N.D. Ill.)',
   quote='Defendants neither admit nor deny any of the allegations in the Complaint, except as specifically stated in this Order.', file=D+'ftc-cec-order.pdf', noAdmission=True)),
 ('ipeds-445027', dict(kind='state', date='2019-01-03', agency='49 state attorneys general (multistate agreement)', title='Multistate attorney general settlement over recruiting',
   admission='None. The parent company denied the allegations.',
   summary='Attorneys general alleged that the university’s parent company, Career Education Corporation, used unfair recruiting and enrollment practices at its schools, which offered online courses primarily through American InterContinental University and Colorado Technical University. The company agreed to change its practices, stop collecting certain student debts and pay the states.',
   status='settled', statusDetail='Agreement signed January 3, 2019; $5 million to the states and about $493.7 million in student debts no longer collected.', amount='$5 million to the states; about $493.7 million in debts not collected',
   url='https://www.tn.gov/attorneygeneral/news/2019/1/3/pr19-01.html', sourceTitle='Tennessee Attorney General press release, January 3, 2019 (one of the 49 participating states)',
   quote='CEC denied the allegations of the attorneys general but agreed to resolve the claims through this multi-state settlement.', file=D+'tn-cec-2019.html', noAdmission=True)),
 ('ipeds-175430', dict(kind='accreditor', date='2025-12-07', agency='Southern Association of Colleges and Schools Commission on Colleges (SACSCOC)', title='Accreditor warning',
   summary='The college’s institutional accreditor placed it on warning. The college stayed accredited while it was on warning.',
   status='open', accessed='2026-12-02', statusDetail='SACSCOC’s roll of institutions, current as of October 29, 2026, lists the college on Warning. The Department’s accreditation-actions export dates the action December 7, 2025.', amount=None,
   url='https://commissioncu.org/wp-content/uploads/2026/10/Roll_of_Member_and_Candidate_Institutions_2026.pdf', sourceTitle='SACSCOC Roll of Member and Candidate Institutions, current as of October 29, 2026',
   quote='Blue Mountain Christian University, Blue Mountain, MS Warning 1927 2025 2035 Private, Not-For-Profit III B, M', file=D+'sacscoc-roll-2026-10.pdf', hashBasis='Downloaded PDF', noAdmission=False,
   relatedUrl='https://ope.ed.gov/dapip/#/download-data-files')),
 ('ipeds-157793', dict(kind='accreditor', date='2025-12-07', agency='Southern Association of Colleges and Schools Commission on Colleges (SACSCOC)', title='Accreditor warning',
   summary='The college’s institutional accreditor placed it on warning. The college stayed accredited while it was on warning.',
   status='open', accessed='2026-12-02', statusDetail='SACSCOC’s roll of institutions, current as of October 29, 2026, lists the college on Warning. The Department’s accreditation-actions export dates the action December 7, 2025.', amount=None,
   url='https://commissioncu.org/wp-content/uploads/2026/10/Roll_of_Member_and_Candidate_Institutions_2026.pdf', sourceTitle='SACSCOC Roll of Member and Candidate Institutions, current as of October 29, 2026',
   quote='Sullivan University, Louisville, KY Warning 1979 2025 2035 Private, For-Profit V A, B, M, D', file=D+'sacscoc-roll-2026-10.pdf', hashBasis='Downloaded PDF', noAdmission=False,
   relatedUrl='https://ope.ed.gov/dapip/#/download-data-files')),
 ('ipeds-145372', dict(kind='accreditor', date='2026-02-02', agency=AGENCY_HLC, title='Accreditor financial-issue designation',
   summary='The college’s institutional accreditor assigned it a Financial Issue designation after the college declared financial exigency. HLC says a designation tells the public that conditions at an accredited college raise potential concerns about its resource base. The college stays accredited while the designation is in place.',
   status='open', accessed='2026-12-02', statusDetail='HLC’s Accreditation Actions page, which lists current Public Disclosure Notices (page updated November 11, 2026), still lists Greenville University under Institutional Designations on December 2, 2026. HLC expected the designation to stay until its comprehensive evaluation on November 2–3, 2026 concludes.', amount=None,
   url='https://www.hlcommission.org/wp-content/uploads/PublicDisclosureNotice-Greenville-University.pdf', sourceTitle='HLC Public Disclosure Notice: Greenville University, Financial Issue designation, effective February 2, 2026',
   quote='The Higher Learning Commission (HLC) has assigned a Financial Issue designation to Greenville University in Greenville, IL, based on the institution having declared financial exigency.',
   file=CAPDIR+'hlc-greenville-financial-issue-designation.txt', hashBasis='Text capture of the PDF (the site blocks automated downloads)', noAdmission=False,
   statusUrl='https://www.hlcommission.org/for-students/accreditation-actions/', statusSha256=sha(CAPDIR+'hlc-public-disclosure-notices.txt'))),
 ('ipeds-442842', dict(kind='accreditor', date='2025-02-27', agency=AGENCY_WSCUC, title='Accreditor notice of concern',
   summary='The college’s institutional accreditor issued a Notice of Concern after a special visit. WSCUC describes it as a finding that the institution currently meets its standards but is in danger of being found out of compliance with one or more of them. The college stayed accredited.',
   status='open', accessed='2026-12-02', statusDetail='WSCUC’s directory lists Pacific College (the college’s current name; it was Pacific College of Health and Science) as “Accredited with Notice of Concern,” most recent Commission action June 26, 2026 (a change of ownership). The February 2025 actions were posted February 27, 2025; the exact vote date is in the Commission’s action letter.', amount=None,
   url='https://www.wscuc.org/post/february-2025-commission-actions/', sourceTitle='WSCUC: February 2025 Commission Actions, posted February 27, 2025',
   quote='Following a Special Visit – Issue a Notice of Concern: Pacific College', file=D+'wscuc-feb-2025-actions.html', hashBasis='Downloaded page', noAdmission=False,
   statusUrl='https://www.wscuc.org/institutions/pacific-college/', statusSha256=sha(D+'wscuc-pacific-college.html'))),
 ('ipeds-161518', dict(kind='accreditor', date='2024-11-21', agency='New England Commission of Higher Education (NECHE)', title='Accreditor warning',
   summary='The college’s institutional accreditor placed it on warning for the Institutional Resources standard. The Commission called this action a “Notation” until September 2026. The college stayed accredited while it was on warning.',
   status='open', accessed='2026-12-02', statusDetail='NECHE’s list of institutions on warning, probation or show cause shows the college on Warning; the Commission continued the action on March 5, 2026.', amount=None,
   url='https://www.neche.org/institutions-on-warning-probation-or-show-cause/', sourceTitle='NECHE: Institutions on Warning, Probation, or Show Cause',
   quote='March 5, 2026: a continued Notation be issued to Saint Joseph’s College of Maine that is in danger of not meeting the Commission’s standard on Institutional Resources.', file=D+'neche-warning-list.html', hashBasis='Downloaded page', noAdmission=False,
   relatedUrl='https://www.sjcme.edu/wp-content/uploads/2026/06/Joint-Statement-NECHE-SJC.pdf')),
 ('university-of-phoenix', dict(kind='regulator', date='2019-12-20', agency='Federal Trade Commission (FTC)', title='FTC settlement over advertising',
   admission='None. The university and its parent company neither admitted nor denied the FTC’s allegations.',
   summary='The FTC sued over ads suggesting job partnerships with well-known employers. The university and its parent company settled.',
   status='settled', statusDetail='Court order entered; $50 million payment plus $140,966,806 in student debt cancellation.', amount='$190,966,806 total ($50,000,000 payment and $140,966,806 debt cancellation)',
   url='https://www.ftc.gov/system/files/documents/cases/de_15_stipulated_order_for_permanent_injunction_and_monetary_judgment.pdf', sourceTitle='Stipulated order for permanent injunction and monetary judgment, FTC v. Apollo Education Group, No. 2:19-cv-05772 (D. Ariz.)',
   quote='Defendants neither admit nor deny any of the allegations in the Complaint, except as specifically stated in this Order.', file=D+'ftc-phoenix-order.pdf', noAdmission=True)),
 ('university-of-phoenix', dict(kind='federal-aid', date='2023-09-20', agency='U.S. Department of Education', title='Borrower-defense loan discharges',
   summary='The Department approved federal loan discharges for borrowers who enrolled from September 21, 2012 to December 31, 2014, based on advertising about employer partnerships.',
   status='closed', statusDetail='Discharges approved for borrowers in the covered period.', amount='About $37 million for more than 1,200 borrowers (Department announcement)',
   url='https://studentaid.gov/sites/default/files/phoenix-executive-summary.pdf', sourceTitle='University of Phoenix borrower defense executive summary',
   quote='The U.S. Department of Education (ED) has determined that, based on a preponderance of the evidence standard, the University of Phoenix (Phoenix) made substantial misrepresentations to federal student loan borrowers from Sept. 21, 2012, through Dec. 31, 2014', file=D+'ed-phoenix-bd.pdf', noAdmission=False)),
 ('university-of-phoenix', dict(kind='state', date='2024-04-25', agency='California Attorney General', title='State settlement over military recruiting',
   summary='California alleged that the university’s recruiting of service members, veterans and their families from 2012 through 2015 broke state consumer-protection laws and military rules. The university and its parent company settled.',
   admission='None. The university and its parent company denied any liability or wrongdoing.',
   admissionQuote='with Defendants denying any liability or wrongdoing',
   admissionUrl='https://oag.ca.gov/system/files/attachments/press-docs/Proposed%20Stipulated%20Judgment.pdf',
   admissionSource='Proposed final judgment and permanent injunction, People v. Apollo Education Group, Inc. (San Diego Superior Court)',
   status='settled', statusDetail='Settlement announced April 25, 2024.', amount='$4.5 million',
   url='https://oag.ca.gov/news/press-releases/attorney-general-bonta-announces-45-million-settlement-university-phoenix', sourceTitle='California Attorney General press release, April 25, 2024',
   quote='Under the settlement, the University of Phoenix must pay $4.5 million in penalties and other monetary relief and comply with strong injunctive terms.', file=D+'caag-phoenix-2024.html', noAdmission=True)),
 ('uagc', dict(kind='state', date='2024-02-20', agency='California Attorney General / California Court of Appeal', title='State court judgment (as Ashford University)',
   summary='After a trial, a California court found that Ashford University and its then parent company Zovio made false and misleading statements to prospective students, breaking state consumer-protection laws. The appeals court upheld the judgment and lowered the penalty slightly.',
   status='closed', statusDetail='The Court of Appeal affirmed the March 2022 judgment on February 20, 2024, reducing the penalty by $933,453 to $21,442,329. The appeal did not challenge the trial court’s finding of liability.', amount='More than $21 million in penalties',
   url='https://oag.ca.gov/news/press-releases/attorney-general-bonta-celebrates-latest-win-upholding-21-million-penalty', sourceTitle='California Attorney General press release, February 20, 2024',
   quote='the court affirmed the trial court’s judgment in all but one respect and ordered Ashford University and Zovio to pay more than $21 million in penalties', file=D+'caag-ashford-appeal-pr.html', noAdmission=False,
   relatedUrl='https://oag.ca.gov/system/files/attachments/press-docs/Ashford%20.pdf')),
 ('uagc', dict(kind='federal-aid', date='2023-08-30', agency='U.S. Department of Education', title='Borrower-defense group discharge (as Ashford University)',
   summary='The Department approved federal loan discharges for Ashford University borrowers who enrolled from March 1, 2009 to April 30, 2020.',
   status='closed', statusDetail='Discharges approved for borrowers in the covered period.', amount='$72 million for more than 2,300 borrowers (Department announcement)',
   url='https://studentaid.gov/sites/default/files/ashford-executive-summary.pdf', sourceTitle='Ashford University borrower defense executive summary',
   quote='The U.S. Department of Education (ED) has determined that, based on a preponderance of the evidence standard, Ashford University (Ashford) made substantial misrepresentations to federal student loan borrowers from March 1, 2009, through April 30, 2020', file=D+'ed-ashford-bd.pdf', noAdmission=False)),
 ('uagc', dict(kind='regulator', date='2016-09-12', agency='Consumer Financial Protection Bureau (CFPB)', title='CFPB consent order over private student loans (as Ashford University)',
   summary='The CFPB ordered the parent company, Bridgepoint Education, to cancel and refund private loans it made to students and to pay a penalty.',
   admission='None. The company neither admitted nor denied the CFPB’s findings, apart from the facts needed for the CFPB’s jurisdiction.',
   admissionQuote='without admitting or denying any of the findings of fact or conclusions of law, except that Respondent admits the facts necessary to establish the Bureau’s jurisdiction over Respondent and the subject matter of this action',
   admissionUrl='https://files.consumerfinance.gov/f/documents/092016_cfpb_BridgepointConsentOrder.pdf',
   admissionSource='CFPB consent order, In re Bridgepoint Education, Inc., 2016-CFPB-0016',
   status='closed', statusDetail='The CFPB lists the action as “Expired/Terminated/Dismissed.”', amount='Over $23.5 million in relief and an $8 million civil penalty',
   url='https://www.consumerfinance.gov/enforcement/actions/bridgepoint-education-inc/', sourceTitle='CFPB enforcement action: Bridgepoint Education, Inc. (2016-CFPB-0016)',
   quote='Loan forgiveness and refunds and will total over $23.5 million in automatic consumer relief. Bridgepoint must also pay an $8 million civil penalty to the Bureau.', file=D+'cfpb-bridgepoint.html', noAdmission=True)),
 ('uagc', dict(kind='state', date='2014-05-16', agency='Iowa Attorney General', title='State settlement (as Ashford University)',
   summary='Iowa and Ashford University’s parent company signed an agreement on enrollment practices. The company paid the state and denied wrongdoing.',
   admission='None. The company denied wrongdoing.',
   status='settled', statusDetail='Assurance of Voluntary Compliance, May 2014.', amount='$7,250,000',
   url='https://www.iowaattorneygeneral.gov/media/cms/Bridgepoint_Ashford_Iowa_Attorney_G_F0271005A595B.pdf', sourceTitle='Assurance of Voluntary Compliance, State of Iowa and Bridgepoint Education, Inc. and Ashford University',
   quote='nothing contained herein shall constitute or may be construed as an admission or concession of any violation of law, or of any other matter of fact or law, or of any liability or wrongdoing, all of which Respondents expressly deny', file=D+'iaag-ashford-2014.pdf', noAdmission=True)),
 ('apus', dict(kind='state', date='2018-08-08', agency='Massachusetts Attorney General', title='State settlement over disclosures and recruiting calls',
   summary='Massachusetts alleged that the university, which runs American Military University, did not give some required disclosures before enrollment and made excessive recruiting calls. The university agreed to pay and change its disclosures.',
   status='settled', statusDetail='Assurance of discontinuance filed in Suffolk Superior Court, August 2018.', amount='$270,000',
   url='https://www.mass.gov/news/american-military-university-pays-270000-for-alleged-failure-to-disclose-job-prospects-high-pressure-enrollment-tactics', sourceTitle='Massachusetts Attorney General press release, August 8, 2018',
   quote='Under the terms of this settlement, the American Public University System will pay a total of $270,000 to the AG’s Office to provide relief to eligible AMU students, and has agreed to change its disclosures to prospective students.', file=D+'maag-apus.txt', hashBasis='Text capture of the page (the site blocks automated downloads)', noAdmission=False)),
 ('gcu', dict(kind='federal-aid', date='2023-10-31', agency='Federal Student Aid, U.S. Department of Education', title='Proposed federal fine (later rescinded)',
   summary='The Department proposed a fine over how the university described the total cost of some doctoral programs. The Department later rescinded the fine.',
   status='closed', statusDetail='Rescinded in May 2025. The FTC’s August 15, 2025 statement notes that “the Department of Education rescinded a massive fine levied on related grounds.”', amount='$37,735,000 proposed; rescinded',
   url='https://www.ed.gov/sites/ed/files/policy/gen/leg/foia/grand-canyon-university-10-31-23-redacted.pdf', sourceTitle='Department of Education letter to Grand Canyon University, October 31, 2023 (redacted)',
   quote='This letter is to inform you that the U.S. Department of Education (“Department”) intends to fine Grand Canyon University (“GCU”) a total of $37,735,000', file=D+'ed-gcu-fine.pdf', hashBasis='Downloaded PDF (scanned; quote transcribed from page 1)', noAdmission=False)),
 ('gcu', dict(kind='regulator', date='2025-08-15', agency='Federal Trade Commission (FTC)', title='FTC lawsuit dismissed',
   summary='The FTC dismissed the lawsuit it filed in 2023 against Grand Canyon Education and its CEO. Courts had already dismissed the university itself from the case.',
   status='closed', statusDetail='Dismissed by the Commission on August 15, 2025.', amount=None,
   url='https://www.ftc.gov/system/files/ftc_gov/pdf/statement-of-chairman-feguson-joined-by-commissioners-holyoak-and-meador-on-grand-canyon-education-inc.pdf', sourceTitle='Statement of Chairman Ferguson joined by Commissioners Holyoak and Meador on Grand Canyon Education, Inc., August 15, 2025',
   quote='Today, the Commission dismissed its complaint against Grand Canyon Education, Inc., and its CEO, Brian Mueller.', file=D+'ftc-gcu-statement.pdf', noAdmission=False)),
 ('liberty', dict(kind='federal-aid', date='2024-03-05', agency='Federal Student Aid, U.S. Department of Education', title='Campus-safety (Clery Act) fine',
   summary='After a campus-safety reporting review, the university agreed to pay a fine, spend $2 million on campus-safety improvements, and accept two years of monitoring.',
   admission='None beyond the compliance concerns the university had already acknowledged to the Department.',
   admissionQuote='Nothing in this Agreement constitutes an admission of liability or wrongdoing by the University beyond the compliance concerns acknowledged by the University in its prior correspondence with the Department.',
   admissionUrl='https://studentaid.gov/sites/default/files/Liberty-Settlement-Agreement-2024.pdf',
   admissionSource='Settlement agreement, page 3 (scanned; transcribed)',
   status='settled', statusDetail='Settlement signed March 5, 2024. Post-review monitoring ran until April 15, 2026.', amount='$14,000,000 fine',
   url='https://studentaid.gov/sites/default/files/Liberty-Settlement-Agreement-2024.pdf', sourceTitle='Settlement agreement between Liberty University and the U.S. Department of Education, March 5, 2024',
   quote='The University agrees that it will pay the Department a fine in the amount of $14,000,000.00', file=D+'ed-liberty-settlement.pdf', hashBasis='Downloaded PDF (scanned; quote transcribed from page 2)', noAdmission=True,
   relatedUrl='https://studentaid.gov/sites/default/files/Liberty-FPRD-2024.pdf')),
 ('wgu', dict(kind='federal-aid', date='2019-01-11', agency='Federal Student Aid, U.S. Department of Education', title='Federal audit: repayment not required',
   summary='The Department’s Inspector General said WGU’s courses did not meet a distance-education rule in 2013–14. Federal Student Aid decided WGU would not have to return federal aid.',
   status='closed', statusDetail='Final audit determination issued January 11, 2019.', amount=None,
   url='https://www.ed.gov/media/document/20190111-wgu-auditpdf-44092.pdf', sourceTitle='Final audit determination, ED-OIG/A05M0009, January 11, 2019',
   quote='FSA finds that it would not be appropriate to require WGU to return Title IV funds for violating the institutional eligibility requirements under 34 C.F.R. § 600.7(a)(1).', file=D+'ed-wgu-audit-decision.pdf', hashBasis='Downloaded PDF (scanned; quote transcribed from page 8)', noAdmission=False)),
]
for sid,e in M:
    f=e.pop('file'); e['sha256']=sha(f); e.setdefault('hashBasis','Downloaded file')
    add(sid, **e)


# ---------- Reconcile with the accreditors' own current lists (captured under content/rankings/reputation/accreditor-captures) ----------
matches, near = AL.match_all(schools)
problems=[]
for e,sid in near:
    problems.append(f"{e['agency']} list name '{e['name']}' looks like Rankings college {sid} ({schools[sid]['name']}); match it in IDENTITY or dismiss it in DISMISSED after review")
for e,sid,how in matches:
    if e['kind'] in AL.FLAG_KINDS:
        have=[x for x in entries.get(sid,[]) if x['kind']=='accreditor' and x['status']=='open' and AL.AGENCY_CODE.get(x['agency'])==e['agency']]
        if not have:
            problems.append(f"{sid} ({schools[sid]['name']}) is on {e['agency']}'s list ({e['label']}) but has no open accreditor entry; add one with the accreditor page as its source")
# an open accreditor entry with no flag on the accreditor's own list is stale or mislabeled (the lists above cover every agency that publishes one)
flagged={(sid,e['agency']) for e,sid,how in matches if e['kind'] in AL.FLAG_KINDS}
for sid,es in entries.items():
    for x in es:
        if x['kind']=='accreditor' and x['status']=='open' and (sid,AL.AGENCY_CODE.get(x['agency'])) not in flagged and x.get('title')!='Accreditor warning removed':
            problems.append(f"{sid} has an open accreditor entry ({x['agency']}, {x['date']}) that is not on the accreditor's current list; resolve it or fix the list capture")
# every Rankings college must be covered by a captured list for each of its accreditors
for sid,s in schools.items():
    codes={a['code'] for a in s['accreditation']['agencies']}
    if not codes or not codes<=AL.COVERED_AGENCIES: problems.append(f"{sid} has accreditor(s) {sorted(codes)} without a captured list")
if problems:
    print('\n'.join(problems)); sys.exit(1)
mm={}
for e,sid,how in matches: mm[(e['agency'],e['name'])]=(sid,how)
lst=[dict(e, matchedSchool=mm.get((e['agency'],e['name']),(None,None))[0], matchBasis=mm.get((e['agency'],e['name']),(None,None))[1]) for e in AL.parse_all()]
json.dump({'schemaVersion':1,'accessed':AL.ACC,'purpose':'Every institution each accreditor lists as on a sanction or flagged status, parsed by scripts/research/accreditor_lists.py from the captures in this folder, with the Rankings college it matches (if any).','entries':lst},open(str(AL.CAP)+'/lists.json','w'),indent=1,ensure_ascii=False)

# ---------- Per-school record ----------
cfpb={}
for k,x in json.load(open(W+'cfpb.json')).items():
    cfpb.setdefault(x['name'],[]).append(x)
OLD_BEFORE='2021-12-01'
out=[]
counts=collections.Counter()
for sid,s in schools.items():
    es=sorted(entries.get(sid,[]), key=lambda e:e['date'], reverse=True)
    for i,e in enumerate(es):
        e['id']=f"{sid}-{e['kind']}-{e['date']}-{i}"
        last=max(x for x in (e['date'],e.get('resolvedOn'),e.get('lastListed')) if x)
        e['older']= e['status']!='open' and last<OLD_BEFORE
    checked=['dapip','hcm','cfpb','sweet','bd']+['accreditor']+(['targeted'] if sid in TARGETED else [])
    openN=sum(e['status']=='open' for e in es)
    state='none-found' if not es else ('open' if openN else 'records')
    counts[state]+=1
    out.append({'id':sid,'name':s['name'],'state':state,'openCount':openN,'sourcesChecked':checked,
                'cfpbQueries':[q['query'] for q in cfpb.get(s['name'],[])],'entries':es})
doc={'schemaVersion':1,'checkedOn':CHECKED,'window':'Records dated January 1, 2012 or later.','affectsRatings':False,
 'purpose':'Official legal and regulatory records shown as context. They never change a rating, rank or list order.',
 'statusLabels':{'open':'Open','settled':'Settled','resolved':'Resolved','closed':'Closed'},
 'olderBefore':OLD_BEFORE,'sources':SOURCES,
 'exclusions':[
  'FTC 2021 Notices of Penalty Offenses: sent to many colleges as notices, not allegations against any one college.',
  'Private lawsuits and class actions between students and colleges: not official actions.',
  'State licensing-agency citations (for example, California BPPE administrative citations): outside the agencies listed for this record.',
  'Program-level accreditation actions and routine accreditor monitoring or focused reviews: not sanctions on the institution.',
  'Actions against a different college owned by the same company (for example, Kaplan Career Institute in Massachusetts, Spencerian College in Kentucky).',
  'Securities (SEC) matters about parent companies: about investors and company accounting, not the college.',
  'Records dated before 2012.'],
 'summary':{'schools':len(out),'withRecords':counts['records']+counts['open'],'withOpenRecords':counts['open'],'noneFound':counts['none-found'],'entries':sum(len(x['entries']) for x in out)},
 'schools':out}
def fmt(m):
    d=datetime.date.fromisoformat(m.group(0)); return d.strftime('%B ')+str(d.day)+d.strftime(', %Y')
for x in out:
    for e in x['entries']:
        e['statusDetail']=re.sub(r'\b20\d\d-\d\d-\d\d\b',fmt,e['statusDetail'])
json.dump(doc,open(W+'legal-actions.json','w'),indent=1,ensure_ascii=False)
print(json.dumps(doc['summary']))
for x in out:
    if x['entries']: print(x['id'], [(e['date'],e['kind'],e['status']) for e in x['entries']])
