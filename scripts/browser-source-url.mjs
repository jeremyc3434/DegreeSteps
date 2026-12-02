/**
 * Capture page ranges use `#pages=34-37,120-123&columns=2` (see pathway-factory/capture.mjs) so freshness re-extracts the
 * same pages. Browsers' PDF viewers only understand `#page=N`, so a public link opens the first captured page instead.
 * A leading single page 1 followed by other ranges is the cover/edition page kept for catalog identity, so the link
 * opens the first content range instead. Any other fragment, and any URL that does not parse, is returned unchanged.
 */
export function browserSourceUrl(href){
  let u;try{u=new URL(href);}catch{return href;}
  const params=new URLSearchParams(u.hash.replace(/^#/,''));
  if(!params.has('pages'))return href;
  const ranges=String(params.get('pages')||'').split(',');
  const pick=ranges.length>1&&ranges[0]==='1'?ranges[1]:ranges[0];
  const first=/^(\d+)/.exec(pick)?.[1];
  u.hash=first?`page=${first}`:'';
  return u.href;
}
