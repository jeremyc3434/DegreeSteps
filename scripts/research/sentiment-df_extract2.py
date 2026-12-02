import json,re,html,os,hashlib
def clean(s):
    s=re.sub(r'<blockquote.*?</blockquote>',' ',s,flags=re.S); s=re.sub(r'<br ?/?>','\n',s); s=re.sub(r'<[^>]+>',' ',s); s=html.unescape(s)
    return re.sub(r'[ \t]+',' ',s).strip()
out={}
for line in open('df_urls.txt'):
    sid,url=line.split(); fn='raw/threads2/'+hashlib.sha1(url.encode()).hexdigest()[:12]+'.html'
    if not os.path.exists(fn): continue
    h=open(fn,errors='ignore').read()
    title=html.unescape((re.search(r'<title>([^<]*)',h) or [None,''])[1]).strip()
    canon=(re.search(r'<link rel="canonical" href="([^"]+)"',h) or [None,url])[1]
    seen=set();posts=[];dates=[]
    for pid,b in re.findall(r'<div class="post_body scaleimages" id="pid_(\d+)">(.*?)</div>\s*(?:<div class="post_meta|</div>)',h,re.S):
        if pid not in seen: seen.add(pid); posts.append(clean(b))
    dates=re.findall(r'class="post_date">(\d\d-\d\d-\d{4})',h)
    if 'printthread' in url:
        parts=re.split(r'<div class="post">|<td class="tcat"',h)
        posts=[clean(x) for x in re.findall(r'<div class="entry">(.*?)</div>',h,re.S)]
        dates=re.findall(r'(\d\d-\d\d-\d{4}), \d\d:\d\d [AP]M',h)
    iso=[f"{d[6:10]}-{d[0:2]}-{d[3:5]}" for d in dates]
    pages=max([int(x) for x in re.findall(r'page=(\d+)',h)]+[1])
    out.setdefault(sid,[]).append({'url':url,'canonical':canon,'title':title,'first':min(iso) if iso else None,'last':max(iso) if iso else None,'pages':pages,'posts':posts})
json.dump(out,open('df_threads2.json','w'),indent=1,ensure_ascii=False)
for sid,ts in out.items():
    for t in ts: print(sid,t['first'],t['last'],'p',t['pages'],'n',len(t['posts']),t['title'][:60])
