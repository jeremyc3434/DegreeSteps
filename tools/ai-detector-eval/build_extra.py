import csv,json,random,re,urllib.request
# Download first: mkdir -p extra && curl -sL -o extra/persuasion.csv https://huggingface.co/datasets/Anthropic/persuasion/resolve/main/persuasion_data.csv
random.seed(7)
rows=list(csv.DictReader(open('extra/persuasion.csv')))
def wc(t): return len(t.split())
out=[]
def add(text,group,label,source):
    out.append(dict(text=text.strip(),group=group,label=label,source=source,esl=False,words=wc(text),id=f'x{len(out)}',split='test'))
seen=set()
for src,n in [('Claude 3 Opus',25),('Claude 3 Haiku',15),('Claude 2',10)]:
    c=[r for r in rows if r['source']==src and wc(r['argument'])>=150 and r['argument'] not in seen]
    for r in random.sample(c,n): seen.add(r['argument']); add(r['argument'],'ai-claude-persuasion','ai','Anthropic/persuasion ('+src+'), excluded from Fakespot training')
h=[r for r in rows if r['source']=='Human' and wc(r['argument'])>=150]
h=list({r['argument']:r for r in h}.values())
for r in random.sample(h,min(50,len(h))): add(r['argument'],'human-persuasion-crowd','human','Anthropic/persuasion human-written (crowdworkers, L1 unknown)')
alp=[]
for off in range(0,4000,100):
    u=f'https://datasets-server.huggingface.co/rows?dataset=vicgalle/alpaca-gpt4&config=default&split=train&offset={off*13}&length=100'
    try: d=json.load(urllib.request.urlopen(u,timeout=30))
    except Exception as e: print('err',e); continue
    for x in d['rows']:
        o=x['row']['output']; ins=x['row']['instruction']
        if 180<=wc(o)<=500 and re.search(r'essay|write|describe|explain|discuss|story|article|paragraph',ins,re.I) and not re.search(r'```|\n\s*\d+\.|\n\s*[-*] ',o):
            alp.append(o)
    if len(alp)>=120: break
for o in random.sample(alp,min(30,len(alp))): add(o,'ai-gpt4-alpaca','ai','vicgalle/alpaca-gpt4 (GPT-4), excluded from Fakespot training')
json.dump(out,open('extra/extra_set.json','w'),indent=0)
import collections;print(len(out),collections.Counter(r['group'] for r in out),len(alp))
