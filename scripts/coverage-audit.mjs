/**
 * Quarterly coverage check (read-only). Compares what DegreeSteps shows with what the repo already knows and lists the
 * gaps for an owner to research. It never edits content, publishes a school or plan, opens a pull request or deploys.
 * Reads only committed files and the generated dist data, so it runs offline (tests use it the same way).
 *
 * Checks:
 *  1. Pathway kits whose school is not on Rankings (unless the kit states a notListedReason).
 *  2. Documented self-paced / competency-based programs (content/research/*formats*.json) at schools with no plan in that format.
 *  3. Provider-directory candidates that match no Rankings school (identity unresolved, not yet relevant, or not shown; never auto-published).
 *  4. Schools hidden by the regional-accreditation gate, when the Rankings data lists them.
 *  5. Cited sources whose recheck-by date has passed.
 * Usage: node scripts/coverage-audit.mjs [--as-of YYYY-MM-DD] [--json out.json] [--md out.md]
 */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const list=v=>Array.isArray(v)?v:[];
const normal=v=>String(v||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/&/g,' and ').replace(/\([^)]*\)/g,' ').replace(/\bthe\b/g,' ').replace(/[^a-z0-9]+/g,' ').trim();
const readJson=(rel,optional=false)=>{const file=path.join(root,rel);if(!fs.existsSync(file)){if(optional)return null;throw Error(`Missing ${rel}. Run npm run build first.`);}return JSON.parse(fs.readFileSync(file,'utf8'));};
const quarterOf=date=>`${date.slice(0,4)}-Q${Math.floor((Number(date.slice(5,7))-1)/3)+1}`;

export function runCoverageAudit({asOf=new Date().toISOString().slice(0,10)}={}){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(asOf))throw Error('--as-of must be YYYY-MM-DD');
  const rankings=readJson('dist/data/college-rankings.json');
  const registry=readJson('dist/data/curriculum-registry.json');
  const directory=readJson('dist/data/provider-directory-candidates.json',true);
  const schools=list(rankings.schools);
  const byKey=new Map();
  for(const s of schools)for(const key of [s.id,s.name,...list(s.aliases)])if(key)byKey.set(normal(key),s);
  const findSchool=(...keys)=>keys.map(k=>byKey.get(normal(k))).find(Boolean)||null;

  // 1. Kits not on Rankings.
  const kitDir=path.join(root,'content/pathway-kits');
  const kits=fs.readdirSync(kitDir).sort().map(d=>{const f=path.join(kitDir,d,'school.json');return fs.existsSync(f)?JSON.parse(fs.readFileSync(f,'utf8')):null;}).filter(k=>k&&k.kind!=='provider'&&k.id!=='providers');
  const kitsNotListed=kits.filter(k=>!findSchool(k.id,k.name)&&!k.notListedReason).map(k=>({id:k.id,name:k.name}));
  const kitsExplained=kits.filter(k=>!findSchool(k.id,k.name)&&k.notListedReason).map(k=>({id:k.id,name:k.name,reason:k.notListedReason}));

  // 2. Documented formats without a plan in that format.
  const formatPaces=new Set(['self-paced','competency-subscription']);
  const formatPlans=new Map();
  for(const m of list(registry.models))if(formatPaces.has(m.paceModel)){const k=normal(m.school);formatPlans.set(k,(formatPlans.get(k)||0)+1);}
  const researchDir=path.join(root,'content/research');
  const formatGaps=[];
  for(const f of fs.readdirSync(researchDir).filter(f=>/format/i.test(f)&&f.endsWith('.json')).sort()){
    const data=JSON.parse(fs.readFileSync(path.join(researchDir,f),'utf8'));
    for(const s of list(data.schools)){
      const programs=list(s.programs).filter(p=>formatPaces.has(p.paceModel||list(s.paceModels)[0]));if(!programs.length)continue;
      const listed=findSchool(s.id,s.name);
      const names=[s.name,listed?.name,...list(listed?.aliases)].filter(Boolean).map(normal);
      const plans=names.reduce((n,k)=>Math.max(n,formatPlans.get(k)||0),0);
      if(plans<programs.length)formatGaps.push({school:listed?.name||s.name,listed:Boolean(listed),documentedPrograms:programs.length,formatPlans:plans,file:`content/research/${f}`,examples:programs.slice(0,5).map(p=>p.title)});
    }
  }
  formatGaps.sort((a,b)=>(b.documentedPrograms-b.formatPlans)-(a.documentedPrograms-a.formatPlans)||a.school.localeCompare(b.school));

  // 3. Directory candidates without a resolved identity.
  // Reviewed identities and written explanations (content/rankings/provider-identity-reviews.json) count as resolved.
  const identityReviews=readJson('content/rankings/provider-identity-reviews.json',true);
  const reviewed=new Set(list(identityReviews?.reviews).map(r=>r.candidateId)),explained=new Map(list(identityReviews?.explanations).map(r=>[r.candidateId,r]));
  const unmatched=list(directory?.candidates).filter(c=>!findSchool(c.knownSchoolId,c.name,...list(c.observedNames))&&!reviewed.has(c.id));
  const unresolvedCandidates=unmatched.filter(c=>!explained.has(c.id)).map(c=>({id:c.id,name:c.name,providers:list(c.providers)})).sort((a,b)=>a.name.localeCompare(b.name));
  const explainedCandidates=unmatched.filter(c=>explained.has(c.id)).map(c=>({id:c.id,name:c.name,disposition:explained.get(c.id).disposition||null,reason:explained.get(c.id).reason||null})).sort((a,b)=>a.name.localeCompare(b.name));

  // 4. Accreditation-gate hidden schools (present once the gate ships).
  const gateHidden=list(rankings.accreditationGate?.hidden).map(h=>({id:h.id||null,name:h.name||null,reason:h.reason||h.status||null}));

  // 5. Sources past their recheck-by date.
  const stale=[];
  const scanSources=(rel,sources)=>{for(const s of list(sources))if(s&&typeof s.recheckBy==='string'&&s.recheckBy<asOf)stale.push({file:rel,id:s.id||null,url:s.url||null,recheckBy:s.recheckBy});};
  for(const k of kits)scanSources(`content/pathway-kits/${k.id}/school.json`,k.sources);
  for(const f of fs.readdirSync(researchDir).filter(f=>f.endsWith('.json')).sort()){const d=JSON.parse(fs.readFileSync(path.join(researchDir,f),'utf8'));scanSources(`content/research/${f}`,d.sources);for(const s of list(d.schools))scanSources(`content/research/${f}`,s.sources);}
  const limitsFile='content/rankings/transfer-limits/transfer-limits.json',limits=readJson(limitsFile,true);
  for(const e of list(limits?.entries))scanSources(limitsFile,e.sources||[e]);
  for(const r of list(identityReviews?.reviews))if(typeof r.recheckBy==='string'&&r.recheckBy<asOf)stale.push({file:'content/rankings/provider-identity-reviews.json',id:r.candidateId,url:r.providerUrl||null,recheckBy:r.recheckBy});
  if(typeof identityReviews?.recheckBy==='string'&&identityReviews.recheckBy<asOf)stale.push({file:'content/rankings/provider-identity-reviews.json',id:'explanations',url:null,recheckBy:identityReviews.recheckBy});
  stale.sort((a,b)=>a.recheckBy.localeCompare(b.recheckBy)||a.file.localeCompare(b.file));

  const summary={rankingsSchools:schools.length,kitsNotListed:kitsNotListed.length,formatGapSchools:formatGaps.length,formatGapPrograms:formatGaps.reduce((n,g)=>n+g.documentedPrograms-g.formatPlans,0),unresolvedDirectoryCandidates:unresolvedCandidates.length,explainedDirectoryCandidates:explainedCandidates.length,accreditationHidden:gateHidden.length,staleSources:stale.length};
  return {schemaVersion:1,asOf,quarter:quarterOf(asOf),rankingsRevision:rankings.revision||null,publicationAllowed:false,summary,kitsNotListed,kitsExplained,formatGaps,unresolvedCandidates,explainedCandidates,accreditationHidden:gateHidden,staleSources:stale,
    note:'Read-only coverage check. Nothing here is published. Confirm each lead on the school’s own site (URL, quote, catalog edition, accessed date, document hash, recheck-by) before adding it.'};
}

export function coverageAuditMarkdown(r){
  const rows=(items,fmt,max=40)=>items.length?[...items.slice(0,max).map(fmt),...(items.length>max?[`- …and ${items.length-max} more (see the JSON artifact)`]:[])]:['- None'];
  return [`# DegreeSteps coverage check ${r.quarter} (as of ${r.asOf})`,'',
    `Rankings shows ${r.summary.rankingsSchools} schools. This check only lists gaps; it does not publish, edit content, open pull requests or deploy.`,'',
    '| Check | Count |','|---|---|',
    `| Pathway kits not on Rankings (no stated reason) | ${r.summary.kitsNotListed} |`,
    `| Schools with documented self-paced/CBE programs but fewer plans in that format | ${r.summary.formatGapSchools} (${r.summary.formatGapPrograms} programs) |`,
    `| Provider-directory candidates not on Rankings with no reviewed identity or written explanation | ${r.summary.unresolvedDirectoryCandidates} |`,
    `| Provider-directory candidates with a written explanation (recheck when the school changes) | ${r.summary.explainedDirectoryCandidates} |`,
    `| Schools hidden by the regional-accreditation gate | ${r.summary.accreditationHidden} |`,
    `| Cited sources past their recheck-by date | ${r.summary.staleSources} |`,'',
    '## Kits not on Rankings',...rows(r.kitsNotListed,k=>`- ${k.name} (\`${k.id}\`)`),'',
    '## Documented formats without matching plans',...rows(r.formatGaps,g=>`- ${g.school}${g.listed?'':' (not on Rankings)'}: ${g.documentedPrograms} documented, ${g.formatPlans} plans. e.g. ${g.examples.slice(0,3).join('; ')}`),'',
    '## Directory candidates to identify, add or explain',...rows(r.unresolvedCandidates,c=>`- ${c.name}${c.providers.length?` (${c.providers.join(', ')})`:''}`,60),'',
    '## Explained directory candidates (by disposition)',...rows(Object.entries(r.explainedCandidates.reduce((m,c)=>(m[c.disposition||'unspecified']=(m[c.disposition||'unspecified']||0)+1,m),{})).sort((a,b)=>b[1]-a[1]),([d,n])=>`- ${d}: ${n}`),'',
    '## Hidden by the accreditation gate',...rows(r.accreditationHidden,h=>`- ${h.name||h.id}${h.reason?`: ${h.reason}`:''}`),'',
    '## Sources to recheck',...rows(r.staleSources,s=>`- ${s.recheckBy} · ${s.id||s.url} (\`${s.file}\`)`),'',
    `_${r.note}_`,''].join('\n');
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const arg=n=>{const i=process.argv.indexOf(n);return i>0?process.argv[i+1]:undefined;};
  const report=runCoverageAudit({asOf:arg('--as-of')||undefined});
  if(arg('--json'))fs.writeFileSync(arg('--json'),JSON.stringify(report,null,2)+'\n');
  if(arg('--md'))fs.writeFileSync(arg('--md'),coverageAuditMarkdown(report));
  console.log(JSON.stringify({quarter:report.quarter,...report.summary}));
}
