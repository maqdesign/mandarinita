const grid = document.querySelector('#episode-grid');
const sortSelect = document.querySelector('#episode-sort');
const loadMoreButton = document.querySelector('#load-more-episodes');
const status = document.querySelector('#episode-status');
const shuffleButton = document.querySelector('#shuffle-episodes');
const shuffleDialog = document.querySelector('#archive-random-confirm');
const favoritesFilter = document.querySelector('#favorites-filter');
const PAGE_SIZE = 12;
let episodes = [];
let allEpisodes = [];
let shown = 0;
let currentEpisodeId = null;
let archiveInitialized=false;
let selectedCharacter = null;
let showFavoritesOnly = false;
const episodeInstagramLinks = new Map();
const requestedInstagramEpisodeIds = new Set();
const pageLanguage=()=>document.documentElement.dataset.lang==='en'?'en':'es';
function episodeTitle(entry,lang=pageLanguage()){
  const translated=entry.title?.[lang];
  if(lang==='en'&&/^episode\s+\d+$/i.test(translated||''))return entry.title?.es||translated;
  return translated||entry.title?.es||'';
}
function syncArchiveLanguage(){
  const lang=pageLanguage();
  const allTitle=document.querySelector('.archive-title-all'),characterTitle=document.querySelector('.archive-title-character');
  const allIntro=document.querySelector('.archive-intro-all'),characterIntro=document.querySelector('.archive-intro-character');
  const characterFilter=document.querySelector('#character-archive-filter');
  if(selectedCharacter){
    const name=selectedCharacter.name;
    if(allTitle)allTitle.hidden=true;if(characterTitle){characterTitle.hidden=false;characterTitle.textContent=lang==='en'?`The capers of ${name}`:`Las ocurrencias de ${name}`;}
    if(allIntro)allIntro.hidden=true;if(characterIntro){characterIntro.hidden=false;characterIntro.textContent=lang==='en'?`A little archive of the episodes where ${name} shows up.`:`Mira en cuáles episodios aparece ${name}.`;}
    if(characterFilter){characterFilter.hidden=false;characterFilter.querySelector('.character-archive-filter-name').textContent=lang==='en'?`Looking for ${name?`all of ${name}'s appearances`:'this character'}? Here they are.`:`¿Buscabas todas las apariciones de ${name}? Aquí están.`;}
  }else{
    if(allTitle)allTitle.hidden=false;if(characterTitle)characterTitle.hidden=true;
    if(allIntro)allIntro.hidden=false;if(characterIntro)characterIntro.hidden=true;
    if(characterFilter)characterFilter.hidden=true;
  }
  status.textContent=status.dataset[lang]||status.textContent;
  const total=document.querySelector('#episode-total');if(total)total.textContent=total.dataset[lang]||total.textContent;
  sortSelect.querySelector('[value="random"]').textContent=lang==='es'?'Orden aleatorio':'Random order';sortSelect.querySelector('[value="newest"]').textContent=lang==='es'?'Más recientes primero':'Newest first';sortSelect.querySelector('[value="oldest"]').textContent=lang==='es'?'Del primero al último':'Oldest first';
  loadMoreButton.textContent=lang==='es'?'Cargar más episodios':'Load more episodes';
}

function compareEpisodes(a, b, direction) {
  const dateA = a.publishedAt ? Date.parse(`${a.publishedAt}T12:00:00`) : NaN;
  const dateB = b.publishedAt ? Date.parse(`${b.publishedAt}T12:00:00`) : NaN;
  if (Number.isFinite(dateA) && Number.isFinite(dateB) && dateA !== dateB) return direction * (dateA - dateB);
  return direction * ((a.episodeNumber || 0) - (b.episodeNumber || 0));
}

function formatEpisodeDate(value) {
  const date = new Date(`${value}T12:00:00`);
  const locale = document.documentElement.dataset.lang === 'en' ? 'en-US' : 'es-DO';
  return new Intl.DateTimeFormat(locale, { day:'numeric', month:'short', year:'numeric' }).format(date);
}

function validEpisodePanelSource(entry, panel) {
  const id = /^[a-zA-Z0-9_-]{1,100}$/.test(entry.id || '') ? entry.id : '';
  return (/^assets\/[a-zA-Z0-9/_.-]+\.(png|jpg|jpeg|webp)$/i.test(panel.src) && !panel.src.includes('..'))
    || Boolean(id && panel.src.startsWith(`/api/published-episodes/${id}/${panel.order}.png?v=`) && /^[a-f0-9-]{36}$/i.test(panel.src.split('?v=')[1] || ''));
}

function approvedEpisodes(catalog) {
  if (catalog.schemaVersion !== 1 || catalog.editorialPolicy !== 'manual-approval' || !Array.isArray(catalog.episodes)) return [];
  return catalog.episodes.filter(entry => entry.status === 'published' && (entry.type === 'comic' || (entry.type === 'reel' && (/^assets\/episodes\/[a-z0-9-]+\/[a-z0-9-]+\.mp4$/i.test(entry.videoSrc || '')))) && entry.complete === true && Array.isArray(entry.panels) && entry.panels.length)
    .map(entry => ({...entry, panels:[...entry.panels].sort((a,b)=>a.order-b.order)}))
    .filter(entry => entry.panels.every((panel,i) => panel.order === i+1 && validEpisodePanelSource(entry,panel) && panel.alt?.es && panel.alt?.en));
}

function instagramLinkInfo(value) {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || !['instagram.com', 'www.instagram.com'].includes(url.hostname)
        || url.port || url.username || url.password) return null;
    const pathname = url.pathname.replace(/\/+$/, '') || '/';
    return { key: pathname, isPost: /^\/(?:p|reel|tv)\/[A-Za-z0-9_-]+$/.test(pathname) };
  } catch { return null; }
}

function updateEpisodeInstagramLabel(anchor, lang) {
  const context = anchor.dataset.context;
  const action = anchor.dataset.post === 'true'
    ? (lang === 'en' ? 'View this episode on Instagram' : 'Ver este episodio en Instagram')
    : (lang === 'en' ? 'Open Instagram' : 'Abrir Instagram');
  const tabHint = lang === 'en' ? 'opens in a new tab' : 'abre en otra pestaña';
  const title = context ? (/(?:^|\s)instagram(?:$|\s)/i.test(context) ? context : `${context} · Instagram`) : action;
  anchor.title = title;
  anchor.setAttribute('aria-label', `${title} · ${tabHint}`);
}

function createArchiveInstagramLink(url, info, lang, label = '') {
  const anchor = document.createElement('a');
  anchor.className = 'episode-instagram';
  anchor.href = url;
  anchor.target = '_blank';
  anchor.rel = 'noopener noreferrer';
  anchor.dataset.post = String(info.isPost);
  const context = String(label).trim();
  if (context && !/^instagram$/i.test(context)) anchor.dataset.context = context;
  anchor.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none"/></svg>';
  updateEpisodeInstagramLabel(anchor, lang);
  return anchor;
}

function updateArchiveExternalLabel(anchor, lang) {
  const tabHint = lang === 'en' ? 'opens in a new tab' : 'abre en otra pestaña';
  anchor.setAttribute('aria-label', `${anchor.textContent} · ${tabHint}`);
}

function addMappedInstagram(actions, episodeId, lang) {
  const link = episodeInstagramLinks.get(episodeId);
  if (!link || !actions) return;
  const icons = [...actions.querySelectorAll('.episode-instagram')];
  if (icons.some(icon => instagramLinkInfo(icon.href)?.key === link.info.key)) return;
  const fallback = icons.find(icon => icon.dataset.post === 'true' && !icon.dataset.context);
  if (fallback) fallback.href = link.url;
  else actions.append(createArchiveInstagramLink(link.url, link.info, lang));
}

function loadArchiveInstagramLinks(episodeIds) {
  const ids = [...new Set(episodeIds)].filter(id => /^[a-z0-9_-]{1,100}$/i.test(id) && !requestedInstagramEpisodeIds.has(id));
  if (!ids.length) return;
  const requested = new Set(ids);
  ids.forEach(id => requestedInstagramEpisodeIds.add(id));
  const query = new URLSearchParams({ ids: ids.join(',') });
  fetch(`/api/instagram-episode-links?${query}`).then(async response => {
    if (!response.ok) throw new Error('Instagram episode links unavailable');
    const payload = await response.json();
    if (!payload?.links || typeof payload.links !== 'object' || Array.isArray(payload.links)) throw new Error('Invalid Instagram episode links');
    for (const [id, url] of Object.entries(payload.links)) {
      if (!requested.has(id) || typeof url !== 'string') continue;
      const info = instagramLinkInfo(url);
      if (info?.isPost) episodeInstagramLinks.set(id, { url, info });
    }
    for (const card of grid.querySelectorAll('.catalog-card[data-episode-id]')) {
      const id = card.dataset.episodeId;
      if (requested.has(id)) addMappedInstagram(card.querySelector('.archive-card-actions'), id, pageLanguage());
    }
  }).catch(() => {
    // Catalog fallback links remain available; a later render can retry the requested page.
    ids.forEach(id => requestedInstagramEpisodeIds.delete(id));
  });
}

function renderBatch() {
  if(!archiveInitialized)return;
  const lang=pageLanguage();
  if(!episodes.length){status.textContent=showFavoritesOnly?(lang==='en'?'You have no saved favorites on this device yet.':'Todavía no tienes favoritos guardados en este dispositivo.'):(lang==='en'?'There are no episodes to show.':'No hay episodios para mostrar.');loadMoreButton.hidden=true;const total=document.querySelector('#episode-total');if(total)total.textContent=lang==='en'?'0 episodes':'0 episodios';return;}
  const batch = episodes.slice(shown, shown + PAGE_SIZE);
  for (const [batchIndex,entry] of batch.entries()) {
    const article=document.createElement('article');article.className='work-card catalog-card';article.id=`episode-${entry.episodeNumber}`;
    const title=episodeTitle(entry,lang);
    const video = entry.type === 'reel';
    const link=document.createElement('button');link.className='work-image is-loading';link.type='button';link.setAttribute('aria-label',lang==='en'?`${video?'Watch':'Read'} episode ${entry.episodeNumber}: ${title}`:`${video?'Ver':'Leer'} episodio ${entry.episodeNumber}: ${title}`);link.setAttribute('aria-busy','true');link.addEventListener('click',()=>openEpisodeFromArchive(entry.id));
    const cover=document.createElement('img');const original=entry.panels[0].sourceSrc||entry.panels[0].src;cover.dataset.original=entry.panels[0].src;cover.alt=entry.panels[0].alt[lang]||entry.panels[0].alt.es;cover.loading=shown===0&&batchIndex<3?'eager':'lazy';cover.decoding='async';cover.width=480;cover.height=480;if(shown===0&&batchIndex===0)cover.fetchPriority='high';window.mandarinitaSetEpisodeThumbnail(cover,original,'(min-width:3400px) 8.3vw, (min-width:2560px) 12vw, (min-width:1900px) 14vw, (min-width:1440px) 16vw, (min-width:1200px) 21vw, (min-width:981px) 30vw, (min-width:641px) 40vw, 80vw',()=>{link.classList.remove('is-loading');link.setAttribute('aria-busy','false')});cover.addEventListener('load',()=>{link.classList.remove('is-loading');link.setAttribute('aria-busy','false')},{once:true});link.append(cover);
    window.mandarinitaMatchCoverBackground(link,cover,entry.colors);
    const copy = document.createElement('div');
    copy.className = 'work-copy';
    article.dataset.episodeId = entry.id;
    const meta = document.createElement('p');
    meta.className = 'work-meta archive-card-meta';
    const number = document.createElement('span');
    number.className = 'archive-card-number';
    number.dataset.es = `Episodio ${entry.episodeNumber}`;
    number.dataset.en = `Episode ${entry.episodeNumber}`;
    number.textContent = number.dataset[lang];
    meta.append(number);
    if (entry.publishedAt) {
      const date = document.createElement('time');
      date.className = 'episode-date';
      date.dateTime = entry.publishedAt;
      date.dataset.iso = entry.publishedAt;
      date.textContent = formatEpisodeDate(entry.publishedAt);
      meta.append(date);
    }
    const heading = document.createElement('h2');
    heading.textContent = title;
    heading.title = title;
    heading.dataset.es = entry.title.es;
    heading.dataset.en = episodeTitle(entry, 'en');
    const summary = document.createElement('p');
    summary.className = 'archive-card-panel-count';
    const count = entry.panels.length;
    summary.dataset.es = `${count} ${count === 1 ? 'viñeta' : 'viñetas'}`;
    summary.dataset.en = `${count} ${count === 1 ? 'panel' : 'panels'}`;
    if (video) { summary.dataset.es = 'Animación'; summary.dataset.en = 'Animation'; }
    else if (entry.format === 'special') { summary.dataset.es = 'Especial · 2 partes'; summary.dataset.en = 'Special · 2 parts'; }
    summary.textContent = summary.dataset[lang];

    const footer = document.createElement('div');
    footer.className = 'archive-card-footer';
    const action = document.createElement('button');
    action.type = 'button';
    action.className = 'text-button archive-card-read';
    const actionLabel = document.createElement('span');
    actionLabel.dataset.es = video ? 'Ver animación' : 'Leer episodio';
    actionLabel.dataset.en = video ? 'Watch animation' : 'Read episode';
    actionLabel.textContent = actionLabel.dataset[lang];
    action.append(actionLabel);
    action.insertAdjacentHTML('beforeend', '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M4 12h16m-7-7 7 7-7 7"/></svg>');
    action.addEventListener('click', () => openEpisodeFromArchive(entry.id));
    const actions = document.createElement('div');
    actions.className = 'archive-card-actions';
    const extras = document.createElement('div');
    extras.className = 'archive-card-links';

    const share = document.createElement('button');
    share.className = 'episode-share';
    share.type = 'button';
    share.title = lang === 'en' ? 'Share episode' : 'Compartir episodio';
    share.setAttribute('aria-label', share.title);
    share.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="m8.2 10.8 7.5-4.4M8.2 13.2l7.5 4.4"/></svg>';
    share.addEventListener('click', () => window.shareMandarinitaEpisode?.(entry.id));
    actions.append(share);
    const favorite = window.createMandarinitaFavoriteButton?.(entry.id);
    if (favorite) actions.append(favorite);
    if (entry.panels[0].watermarkedSrc) {
      const download = document.createElement('a');
      download.className = 'episode-download';
      download.href = entry.panels[0].watermarkedSrc;
      download.download = `episodio-${entry.episodeNumber}-portada.${window.mandarinitaEpisodeImageExtension(entry.panels[0].watermarkedSrc)}`;
      download.title = lang === 'en' ? 'Download credited cover' : 'Descargar portada con firma';
      download.setAttribute('aria-label', download.title);
      download.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v11m0 0 4-4m-4 4-4-4M5 17v3h14v-3"/></svg>';
      actions.append(download);
    }
    const instagramKeys = new Set();
    const appendInstagram = (url, info, label = '') => {
      if (instagramKeys.has(info.key)) return;
      instagramKeys.add(info.key);
      actions.append(createArchiveInstagramLink(url, info, lang, label));
    };
    const instagramUrl = entry.source?.instagramPermalink;
    const instagramSource = instagramLinkInfo(instagramUrl);
    if (instagramSource?.isPost) appendInstagram(instagramUrl, instagramSource);
    (entry.externalLinks || entry.source?.externalLinks || []).filter(link => link?.label && /^https:\/\//i.test(link.url || '')).slice(0, 3).forEach(link => {
      const info = instagramLinkInfo(link.url);
      if (info) { appendInstagram(link.url, info, link.label); return; }
      if (link.url === instagramUrl) return;
      const external = document.createElement('a');
      external.className = 'episode-external-link';
      external.href = link.url;
      external.target = '_blank';
      external.rel = 'noopener noreferrer';
      external.textContent = link.label;
      updateArchiveExternalLabel(external, lang);
      extras.append(external);
    });
    addMappedInstagram(actions, entry.id, lang);
    footer.append(action, actions);
    copy.append(meta, heading, summary);
    const aiCredit = window.mandarinitaMakeEpisodeAiCredit?.(entry.id, lang);
    if (aiCredit) { aiCredit.classList.add('archive-card-panel-count'); copy.append(aiCredit); }
    copy.append(footer);
    if (extras.childElementCount) copy.append(extras);
    article.append(link, copy);
    grid.append(article);
  }
  loadArchiveInstagramLinks(batch.map(entry => entry.id));
  shown += batch.length;
  const remaining=episodes.length-shown;
  status.dataset.es=remaining?`Mostrando ${shown} de ${episodes.length} episodios.`:`Se muestran los ${episodes.length} episodios.`;status.dataset.en=remaining?`Showing ${shown} of ${episodes.length} episodes.`:`Showing all ${episodes.length} episodes.`;status.textContent=status.dataset[lang];
  loadMoreButton.hidden=remaining===0;
  const total=document.querySelector('#episode-total');total.dataset.es=`${episodes.length} episodios`;total.dataset.en=`${episodes.length} episodes`;total.textContent=total.dataset[lang];
  syncArchiveLanguage();
}

function shuffle(items){const shuffled=[...items];for(let i=shuffled.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[shuffled[i],shuffled[j]]=[shuffled[j],shuffled[i]];}return shuffled;}
function applySort(){
  if(sortSelect.value==='random')episodes=shuffle(allEpisodes);
  else episodes=[...allEpisodes].sort((a,b)=>compareEpisodes(a,b,sortSelect.value==='oldest'?1:-1));
  if(showFavoritesOnly)episodes=episodes.filter(entry=>window.isMandarinitaFavorite?.(entry.id));
  resetList();
  try{const url=new URL(location.href);url.searchParams.set('sort',sortSelect.value);history.replaceState(history.state,'',url.pathname+url.search+url.hash);}catch(_){}
}
function syncFavoritesFilter(){
  if(!favoritesFilter)return;
  const ids=window.getMandarinitaFavorites?.()||[];
  favoritesFilter.setAttribute('aria-pressed',String(showFavoritesOnly));
  const label=favoritesFilter.querySelector('span');
  if(label){const en=pageLanguage()==='en';label.textContent=showFavoritesOnly?(en?'Show all episodes':'Ver todos los episodios'):(en?'Show my favorites':'Ver mis favoritos');}
  const total=favoritesFilter.querySelector('.favorite-total');if(total)total.textContent=ids.length?` · ${ids.length}`:'';
}
function resetList() { grid.replaceChildren();shown=0;renderBatch(); }
function openEpisodeFromArchive(id){currentEpisodeId=id;try{const url=new URL(location.href);url.searchParams.set('episode',id);history.replaceState(history.state,'',url.pathname+url.search+url.hash);}catch(_){}let attempts=0;const open=()=>{if(window.openMandarinitaEpisode?.(id))return true;if(++attempts<20){setTimeout(open,50);return true;}status.textContent=pageLanguage()==='en'?'This episode could not be opened. Please try again.':'No se pudo abrir este episodio. Inténtalo de nuevo.';return false;};return open();}
window.openEpisodeFromArchive=openEpisodeFromArchive;
window.advanceMandarinitaEpisode=()=>{
  if(!episodes.length)return;
  const currentIndex=episodes.findIndex(entry=>entry.id===currentEpisodeId);
  const next=episodes[(currentIndex+1+episodes.length)%episodes.length];
  openEpisodeFromArchive(next.id);
};
window.retreatMandarinitaEpisode=()=>{
  if(!episodes.length)return false;
  const currentIndex=episodes.findIndex(entry=>entry.id===currentEpisodeId);
  const previous=episodes[(currentIndex-1+episodes.length)%episodes.length];
  return openEpisodeFromArchive(previous.id);
};
window.randomMandarinitaEpisode=()=>{
  const candidates=allEpisodes.filter(entry=>entry.id!==currentEpisodeId);
  const list=candidates.length?candidates:allEpisodes;
  if(!list.length)return false;
  return openEpisodeFromArchive(list[Math.floor(Math.random()*list.length)].id);
};
sortSelect.addEventListener('change',applySort);
shuffleButton?.addEventListener('click',()=>shuffleDialog?.showModal());
shuffleDialog?.querySelector('.archive-random-cancel')?.addEventListener('click',()=>shuffleDialog.close());
shuffleDialog?.querySelector('.archive-random-accept')?.addEventListener('click',()=>{shuffleDialog.close();sortSelect.value='random';applySort();});
favoritesFilter?.addEventListener('click',()=>{showFavoritesOnly=!showFavoritesOnly;syncFavoritesFilter();applySort();});
window.addEventListener('mandarinita-favorites-change',()=>{syncFavoritesFilter();if(showFavoritesOnly)applySort();});
loadMoreButton.addEventListener('click',renderBatch);
document.querySelector('.language-toggle')?.addEventListener('click',()=>{
  const lang=pageLanguage();
  document.querySelectorAll('#episode-grid [data-es][data-en]').forEach(node=>{node.textContent=node.dataset[lang];});
  document.querySelectorAll('#episode-grid .catalog-card h2').forEach(node=>{node.title=node.textContent;});
  document.querySelectorAll('#episode-grid .episode-date').forEach(node=>{node.textContent=formatEpisodeDate(node.dataset.iso);});
  document.querySelectorAll('#episode-grid .catalog-card .work-image img').forEach(img=>{const entry=allEpisodes.find(item=>item.panels.some(panel=>panel.src===img.dataset.original));if(entry)img.alt=entry.panels[0].alt[lang]||entry.panels[0].alt.es;});
  document.querySelectorAll('#episode-grid .episode-share').forEach(node=>{node.setAttribute('aria-label',lang==='en'?'Share episode':'Compartir episodio');node.title=node.getAttribute('aria-label');});
  document.querySelectorAll('#episode-grid .episode-download').forEach(node=>{node.setAttribute('aria-label',lang==='en'?'Download credited cover':'Descargar portada con firma');node.title=node.getAttribute('aria-label');});
  document.querySelectorAll('#episode-grid .episode-instagram').forEach(node=>updateEpisodeInstagramLabel(node,lang));
  document.querySelectorAll('#episode-grid .episode-external-link').forEach(node=>updateArchiveExternalLabel(node,lang));
  syncArchiveLanguage();
  window.MandarinitaCalendar?.sync();
});
const observer=new IntersectionObserver(entries=>{if(entries.some(entry=>entry.isIntersecting))renderBatch();},{rootMargin:'600px'});
observer.observe(loadMoreButton);
Promise.all([window.mandarinitaEpisodesCatalogPromise,fetch('characters.json',{cache:'no-cache'}).then(response=>{if(!response.ok)throw new Error('No se pudo cargar el elenco.');return response.json();})]).then(([catalog,characterCatalog])=>{
  allEpisodes=approvedEpisodes(catalog).filter(entry=>Number.isFinite(entry.episodeNumber));
  const params=new URLSearchParams(location.search);
  const requestedCharacter=params.get('character');
  const character=characterCatalog.characters?.find(item=>item.id===requestedCharacter);
  if(character){selectedCharacter=character;allEpisodes=allEpisodes.filter(entry=>entry.characters?.includes(character.id));}
  if(!allEpisodes.length){status.textContent=pageLanguage()==='en'?'There are no published episodes to show.':'No hay episodios publicados para mostrar.';loadMoreButton.hidden=true;return;}
  if(['newest','oldest','random'].includes(params.get('sort')))sortSelect.value=params.get('sort');
  if(sortSelect.value==='random')episodes=shuffle(allEpisodes);else episodes=[...allEpisodes].sort((a,b)=>compareEpisodes(a,b,sortSelect.value==='oldest'?1:-1));
  const requested=params.get('episode');if(requested)currentEpisodeId=requested;
  const initializeArchive=()=>{
  if(archiveInitialized)return;
  archiveInitialized=true;
  resetList();
  syncFavoritesFilter();
  syncArchiveLanguage();
  // Character archives already have a narrower scope; the timeline represents the series.
  if(!selectedCharacter)window.MandarinitaCalendar?.init(allEpisodes,{
    language:pageLanguage,title:episodeTitle,
    open:(id,source)=>{
      const reader=document.querySelector('#reader');
      reader?.addEventListener('close',()=>{if(source.isConnected)source.focus({preventScroll:true});},{once:true});
      openEpisodeFromArchive(id);
    }
  });
  };
  if(document.documentElement.dataset.directEpisode) window.addEventListener('mandarinita:direct-reader-release',initializeArchive,{once:true});
  else initializeArchive();
}).catch(()=>{status.textContent=pageLanguage()==='en'?'The archive could not load. Please refresh the page.':'No pudimos cargar el archivo. Intenta actualizar la página.';loadMoreButton.hidden=true;});
