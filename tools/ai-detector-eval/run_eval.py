import json,sys,os,time,torch,re
from transformers import AutoTokenizer,AutoModelForSequenceClassification,AutoModelForCausalLM
torch.set_num_threads(6)
rows=json.load(open('data/eval_set.json'))
def classifier(name):
    tok=AutoTokenizer.from_pretrained(name);m=AutoModelForSequenceClassification.from_pretrained(name).eval()
    labels={i:l.lower() for i,l in m.config.id2label.items()}
    ai=[i for i,l in labels.items() if re.search(r'fake|chatgpt|\bai\b|machine|generated|llm',l)]
    if not ai and len(labels)==2: ai=[1]
    print(name,labels,'ai idx',ai,flush=True)
    out=[]
    for r in rows:
        enc=tok(r['text'],return_tensors='pt',truncation=True,max_length=512)
        with torch.no_grad(): logits=m(**enc).logits[0]
        p=torch.softmax(logits,-1) if logits.numel()>1 else torch.sigmoid(logits)
        out.append(float(p[ai[0]]) if logits.numel()>1 else float(p[0]))
    return out
def binoculars(obs_name,perf_name,dtype=torch.float32):
    tok=AutoTokenizer.from_pretrained(obs_name)
    obs=AutoModelForCausalLM.from_pretrained(obs_name,dtype=dtype).eval()
    perf=AutoModelForCausalLM.from_pretrained(perf_name,dtype=dtype).eval()
    out=[]
    for i,r in enumerate(rows):
        if i%50==0: print('progress',i,flush=True)
        enc=tok(r['text'],return_tensors='pt',truncation=True,max_length=512)
        with torch.no_grad():
            lo=obs(**enc).logits[0,:-1].float();lp=perf(**enc).logits[0,:-1].float()
        tgt=enc['input_ids'][0,1:]
        ppl=torch.nn.functional.cross_entropy(lp,tgt).item()
        xent=(-(torch.softmax(lo,-1)*torch.log_softmax(lp,-1)).sum(-1)).mean().item()
        out.append(ppl/xent)  # lower = more AI-like
    return out
which=sys.argv[1]
t=time.time()
if which=='binoculars-qwen0.5': s=binoculars('Qwen/Qwen2.5-0.5B','Qwen/Qwen2.5-0.5B-Instruct');higher_ai=False
elif which=='binoculars-qwen1.5-bf16': s=binoculars('Qwen/Qwen2.5-1.5B','Qwen/Qwen2.5-1.5B-Instruct',torch.bfloat16);higher_ai=False
elif which=='binoculars-qwen1.5': s=binoculars('Qwen/Qwen2.5-1.5B','Qwen/Qwen2.5-1.5B-Instruct');higher_ai=False
else: s=classifier(which);higher_ai=True
json.dump({'model':which,'higher_is_ai':higher_ai,'scores':s,'seconds':round(time.time()-t)},open('scores/'+which.replace('/','__')+'.json','w'))
print('done',which,round(time.time()-t),'s',flush=True)
