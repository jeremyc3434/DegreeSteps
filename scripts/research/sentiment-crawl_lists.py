import re, time, json, subprocess, html, sys, os
UA='Mozilla/5.0 (DegreeSteps research; thread links and short excerpts only)'
BASE='https://www.degreeforum.net/mybb/'
FORUMS={'wgu':'Forum-WGU-Western-Governors-University-Discussion','tesu':'Forum-TESU-Thomas-Edison-State-University-Discussion','charter-oak':'Forum-COSC-Charter-Oak-State-College-Discussion','excelsior':'Forum-EU-Excelsior-University-Discussion','umpi':'Forum-UMPI-University-of-Maine-at-Presque-Isle-Discussion','ipeds-488846':'Forum-UoPeople-University-of-the-People-Discussion','general':'Forum-General-Big-3-B-M-colleges-and-other-colleges'}
MAXP={'general':60}
def get(url):
    return subprocess.run(['curl','-sL','-A',UA,url],capture_output=True,text=True,errors='ignore').stdout
out={}
for key,slug in FORUMS.items():
    threads={}; page=1; last=None
    while True:
        t=get(BASE+slug+(f'?page={page}' if page>1 else ''))
        os.makedirs('raw/lists',exist_ok=True); open(f'raw/lists/{key}-{page}.html','w').write(t)
        if last is None:
            ps=[int(x) for x in re.findall(r'page=(\d+)',t)]; last=max(ps) if ps else 1
        for m in re.finditer(r'id="tid_(\d+)"><a href="(Thread-[^"]+)">(.*?)</a></span></span>\s*<div><span class="author smalltext">.*?thread_start_datetime smalltext">([^<]+)</span>.*?whoposted&tid=\1"[^>]*>([\d,]+)</a>.*?class="lastpost smalltext">([^<]+)<',t,re.S):
            tid,href,title,start,replies,lastpost=m.groups()
            threads[tid]={'tid':tid,'url':BASE+href,'title':html.unescape(title),'started':start.strip(),'replies':int(replies.replace(',','')),'lastPost':lastpost.strip()}
        print(key,page,last,len(threads),flush=True)
        page+=1
        if page>min(last,MAXP.get(key,40)): break
        time.sleep(3)
    out[key]=list(threads.values())
    json.dump(out,open('lists.json','w'),indent=1)
    time.sleep(3)
