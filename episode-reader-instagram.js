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
  function show(anchor,url,utility){
    if(url){anchor.href=url;anchor.hidden=false;if(!anchor.isConnected)utility.append(anchor);}
    else {anchor.remove();anchor.hidden=true;anchor.removeAttribute('href');}
  }
  const workshop = new WeakMap();
  let permissionRequest;
  function workshopPermission() {
    // Share one in-flight check, but never persist permission in browser storage.
    if (!permissionRequest) permissionRequest = fetch('/api/auth/session', { credentials:'same-origin', cache:'no-store' })
      .then(response => response.ok ? response.json() : null)
      .then(result => result?.canEditEpisodes === true)
      .catch(() => false)
      .finally(() => { permissionRequest = null; });
    return permissionRequest;
  }
  function updateWorkshop(dialog, id, locale) {
    let state = workshop.get(dialog);
    if (!state) {
      const actions = dialog.querySelector('.reader-footer-meta');
      if (!actions) return;
      state = { request: 0, anchor: null, id: undefined, locale: undefined };
      workshop.set(dialog, state);
      dialog.addEventListener('close', () => { if (!dialog.open) { ++state.request; state.anchor?.remove(); state.id = undefined; } });
    }
    if (state.id === id && state.locale === locale) return;
    state.id = id;
    state.locale = locale;
    const generation = ++state.request;
    state.anchor?.remove();
    if (!id || !/^ep-[A-Za-z0-9_-]{1,96}$/.test(id)) return;
    void workshopPermission().then(allowed => {
      if (!allowed || generation !== state.request || !dialog.open) return;
      const anchor = document.createElement('a');
      const label = locale === 'en' ? 'Edit in the Workshop' : 'Editar en el Taller';
      anchor.className = 'reader-utility-button reader-workshop';
      anchor.href = '/editor?edit-episode=' + encodeURIComponent(id);
      anchor.target = '_blank';
      anchor.rel = 'noopener';
      anchor.title = label;
      anchor.setAttribute('aria-label', label);
      anchor.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13.5 6.5l4 4M4 20l4.5-1 11-11a2.8 2.8 0 0 0-4-4l-11 11L4 20Z"/></svg>';
      dialog.querySelector('.reader-footer-meta')?.append(anchor);
      state.anchor = anchor;
    });
  }
  function update(dialog,work,locale){
    if(!dialog)return;
    const rawId=work?.episodeId;
    const id=/^[A-Za-z0-9_-]{1,100}$/.test(rawId||'')?rawId:null;
    updateWorkshop(dialog,id,locale);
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
      state={anchor,utility,id:undefined};
      states.set(dialog,state);
    }
    const {anchor,utility}=state;
    const label=locale==='en'?'View the original post on Instagram':'Ver publicación original en Instagram';
    anchor.title=label;
    anchor.setAttribute('aria-label',label);
    if(state.id===id)return;
    state.id=id;
    // Clear the previous comic synchronously so a slow request cannot leave its link.
    const fallback=id?(work.instagramLinks||[]).map(postUrl).find(Boolean):null;
    show(anchor,fallback,utility);
    if(id)void verifiedMapping(id).then(url=>{
      if(state.id===id)show(anchor,url||fallback,utility);
    });
  }
  window.MandarinitaInstagramReader={update};
})();
