import json,csv,random,collections
random.seed(7)
L='liang/Data_and_Results/'
def ld(p): return [x['document'] for x in json.load(open(L+p+'/GPTZero.json'))]
rows=[]
def add(texts,group,label,src,esl=False):
    for t in texts: rows.append({'text':t.strip(),'group':group,'label':label,'source':src,'esl':esl,'words':len(t.split())})
add(ld('Human_Data/TOEFL_real_91'),'human-esl-toefl','human','Liang et al. TOEFL (MIT)',True)
r=list(csv.DictReader(open('ellipse/ELLIPSE_Final_github_train.csv',encoding='utf-8',errors='ignore')))
ell=[x['full_text'] for x in r if len(x['full_text'].split())>=250];random.shuffle(ell)
add(ell[:50],'human-esl-ellipse','human','ELLIPSE ELL corpus (CC BY 4.0)',True)
h=ld('Human_Data/HewlettStudentEssay_real_88');random.shuffle(h);add(h[:30],'human-native-k12','human','Hewlett ASAP via Liang (MIT)')
c=ld('Human_Data/CollegeEssay_real_70');random.shuffle(c);add(c[:30],'human-native-college','human','College essays via Liang (MIT)')
raid=json.load(open('raid_sample.json'))
add([x['text'] for x in raid['human'][:20]],'human-native-news','human','RAID human news')
add([x['text'] for x in raid['ai']],'ai-raid','ai','RAID (GPT-4, ChatGPT, Llama, Mistral, Cohere)')
add([x['text'] for x in raid['para'][:20]],'ai-paraphrased','ai','RAID paraphrase attack')
add(ld('GPT_Data/CollegeEssay_gpt3_31'),'ai-gpt3-college','ai','Liang GPT-3.5 college essays')
add(json.load(open('assistant_ai_essays.json')),'ai-modern-essay','ai','Modern LLM essays written for this eval')
add(ld('Human_Data/TOEFL_gpt4polished_91')[:20],'mixed-esl-polished','mixed','TOEFL polished by GPT-4 (Liang)',True)
for i,row in enumerate(rows): row['id']=i; row['split']='cal' if random.random()<0.5 else 'test'
json.dump(rows,open('data/eval_set.json','w'))
print(len(rows),collections.Counter(r['group'] for r in rows))
