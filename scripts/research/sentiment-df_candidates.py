import json,re
d=json.load(open('lists.json'))
A={'university-of-phoenix':[r'\bphoenix\b',r'\bUoP(?!eople)\b'],'wgu':[r'\bWGU\b',r'western governors'],'walden-university':[r'\bwalden\b'],'purdue-global':[r'purdue global',r'\bPUG\b',r'exceltrack'],
'umass-global':[r'umass global',r'brandman'],'south-college':[r'south college'],'columbia-southern':[r'columbia southern',r'\bCSU\b(?! global)'],'apus':[r'\bAPUS\b',r'\bAMU\b',r'american public univ',r'american military univ'],
'bellevue':[r'bellevue'],'asu':[r'\bASU\b(?! ?global)',r'arizona state'],'uagc':[r'\bUAGC\b',r'ashford',r'arizona global'],'azusa-pacific':[r'azusa'],'umgc':[r'\bUMGC\b',r'\bUMUC\b',r'maryland global'],
'excelsior':[r'excelsior',r'\bEU\b'],'california-baptist':[r'california baptist',r'\bCBU\b'],'liberty':[r'\bliberty\b'],'gcu':[r'\bGCU\b',r'grand canyon'],'snhu':[r'\bSNHU\b',r'southern new hampshire'],
'indiana-tech':[r'indiana tech'],'regent':[r'\bregent\b'],'cumberlands':[r'cumberlands'],'nichols':[r'\bnichols\b'],'wilmington':[r'wilmington'],'norwich':[r'norwich'],'capella':[r'capella',r'flexpath'],
'odu':[r'\bODU\b',r'old dominion'],'post':[r'post university'],'upper-iowa':[r'upper iowa'],'tiffin':[r'tiffin'],'troy':[r'\btroy\b'],'umpi':[r'\bUMPI\b',r'presque isle',r'yourpace'],'champlain':[r'champlain'],
'waldorf':[r'waldorf'],'winthrop-university':[r'winthrop'],'tesu':[r'\bTESU\b',r'thomas edison'],'charter-oak':[r'charter oak',r'\bCOSC\b'],'ipeds-488846':[r'university of the people',r'\bUoPeople\b',r'\bUoPe?\b'],
'ipeds-164632':[r'bay path'],'ipeds-449889':[r'american college of education'],'ipeds-211477':[r'central penn'],'ipeds-495916':[r'pathways college'],'ipeds-169327':[r'cleary'],'ipeds-200022':[r'bismarck'],'davenport':[r'davenport'],'ipeds-224615':[r'dallas college']}
FOR={'wgu':'wgu','tesu':'tesu','charter-oak':'charter-oak','excelsior':'excelsior','umpi':'umpi','ipeds-488846':'ipeds-488846'}
out={}
for sid,pats in A.items():
    c=[]
    for k,ts in d.items():
        for t in ts:
            yr=int(t['started'][6:10])
            hit = (FOR.get(sid)==k) or any(re.search(p,t['title'],re.I) for p in pats)
            if hit and yr>=2022: c.append(dict(t,forum=k,year=yr))
    c.sort(key=lambda t:(-int(t['replies']),))
    out[sid]=c
json.dump(out,open('df_candidates.json','w'),indent=1)
for sid,c in out.items(): print(sid,len(c),[t['title'][:40] for t in c[:3]] if FOR.get(sid) is None else '')
