import json,re,html,os
c=json.load(open('df_candidates.json'))
tid2=[(sid,t) for sid,ts in c.items() for t in ts]
out={}
def clean(s):
    s=re.sub(r'<blockquote.*?</blockquote>',' ',s,flags=re.S)
    s=re.sub(r'<br ?/?>','\n',s); s=re.sub(r'<[^>]+>',' ',s); s=html.unescape(s)
    return re.sub(r'[ \t]+',' ',s).strip()
for sid,t in tid2:
    p='raw/threads/'+t['tid']+'.html'
    if not os.path.exists(p): continue
    h=open(p,errors='ignore').read()
    dates=re.findall(r'class="post_date">(\d\d-\d\d-\d{4})',h)
    seen=set();bodies=[]
    for pid,b in re.findall(r'<div class="post_body scaleimages" id="pid_(\d+)">(.*?)</div>\s*(?:<div class="post_meta|</div>)',h,re.S):
        if pid not in seen: seen.add(pid); bodies.append(b)
    posts=[clean(b) for b in bodies]
    iso=lambda d:f"{d[6:10]}-{d[0:2]}-{d[3:5]}"
    out.setdefault(sid,[]).append({'tid':t['tid'],'url':t['url'],'title':html.unescape(t['title']),'first':iso(dates[0]) if dates else None,'last':iso(dates[-1]) if dates else None,'posts':posts})
json.dump(out,open('df_threads.json','w'),indent=1,ensure_ascii=False)
for sid,ts in out.items(): print(sid,len(ts),sum(len(t['posts']) for t in ts))
