import fs from 'node:fs';
export const MAX_TITLE=60, MAX_DESCRIPTION=155, BRAND='DegreeSteps';
const overrideFile=new URL('../content/seo/page-copy.json',import.meta.url);
let overrides={};
try{overrides=JSON.parse(fs.readFileSync(overrideFile,'utf8')).pages||{};}catch{}
export function pageOverride(path){return overrides[path]||null;}
/** Search title: base phrase plus the brand when the total stays within 60 characters. */
export function brandTitle(base){
  const text=String(base||'').replace(/\s+/g,' ').trim();
  const branded=text+' | '+BRAND;
  return branded.length<=MAX_TITLE?branded:text;
}
/** Cut at a word boundary, never mid-number, ending on a full stop when possible. */
export function clampDescription(text,max=MAX_DESCRIPTION){
  const clean=String(text||'').replace(/\s+/g,' ').trim();
  if(clean.length<=max)return clean;
  const cut=clean.slice(0,max-1);
  const stop=Math.max(cut.lastIndexOf('. '),cut.lastIndexOf('; '));
  if(stop>60)return cut.slice(0,stop+1).replace(/;$/,'.');
  // Prefer the end of a list item over a bare word, so a list never ends on "…Sophia and." or "…pros."
  const clause=cut.lastIndexOf(', ');
  if(clause>90)return cut.slice(0,clause)+'.';
  return cut.slice(0,cut.lastIndexOf(' ')).replace(/(?:\s+(?:and|or|the|a|an|of|to|with|for|plus))+$/i,'').replace(/[,:;\u2013-]+$/,'')+'.';
}
/** First title candidate that fits (brand added when it still fits) and has not been used by another page. */
export function pickTitle(candidates,taken=new Set()){
  const options=candidates.filter(Boolean).flatMap(text=>[brandTitle(text)]);
  const fit=options.find(text=>text.length<=MAX_TITLE&&!taken.has(text));
  if(!fit)throw new Error('No search title fits within '+MAX_TITLE+' characters and stays unique: '+candidates.filter(Boolean)[0]);
  taken.add(fit);return fit;
}
/** First description that is 155 characters or fewer and unique; falls back to a sentence-boundary trim of the first. */
export function pickDescription(candidates,taken=new Set()){
  const list=candidates.filter(Boolean).map(text=>String(text).replace(/\s+/g,' ').trim());
  const fit=list.find(text=>text.length<=MAX_DESCRIPTION&&!taken.has(text))||clampDescription(list[0]);
  taken.add(fit);return fit;
}
