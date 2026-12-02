/**
 * Reviewed accreditor identity links (2026-12-02).
 *
 * The DAPIP importer joins IPEDS institutions to DAPIP rows only by explicit
 * UNITID or unique OPEID. When that join lands on an ended or stale location
 * row while the accreditor's own directory lists the same institution or
 * location as accredited, content/accreditation/reviewed-accreditor-links.json
 * records the reviewed link. Each link must carry the accreditor directory
 * quotes (verified here against retained captures and their SHA-256), the
 * address identity and the DAPIP institution record. Nothing is inferred from
 * names, parent brands or websites.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export const LINKS_FILE='content/accreditation/reviewed-accreditor-links.json';
const REGIONAL={ACCJC:'Accrediting Commission for Community and Junior Colleges',HLC:'Higher Learning Commission',MSCHE:'Middle States Commission on Higher Education',NECHE:'New England Commission of Higher Education',NWCCU:'Northwest Commission on Colleges and Universities',SACSCOC:'Southern Association of Colleges and Schools Commission on Colleges',WSCUC:'WASC Senior College and University Commission'};
const norm=v=>String(v||'').normalize('NFKC').replace(/[\u2018\u2019]/g,"'").replace(/[\u201c\u201d]/g,'"').replace(/\s+/g,' ').trim();
const list=v=>Array.isArray(v)?v:[];

/** Throws when a link is incomplete or a quote is not in its retained capture. */
export function verifyLinks(root,links){
  const sources=new Map(list(links.sources).map(s=>[s.id,s]));
  for(const link of list(links.links)){
    const where=`${link.ipedsName} (${link.unitId})`;
    if(!Number.isInteger(link.unitId)||!REGIONAL[link.agency])throw new Error(`${where}: needs an integer unitId and a regional agency`);
    if(!link.identityBasis||!link.problem||!link.dapip?.dapipId||!/^https:\/\/ope\.ed\.gov\/dapip\//.test(link.dapip.url||'')||!sources.has(link.dapip.sourceId))throw new Error(`${where}: needs identityBasis, problem and a DAPIP institution record`);
    const directory=list(link.evidence).filter(e=>sources.get(e.sourceId)?.capture);
    if(!directory.length)throw new Error(`${where}: needs accreditor directory evidence with a retained capture`);
    for(const e of directory){
      const s=sources.get(e.sourceId),raw=fs.readFileSync(path.join(root,s.capture),'utf8');
      if(crypto.createHash('sha256').update(raw).digest('hex')!==s.sha256)throw new Error(`${s.id}: capture hash does not match`);
      if(!s.url||!s.accessedOn||!/^\d{4}-\d{2}-\d{2}$/.test(s.recheckBy||''))throw new Error(`${s.id}: needs url, accessedOn and recheckBy`);
      const text=norm(raw);for(const q of list(e.quotes))if(!text.includes(norm(q)))throw new Error(`${s.id}: quote not in capture: ${q}`);
    }
  }
  return true;
}

/** Returns a copy of accreditation.json with reviewed links applied as active regional relationships. */
export function applyReviewedLinks(accreditation,links,root){
  if(!accreditation||!links)return accreditation;
  verifyLinks(root,links);
  const out=structuredClone(accreditation),sources=new Map(list(links.sources).map(s=>[s.id,s]));
  out.sources=list(out.sources);
  for(const link of list(links.links)){
    let record=out.records.find(r=>Number(r.unitId)===link.unitId);
    if(!record){record={unitId:link.unitId,institutionName:link.ipedsName,regionalInstitutionalAccreditation:{status:'not-found',agencies:[]}};out.records.push(record);}
    const regional=record.regionalInstitutionalAccreditation||{agencies:[]},sourceIds=[link.dapip.sourceId,...list(link.evidence).map(e=>e.sourceId)];
    for(const id of sourceIds){const s=sources.get(id);if(s&&!out.sources.some(x=>x.id===id))out.sources.push({id:s.id,title:s.title,url:s.url,kind:s.kind||'official',checkedOn:s.accessedOn,...(s.sha256?{sha256:s.sha256}:{})});}
    const directory=sources.get(list(link.evidence)[0].sourceId);
    const agency={code:link.agency,name:REGIONAL[link.agency],status:'reported-active',statusBasis:'Reviewed identity link: the accreditor\u2019s own directory lists this institution or location as accredited, and the DAPIP institution record reports the relationship as Accredited with no end date.',dapipId:link.dapip.dapipId,accreditationDate:link.dapip.accreditationDate||null,reviewDate:link.dapip.reviewDate||null,url:link.dapip.url,accreditorDirectoryUrl:directory.url,sourceIds,matchBasis:'reviewed-accreditor-link',identityBasis:link.identityBasis,correctedJoin:link.problem};
    record.regionalInstitutionalAccreditation={...regional,status:'reported-active',checkedOn:directory.accessedOn,sourceIds:[...new Set([...list(regional.sourceIds),...sourceIds])],matchBasis:'reviewed-accreditor-link',agencies:[agency,...list(regional.agencies)]};
  }
  return out;
}

export function loadAccreditation(root,readJson){
  const accreditation=readJson('content/rankings/accreditation/accreditation.json'),file=path.join(root,LINKS_FILE);
  const links=fs.existsSync(file)?readJson(LINKS_FILE):null;
  return applyReviewedLinks(accreditation,links,root);
}
