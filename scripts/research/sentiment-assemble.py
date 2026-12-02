import json,re,html,os,sys
# Research helper (not run in CI). Run inside the research folder that holds notes/, df_threads*.json and spec.py.
sys.path.insert(0,'.')
try:
    from spec import SPEC
except ImportError:
    import importlib.util
    _spec=importlib.util.spec_from_file_location('spec',os.path.join(os.path.dirname(__file__),'sentiment-spec.py')); _m=importlib.util.module_from_spec(_spec); _spec.loader.exec_module(_m); SPEC=_m.SPEC
norm=lambda s:re.sub(r'\s+',' ',s.replace('’',"'").replace('‘',"'").replace('“','"').replace('”','"')).strip().lower()
df={}
for f in ['df_threads.json','df_threads2.json']:
    for sid,v in json.load(open(f)).items():
        for t in v:
            key=(t.get('canonical') or t['url']).split('/mybb/')[-1].split('?')[0]
            df.setdefault(key,t); df[key].setdefault('sids',set()).add(sid)
notes={}
for fn in os.listdir('notes'):
    n=json.load(open('notes/'+fn))
    for t in n['threads']: notes[t['url']]=dict(t,sid=n['id'])
SEARCHED={'reddit':'Reddit (public threads found through web search)','df':'DegreeForum (school forum and thread pages)'}
out=[];problems=[]
for sid,themes in SPEC.items():
    reviewed=set(); sites=set()
    for k,t in df.items():
        if sid in t['sids'] and t['posts']: reviewed.add('df:'+k); sites.add('df')
    for u,t in notes.items():
        if t['sid']==sid: reviewed.add(u); sites.add('reddit')
    js=[]
    for label,tone,summary,threads in themes:
        tt=[]
        for url,quote in threads:
            if 'reddit.com' in url:
                t=notes.get(url); 
                if not t: problems.append(('no note',sid,url)); continue
                ok=any(norm(quote) in norm(q) for q in t['quotes']); title=t['title']; date=t['date']
            else:
                key=url.split('/mybb/')[-1]; t=df.get(key)
                if not t: problems.append(('no df',sid,url)); continue
                ok=any(norm(quote) in norm(p) for p in t['posts']); title=html.unescape(t['title']); date=t['first']
                reviewed.add('df:'+key); sites.add('df')
            if not ok: problems.append(('quote not found',sid,url,quote))
            tt.append({'url':url,'title':title,'date':date,'quote':quote})
        js.append({'label':label,'tone':tone,'summary':summary,'threads':tt})
    out.append({'id':sid,'state':'themes','threadsReviewed':len(reviewed),'searched':[SEARCHED[s] for s in sorted(sites,reverse=True)],'themes':js})
print('problems',json.dumps(problems,indent=0,ensure_ascii=False))
doc={'schemaVersion':1,'checkedOn':'2026-12-01','affectsRatings':False,
 'caveat':'Recurring themes from public posts on Reddit and DegreeForum. These are self-selected posts, not a survey, and one person’s experience may not match yours. Themes are summaries with links, not scores.',
 'method':'We read public threads and keep a theme only when at least two different threads raise it. Quotes are short and copied exactly; usernames are left out. Reddit threads were found through public web search results because Reddit does not allow automated collection without an API agreement. DegreeForum pages were read at a slow rate, following the site’s robots file.',
 'schools':out}
json.dump(doc,open('student-sentiment.json','w'),indent=1,ensure_ascii=False)
for s in out: print(s['id'],s['threadsReviewed'],len(s['themes']))
