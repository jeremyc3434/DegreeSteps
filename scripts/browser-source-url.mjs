/**
 * Capture page ranges use `#pages=34-37,120-123&columns=2` (see pathway-factory/capture.mjs) so freshness re-extracts the
 * same pages. Browsers' PDF viewers only understand `#page=N`, so a public link opens the first captured page instead.
 * Any other fragment, and any URL that does not parse, is returned unchanged.
 */
export function browserSourceUrl(href){
  let u;try{u=new URL(href);}catch{return href;}
  const params=new URLSearchParams(u.hash.replace(/^#/,''));
  if(!params.has('pages'))return href;
  const first=/^(\d+)/.exec(params.get('pages')||'')?.[1];
  u.hash=first?`page=${first}`:'';
  return u.href;
}
