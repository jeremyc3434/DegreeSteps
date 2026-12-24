/* Schools directory search. Works with the featured grid and the A–Z list. */
(function(){
  'use strict';
  const root=document.querySelector('[data-schools-directory]');
  if(!root)return;
  const input=root.querySelector('[data-schools-search]');
  const empty=root.querySelector('[data-schools-empty]');
  const cards=[...root.querySelectorAll('[data-school-card]')];
  const more=root.querySelector('[data-schools-more]');
  function apply(){
    const q=String(input?.value||'').trim().toLowerCase();
    let shown=0;
    for(const card of cards){
      const hay=(card.getAttribute('data-school-name')||card.textContent||'').toLowerCase();
      const match=!q||hay.includes(q);
      card.hidden=!match;
      if(match)shown++;
    }
    if(empty)empty.hidden=shown>0;
    if(more&&q)more.open=true;
  }
  input?.addEventListener('input',apply);
})();
