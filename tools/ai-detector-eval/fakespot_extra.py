import json,time,re,torch,sys
from transformers import AutoTokenizer,AutoModelForSequenceClassification
torch.set_num_threads(int(sys.argv[1]) if len(sys.argv)>1 else 3)
N='fakespot-ai/roberta-base-ai-text-detection-v1'
tok=AutoTokenizer.from_pretrained(N);m=AutoModelForSequenceClassification.from_pretrained(N).eval()
print(m.config.id2label,flush=True)
ai=[i for i,l in m.config.id2label.items() if re.search(r'ai|fake|machine|generated',l.lower())][0]
def score(t):
    enc=tok(t,return_tensors='pt',truncation=True,max_length=512)
    with torch.no_grad(): return float(torch.softmax(m(**enc).logits[0],-1)[ai])
main=json.load(open('data/eval_set.json')); extra=json.load(open('extra/extra_set.json'))
RAIDG={'ai-raid','ai-paraphrased','human-native-news'}
# 1) doc scores on extra
import os
prev=json.load(open('scores/fakespot_extra.json')) if os.path.exists('scores/fakespot_extra.json') else {}
t=time.time(); xs=prev.get('extra_doc') or [score(r['text']) for r in extra]; print('extra docs',len(extra),round(time.time()-t),'s',flush=True)
# 2) latency on a ~300-word and ~600-word doc
lat={}
for name,txt in [('300w',' '.join(main[0]['text'].split()[:300])),('long512tok',' '.join((main[0]['text']+' ')*4).split()[:700])]:
    txt=' '.join(txt) if isinstance(txt,list) else txt
    score(txt); ts=[]
    for _ in range(5): a=time.time(); score(txt); ts.append(time.time()-a)
    lat[name]=round(sorted(ts)[2],3)
print('latency',lat,flush=True)
# 3) sentence windows
def sents(t): return [s for s in re.split(r'(?<=[.!?])\s+(?=[A-Z"\'(])',t.strip()) if s.strip()]
def windows(t):
    S=sents(t); W=[' '.join(S[max(0,i-1):i+2]) for i in range(len(S))]; out=[]
    for b in range(0,len(W),16):
        enc=tok(W[b:b+16],return_tensors='pt',truncation=True,max_length=512,padding=True)
        with torch.no_grad(): out+= [float(x) for x in torch.softmax(m(**enc).logits,-1)[:,ai]]
    return out
win=prev.get('windows',{})
t=time.time()
targets=[('m',i,r) for i,r in enumerate(main) if r['group'] not in RAIDG]+[('x',i,r) for i,r in enumerate(extra)]
for k,(s,i,r) in enumerate(targets):
    if f'{s}{i}' in win: continue
    win[f'{s}{i}']=windows(r['text'])
    if k%20==0: json.dump({'extra_doc':xs,'latency_s':lat,'threads':torch.get_num_threads(),'windows':win},open('scores/fakespot_extra.json','w'))
    if k%25==0: print('win',k,len(targets),round(time.time()-t),flush=True)
json.dump({'extra_doc':xs,'latency_s':lat,'threads':torch.get_num_threads(),'windows':win,'seconds_windows':round(time.time()-t)},open('scores/fakespot_extra.json','w'))
print('done',flush=True)
