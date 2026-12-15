// Editorial disclosure applies to the verified original releases, not to a
// mutable episode number or any similarly numbered draft.
const aiAssistedEpisodeIds = new Set([
  'ep-103-ups-le-dimos-un-botoncito-nuevo-y-miren-esto',
  'ep-ig-17910331569168126'
]);

function makeEpisodeAiCredit(episodeId, lang, includeDirection = false) {
  if (!aiAssistedEpisodeIds.has(episodeId)) return null;
  const credit = document.createElement('p');
  credit.className = includeDirection ? 'episode-ai-credit reader-date' : 'episode-ai-credit';
  credit.dataset.es = includeDirection
    ? 'Creado con apoyo de IA. Con supervisión artística de Mauricio Quezada.'
    : 'Creado con apoyo de IA';
  credit.dataset.en = includeDirection
    ? 'Created with AI assistance. With artistic supervision by Mauricio Quezada.'
    : 'Created with AI assistance';
  credit.textContent = credit.dataset[lang === 'en' ? 'en' : 'es'];
  return credit;
}

window.mandarinitaMakeEpisodeAiCredit = makeEpisodeAiCredit;

const languageButton = document.querySelector('.language-toggle');
const menuButton = document.querySelector('.menu-button');
const navigation = document.querySelector('.main-nav');
// Share the same in-flight catalog request between the home cards, character
// appearances, archive and global search instead of downloading it repeatedly.
window.mandarinitaEpisodesCatalogPromise ||= fetch('episodes.json', { cache: 'no-cache' }).then(async response => {
  if (!response.ok) throw new Error('Episode catalog unavailable');
  const catalog = await response.json();
  try {
    const published = await fetch('/api/published-episodes', { cache: 'no-store' });
    if (published.ok) {
      const result = await published.json();
      const values = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Santo_Domingo', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date()).map(part => [part.type, part.value]));
      const today = `${values.year}-${values.month}-${values.day}`;
      const overrides = new Map((Array.isArray(result.overrides) ? result.overrides : []).map(item => [item.id, item]));
      catalog.episodes = catalog.episodes.map(entry => {
        const override = overrides.get(entry.id);
        if (!override) return entry;
        const status = override.status === 'scheduled' && override.publishedAt <= today ? 'published'
          : override.unpublishAt && override.unpublishAt <= today ? 'unpublished' : override.status;
        return { ...entry, ...override.metadata, title: override.title || entry.title, episodeNumber: override.episodeNumber ?? entry.episodeNumber, publishedAt: override.publishedAt || entry.publishedAt, status };
      });
      const currentIds = new Set(catalog.episodes.map(entry => entry.id));
      catalog.episodes.push(...(Array.isArray(result.episodes) ? result.episodes.filter(entry => !currentIds.has(entry.id)) : []));
    }
  } catch { /* Published additions are optional; the curated catalog remains available offline. */ }
  return catalog;
});
window.mandarinitaSetEpisodeThumbnail = (image, source, sizes, onFailure) => {
  if (source.startsWith('/api/published-episodes/')) {
    image.sizes = sizes;
    image.src = source;
    image.addEventListener('error', () => onFailure?.(), { once: true });
    return;
  }
  const thumbnail = source.replace(/([^/]+)\.(?:png|jpe?g|webp)$/i, 'thumb-$1.webp');
  const compact = source.replace(/([^/]+)\.(?:png|jpe?g|webp)$/i, 'thumb-320-$1.webp');
  const originalUrl = new URL(source, location.href).href;
  image.sizes = sizes;
  image.srcset = `${compact} 320w, ${thumbnail} 480w`;
  image.src = thumbnail;
  image.addEventListener('error', () => {
    if (image.srcset) {
      image.removeAttribute('srcset');
      image.src = thumbnail;
    } else if (image.src !== originalUrl) {
      image.src = source;
    } else onFailure?.();
  });
};
// Extend the paper visually on cards without cropping or changing the drawing.
const coverEdgeColors = new Map();
window.mandarinitaMatchCoverBackground = (target, cover, colors) => {
  const fallback = Array.isArray(colors) && colors.find(color => /^#[0-9a-f]{6}$/i.test(color));
  const apply = () => {
    if (!cover.naturalWidth) return;
    const ratio=cover.naturalWidth/cover.naturalHeight;
    if(Math.abs(ratio-.8)<.015)return;
    const vertical=ratio>.8;
    if (fallback) target.style.backgroundColor=fallback;
    try {
      const key=(vertical?'vertical:':'horizontal:')+(cover.currentSrc || cover.src);
      if (!coverEdgeColors.has(key)) {
        const canvas=document.createElement('canvas');
        canvas.width=24;canvas.height=24;
        const ctx=canvas.getContext('2d',{willReadFrequently:true});
        if(!ctx)return;
        ctx.drawImage(cover,0,0,24,24);
        const {data}=ctx.getImageData(0,0,24,24),bins=new Map();
        for(let along=2;along<22;along++)for(const edge of [0,1,2,21,22,23]){
          const k=(vertical?edge*24+along:along*24+edge)*4,r=data[k],g=data[k+1],b=data[k+2];
          if(data[k+3]<225)continue;
          const bucket=(r>>5)*64+(g>>5)*8+(b>>5);
          const c=bins.get(bucket)||[0,0,0,0];c[0]+=r;c[1]+=g;c[2]+=b;c[3]++;
          bins.set(bucket,c);
        }
        const best=[...bins.values()].sort((a,b)=>b[3]-a[3])[0];
        if(best){
          if(coverEdgeColors.size>=250)coverEdgeColors.delete(coverEdgeColors.keys().next().value);
          coverEdgeColors.set(key,`rgb(${best.slice(0,3).map(v=>Math.round(v/best[3])).join(',')})`);
        }
      }
      const color=coverEdgeColors.get(key);
      if(color)target.style.backgroundColor=color;
    } catch { /* Same-origin covers can be sampled; keep the original theme if not. */ }
  };
  if(cover.complete&&cover.naturalWidth)apply();
  else cover.addEventListener('load',apply,{once:true});
};
const accessibleEnglish = {
  aria: {
    'Mandarinita, inicio': 'Mandarinita, home',
    'Navegación principal': 'Main navigation',
    'Buscar episodios': 'Search episodes',
    'Ver selección de láminas del episodio La mosca': 'View selected pages from The Fly comic',
    'Abrir historieta de la cocina de 2019': 'Open the 2019 kitchen comic',
    'Abrir episodio 85: Lo que siempre te pasa, contado sin palabras por Mandarinita': 'Open episode 85: What always happens to you, told without words by Mandarinita',
    'Episodio 1: La mosca, 4 láminas, leer en Notion': 'Episode 1: The Fly, 4 pages, read on Notion',
    'Episodio 2: Ansiosa, 4 láminas, leer en Notion': 'Episode 2: Anxious, 4 pages, read on Notion',
    'Episodio 44: El teletrabajo, 5 láminas, leer en Notion': 'Episode 44: Remote Work, 5 pages, read on Notion',
    'Episodio 51: ¿Tienes hambre?, 6 láminas, leer en Notion': 'Episode 51: Are You Hungry?, 6 pages, read on Notion',
    'Episodio 52: Fruitflix, 5 láminas, leer en Notion': 'Episode 52: Fruitflix, 5 pages, read on Notion',
    'Ver obra: Grrrrr': 'View artwork: Grrrrr!',
    'Ver obra: ¿Quién dice?': 'View artwork: Who says?',
    'Ver obra: ¿Tienes hambre?': 'View artwork: Are you hungry?',
    'Ver episodio 85: Lo que siempre te pasa, contado sin palabras por Mandarinita': 'View episode 85: What always happens to you, told without words by Mandarinita',
    'Abrir Mandarinita animada en Sticker.ly': 'Open the Mandarinita animated sticker pack on Sticker.ly',
    'Abrir Mandarinita 3D en Sticker.ly': 'Open the Mandarinita 3D sticker pack on Sticker.ly',
    'Abrir Mandarinita y amigos en Sticker.ly': 'Open the Mandarinita and friends sticker pack on Sticker.ly',
    'Abrir Mandarinita en Sticker.ly': 'Open the Mandarinita sticker pack on Sticker.ly',
    'Abrir Marca Mandarinita en Sticker.ly': 'Open the Mandarinita brand sticker pack on Sticker.ly',
    'Abrir Mandarimoji -emoji Mandarinita en Sticker.ly': 'Open the Mandarimoji emoji sticker pack on Sticker.ly',
    'Abrir Mandarinita retro en Sticker.ly': 'Open the Mandarinita retro sticker pack on Sticker.ly',
    'Cerrar lector': 'Close reader',
    'Cerrar búsqueda': 'Close search',
    'Buscar en Mandarinita': 'Search Mandarinita',
    'Título o número de episodio': 'Episode title or number',
    'Saltar al contenido': 'Skip to content',
    'Viñeta anterior': 'Previous panel',
    'Viñeta siguiente': 'Next panel'
  },
  alt: {
    'Mandy y Mando Mandarinita sentados en su mueble azul, con Morita en el centro haciendo ojos locos y sacando la lengua.': 'Mandy and Mando Mandarinita sit on their blue couch with Morita between them, making a silly face and sticking out her tongue.',
    'Ilustración original de 2019: dos mandarinas reaccionan con enojo y alegría; texto ¡Grrrrr!': 'Original 2019 illustration: two mandarins react with anger and joy; the image reads “Grrrrr!”',
    'Historieta original de 2019: Mandarinita y Sr. Mandarino conversan en un sofá sobre ir a la cocina': 'Original 2019 comic: Mandarinita and Mr. Mandarin talk on a couch about going to the kitchen.',
    'Ilustración de 2022: Mandarinita saluda a un sobre que corre bajo un cielo azul': '2022 illustration: Mandarinita waves to a running envelope beneath a blue sky.',
    'Hoja original con distintas expresiones y poses dibujadas a mano de los personajes de Mandarinita': 'Original hand-drawn sheet showing Mandarinita characters in different expressions and poses.',
    'Mandy Mandarinita en una escena de Salón de la Es-pera': 'Mandy Mandarinita in a scene from The Waiting Room Salon.',
    'Mando Mandarinita en una escena de Salón de la Es-pera': 'Mando Mandarinita in a scene from The Waiting Room Salon.',
    'Greg el Zanahorio en una escena de Mandarinita': 'Greg the Carrot in a Mandarinita scene.',
    'Limón Agrio en una escena de Mandarinita': 'Sour Lemon in a Mandarinita scene.',
    'Sra. Pera en una escena de Salón de la Es-pera': 'Mrs. Pear in a scene from The Waiting Room Salon.',
    'Morita, una mora traviesa y muy movida, con ojos grandes y la lengua afuera.': 'Morita, a mischievous, energetic blackberry with big eyes and her tongue out.',
    'Viñeta 1 del storyboard original': 'Panel 1 of the original storyboard',
    'Viñeta 2 del storyboard original': 'Panel 2 of the original storyboard',
    'Viñeta 3 del storyboard original': 'Panel 3 of the original storyboard',
    'Viñeta 4 del storyboard original': 'Panel 4 of the original storyboard',
    'Boceto original del episodio 44': 'Original sketch for episode 44',
    'Opción de boceto A para la escena del episodio 51': 'Sketch option A for the scene in episode 51',
    'Opción de boceto B para la escena del episodio 51': 'Sketch option B for the scene in episode 51',
    'Boceto original del episodio 52': 'Original sketch for episode 52',
    'Mandarinita animada: portada de su paquete de stickers': 'Mandarinita animated sticker pack cover',
    'Mandarinita 3D: sticker de una mandarina con expresión alegre': 'Mandarinita 3D sticker: a smiling mandarin character',
    'Mandarinita y amigos: sticker de Greg el Zanahorio': 'Mandarinita and friends sticker featuring Greg the Carrot',
    'Mandarinita: sticker de una mandarina montando bicicleta': 'Mandarinita sticker showing an orange riding a bicycle',
    'Marca Mandarinita: logotipo sobre fondo amarillo': 'Mandarinita brand logo on a yellow background',
    'Mandarimoji: cara de una mandarina sorprendida': 'Mandarimoji sticker with a surprised mandarin face',
    'Mandarinita retro: rostro de una mandarina en estilo pixelado': 'Mandarinita retro sticker with a pixel-style mandarin face'
  }
};
function syncAccessibleLanguage() {
  document.querySelectorAll('[data-es-aria-label][data-en-aria-label]').forEach(node => {
    node.setAttribute('aria-label', language === 'en' ? node.dataset.enAriaLabel : node.dataset.esAriaLabel);
  });
  for (const [attribute, translations] of Object.entries(accessibleEnglish)) {
    const selector = attribute === 'aria' ? '[aria-label]:not(.language-toggle):not(.menu-button)' : 'img[alt]';
    const name = attribute === 'aria' ? 'data-es-aria-label' : 'data-es-alt';
    document.querySelectorAll(selector).forEach(node => {
      if (!node.hasAttribute(name)) node.setAttribute(name, node.getAttribute(attribute === 'aria' ? 'aria-label' : 'alt') || '');
      const spanish = node.getAttribute(name);
      const english = translations[spanish];
      if (!english) return;
      node.setAttribute(attribute === 'aria' ? 'aria-label' : 'alt', language === 'en' ? english : spanish);
    });
  }
}
// Spanish is the canonical language of the public site.
// The language selector updates the page and its URL.
let language = 'es';
// Honor an explicit URL language, then keep the visitor's last choice across pages.
try {
  const requestedLanguage = new URLSearchParams(window.location.search).get('lang');
  const savedLanguage = localStorage.getItem('mandarinita-language');
  if (requestedLanguage === 'en' || requestedLanguage === 'es') language = requestedLanguage;
  else if (savedLanguage === 'en' || savedLanguage === 'es') language = savedLanguage;
} catch (_) { /* A malformed URL or unavailable storage should not break the site. */ }

function setLanguage(next, updateUrl = false) {
  language = next;
  if (updateUrl) {
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('lang', next);
      window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
    } catch (_) { /* Language switching must work even if URL updates are restricted. */ }
  }
  document.documentElement.lang = next;
  document.documentElement.dataset.lang = next;
  languageButton.textContent = next === 'es' ? 'EN' : 'ES';
  languageButton.setAttribute('aria-label', next === 'es' ? 'Switch language to English' : 'Cambiar idioma a español');
  const page = document.body.dataset.page || (document.querySelector('#episode-grid') ? 'episodes' : document.querySelector('.sketch-grid') ? 'sketches' : document.querySelector('.character-page') ? 'characters' : 'home');
  const pageTitles = {
    home: ['Mandarinita® — Historietas y arte', 'Mandarinita® — Comics and art'],
    episodes: ['Todos los episodios — Mandarinita®', 'All episodes — Mandarinita®'],
    characters: ['Personajes originales — Mandarinita®', 'Original characters — Mandarinita®'],
    sketches: ['Bocetos — Mandarinita®', 'Sketches — Mandarinita®'],
    services: ['Diseño web para tu proyecto — Mandarinita', 'Web design for your project — Mandarinita'],
    coloring: ['Colorea con Mando — Mandarinita®', 'Color with Mando — Mandarinita®'],
    videos: ['Videos de Mandarinita®', 'Mandarinita® Videos']
  };
  document.title = pageTitles[page][next === 'es' ? 0 : 1];
  const description = document.querySelector('meta[name=description]');
  if (description && page==='coloring') description.content = next === 'es'
    ? 'Hojas para colorear de Mandarinita. Descarga los PDF para imprimir o colorear en una tableta.'
    : 'Mandarinita coloring sheets. Download a PDF to print or color on a tablet.';
  else if (description && page==='videos') description.content = next === 'es'
    ? 'Animaciones y reels de Mandarinita. Mira la canción y el episodio animado Notificaciones.'
    : 'Mandarinita animations and reels, including the song and the animated episode Notifications.';
  else if (description) description.content = next === 'es' ? 'Mandarinita: humor ilustrado desde República Dominicana. Historietas originales y portafolio artístico.' : 'Mandarinita: illustrated humor from the Dominican Republic. Original comics and an art portfolio.';
  if (menuButton) menuButton.setAttribute('aria-label', next === 'es' ? 'Abrir navegación' : 'Open navigation');
  document.querySelectorAll('[data-es][data-en]').forEach(node => {
    node.textContent = node.dataset[next];
  });
  syncAccessibleLanguage();
  try { localStorage.setItem('mandarinita-language', next); } catch (_) { /* Continue without persistence. */ }
  window.dispatchEvent(new Event('mandarinita-language-change'));
}
function syncInternalLanguageLinks() {
  document.querySelectorAll('a[href]').forEach(link => {
    if (link.getAttribute('href')?.startsWith('#')) return;
    try {
      const url = new URL(link.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      if (!['/', '/index.html', '/personajes', '/personajes.html', '/episodios', '/episodios.html', '/bocetos', '/bocetos.html', '/servicios', '/servicios.html', '/colorea', '/colorea.html', '/videos', '/videos.html'].includes(url.pathname)) return;
      url.searchParams.set('lang', language);
      link.href = url.pathname + url.search + url.hash;
    } catch (_) { /* Leave invalid or nonstandard links untouched. */ }
  });
}
function formatCatalogDate(value) {
  const locale = language === 'en' ? 'en-US' : 'es-DO';
  return new Intl.DateTimeFormat(locale, { day:'numeric', month:'short', year:'numeric' }).format(new Date(`${value}T12:00:00`));
}
function catalogTitle(entry, lang = language) {
  const translated = entry.title?.[lang];
  if (lang === 'en' && /^episode\s+\d+$/i.test(translated || '')) return entry.title?.es || translated;
  return translated || entry.title?.es || '';
}
function validEpisodePanelSource(entry, panel) {
  const id = /^[a-zA-Z0-9_-]{1,100}$/.test(entry.id || '') ? entry.id : '';
  return (/^assets\/[a-zA-Z0-9/_.-]+\.(png|jpg|jpeg|webp)$/i.test(panel.src) && !panel.src.includes('..'))
    || Boolean(id && panel.src.startsWith(`/api/published-episodes/${id}/${panel.order}.png?v=`) && /^[a-f0-9-]{36}$/i.test(panel.src.split('?v=')[1] || ''));
}
setLanguage(language);
syncInternalLanguageLinks();
languageButton.addEventListener('click', () => {
  setLanguage(language === 'es' ? 'en' : 'es', true);
  syncInternalLanguageLinks();
  document.querySelectorAll('.portrait-download').forEach(link=>{link.setAttribute('aria-label',language==='en'?'Download credited portrait':'Descargar retrato con firma');link.title=link.getAttribute('aria-label');});
  if (activeWork && dialog.open) renderPanel();
});
function setNavigationOpen(opened) {
  menuButton?.setAttribute('aria-expanded', String(opened));
  navigation?.classList.toggle('open',opened);
  if(!opened)navigation?.querySelectorAll('.public-explore[open]').forEach(explore=>explore.open=false);
}
const exploreMenu=navigation?.querySelector('.public-explore');
menuButton?.addEventListener('click',()=>setNavigationOpen(menuButton.getAttribute('aria-expanded')!=='true'));
navigation?.querySelectorAll('a').forEach(link=>link.addEventListener('click',()=>setNavigationOpen(false)));
document.addEventListener('pointerdown',event=>{
  if(exploreMenu?.open&&!exploreMenu.contains(event.target))exploreMenu.open=false;
  if(navigation?.classList.contains('open')&&!navigation.closest('.site-header')?.contains(event.target))setNavigationOpen(false);
});
document.addEventListener('keydown',event=>{
  if(event.key!=='Escape'||event.defaultPrevented)return;
  if(exploreMenu?.open){exploreMenu.open=false;exploreMenu.querySelector('summary')?.focus();event.preventDefault();}
  else if(navigation?.classList.contains('open')){setNavigationOpen(false);menuButton?.focus();event.preventDefault();}
});

const works = {
  episode1: { title: 'La mosca · episodio 1', titleEn: 'The Fly · episode 1', kind: 'HISTORIETA · 2019', kindEn: 'COMIC · 2019', images: [{src:'assets/episodes/ep-001-la-mosca/01.1.png',alt:'Lámina A original de La mosca (2019).',altEn:'Original page A from The Fly (2019).'},{src:'assets/comic-focus-2019.webp',alt:'Lámina B original de La mosca (2019).',altEn:'Original page B from The Fly (2019).'},{src:'assets/episodes/ep-001-la-mosca/01.3.png',alt:'Lámina C original de La mosca (2019).',altEn:'Original page C from The Fly (2019).'},{src:'assets/comic-rage-2019.webp',alt:'Lámina D original de La mosca (2019).',altEn:'Original page D from The Fly (2019).'}] },
  episode85: { title: 'Ep. 85 · Lo que siempre te pasa, contado sin palabras por Mandarinita', titleEn: 'Episode 85 · What always happens to you, told without words by Mandarinita', kind: 'HISTORIETA · 2022', kindEn: 'COMIC · 2022', images: [1,2,3,4].map(n=>({src:`assets/episodes/ep-085-lo-que-siempre-te-pasa/85.${n}.png`,alt:`Lámina ${n} del episodio 85: Lo que siempre te pasa, contado sin palabras.`,altEn:`Page ${n} from episode 85: What always happens to you, told without words.`})) },
  episode44: { title:'El teletrabajo · episodio 44',titleEn:'Working from home · episode 44',kind:'HISTORIETA · 2021',kindEn:'COMIC · 2021',images:[1,2,3,4].map(n=>({src:`assets/episodes/ep-044-el-teletrabajo/44.${n}.png`,alt:`Viñeta ${n} del episodio 44: El teletrabajo.`,altEn:`Panel ${n} from episode 44: Working from home.`})) },
  episode93: { title:'El vaso de la licuadora · episodio 93',titleEn:'The blender jar · episode 93',kind:'HISTORIETA · 2025',kindEn:'COMIC · 2025',images:[1,2,3,4].map(n=>({src:`assets/episodes/ep-093-el-vaso-de-la-licuadora/93.${n}.png`,alt:`Viñeta ${n} del episodio 93: El vaso de la licuadora.`,altEn:`Panel ${n} from episode 93: The blender jar.`})) },
  rage: { title: '¡Grrrrr!', titleEn: 'Grrrr!', kind: 'HISTORIETA · 2019', kindEn: 'COMIC · 2019', images: [{src:'assets/comic-rage-2019.webp', alt:'Ilustración original de 2019: dos mandarinas reaccionan con enojo y alegría; texto ¡Grrrrr!', altEn:'Original 2019 illustration: two mandarins react with anger and joy; the image reads Grrrr!'}] },
  focus: { title: '¿Quién dice?', titleEn: 'Who says?', kind: 'HISTORIETA · 2019', kindEn: 'COMIC · 2019', images: [{src:'assets/comic-focus-2019.webp', alt:'Historieta original de 2019 sobre estar enfocado.', altEn:'Original 2019 comic about staying focused.'}] },
  coffee: { title: '¿Tienes hambre?', titleEn: 'Are you hungry?', kind: 'HISTORIETA · EPISODIO 51', kindEn: 'COMIC · EPISODE 51', images: [1,2,3,4].map(n=>({src:`assets/episodes/ep-051-tienes-hambre/51.${n}.png`,alt:`Lámina ${n} del episodio 51: ¿Tienes hambre?`,altEn:`Page ${n} from episode 51: Are you hungry?`})) },
  storyboard: { title: 'Boceto de historieta · proceso', titleEn: 'Comic storyboard · process material', kind: 'BOCETO ORIGINAL · 2019', kindEn: 'ORIGINAL STORYBOARD · 2019', images: [1,2,3,4].map(n=>({src:`assets/storyboard-panel-${n}.webp`,alt:`Viñeta ${n} del boceto original de 2019.`,altEn:`Panel ${n} of the original 2019 storyboard.`})) }
};
const catalogWorkKeys = new Map();
let approvedEpisodeKeys=[];

// Add catalog entries to the public reader only when they are ready to display.
// The curated artwork remains available if the optional catalog cannot load.
async function loadApprovedEpisodes() {
  const grid = document.querySelector('.work-grid');
  if (!grid) return;
  try {
    const catalog = await window.mandarinitaEpisodesCatalogPromise;
    if (catalog.schemaVersion !== 1 || catalog.editorialPolicy !== 'manual-approval' || !Array.isArray(catalog.episodes)) throw new Error('Invalid catalog');
    const approved = [];
    for (const entry of catalog.episodes) {
      const video = entry.type === 'reel' && (/^assets\/episodes\/[a-z0-9-]+\/[a-z0-9-]+\.mp4$/i.test(entry.videoSrc || ''));
      if (entry.status !== 'published' || (entry.type !== 'comic' && !video) || entry.complete !== true || !Array.isArray(entry.panels) || !entry.panels.length) continue;
      const ordered = [...entry.panels].sort((a,b)=>a.order-b.order);
      if (!ordered.every((panel,i) => panel.order === i+1 && validEpisodePanelSource(entry, panel) && panel.alt?.es && panel.alt?.en)) continue;
      const staticKeys = {
        'ep-001-la-mosca':'episode1',
        'ep-051-tienes-hambre':'coffee',
        'ep-085-lo-que-siempre-te-pasa':'episode85',
        'ep-044-el-teletrabajo':'episode44',
        'ep-093-el-vaso-de-la-licuadora':'episode93'
      };
      const key = staticKeys[entry.id] || 'catalog:' + entry.id;
      catalogWorkKeys.set(entry.id,key);
      works[key] = {
        title:entry.title.es,
        titleEn:catalogTitle(entry,'en'),
        episodeId:entry.id,
        episodeNumber:entry.episodeNumber,
        publishedAt:entry.publishedAt || null,
        instagramLinks:[entry.source?.instagramPermalink,...(Array.isArray(entry.externalLinks)?entry.externalLinks:Array.isArray(entry.source?.externalLinks)?entry.source.externalLinks:[]).map(link=>link?.url)].filter(Boolean),
        kind:video?'ANIMACIÓN':entry.format==='special'?'ESPECIAL':'HISTORIETA · ARCHIVO',
        kindEn:video?'ANIMATION':entry.format==='special'?'SPECIAL':'COMIC · ARCHIVE',
        videoSrc:video?entry.videoSrc:null,
        images:ordered.map(p=>{const source=p.sourceSrc||p.src;return {src:source,thumbSrc:source.replace(/([^/]+)\.(?:png|jpe?g|webp)$/i,'thumb-$1.webp'),downloadSrc:p.watermarkedSrc||null,alt:p.alt.es,altEn:p.alt.en};})
      };
      approved.push({entry,ordered,key});
    }
    approvedEpisodeKeys=approved
      .map(({entry,key})=>({id:entry.id,key,entry}))
      .sort((a,b)=>{
        const dateA=a.entry.publishedAt?Date.parse(`${a.entry.publishedAt}T12:00:00`):NaN;
        const dateB=b.entry.publishedAt?Date.parse(`${b.entry.publishedAt}T12:00:00`):NaN;
        if(Number.isFinite(dateA)&&Number.isFinite(dateB)&&dateA!==dateB)return dateB-dateA;
        return (b.entry.episodeNumber||0)-(a.entry.episodeNumber||0);
      })
      .map(({id,key})=>({id,key}));
    if (grid.id === 'home-featured-grid') {
      let lastHomeSelection = '';
      let homeLanguageListeners = [];
      const homeInstagram = new Map();
      const normalizeInstagram = raw => {
        try {
          const url = new URL(raw);
          if (url.protocol !== 'https:' || url.port || url.username || url.password
              || !/^(?:(?:www|m)\.)?instagram\.com$/i.test(url.hostname)
              || !/^\/(?:p|reel|tv)\/[a-zA-Z0-9_-]+\/?$/.test(url.pathname)) return '';
          return 'https://www.instagram.com' + url.pathname.replace(/\/?$/, '/');
        } catch { return ''; }
      };
      const labelInstagram = link => {
        const title = language === 'en' ? 'View on Instagram (opens a new tab)' : 'Ver en Instagram (abre una pestaña nueva)';
        link.setAttribute('aria-label',title); link.title = title;
      };
      const addInstagram = (actions,raw) => {
        const url = normalizeInstagram(raw);
        if (!url || !actions.isConnected) return;
        let link = actions.querySelector('.home-episode-instagram');
        if (!link) {
          link = document.createElement('a'); link.className = 'episode-instagram home-episode-instagram';
          link.target = '_blank'; link.rel = 'noopener noreferrer';
          link.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><path d="M17.5 6.5h.01"/></svg>';
          actions.append(link);
        }
        link.href = url; labelInstagram(link);
      };
      const renderHomeFeatured = () => {
      for (const [toggle,handler] of homeLanguageListeners) toggle?.removeEventListener('click',handler);
      homeLanguageListeners = [];
      grid.replaceChildren();
      const pool = [...approved];
      for (let i=pool.length-1;i>0;i--) { const j=Math.floor(Math.random()*(i+1)); [pool[i],pool[j]]=[pool[j],pool[i]]; }
      let chosen = pool.slice(0,3);
      let signature = chosen.map(item=>item.entry.id).sort().join('|');
      if(pool.length>3&&signature===lastHomeSelection){chosen=pool.slice(3,6);signature=chosen.map(item=>item.entry.id).sort().join('|');}
      lastHomeSelection=signature;
      const cards = new Map();
      for (const {entry,ordered,key} of chosen) {
        const actionCopy = () => entry.type === 'reel'
          ? (language === 'es' ? 'Ver animación' : 'Watch animation')
          : (language === 'es' ? 'Leer episodio' : 'Read episode');
        const summaryCopy = () => entry.type === 'reel'
          ? (language === 'es' ? 'Animación' : 'Animation')
          : entry.format === 'special' ? (language === 'es' ? 'Especial · 2 partes' : 'Special · 2 parts')
          : language === 'es' ? ordered.length + (ordered.length === 1 ? ' viñeta' : ' viñetas') : ordered.length + (ordered.length === 1 ? ' panel' : ' panels');
        const article=document.createElement('article');article.className='work-card catalog-card';
        const button=document.createElement('button');button.className='work-image';button.type='button';button.setAttribute('aria-label',`${actionCopy()} ${entry.episodeNumber}: ${catalogTitle(entry)}`);
        const cover=document.createElement('img');const fullResolutionSrc=ordered[0].sourceSrc||ordered[0].src;cover.alt=ordered[0].alt[language]||ordered[0].alt.es;cover.loading='lazy';cover.decoding='async';window.mandarinitaSetEpisodeThumbnail(cover,fullResolutionSrc,'(min-width:1200px) 32vw, (min-width:641px) 40vw, 80vw');button.append(cover);window.mandarinitaMatchCoverBackground(button,cover,entry.colors);button.addEventListener('click',()=>openReader(key));
        const copy=document.createElement('div');copy.className='work-copy';
        const meta=document.createElement('p');meta.className='work-meta home-episode-meta';
        const number=document.createElement('span');number.textContent=language==='es'?`Episodio ${entry.episodeNumber}`:`Episode ${entry.episodeNumber}`;meta.append(number);
        const controls=document.createElement('div');controls.className='home-episode-icons';
        const favorite=window.createMandarinitaFavoriteButton?.(entry.id);if(favorite)controls.append(favorite);
        const share=document.createElement('button');share.type='button';share.className='episode-share';share.setAttribute('aria-label',language==='es'?'Compartir episodio':'Share episode');share.title=share.getAttribute('aria-label');share.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="m8.2 10.8 7.5-4.4M8.2 13.2l7.5 4.4"/></svg>';share.addEventListener('click',event=>{event.stopPropagation();window.shareMandarinitaEpisode?.(entry.id);});controls.append(share);
        if(ordered[0].watermarkedSrc)controls.append(markedDownloadLink(ordered[0].watermarkedSrc,`episodio-${entry.episodeNumber}-portada.${window.mandarinitaEpisodeImageExtension(ordered[0].watermarkedSrc)}`,language==='es'?'Descargar imagen con firma':'Download credited image'));
        const heading=document.createElement('h3');heading.textContent=catalogTitle(entry);heading.title=heading.textContent;
        const summary=document.createElement('p');summary.className='home-episode-count';summary.textContent=summaryCopy();
        if (entry.publishedAt) { const date=document.createElement('time');date.className='episode-date';date.dateTime=entry.publishedAt;date.textContent=formatCatalogDate(entry.publishedAt);meta.append(date); } copy.append(meta,heading,summary);
        const aiCredit = makeEpisodeAiCredit(entry.id, language);
        if (aiCredit) { aiCredit.classList.add('home-episode-count'); copy.append(aiCredit); }
        const action=document.createElement('button');action.type='button';action.className='text-button';action.textContent=actionCopy();action.addEventListener('click',()=>openReader(key));
        const footer=document.createElement('div');footer.className='home-episode-footer';footer.append(action,controls);
        copy.append(footer);article.append(button,copy);grid.append(article);
        cards.set(entry.id,controls);
        const seeded = [entry.source?.instagramPermalink,...[entry.externalLinks,entry.source?.externalLinks].flatMap(list=>(Array.isArray(list)?list:[]).map(link=>link?.url))].find(value=>normalizeInstagram(value));
        addInstagram(controls,homeInstagram.get(entry.id) || seeded);
        const languageToggle=document.querySelector('.language-toggle');
        const syncCardLanguage=()=>{number.textContent=language==='es'?`Episodio ${entry.episodeNumber}`:`Episode ${entry.episodeNumber}`;button.setAttribute('aria-label',`${actionCopy()} ${entry.episodeNumber}: ${catalogTitle(entry)}`);cover.alt=ordered[0].alt[language]||ordered[0].alt.es;heading.textContent=catalogTitle(entry);heading.title=heading.textContent;summary.className='home-episode-count';summary.textContent=summaryCopy();action.textContent=actionCopy();if(entry.publishedAt){const date=copy.querySelector('time');if(date)date.textContent=formatCatalogDate(entry.publishedAt);}share.setAttribute('aria-label',language==='en'?'Share episode':'Compartir episodio');share.title=share.getAttribute('aria-label');const download=copy.querySelector('.episode-download');if(download){download.setAttribute('aria-label',language==='en'?'Download credited image':'Descargar imagen con firma');download.title=download.getAttribute('aria-label');}const instagram=controls.querySelector('.home-episode-instagram');if(instagram)labelInstagram(instagram);};
        languageToggle?.addEventListener('click',syncCardLanguage);homeLanguageListeners.push([languageToggle,syncCardLanguage]);
      }
      const need = [...cards.keys()].filter(id => !homeInstagram.has(id));
      if (need.length) {
        fetch('/api/instagram-episode-links?' + new URLSearchParams({ids:need.join(',')})).then(async response => {
          if (!response.ok) return;
          const data = await response.json();
          for (const id of need) {
            const permalink = Object.hasOwn(data?.links || {},id) ? normalizeInstagram(data.links[id]) : '';
            homeInstagram.set(id,permalink);
            if (permalink) addInstagram(cards.get(id),permalink);
          }
        }).catch(() => { /* Cards and reader still work without additional links. */ });
      }
      };
      window.mandarinitaShuffleHomeEpisodes = renderHomeFeatured;
      document.querySelector('#home-reroll')?.addEventListener('click', renderHomeFeatured);
      renderHomeFeatured();
    }
    const requestedEpisode = new URLSearchParams(window.location.search).get('episode');
    if (requestedEpisode) {
      const match = approved.find(({entry}) => entry.id === requestedEpisode);
      if (match) { openReader(match.key); }
    }
  } catch (_) {
    if (grid.id === 'home-featured-grid') grid.innerHTML = '<p class="home-archive-loading">No pudimos cargar las historietas. Usa el botón para abrir el archivo completo.</p>';
  }
}
async function loadCharacterEpisodeActions() {
  const cards = [...document.querySelectorAll('.character-page .cast-card[data-character-id]')];
  if (!cards.length) return;
  const setCount = (node, es, en) => {
    node.dataset.es = es;
    node.dataset.en = en;
    node.textContent = language === 'en' ? en : es;
  };
  try {
    const catalog = await window.mandarinitaEpisodesCatalogPromise;
    if (catalog.schemaVersion !== 1 || !Array.isArray(catalog.episodes)) throw new Error('Invalid episode catalog');
    const episodes = catalog.episodes.filter(entry => {
      const numberedAnimation = entry.type === 'reel' && /^assets\/episodes\/[a-z0-9-]+\/[a-z0-9-]+\.mp4$/i.test(entry.videoSrc || '');
      return entry.status === 'published' && (entry.type === 'comic' || numberedAnimation)
        && entry.complete === true && Number.isInteger(entry.episodeNumber);
    });
    for (const card of cards) {
      const characterId = card.dataset.characterId;
      const button = card.querySelector('.character-episode-button');
      const count = card.querySelector('.character-episode-count');
      const archiveLink = card.querySelector('.character-episode-all');
      if (archiveLink) {
        const url = new URL('episodios.html', window.location.href);
        url.searchParams.set('character', characterId);
        url.searchParams.set('lang', language);
        archiveLink.href = url.href;
      }
      const matches = episodes.filter(entry => Array.isArray(entry.characters) && entry.characters.includes(characterId));
      if (!button || !count) continue;
      if (!matches.length) {
        const reviewCount = catalog.episodes.filter(entry => entry.status === 'review' && Array.isArray(entry.characters) && entry.characters.includes(characterId)).length;
        if (reviewCount) setCount(count, `${reviewCount} ${reviewCount === 1 ? 'episodio en revisión' : 'episodios en revisión'}`, `${reviewCount} ${reviewCount === 1 ? 'episode in review' : 'episodes in review'}`);
        else setCount(count, 'Aún no hemos vinculado episodios', 'No episodes linked yet');
        continue;
      }
      const amount = matches.length;
      setCount(count, `En ${amount} ${amount === 1 ? 'episodio' : 'episodios'}`, `In ${amount} ${amount === 1 ? 'episode' : 'episodes'}`);
      button.disabled = false;
      button.addEventListener('click', () => {
        let choices = matches;
        try {
          const previousId = sessionStorage.getItem(`mandarinita-character-episode:${characterId}`);
          const withoutPrevious = matches.filter(entry => entry.id !== previousId);
          if (withoutPrevious.length) choices = withoutPrevious;
        } catch (_) { /* Random selection still works if session storage is unavailable. */ }
        const selected = choices[Math.floor(Math.random() * choices.length)];
        try { sessionStorage.setItem(`mandarinita-character-episode:${characterId}`, selected.id); } catch (_) { /* Continue without remembering the previous selection. */ }
        const url = new URL('episodios.html', window.location.href);
        url.searchParams.set('episode', selected.id);
        url.searchParams.set('lang', language);
        window.location.assign(url.href);
      });
    }
  } catch (_) {
    for (const card of cards) {
      const count = card.querySelector('.character-episode-count');
      if (count) setCount(count, 'No pudimos cargar las apariciones', 'Could not load appearances');
    }
  }
}

loadApprovedEpisodes();
loadCharacterEpisodeActions();
window.mandarinitaEpisodeImageExtension = src => {
  const path = new URL(src, location.href).pathname;
  return path.match(/\.(png|webp|jpe?g)$/i)?.[1]?.toLowerCase() || 'webp';
};
function markedDownloadLink(src,filename,label){const link=document.createElement('a');link.className='episode-download';link.href=src;link.download=filename;link.title=label;link.setAttribute('aria-label',label);link.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v11m0 0 4-4m-4 4-4-4M5 17v3h14v-3"/></svg>';return link;}
function installPortraitDownloadLinks(){
  document.querySelectorAll('.character-group .cast-portrait img[data-download-src]').forEach(img=>{
    const src=img.dataset.downloadSrc;if(!src||img.parentElement.querySelector('.portrait-download'))return;
    const link=document.createElement('a');link.className='portrait-download';link.href=src;link.download=src.split('/').pop();link.setAttribute('aria-label',language==='es'?'Descargar retrato con firma':'Download credited portrait');link.title=link.getAttribute('aria-label');link.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v11m0 0 4-4m-4 4-4-4M5 17v3h14v-3"/></svg>';img.parentElement.append(link);
  });
}
installPortraitDownloadLinks();

const dialog = document.querySelector('#reader');
const image = document.querySelector('#reader-image');
const readerVideo = dialog ? document.createElement('video') : null;
if (readerVideo) {
  readerVideo.id = 'reader-video';
  readerVideo.hidden = true;
  readerVideo.controls = true;
  readerVideo.playsInline = true;
  readerVideo.preload = 'metadata';
  readerVideo.addEventListener('loadedmetadata', () => {
    if (readerVideo.videoWidth && readerVideo.videoHeight) {
      readerVideo.style.setProperty('--reader-video-ratio', readerVideo.videoWidth / readerVideo.videoHeight);
    }
  });
  image.parentElement.append(readerVideo);
}
function stopReaderVideo() {
  if (!readerVideo?.hasAttribute('src')) return;
  readerVideo.pause();
  readerVideo.removeAttribute('src');
  readerVideo.load();
}
const swipePreview = document.querySelector('#reader-swipe-preview');
const swipeFallback = swipePreview ? document.createElement('img') : null;
if(swipeFallback){
  swipeFallback.id='reader-swipe-fallback';
  swipeFallback.alt='';swipeFallback.setAttribute('aria-hidden','true');
  swipePreview.before(swipeFallback);
}
function clearSwipeHandoff(stage){
  stage?.classList.remove('is-swipe-handoff');
  swipeFallback?.removeAttribute('src');
}
const title = document.querySelector('#reader-title');
const kind = document.querySelector('#reader-kind');
const readerDate = document.querySelector('#reader-date');
let readerAiCredit = null;
const count = document.querySelector('#reader-count');
let activeWork;
let panelIndex = 0;
const readerHasEpisodeNavigation = () => Boolean(works[activeWork]?.episodeId);
const readerReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
let readerTurnSheet = null;
let stopReaderSwipe = () => {};
function clearSwipePreview(stage) {
  stage?.classList.remove('has-swipe-preview');
  if(swipePreview?.hasAttribute('src'))swipePreview.removeAttribute('src');
  if(swipePreview)delete swipePreview.dataset.panelSrc;
}
function clearReaderTurn() {
  readerTurnSheet?.remove();
  readerTurnSheet = null;
  image?.closest('.reader-stage')?.classList.remove('is-turn-pending');
}
function prepareReaderTurn(direction) {
  clearReaderTurn();
  if (!direction || readerReducedMotion.matches || image.hidden || !image.complete || !image.naturalWidth) return;
  const viewport = image.parentElement;
  const scale = Math.min(viewport.clientWidth / image.naturalWidth, viewport.clientHeight / image.naturalHeight);
  if (!scale) return;
  const sheet = document.createElement('div');
  sheet.className = direction > 0 ? 'reader-turn-sheet' : 'reader-turn-sheet is-backward';
  sheet.setAttribute('aria-hidden','true');
  sheet.style.width = `${image.naturalWidth * scale}px`;
  sheet.style.height = `${image.naturalHeight * scale}px`;
  sheet.style.backgroundImage = `url(${JSON.stringify(image.currentSrc || image.src)})`;
  viewport.append(sheet);
  readerTurnSheet = sheet;
  image.closest('.reader-stage')?.classList.add('is-turn-pending');
}
function finishReaderLoad(success) {
  const stage = image.closest('.reader-stage');
  stage?.classList.remove('is-loading','is-turn-pending');
  if(stage?.classList.contains('is-swipe-handoff'))clearSwipeHandoff(stage);
  if (!readerTurnSheet) return;
  if (!success || readerReducedMotion.matches || !dialog.open) { clearReaderTurn(); return; }
  const sheet = readerTurnSheet;
  if (sheet.classList.contains('is-turning')) return;
  const release = () => { if (readerTurnSheet === sheet) clearReaderTurn(); };
  sheet.addEventListener('animationend', release, {once:true});
  sheet.addEventListener('animationcancel', release, {once:true});
  sheet.classList.add('is-turning');
}
function stopReaderMotion() {
  if (readerReducedMotion.matches) { clearReaderTurn(); stopReaderSwipe(); }
}
readerReducedMotion.addEventListener('change',stopReaderMotion);
const panelThumbnailCache = new Map();
function panelThumbnailSource(panel) {
  if (panel.thumbSrc) return panel.thumbSrc;
  return panel.src.replace(/([^/]+)\.(?:png|jpe?g|webp)$/i, 'thumb-$1.webp');
}
function preloadNeighborPanels(work, index) {
  for (const neighborIndex of [index - 1, index + 1]) {
    const neighbor = work.images[neighborIndex];
    if (!neighbor) continue;
    const src = panelThumbnailSource(neighbor);
    if (panelThumbnailCache.has(src)) continue;
    const preload = new Image();
    preload.src = src;
    panelThumbnailCache.set(src, preload);
  }
}
function renderPanel(direction = 0, fromSwipe = false) {
  if(!fromSwipe)stopReaderSwipe();
  const work = works[activeWork];
  window.MandarinitaPrintReader?.update(dialog,work,language);
  window.MandarinitaInstagramReader?.update(dialog,work,language);
  const panel = work.images[panelIndex];
  const stage = document.querySelector('.reader-stage');
  const video = Boolean(work.videoSrc);
  prepareReaderTurn(fromSwipe?0:direction);
  const nextImage = !video && image.getAttribute('src') !== panel.src;
  const keepPreview=Boolean(fromSwipe&&nextImage&&swipePreview?.complete&&swipePreview.naturalWidth&&swipeFallback);
  if(keepPreview){
    swipeFallback.src=swipePreview.currentSrc||swipePreview.src;
    stage?.classList.add('is-swipe-handoff');
  }else clearSwipeHandoff(stage);
  clearSwipePreview(stage);
  stage?.classList.toggle('is-loading', !video && (nextImage || !image.complete));
  stage?.classList.toggle('is-video', video);
  stage?.classList.toggle('is-single-panel', work.images.length === 1);
  image.hidden = video;
  if (readerVideo) {
    readerVideo.hidden = !video;
    if (video) {
      readerVideo.setAttribute('aria-label', language === 'en' ? work.titleEn : work.title);
      if (readerVideo.getAttribute('src') !== work.videoSrc) {
        readerVideo.style.removeProperty('--reader-video-ratio');
        readerVideo.poster = panel.src;
        readerVideo.src = work.videoSrc;
      }
    } else stopReaderVideo();
  }
  if (nextImage) {
    image.src = panel.src;
    if (image.complete) finishReaderLoad(Boolean(image.naturalWidth));
  } else if (readerTurnSheet) clearReaderTurn();
  image.alt = language === 'es' ? panel.alt : panel.altEn;
  title.textContent = language === 'es' ? work.title : work.titleEn;
  const episodeLabel=work.episodeNumber?(language==='es'?`EPISODIO ${work.episodeNumber}`:`EPISODE ${work.episodeNumber}`):'';
  const baseKind = video && work.episodeId === 'ep-075-notificaciones'
    ? (language === 'es' ? 'Animación muda' : 'Silent animation')
    : (language === 'es' ? work.kind : work.kindEn);
  kind.textContent=episodeLabel?`${episodeLabel} · ${baseKind}`:baseKind;
  if(readerDate){readerDate.hidden=!work.publishedAt;readerDate.textContent=work.publishedAt?formatCatalogDate(work.publishedAt):'';if(work.publishedAt)readerDate.dateTime=work.publishedAt;}
  const nextAiCredit = makeEpisodeAiCredit(work.episodeId, language, true);
  if (nextAiCredit) {
    if (readerAiCredit) {
      readerAiCredit.textContent = nextAiCredit.textContent;
    } else {
      (readerDate || title).after(nextAiCredit);
      readerAiCredit = nextAiCredit;
    }
  } else {
    readerAiCredit?.remove();
    readerAiCredit = null;
  }
  count.textContent = video ? '' : `${panelIndex+1} / ${work.images.length}`;
  const downloadLink=document.querySelector('.reader-download');
  if(downloadLink){downloadLink.hidden=!panel.downloadSrc;if(panel.downloadSrc){downloadLink.href=panel.downloadSrc;downloadLink.download=`${work.episodeId||activeWork}-viñeta-${panelIndex+1}.${window.mandarinitaEpisodeImageExtension(panel.downloadSrc)}`;downloadLink.setAttribute('aria-label',language==='es'?'Descargar viñeta con firma':'Download credited panel');downloadLink.title=downloadLink.getAttribute('aria-label');}}
  preloadNeighborPanels(work, panelIndex);
  const atEnd = panelIndex === work.images.length - 1;
  const multiple = work.images.length > 1;
  const hasEpisodeNavigation=readerHasEpisodeNavigation();
  document.querySelectorAll('.reader-restart').forEach(button => { button.hidden = !atEnd || !multiple || hasEpisodeNavigation; });
  const prevEpisodeButton=document.querySelector('.reader-prev-episode');
  if(prevEpisodeButton){prevEpisodeButton.hidden=!hasEpisodeNavigation;prevEpisodeButton.setAttribute('aria-label',language==='en'?'Previous episode':'Episodio anterior');prevEpisodeButton.title=prevEpisodeButton.getAttribute('aria-label');}
  const nextEpisodeButton=document.querySelector('.reader-next-episode');
  if(nextEpisodeButton){const longLabel=nextEpisodeButton.querySelector('.reader-episode-label-long');const shortLabel=nextEpisodeButton.querySelector('.reader-episode-label-short');const es=atEnd?'Ir al siguiente episodio':'Siguiente episodio';const en=atEnd?'Read the next episode':'Next episode';nextEpisodeButton.hidden=!hasEpisodeNavigation;nextEpisodeButton.setAttribute('aria-label',language==='en'?en:es);nextEpisodeButton.title=nextEpisodeButton.getAttribute('aria-label');if(longLabel){longLabel.dataset.es=es;longLabel.dataset.en=en;longLabel.textContent=language==='es'?es:en;}if(shortLabel){shortLabel.dataset.es='Siguiente';shortLabel.dataset.en='Next';shortLabel.textContent=language==='es'?'Siguiente':'Next';}}
  const prevButton=document.querySelector('.reader-prev');if(prevButton){prevButton.hidden=video;prevButton.disabled=!multiple||panelIndex===0;prevButton.setAttribute('aria-label',language==='en'?'Previous panel':'Viñeta anterior');}
  const nextButton=document.querySelector('.reader-next');if(nextButton){nextButton.hidden=video;nextButton.disabled=!multiple||atEnd;nextButton.setAttribute('aria-label',language==='en'?'Next panel':'Viñeta siguiente');}
  const shareButton=document.querySelector('.reader-share');if(shareButton){shareButton.setAttribute('aria-label',language==='en'?'Share this episode':'Compartir este episodio');shareButton.title=shareButton.getAttribute('aria-label');}
  const randomButton=document.querySelector('.reader-random');if(randomButton){randomButton.hidden=!work.episodeId;randomButton.setAttribute('aria-label',language==='en'?'Open a random episode':'Abrir un episodio aleatorio');randomButton.title=randomButton.getAttribute('aria-label');}
}
function openReader(key) {
  activeWork = key;
  panelIndex = 0;
  renderPanel();
  if(!dialog.open)dialog.showModal();
  document.querySelector('.reader-stage')?.focus({preventScroll:true});
}
window.openMandarinitaEpisode = episodeId => {
  const key=catalogWorkKeys.get(episodeId);
  if(!key)return false;
  openReader(key);
  return true;
};
window.requestRandomMandarinitaEpisode = () => {
  const confirmation=document.querySelector('#random-episode-confirm');
  if(!confirmation)return false;
  confirmation.showModal();
  return true;
};
window.randomMandarinitaEpisode = () => {
  if(!approvedEpisodeKeys.length)return false;
  const choices=approvedEpisodeKeys.filter(item=>item.id!==works[activeWork]?.episodeId);
  const list=choices.length?choices:approvedEpisodeKeys;
  const picked=list[Math.floor(Math.random()*list.length)];
  openReader(picked.key);
  return true;
};
function nextReaderEpisode(){
  if(!approvedEpisodeKeys.length)return null;
  const index=approvedEpisodeKeys.findIndex(item=>item.id===works[activeWork]?.episodeId);
  return approvedEpisodeKeys[(index+1+approvedEpisodeKeys.length)%approvedEpisodeKeys.length];
}
window.advanceMandarinitaEpisode = () => {
  const next=nextReaderEpisode();
  if(!next)return false;
  openReader(next.key);
  return true;
};
window.retreatMandarinitaEpisode = () => {
  if(!approvedEpisodeKeys.length)return false;
  const index=approvedEpisodeKeys.findIndex(item=>item.id===works[activeWork]?.episodeId);
  const previous=approvedEpisodeKeys[(index-1+approvedEpisodeKeys.length)%approvedEpisodeKeys.length];
  openReader(previous.key);
  return true;
};
let readerShareTimer;
window.shareMandarinitaEpisode = async episodeId => {
  const key=catalogWorkKeys.get(episodeId),work=key&&works[key];
  if(!work)return false;
  const english=language==='en';
  const dynamic = work.images[0]?.src?.startsWith('/api/published-episodes/');
  const url = new URL(dynamic?'/episodios':english?`share/en/${episodeId}.html`:`share/${episodeId}.html`,location.origin);
  if(dynamic){url.searchParams.set('episode',episodeId);if(english)url.searchParams.set('lang','en');}
  const episodeTitle=english?work.titleEn:work.title;
  let status=dialog?.open ? dialog.querySelector('#reader-share-status') : document.querySelector('#page-share-status');
  if(!status && !dialog?.open){
    status=document.createElement('span');
    status.id='page-share-status';
    status.className='reader-share-status page-share-status';
    status.setAttribute('role','status');
    document.body.append(status);
  }
  clearTimeout(readerShareTimer);
  if(status)status.textContent='';
  if(typeof navigator.share==='function'){
    try{await navigator.share({title:episodeTitle,text:`${episodeTitle} · Mandarinita`,url:url.href});return true;}
    catch(error){if(error?.name==='AbortError')return false;}
  }
  const copyText=english?'Copy the link to this episode:':'Copia el enlace a este episodio:';
  if(!navigator.clipboard?.writeText)return window.prompt(copyText,url.href)!==null;
  try{
    await navigator.clipboard.writeText(url.href);
    if(status){
      status.textContent=english?'Episode link copied.':'Enlace del episodio copiado.';
      readerShareTimer=setTimeout(()=>{status.textContent='';},2600);
    }
    return true;
  }catch{return window.prompt(copyText,url.href)!==null;}
};
document.querySelectorAll('[data-reader]').forEach(button=>button.addEventListener('click',()=>openReader(button.dataset.reader)));
function movePanel(direction, fromSwipe = false) {
  const length = works[activeWork].images.length;
  const nextIndex = panelIndex + direction;
  if (nextIndex < 0 || nextIndex >= length) return;
  panelIndex = nextIndex;
  renderPanel(direction,fromSwipe);
}
if (dialog) {
  const stage=document.querySelector('.reader-stage');
  let swipe=null, settle=null, frame=0;
  const hint=stage.querySelector('.reader-swipe-hint'),hintCopy=hint?.querySelector('[data-episode-pull-copy]');
  const hintTitle=hint?.querySelector('[data-episode-pull-title]');
  const turnHint=stage.querySelector('.reader-turn-feedback');
  const clearSwipeMotion=()=>{
    if(frame)cancelAnimationFrame(frame);
    frame=0;
    stage.classList.remove('is-swiping','is-swipe-settling','is-next-episode-pull','is-episode-exit','is-turn-feedback');
    for(const key of ['--sheet-angle','--sheet-pivot','--sheet-opacity','--swipe-progress','--swipe-duration'])stage.style.removeProperty(key);
  };
  stopReaderSwipe=()=>{
    swipe=null;
    if(settle){clearTimeout(settle.timer);settle=null;}
    clearSwipeMotion();
    clearSwipePreview(stage);
  };
  const adjacent=direction=>works[activeWork]?.images[panelIndex+direction];
  const nextWork=()=>readerHasEpisodeNavigation()&&approvedEpisodeKeys.length>1?works[nextReaderEpisode()?.key]:null;
  function paintSwipe(gesture){
    frame=0;
    if(swipe!==gesture)return;
    if(gesture.axis==='y'){
      const next=gesture.dy<0?nextWork():null;
      const distance=Math.max(0,-gesture.dy);
      const progress=Math.min(1,distance/gesture.episodeThreshold);
      if(hintCopy)hintCopy.textContent=language==='en'
        ?(progress>=1?'Release for the next episode':'Keep swiping up for the next episode')
        :(progress>=1?'Suelta para abrir el siguiente episodio':'Sigue hacia arriba para ver el siguiente episodio');
      if(hintTitle)hintTitle.textContent=next?(language==='en'?next.titleEn:next.title):'';
      stage.classList.toggle('is-next-episode-pull',Boolean(next)&&distance>=19);
      stage.style.setProperty('--swipe-progress',String(progress));
      return;
    }
    if(readerReducedMotion.matches)return;
    const direction=gesture.dx<0?1:-1;
    const neighbor=adjacent(direction),raw=Math.abs(gesture.dx);
    const turn=neighbor?Math.min(82,raw/Math.max(1,gesture.width*.8)*88):11*(1-Math.exp(-raw/80));
    // Hinge the page at the actual edge of the centered artwork, including letterbox space.
    const shown=image.complete&&image.naturalWidth?image:swipeFallback;
    const viewport=image.parentElement;
    const scale=Math.min(gesture.width/Math.max(1,shown?.naturalWidth||gesture.width),viewport.clientHeight/Math.max(1,shown?.naturalHeight||viewport.clientHeight));
    const inset=Math.max(0,(gesture.width-(shown?.naturalWidth||gesture.width)*scale)/2);
    stage.classList.add('is-swiping');
    stage.style.setProperty('--sheet-pivot',`${direction===1?inset:gesture.width-inset}px`);
    stage.style.setProperty('--sheet-angle',`${-direction*turn}deg`);
    stage.style.setProperty('--sheet-opacity','1');
    if(neighbor&&swipePreview){
      const src=panelThumbnailSource(neighbor);
      if(swipePreview.dataset.panelSrc!==src){
        swipePreview.dataset.panelSrc=src;
        swipePreview.onerror=()=>{if(swipePreview.getAttribute('src')===src&&neighbor.src!==src)swipePreview.src=neighbor.src;};
        swipePreview.src=src;
      }
      stage.classList.add('has-swipe-preview');
    }else stage.classList.remove('has-swipe-preview');
  }
  function finishSwipeSettle(){
    if(!settle)return;
    const result=settle;settle=null;clearTimeout(result.timer);
    clearSwipeMotion();
    if(!dialog.open||result.work!==activeWork||result.index!==panelIndex){clearSwipePreview(stage);return;}
    if(result.direction)movePanel(result.direction,true);
    else {
      clearSwipePreview(stage);
      if(result.nextEpisode)window.advanceMandarinitaEpisode?.();
    }
  }
  function releaseSwipe(commit=false,event=null){
    const gesture=swipe;
    if(!gesture)return;
    if(frame){cancelAnimationFrame(frame);frame=0;}
    if(event&&gesture.axis)updateSwipePoint(gesture,event);
    if(!gesture.axis){stopReaderSwipe();return;}
    paintSwipe(gesture);swipe=null;
    const magnitude=Math.abs(gesture.dx),direction=gesture.dx<0?1:-1;
    const threshold=Math.min(112,Math.max(54,gesture.width*.23));
    const directedSpeed=gesture.speed*Math.sign(gesture.dx);
    const advance=commit&&gesture.axis==='x'&&Boolean(adjacent(direction))
      &&(magnitude>=threshold||(magnitude>=32&&directedSpeed>=.58));
    const nextEpisode=commit&&gesture.axis==='y'&&Boolean(nextWork())&&-gesture.dy>=gesture.episodeThreshold;
    if(readerReducedMotion.matches){
      if(advance)movePanel(direction,true);
      else if(nextEpisode)window.advanceMandarinitaEpisode?.();
      stopReaderSwipe();
      return;
    }
    if(gesture.axis==='y'&&!nextEpisode){stopReaderSwipe();return;}
    const duration=nextEpisode?210:advance?Math.min(280,Math.max(165,250-magnitude*.32)):155;
    void image.getBoundingClientRect();
    stage.style.setProperty('--swipe-duration',`${duration}ms`);
    if(nextEpisode)stage.classList.add('is-episode-exit');
    else{
      stage.classList.add('is-swipe-settling');
      stage.style.setProperty('--sheet-angle',`${advance?-direction*89:0}deg`);
      stage.style.setProperty('--sheet-opacity',advance?'0':'1');
      if(advance&&turnHint){
        turnHint.textContent=language==='en'?`Panel ${panelIndex+1+direction} of ${works[activeWork].images.length}`:`Viñeta ${panelIndex+1+direction} de ${works[activeWork].images.length}`;
        stage.classList.add('is-turn-feedback');
      }
    }
    settle={direction:advance?direction:0,nextEpisode,index:panelIndex,work:activeWork,timer:setTimeout(finishSwipeSettle,duration+25)};
  }
  function updateSwipePoint(gesture,event){
    const dx=event.clientX-gesture.x,time=event.timeStamp;
    if(dx!==gesture.dx){
      const dt=Math.max(8,time-gesture.time),velocity=(dx-gesture.dx)/dt;
      gesture.speed=dt>110?velocity:gesture.speed*.35+velocity*.65;
      gesture.lastMove=time;
    }else if(time-gesture.lastMove>85)gesture.speed=0;
    gesture.dx=dx;gesture.dy=event.clientY-gesture.y;gesture.time=time;
  }
  stage.addEventListener('pointerdown',event=>{
    if(!event.isPrimary||!['touch','pen'].includes(event.pointerType)||!works[activeWork]||works[activeWork].videoSrc||
      event.target.closest('button,a,video,input,select,textarea'))return;
    if(settle)finishSwipeSettle();
    if(works[activeWork]?.videoSrc)return;
    clearReaderTurn();
    swipe={id:event.pointerId,x:event.clientX,y:event.clientY,axis:null,dx:0,dy:0,speed:0,
      time:event.timeStamp,lastMove:event.timeStamp,width:Math.max(1,image.parentElement.clientWidth),
      episodeThreshold:Math.max(107,Math.min(152,image.parentElement.clientHeight*.28))};
  });
  // Do not lose a drag leaving the canvas or failing pointer capture in WebKit.
  window.addEventListener('pointerdown',event=>{
    if(swipe&&event.pointerType==='touch'&&event.pointerId!==swipe.id)stopReaderSwipe();
  },true);
  window.addEventListener('pointermove',event=>{
    const gesture=swipe;
    if(!gesture||event.pointerId!==gesture.id)return;
    if(!gesture.axis){
      const dx=Math.abs(event.clientX-gesture.x),dy=Math.abs(event.clientY-gesture.y);
      if(dx>=9&&dx>=dy*1.3)gesture.axis='x';
      else if(dy>=13&&dy>=dx*1.45)gesture.axis='y';
      else return;
    }
    if(event.cancelable)event.preventDefault();
    updateSwipePoint(gesture,event);
    if(!frame)frame=requestAnimationFrame(()=>paintSwipe(gesture));
  },{passive:false});
  window.addEventListener('pointerup',event=>{
    if(swipe?.id===event.pointerId)releaseSwipe(true,event);
  });
  window.addEventListener('pointercancel',event=>{
    if(swipe?.id===event.pointerId)releaseSwipe();
  });
  window.addEventListener('blur',()=>{if(swipe)releaseSwipe();});
  document.querySelector('.reader-prev')?.addEventListener('click',()=>movePanel(-1));
  document.querySelector('.reader-next')?.addEventListener('click',()=>movePanel(1));
  document.querySelectorAll('.reader-restart').forEach(button=>button.addEventListener('click',()=>{panelIndex=0;renderPanel();}));
  document.querySelector('.reader-next-episode')?.addEventListener('click',()=>window.advanceMandarinitaEpisode?.());
  document.querySelector('.reader-prev-episode')?.addEventListener('click',()=>window.retreatMandarinitaEpisode?.());
  document.querySelector('.reader-share')?.addEventListener('click',()=>window.shareMandarinitaEpisode?.(works[activeWork]?.episodeId));
  document.querySelector('.reader-random')?.addEventListener('click',()=>window.requestRandomMandarinitaEpisode?.());
  const randomConfirmation=document.querySelector('#random-episode-confirm');
  randomConfirmation?.querySelector('.random-confirm-cancel')?.addEventListener('click',()=>randomConfirmation.close());
  randomConfirmation?.querySelector('.random-confirm-accept')?.addEventListener('click',()=>{randomConfirmation.close();window.randomMandarinitaEpisode?.();});
  randomConfirmation?.addEventListener('click',event=>{if(event.target===randomConfirmation)randomConfirmation.close();});
  image.addEventListener('load',()=>finishReaderLoad(true));
  image.addEventListener('error',()=>finishReaderLoad(false));
  document.querySelector('.reader-close')?.addEventListener('click',()=>dialog.close());
  dialog.addEventListener('click',event=>{if(event.target===dialog)dialog.close()});
  dialog.addEventListener('close',()=>{
    if(dialog.open)return;
    stopReaderSwipe();
    clearSwipeHandoff(stage);
    clearReaderTurn();
    stopReaderVideo();
    const status = dialog.querySelector('#reader-share-status');
    if(status)status.textContent='';
  });
  dialog.addEventListener('keydown',event=>{
    if (event.target === readerVideo) return;
    const interactive=event.target.closest?.('button,summary,a,input,select,textarea,[contenteditable="true"]');
    if(event.key==='ArrowLeft'&&works[activeWork]?.images.length>1){event.preventDefault();movePanel(-1);return;}
    if(event.key==='ArrowRight'&&works[activeWork]?.images.length>1){event.preventDefault();movePanel(1);return;}
    if(event.key===' '&&!interactive){event.preventDefault();if(panelIndex<works[activeWork].images.length-1)movePanel(1);return;}
    if(event.key==='Enter'&&!interactive){event.preventDefault();if(readerHasEpisodeNavigation())window.advanceMandarinitaEpisode?.();else if(panelIndex<works[activeWork].images.length-1)movePanel(1);else{panelIndex=0;renderPanel();}}
  });
}
