import json,re,html,sys,os
sys.path.insert(0,'.'); from spec2 import SCHOOLS
norm=lambda s:re.sub(r'\s+',' ',s.replace('’',"'").replace('‘',"'").replace('“','"').replace('”','"').replace('\u2026','...')).strip().lower()
BASE=sys.argv[1]  # existing student-sentiment.json in repo
OUT=sys.argv[2]
df={}
for f in ['df_threads.json','df_threads2.json','df_threads3.json']:
    if not os.path.exists(f): continue
    for sid,v in json.load(open(f)).items():
        for t in v:
            key=(t.get('canonical') or t['url']).split('/mybb/')[-1].split('?')[0]
            df.setdefault(key,t)
SEARCHED={'reddit':'Reddit (public threads found through web search)','df':'DegreeForum (school forum and thread pages)'}
doc=json.load(open(BASE))
byid={s['id']:s for s in doc['schools']}
problems=[]
CHECKED='2026-12-02'
for sc in doc['schools']: sc.setdefault('checkedOn',doc['checkedOn'])
for sid,spec in SCHOOLS.items():
    reviewed={u:(t,d) for u,t,d in spec['reviewed']}
    sites=set('df' if 'degreeforum' in u else 'reddit' for u in reviewed)
    for u in reviewed:
        if 'degreeforum' in u:
            key=u.split('/mybb/')[-1]
            if key not in df: problems.append(('no df thread',sid,u))
    themes=[]
    for label,tone,summary,threads in spec['themes']:
        tt=[]
        for url,quote in threads:
            if url not in reviewed: problems.append(('thread not in reviewed',sid,url)); continue
            title,date=reviewed[url]
            if 'degreeforum' in url:
                t=df.get(url.split('/mybb/')[-1])
                if t:
                    if not any(norm(quote) in norm(p) for p in t['posts']): problems.append(('quote not in thread',sid,url,quote))
                    title=html.unescape(t['title']); date=t['first']
            tt.append({'url':url,'title':title,'date':date,'quote':quote})
        themes.append({'label':label,'tone':tone,'summary':summary,'threads':tt})
    state='themes' if themes else 'thin'
    entry={'id':sid,'state':state,'checkedOn':CHECKED,'threadsReviewed':len(reviewed),'searched':[SEARCHED[s] for s in sorted(sites,reverse=True)],'themes':themes}
    byid[sid]=entry
order=[s['id'] for s in doc['schools']]+[s for s in SCHOOLS if s not in {x['id'] for x in doc['schools']}]
doc['schools']=[byid[i] for i in order]
doc['checkedOn']=CHECKED
print('problems',json.dumps(problems,indent=0,ensure_ascii=False))
json.dump(doc,open(OUT,'w'),indent=1,ensure_ascii=False)
for s in doc['schools']: print(s['id'],s['state'],s['threadsReviewed'],len(s['themes']))
