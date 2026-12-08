// The reader only offers a post verified for the current episode, never a profile.
(() => {
  const states=new WeakMap();
  const requests=new Map();
  function postUrl(value) {
    if(typeof value!=='string'||!value)return null;
    try {
      const url=new URL(value);
      if(url.protocol!=='https:'||!['instagram.com','www.instagram.com'].includes(url.hostname)||url.username||url.password||url.port)return null;
      const path=url.pathname.match(/^\/(p|reel|tv)\/([A-Za-z0-9_-]{1,64})\/?$/);
      return path?`https://www.instagram.com/${path[1]}/${path[2]}/`:null;
    } catch { return null; }
  }
  function verifiedMapping(id){
    if(requests.has(id))return requests.get(id);
    const params=new URLSearchParams({ids:id});
    const request=fetch('/api/instagram-episode-links?'+params)
      .then(response=>{if(!response.ok)throw Error('link unavailable');return response.json();})
      .then(data=>postUrl(data?.links?.[id]))
      .catch(()=>{requests.delete(id);return null;});
    requests.set(id,request);
    return request;
  }
  function show(anchor,url){
    if(url){anchor.href=url;anchor.hidden=false;}
    else {anchor.hidden=true;anchor.removeAttribute('href');}
  }
  function update(dialog,work,locale){
    if(!dialog)return;
    const rawId=work?.episodeId;
    const id=/^[A-Za-z0-9_-]{1,100}$/.test(rawId||'')?rawId:null;
    let state=states.get(dialog);
    if(!state){
      const utility=dialog.querySelector('.reader-footer-meta');
      if(!utility)return;
      const anchor=document.createElement('a');
      anchor.className='reader-utility-button reader-instagram';
      anchor.hidden=true;
      anchor.target='_blank';
      anchor.rel='noopener noreferrer';
      anchor.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><path d="M17.4 6.8h.01"/></svg>';
      utility.append(anchor);
      state={anchor,id:undefined};
      states.set(dialog,state);
    }
    const {anchor}=state;
    const label=locale==='en'?'View the original post on Instagram':'Ver publicación original en Instagram';
    anchor.title=label;
    anchor.setAttribute('aria-label',label);
    if(state.id===id)return;
    state.id=id;
    // Clear the previous comic synchronously so a slow request cannot leave its link.
    const fallback=id?(work.instagramLinks||[]).map(postUrl).find(Boolean):null;
    show(anchor,fallback);
    if(id)void verifiedMapping(id).then(url=>{
      if(state.id===id)show(anchor,url||fallback);
    });
  }
  window.MandarinitaInstagramReader={update};
})();
