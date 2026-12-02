#!/usr/bin/env python3
"""Parse the regional accreditors' own public sanction lists.

The captures live in content/rankings/reputation/accreditor-captures/ (text of
each accreditor page or roll, plus manifest.json with URL, accessed date and
SHA-256).  This module turns them into one flat list of entries and matches
them against the Rankings colleges, so the legal-record generator never depends
only on the Department of Education export (DAPIP), which lags and relabels
some actions.
"""
import hashlib, json, re, sys, unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CAP = ROOT / 'content/rankings/reputation/accreditor-captures'

SANCTION_KINDS = ('warning', 'probation', 'show-cause', 'on-notice')


def read(name):
    return (CAP / name).read_text(encoding='utf-8')


def sha256_file(name):
    return hashlib.sha256((CAP / name).read_bytes()).hexdigest()


def norm(s):
    s = unicodedata.normalize('NFKD', s).encode('ascii', 'ignore').decode()
    s = s.lower().replace('&', ' and ').replace('’', "'")
    s = re.sub(r"[^a-z0-9 ]", ' ', s.replace("'", ''))
    s = re.sub(r'\b(the|of|at|in)\b', ' ', s)
    return re.sub(r'\s+', ' ', s).strip()


def parse_sacscoc():
    out = []
    lines = read('sacscoc-roll-2026-10-29.txt').split('\n')
    row = re.compile(r'^ ?(\S.*?, [A-Za-z .]+, [A-Z]{2}|\S.*?, [A-Za-z .]+, [A-Za-z ]+)\s{2,}(.*)$')
    for i, line in enumerate(lines):
        m = re.match(r'^ ?([^\s].*?),\s+([A-Za-z .\'-]+),\s+([A-Z]{2})\s{2,}(.*)$', line)
        if not m:
            continue
        name, city, st, rest = m.groups()
        rest_s = rest.strip()
        kind = None
        quote = None
        if re.match(r'^Warning\b', rest_s):
            kind, label = 'warning', 'Warning'
        elif re.match(r'^Probation\b', rest_s):
            kind, label = 'probation', 'Probation'
        else:
            prev = lines[i - 1] if i else ''
            if re.search(r'Probation for\s*$', prev):
                nxt = lines[i + 1] if i + 1 < len(lines) else ''
                if 'Good Cause' in nxt:
                    kind, label = 'probation', 'Probation for Good Cause'
        if kind:
            out.append(dict(agency='SACSCOC', name=name.strip(), state=st, kind=kind, label=label,
                            capture='sacscoc-roll-2026-10-29.txt', quote=re.sub(r'\s{2,}', ' | ', line.strip())[:160]))
    return out


def parse_neche():
    t = read('neche-warning-list.txt')
    i = t.index('Warning (Formerly Notation)\nAt its meeting')
    seg = t[i:t.index('\nADDRESS', i)]
    out = []
    for m in re.finditer(r'^\t+([^\t\n]+?)\t*$', seg, re.M):
        name = m.group(1).strip()
        if name and not name.startswith('There are currently'):
            out.append(dict(agency='NECHE', name=name, state=None, kind='warning', label='Warning (formerly Notation)',
                            capture='neche-warning-list.txt', quote=name))
    m = re.search(r'There are currently (\d+) institutions on Probation', seg)
    assert m and m.group(1) == '0', 'NECHE probation list changed'
    m = re.search(r'There are currently (\d+) institutions on Show Cause', seg)
    assert m and m.group(1) == '0', 'NECHE show-cause list changed'
    return out


def parse_msche():
    t = read('msche-noncompliance.txt')
    i = t.index('Non-Compliance Warning\n')
    seg = t[i:t.index('Recent Meetings', i)]
    out, kind, label = [], None, None
    for line in seg.split('\n'):
        s = line.strip()
        if not s:
            continue
        if s == 'Non-Compliance Warning': kind, label = 'warning', 'Non-Compliance Warning'; continue
        if s == 'Non-Compliance Probation': kind, label = 'probation', 'Non-Compliance Probation'; continue
        if s == 'Non-Compliance Show Cause': kind, label = 'show-cause', 'Non-Compliance Show Cause'; continue
        if s == 'Adverse Action': kind, label = 'adverse', 'Adverse Action'; continue
        out.append(dict(agency='MSCHE', name=s, state=None, kind=kind, label=label,
                        capture='msche-noncompliance.txt', quote=f'{label}: {s}'))
    return out


def parse_wscuc():
    out = []
    for fn, kind, label in (('wscuc-accredited-on-warning.txt', 'warning', 'Accredited on Warning'),
                            ('wscuc-accredited-on-probation.txt', 'probation', 'Accredited on Probation'),
                            ('wscuc-accredited-on-show-cause.txt', 'show-cause', 'Accredited on Show Cause'),
                            ('wscuc-accredited-with-notice-of-concern.txt', 'notice-of-concern', 'Accredited with Notice of Concern')):
        t = read(fn)
        for m in re.finditer(r'^(?!SIGN UP)([^\n|]+)\nREAD MORE$', t, re.M):
            out.append(dict(agency='WSCUC', name=m.group(1).strip(), state='CA', kind=kind, label=label,
                            capture=fn, quote=f'{label}: {m.group(1).strip()}'))
    return out


def parse_hlc():
    t = read('hlc-public-disclosure-notices.txt')
    out, kind, label = [], None, None
    for line in t.split('\n'):
        s = line.strip()
        if s.startswith('#### '):
            h = s[5:]
            kind = {'On Notice': 'on-notice', 'On Probation': 'probation', 'Show-Cause Order': 'show-cause',
                    'Institutional Designations': 'designation', 'Removal of Sanction (past six months)': 'removed'}.get(h)
            label = h
        elif s.startswith('- ') and kind:
            m = re.match(r'^- (.*) \(([A-Za-z ]+)\)$', s)
            out.append(dict(agency='HLC', name=m.group(1), state=m.group(2), kind=kind, label=label,
                            capture='hlc-public-disclosure-notices.txt', quote=f'{label}: {s[2:]}'))
    return out


def parse_nwccu():
    t = read('nwccu-institutional-directory.txt')
    out = []
    for m in re.finditer(r'^=== (.+?) \| (\S+)\n(.*?)(?=^=== |\Z)', t, re.M | re.S):
        name, url, body = m.groups()
        sm = re.search(r'^Public Sanction: (.+)$', body, re.M)
        kind = 'none'
        label = 'no Public Sanction line'
        if sm:
            label = sm.group(1).strip()
            kind = label.lower().split()[0]
            kind = {'probation': 'probation', 'warning': 'warning', 'show': 'show-cause'}.get(kind, kind)
        out.append(dict(agency='NWCCU', name=name, state=None, kind=kind, label=label,
                        capture='nwccu-institutional-directory.txt', quote=(sm.group(0) if sm else f'{name}: Current Accreditation Status: Accredited (no Public Sanction line)')))
    return out


# ---------------------------------------------------------------------------------------------------------------
# Manifest: one record per capture.  `original` is the file kept in the research box (raw download) whose SHA-256 is
# recorded; captures marked text-capture were read with a web fetch tool because the accreditor's site blocks
# automated downloads from the research box (HLC: HTTP 403; NWCCU: robot challenge, HTTP 202), so only the SHA-256 of
# the committed text is recorded for them.
ACC = '2026-12-02'
SPEC = [
 dict(file='sacscoc-roll-2026-10-29.txt', agency='SACSCOC', title='SACSCOC Roll of Member and Candidate Institutions, current as of October 29, 2026',
      url='https://commissioncu.org/wp-content/uploads/2026/10/Roll_of_Member_and_Candidate_Institutions_2026.pdf', original='sacscoc-roll-2026-10.pdf',
      hashBasis='Downloaded PDF (text extracted with pdftotext -layout)', asOf='2026-10-29',
      quote='Public Sanction. When an accredited institution fails to demonstrate compliance with a Core Requirement, the SACSCOC Board of Trustees places the institution on one of two sanctions, Warning, the lesser of the two, or Probation.'),
 dict(file='neche-warning-list.txt', agency='NECHE', title='NECHE: Institutions on Warning, Probation, or Show Cause',
      url='https://www.neche.org/institutions-on-warning-probation-or-show-cause/', original='neche-warning-list.html', hashBasis='Downloaded page (text extracted)', asOf=ACC,
      quote='At its meeting on September 25, 2026, the Commission voted to change the name of its action previously titled “Notation” to “Warning”.'),
 dict(file='msche-noncompliance.txt', agency='MSCHE', title='MSCHE: Non-Compliance and Adverse Actions by Status',
      url='https://www.msche.org/non-compliance-and-adverse-actions-by-status/', original='msche-noncompliance.html', hashBasis='Downloaded page (text extracted)', asOf=ACC,
      quote='The Commission publicly displays a list of institutions in a non-compliance or adverse action status as part of its commitment to transparency and enhanced communication with all of its constituencies.'),
 dict(file='wscuc-accredited-on-warning.txt', agency='WSCUC', title='WSCUC: Accreditation Statuses: Accredited on Warning',
      url='https://www.wscuc.org/?accreditation_status=accredited-on-warning', original='wscuc-accredited-on-warning.html', hashBasis='Downloaded page (text extracted)', asOf=ACC,
      quote='ACCREDITATION STATUSES: ACCREDITED ON WARNING'),
 dict(file='wscuc-accredited-on-probation.txt', agency='WSCUC', title='WSCUC: Accreditation Statuses: Accredited on Probation',
      url='https://www.wscuc.org/?accreditation_status=accredited-on-probation', original='wscuc-accredited-on-probation.html', hashBasis='Downloaded page (text extracted)', asOf=ACC,
      quote='ACCREDITATION STATUSES: ACCREDITED ON PROBATION'),
 dict(file='wscuc-accredited-on-show-cause.txt', agency='WSCUC', title='WSCUC: Accreditation Statuses: Accredited on Show Cause',
      url='https://www.wscuc.org/?accreditation_status=accredited-on-show-cause', original='wscuc-accredited-on-show-cause.html', hashBasis='Downloaded page (text extracted)', asOf=ACC,
      quote='ACCREDITATION STATUSES: ACCREDITED ON SHOW CAUSE'),
 dict(file='wscuc-accredited-with-notice-of-concern.txt', agency='WSCUC', title='WSCUC: Accreditation Statuses: Accredited with Notice of Concern',
      url='https://www.wscuc.org/?accreditation_status=accredited-with-notice-of-concern', original='wscuc-accredited-with-notice-of-concern.html', hashBasis='Downloaded page (text extracted)', asOf=ACC,
      quote='ACCREDITATION STATUSES: ACCREDITED WITH NOTICE OF CONCERN'),
 dict(file='wscuc-feb-2025-actions.txt', agency='WSCUC', title='WSCUC: February 2025 Commission Actions',
      url='https://www.wscuc.org/post/february-2025-commission-actions/', original='wscuc-feb-2025-actions.html', hashBasis='Downloaded page (text extracted)', asOf='2025-02-27',
      quote='FOLLOWING A SPECIAL VISIT – ISSUE A NOTICE OF CONCERN Pacific College'),
 dict(file='wscuc-pacific-college.txt', agency='WSCUC', title='WSCUC directory: Pacific College',
      url='https://www.wscuc.org/institutions/pacific-college/', original='wscuc-pacific-college.html', hashBasis='Downloaded page (text extracted)', asOf=ACC,
      quote='Current Accreditation Status: Accredited with Notice of Concern'),
 dict(file='hlc-public-disclosure-notices.txt', agency='HLC', title='HLC: Accreditation Actions, Current Public Disclosure Notices',
      url='https://www.hlcommission.org/for-students/accreditation-actions/', original=None, hashBasis='Text capture of the page (the site blocks automated downloads)', asOf=ACC,
      quote='On Probation Amerion College (West Virginia) Calvary University (Missouri) Sinte Gleska University (South Dakota) Wittenberg University (Ohio)'),
 dict(file='hlc-greenville-financial-issue-designation.txt', agency='HLC', title='HLC Public Disclosure Notice: Greenville University, Financial Issue designation',
      url='https://www.hlcommission.org/wp-content/uploads/PublicDisclosureNotice-Greenville-University.pdf', original=None,
      hashBasis='Text capture of the PDF (the site blocks automated downloads)', asOf='2026-02-02',
      quote='The Higher Learning Commission (HLC) has assigned a Financial Issue designation to Greenville University in Greenville, IL, based on the institution having declared financial exigency.'),
 dict(file='nwccu-institutional-directory.txt', agency='NWCCU', title='NWCCU Institutional Directory: Accreditation Report for the five NWCCU colleges in Rankings',
      url='https://nwccu.org/institutional-directory/', original=None, hashBasis='Text capture of the pages (the site blocks automated downloads)', asOf=ACC,
      quote='Public Sanction: Probation'),
 dict(file='sou-nwccu-letter-2026-08-05.txt', agency='NWCCU', title='NWCCU action letter to Southern Oregon University, August 5, 2026 (hosted by the university)',
      url='https://institutionalresearch.sou.edu/wp-content/uploads/2026/08/Commission_Letter-Southern-Oregon-University-2026-07-09-2.pdf', original='sou-nwccu-letter-2026-08-05.pdf',
      hashBasis='Downloaded PDF (text extracted with pdftotext -layout)', asOf='2026-08-05', quote='Accreditation Issue Sanction of Probation'),
 dict(file='accjc-actions-june-2026.txt', agency='ACCJC', title='ACCJC Commission Actions on Institutions, June 2026',
      url='https://accjc.org/wp-content/uploads/ACCJC-Commission-Actions-on-Institutions-June-2026.pdf', original='accjc-actions-june-2026.pdf',
      hashBasis='Downloaded PDF (text extracted with pdftotext -layout)', asOf='2026-06', quote='ACCEPT SHOW CAUSE REPORT AND REAFFIRM ACCREDITATION FOR THE REMAINDER OF THE CYCLE California Preparatory College'),
 dict(file='accjc-commission-actions.txt', agency='ACCJC', title='ACCJC: Commission Actions on Institutions (list of reports)',
      url='https://accjc.org/commission-actions/', original='accjc-commission-actions.html', hashBasis='Downloaded page (text extracted)', asOf=ACC,
      quote='ACCJC Report of Institutional Actions – June 2026'),
]


def build_manifest(orig_dirs):
    out = []
    for sp in SPEC:
        e = {k: v for k, v in sp.items() if k != 'original'}
        e['accessed'] = ACC
        e['textSha256'] = sha256_file(sp['file'])
        o = sp['original']
        e['originalFile'] = o
        e['originalSha256'] = None
        if o:
            for d in orig_dirs:
                f = Path(d) / o
                if f.exists():
                    e['originalSha256'] = hashlib.sha256(f.read_bytes()).hexdigest()
                    break
            assert e['originalSha256'], f'original missing: {o}'
        out.append(e)
    return {'schemaVersion': 1, 'accessed': ACC, 'captures': out}


def load_manifest():
    return json.loads(read('manifest.json'))


def parse_all():
    return parse_sacscoc() + parse_neche() + parse_msche() + parse_wscuc() + parse_hlc() + parse_nwccu()


def matches(school, entry):
    names = {norm(school['name'])} | {norm(a) for a in school.get('aliases', []) if isinstance(a, str)}
    n = norm(entry['name'])
    if n in names:
        return True
    return False


# ---------------------------------------------------------------------------------------------------------------
# Matching against the Rankings colleges
AGENCY_CODE = {'Southern Association of Colleges and Schools Commission on Colleges (SACSCOC)': 'SACSCOC', 'New England Commission of Higher Education (NECHE)': 'NECHE',
               'Middle States Commission on Higher Education (MSCHE)': 'MSCHE', 'WASC Senior College and University Commission (WSCUC)': 'WSCUC',
               'Higher Learning Commission (HLC)': 'HLC', 'Northwest Commission on Colleges and Universities (NWCCU)': 'NWCCU',
               'Accrediting Commission for Community and Junior Colleges (ACCJC)': 'ACCJC'}
FLAG_KINDS = ('warning', 'probation', 'show-cause', 'on-notice', 'notice-of-concern', 'designation', 'adverse')
COVERED_AGENCIES = {'SACSCOC', 'NECHE', 'MSCHE', 'WSCUC', 'HLC', 'NWCCU', 'ACCJC'}

# An accreditor-list name that is the same institution as a Rankings college under another name.
IDENTITY = {
    ('WSCUC', 'Pacific College'): ('ipeds-442842', 'WSCUC’s directory lists the institution as Pacific College (formerly Pacific College of Health and Science, pacific-college.edu); the Rankings college is its Chicago additional location.'),
}

# Names on a list that look like a Rankings college but are different institutions (reviewed 2026-12-02).
DISMISSED = {
    ('SACSCOC', 'Southwest Virginia Community College', 'ipeds-188182'),  # University of the Southwest is in Hobbs, NM
    ('WSCUC', 'Pacific College', 'azusa-pacific'), ('WSCUC', 'Pacific College', 'ipeds-117104'), ('WSCUC', 'Pacific College', 'ipeds-120768'),
    ('HLC', 'Illinois Institute of Technology', 'ipeds-454227'),  # Chamberlain University-Illinois
    ('HLC', 'Terra State Community College', 'ipeds-487320'),  # Texas State Technical College
    ('HLC', 'Southwestern College', 'ipeds-174507'), ('HLC', 'Southwestern College', 'ipeds-188182'),
    ('WSCUC', 'Lincoln University', 'ipeds-488387'),  # Claremont Lincoln University is a different institution from Lincoln University (Oakland)
    ('NWCCU', 'Roseman University of Health Sciences', 'ipeds-215691'),  # Rosemont College (PA)
}


def school_names(s):
    return {norm(s['name'])} | {norm(a) for a in s.get('aliases', []) if isinstance(a, str)}


GENERIC = set('university college community institute school schools technology technical health sciences science of the at and in for'.split())


def distinct(n):
    return ' '.join(t for t in n.split() if t not in GENERIC)


def close(n, names):
    import difflib
    dn = distinct(n)
    tn = set(dn.split())
    for m in names:
        dm = distinct(m)
        tm = set(dm.split())
        if not dn or not dm:
            continue
        if difflib.SequenceMatcher(None, dn, dm).ratio() >= 0.8:
            return True
        if len(tn & tm) / max(1, len(tn | tm)) >= 0.5:
            return True
    return False


def match_all(schools, entries=None):
    """Return (matches, unexplained_near_misses). matches = [(entry, school_id, how)]."""
    import difflib
    entries = entries if entries is not None else parse_all()
    matches, near = [], []
    for e in entries:
        if e['kind'] in ('none',):
            pass
        ident = IDENTITY.get((e['agency'], e['name']))
        for sid, s in schools.items():
            names = school_names(s)
            n = norm(e['name'])
            if ident and ident[0] == sid:
                matches.append((e, sid, 'identity')); continue
            if n in names:
                matches.append((e, sid, 'name')); continue
            if (e['agency'], e['name'], sid) in DISMISSED:
                continue
            if close(n, m_names := names):
                near.append((e, sid))
    return matches, near


if __name__ == '__main__':
    if '--write-manifest' in sys.argv:
        m = build_manifest(sys.argv[sys.argv.index('--write-manifest') + 1:])
        (CAP / 'manifest.json').write_text(json.dumps(m, indent=1, ensure_ascii=False) + '\n')
        print('wrote manifest', len(m['captures']))
        sys.exit(0)
    es = parse_all()
    from collections import Counter
    print(Counter((e['agency'], e['kind']) for e in es))
    if '--list' in sys.argv:
        for e in es:
            print(e['agency'], e['kind'], e['name'], e['state'])
