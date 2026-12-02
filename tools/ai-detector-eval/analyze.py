import json,glob,sys,math
rows=json.load(open('data/eval_set.json'))
def auroc(pos,neg):
    if not pos or not neg: return None
    s=0
    for p in pos:
        for n in neg: s+= 1 if p>n else 0.5 if p==n else 0
    return s/(len(pos)*len(neg))
out=[]
for f in sorted(g for g in glob.glob('scores/*.json') if 'extra' not in g):
    d=json.load(open(f)); sc=d['scores']
    if not d['higher_is_ai']: sc=[-x for x in sc]  # orient: higher = more AI-like
    R=[dict(r,s=s) for r,s in zip(rows,sc)]
    cal=[r for r in R if r['split']=='cal']; test=[r for r in R if r['split']=='test']
    ch=sorted(r['s'] for r in cal if r['label']=='human')
    strong=max(ch)  # Strong = above every calibration human text (zero false Strong on calibration)
    some=ch[int(0.9*(len(ch)-1))]  # Some = above the 90th percentile of calibration human texts
    # Binary reference threshold (Youden J on calibration), for accuracy only
    best=None
    for t in sorted(set(r['s'] for r in cal)):
        tp=sum(r['s']>=t for r in cal if r['label']=='ai'); fn=sum(r['s']<t for r in cal if r['label']=='ai')
        fp=sum(r['s']>=t for r in cal if r['label']=='human'); tn=sum(r['s']<t for r in cal if r['label']=='human')
        j=tp/(tp+fn)-fp/(fp+tn)
        if best is None or j>best[0]: best=(j,t)
    tb=best[1]
    def band(s): return 'Strong' if s>strong else 'Some' if s>some else 'Low'
    H=[r for r in test if r['label']=='human']; E=[r for r in H if r['esl']]; N=[r for r in H if not r['esl']]; A=[r for r in test if r['label']=='ai']; M=[r for r in test if r['label']=='mixed']
    rate=lambda xs,b: (sum(band(r['s'])==b for r in xs), len(xs))
    acc=sum((r['s']>=tb)==(r['label']=='ai') for r in test if r['label']!='mixed')/len([r for r in test if r['label']!='mixed'])
    # whole-set ESL check (cal+test) — the pass bar is about any ESL human text landing in Strong
    allE=[r for r in R if r['label']=='human' and r['esl']]
    res={'model':d['model'],'seconds':d.get('seconds'),
         'auroc_all':round(auroc([r['s'] for r in A],[r['s'] for r in H]),3),
         'auroc_esl_vs_ai':round(auroc([r['s'] for r in A],[r['s'] for r in E]),3),
         'test_esl_strong':rate(E,'Strong'),'test_native_strong':rate(N,'Strong'),'test_human_strong':rate(H,'Strong'),
         'test_esl_some':rate(E,'Some'),'test_ai_strong':rate(A,'Strong'),'test_ai_low':rate(A,'Low'),'test_mixed_strong':rate(M,'Strong'),
         'binary_accuracy_test':round(acc,3),
         'binary_esl_false_positive_test':(sum(r['s']>=tb for r in E),len(E)),
         'all_esl_above_strong_threshold':(sum(r['s']>strong for r in allE),len(allE)),
         'test_esl_250plus_strong':rate([r for r in E if r['words']>=250],'Strong'),'test_human_250plus_strong':rate([r for r in H if r['words']>=250],'Strong'),'test_ai_250plus_strong':rate([r for r in A if r['words']>=250],'Strong'),
         'groups_ai_strong':{g:rate([r for r in A if r['group']==g],'Strong') for g in sorted(set(r['group'] for r in A))}}
    res['passes_esl_bar']= res['test_esl_strong'][0]==0 and res['test_human_strong'][0]<=0.02*res['test_human_strong'][1]
    # A band that never fires is safe but useless: require Strong to catch at least half of the AI texts.
    res['useful']= res['test_ai_strong'][0]>=0.5*res['test_ai_strong'][1]
    res['passes']= res['passes_esl_bar'] and res['useful']
    out.append(res)
json.dump(out,open('results.json','w'),indent=1)
for r in out: print(json.dumps(r))
