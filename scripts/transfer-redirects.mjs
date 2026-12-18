/** Compact 301 lookup for consolidated /transfer/ course URLs and retired Study.com slugs.
 * The Worker bundle stores slugs as delimited strings so the rule stays small. */
export function transferRedirectTarget(pathname, index){
  if(!index||typeof pathname!=='string')return '';
  const match=pathname.match(/^\/transfer\/([a-z0-9-]+)\/([a-z0-9-]+)\/?$/);
  if(!match)return '';
  const provider=match[1],slug=match[2],key=provider+'/'+slug;
  const legacy=index.legacy&&index.legacy[key];
  if(typeof legacy==='string'&&legacy.startsWith('/transfer/'))return legacy;
  const bag=index.slugs&&index.slugs[provider];
  if(typeof bag!=='string'||!bag.includes('|'+slug+'|'))return '';
  const folded=Array.isArray(index.fold)&&index.fold.includes(provider);
  return (folded?'/transfer/':'/transfer/'+provider+'/')+'#'+slug;
}
