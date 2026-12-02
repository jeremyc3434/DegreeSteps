import json,glob
RAIDG={'ai-raid','ai-paraphrased','human-native-news'}  # RAID-derived rows: in Fakespot's training data
main=json.load(open('data/eval_set.json')); extra=json.load(open('extra/extra_set.json'))
def auroc(pos,neg):
    s=sum(1 if p>n else 0.5 if p==n else 0 for p in pos for n in neg); return round(s/(len(pos)*len(neg)),3)
fx=json.load(open('scores/fakespot_extra.json'))
out=[]
for f in sorted(glob.glob('scores/*.json')):
    if 'extra' in f: continue
    d=json.load(open(f)); sc=d['scores'] if d['higher_is_ai'] else [-x for x in d['scores']]
    R=[dict(r,s=s,key=f"m{i}") for i,(r,s) in enumerate(zip(main,sc)) if r['group'] not in RAIDG]
    isfs='fakespot' in d['model']
    if isfs: R+= [dict(r,s=s,key=f"x{i}") for i,(r,s) in enumerate(zip(extra,fx['extra_doc']))]
    cal=[r for r in R if r['split']=='cal']; test=[r for r in R if r['split']=='test']
    ch=sorted(r['s'] for r in cal if r['label']=='human'); strong=max(ch); some=ch[int(0.9*(len(ch)-1))]
    best=None
    for t in sorted(set(r['s'] for r in cal)):
        P=[r for r in cal if r['label']=='ai'];N=[r for r in cal if r['label']=='human']
        j=sum(r['s']>=t for r in P)/len(P)-sum(r['s']>=t for r in N)/len(N)
        if best is None or j>best[0]: best=(j,t)
    tb=best[1]
    band=lambda s:'Strong' if s>strong else 'Some' if s>some else 'Low'
    H=[r for r in test if r['label']=='human'];E=[r for r in H if r['esl']];A=[r for r in test if r['label']=='ai'];M=[r for r in test if r['label']=='mixed']
    cnt=lambda xs,b:[sum(band(r['s'])==b for r in xs),len(xs)]
    nm=[r for r in test if r['label']!='mixed']
    res=dict(model=d['model'],thresholds=dict(strong=strong,some=some,binary=tb),
      test_esl_strong=cnt(E,'Strong'),test_esl_some=cnt(E,'Some'),all_esl_strong=cnt([r for r in R if r['esl'] and r['label']=='human'],'Strong'),
      test_human_strong=cnt(H,'Strong'),test_ai_strong=cnt(A,'Strong'),test_ai_low=cnt(A,'Low'),test_mixed_strong=cnt(M,'Strong'),
      auroc=auroc([r['s'] for r in A],[r['s'] for r in H]),auroc_esl=auroc([r['s'] for r in A],[r['s'] for r in E]),
      binary_accuracy=round(sum((r['s']>=tb)==(r['label']=='ai') for r in nm)/len(nm),3),
      binary_esl_fp=[sum(r['s']>=tb for r in E),len(E)],
      by_group={g:cnt([r for r in test if r['group']==g],'Strong')+[cnt([r for r in test if r['group']==g],'Some')[0]] for g in sorted(set(r['group'] for r in test))},
      includes_extra_set=isfs)
    res['passes_esl_bar']=res['test_esl_strong'][0]==0 and res['all_esl_strong'][0]==0 and res['test_human_strong'][0]<=0.02*res['test_human_strong'][1]
    res['useful']=res['test_ai_strong'][0]>=0.5*res['test_ai_strong'][1]
    if isfs:
        W=fx['windows']; rows={r['key']:r for r in R}
        def hl(r,thr): return [w>thr for w in W[r['key']]] if band(r['s'])!='Low' else [False]*len(W[r['key']])
        calw=[w for r in cal if r['label']=='human' for w in W[r['key']]]
        wthr=sorted(calw)[int(0.99*(len(calw)-1))]
        hres={}
        for name,thr in [('window>doc_strong',strong),('window>p99_cal_human_window',wthr)]:
            def stat(xs):
                anyh=sum(any(hl(r,thr)) for r in xs); frac=[sum(hl(r,thr))/max(1,len(hl(r,thr))) for r in xs]
                return dict(docs_with_highlight=[anyh,len(xs)],mean_share_sentences_highlighted=round(sum(frac)/len(frac),3))
            hres[name]=dict(threshold=round(thr,4),esl_human=stat(E),all_human=stat(H),ai=stat(A),mixed=stat(M))
        # sentence-level sanity on mixed (TOEFL polished by GPT-4): whole doc rewritten, so no ground-truth per sentence
        res['highlights']=hres
        res['latency_s_cpu']=fx['latency_s']
    out.append(res)
json.dump(out,open('results_honest.json','w'),indent=1)
for r in out: print(json.dumps({k:v for k,v in r.items() if k not in('highlights','by_group')}));print('  groups',r['by_group']);r.get('highlights') and print('  HL',json.dumps(r['highlights']))
