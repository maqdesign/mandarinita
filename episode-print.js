(() => {
  'use strict';
  const official = 'https://mandarinita.art';
  const idPattern = /^ep-[a-zA-Z0-9_-]{1,96}$/;
  const logoPath = '/assets/mandarinita-logo.svg';
  const paperWidth = 184;
  const gutter = 5;
  const artHeight = 186;
  const query = new URLSearchParams(location.search);
  const locale = query.get('lang') === 'en' ? 'en' : 'es';
  const id = query.get('episode');
  const archive = '/episodios.html';
  const words = {
    es: {
      back:'Volver a los episodios', episodeBack:'Volver al episodio', print:'Imprimir / Guardar PDF',
      title:'Imprimir episodio', loading:'Preparando las viñetas…', episode:'Episodio', special:'Especial',
      animation:'Animación', animationNote:'Escanea para verla.', animationReady:'Portada de la animación · 1 página. Usa papel Carta o A4.',
      noPrint:'Este episodio no tiene una versión para imprimir.',
      unavailable:'No pudimos comprobar el episodio. Inténtalo de nuevo.',
      failed:'No cargaron todas las viñetas. Recarga la página antes de imprimir.',
      scanned:'Lee el episodio en línea', page:(n,total)=>`Página ${n} de ${total}`,
      summary:(panels,pages)=>`${panels} ${panels===1?'viñeta':'viñetas'} · ${pages} ${pages===1?'página':'páginas'}. Usa papel Carta o A4.`,
    },
    en: {
      back:'Back to all episodes', episodeBack:'Back to the episode', print:'Print / Save PDF',
      title:'Print episode', loading:'Preparing the panels…', episode:'Episode', special:'Special',
      animation:'Animation', animationNote:'Scan to watch.', animationReady:'Animation cover · 1 page. Use Letter or A4 paper.',
      noPrint:'This episode does not have a printable version.',
      unavailable:'We couldn’t check this episode. Please try again.',
      failed:'Not all panels loaded. Reload the page before printing.',
      scanned:'Read the episode online', page:(n,total)=>`Page ${n} of ${total}`,
      summary:(panels,pages)=>`${panels} ${panels===1?'panel':'panels'} · ${pages} ${pages===1?'page':'pages'}. Use Letter or A4 paper.`,
    }
  }[locale];

  const status = document.querySelector('#print-status');
  const area = document.querySelector('#print-pages');
  const print = document.querySelector('#print-button');
  const back = document.querySelector('#print-back');
  document.documentElement.lang = locale;
  document.title = words.title + ' · Mandarinita®';
  back.href = archiveHere();
  back.querySelector('span').textContent = words.back;
  print.querySelector('span').textContent = words.print;
  status.textContent = words.loading;
  print.addEventListener('click', () => window.print());

  function archiveHere(id) {
    const params=new URLSearchParams(id ? {episode:id,lang:locale} : {lang:locale});
    if (query.get('view') === 'calendario') {
      params.set('view','calendario');
      const year=query.get('year');
      if (/^\d{4}$/.test(year || '')) params.set('year',year);
    }
    return archive+'?'+params;
  }
  function node(tag, css, text) {
    const element = document.createElement(tag);
    element.className = css;
    if (text != null) element.textContent = text;
    return element;
  }
  async function getJSON(url, cache) {
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), 9000);
    try {
      const response = await fetch(url, { cache, signal:abort.signal });
      if (!response.ok) throw new Error('public catalog unavailable');
      return await response.json();
    } finally { clearTimeout(timer); }
  }
  function santoDomingoDay() {
    const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Santo_Domingo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
    const date=Object.fromEntries(parts.map(part=>[part.type,part.value]));
    return `${date.year}-${date.month}-${date.day}`;
  }
  async function findEpisode() {
    const [staticResult,publishedResult] = await Promise.allSettled([
      getJSON('/episodes.json','no-cache'), getJSON('/api/published-episodes','no-store')
    ]);
    if (staticResult.status !== 'fulfilled') throw new Error(words.unavailable);
    const catalog = staticResult.value;
    if (catalog.schemaVersion !== 1 || catalog.editorialPolicy !== 'manual-approval' || !Array.isArray(catalog.episodes)) {
      throw new Error(words.unavailable);
    }
    // The isolated Pages preview intentionally disables its live APIs. Only the
    // committed editorial catalogue is visible there. On the official host,
    // require the live response so an unpublished archive override is honored.
    const editorial = publishedResult.status === 'fulfilled' ? publishedResult.value : null;
    const live = editorial?.schemaVersion === 1 && Array.isArray(editorial.episodes);
    const isolated = /^(?:localhost|127\.0\.0\.1|(?:[a-z0-9-]+\.)?mandarinita-bbb\.pages\.dev)$/i.test(location.hostname);
    if (!live && !isolated) throw new Error(words.unavailable);
    let entry = catalog.episodes.find(item=>item?.id === id);
    if (!entry && live) entry = editorial.episodes.find(item=>item?.id === id);
    const override = live && Array.isArray(editorial.overrides)
      ? editorial.overrides.find(item=>item?.id === id) : null;
    if (entry && override) {
      const today = santoDomingoDay();
      const state = override.unpublishAt && override.unpublishAt <= today ? 'unpublished'
        : override.status === 'scheduled' && override.publishedAt <= today ? 'published' : override.status;
      entry = {...entry, status:state, title:override.title || entry.title, episodeNumber:override.episodeNumber ?? entry.episodeNumber,
        publishedAt:override.publishedAt || entry.publishedAt};
    }
    const poster = entry?.type === 'reel' && /^assets\/episodes\/[a-z0-9-]+\/[a-z0-9-]+\.mp4$/i.test(entry.videoSrc || '');
    if (entry?.status !== 'published' || entry.complete !== true || (entry.type !== 'comic' && !poster) || !Array.isArray(entry.panels)
        || entry.panels.length < 1 || entry.panels.length > 20 || !Number.isInteger(entry.episodeNumber)) {
      throw new Error(words.noPrint);
    }
    return poster ? {...entry, poster:true, panels:entry.panels.filter(panel=>panel?.order === 1)} : entry;
  }
  function validSource(source, order) {
    if (typeof source !== 'string') return '';
    if (/^assets\/[a-zA-Z0-9/_.-]+\.(?:png|jpe?g|webp)$/i.test(source) && !source.split('/').includes('..')) return '/' + source;
    const prefix = `/api/published-episodes/${id}/${order}.png?v=`;
    return source.startsWith(prefix) && /^[a-f0-9-]{36}$/i.test(source.slice(prefix.length)) ? source : '';
  }
  function loadImage(src, alt) {
    return new Promise((resolve,reject) => {
      const image = new Image();
      const timer = setTimeout(() => reject(new Error(words.failed)), 25000);
      image.alt = alt;
      image.decoding = 'async';
      image.onload = async () => {
        try { if(image.decode) await image.decode(); } catch { /* load completed */ }
        clearTimeout(timer);
        if (!image.naturalWidth || !image.naturalHeight) reject(new Error(words.failed));
        else resolve(image);
      };
      image.onerror = () => { clearTimeout(timer); reject(new Error(words.failed)); };
      image.src = src;
    });
  }
  async function loadPanels(entry) {
    const sorted = [...entry.panels].sort((a,b)=>a?.order-b?.order);
    const panels = [];
    if (!sorted.length || !sorted.every((value,index)=>value?.order === index+1)) throw new Error(words.noPrint);
    const loadOne = async (value,index) => {
      const src = validSource(value.sourceSrc, value.order) || validSource(value.src, value.order);
      const alt = value.alt?.[locale] || value.alt?.es;
      if (!src || typeof alt !== 'string' || !alt) throw new Error(words.noPrint);
      const image = await loadImage(src,alt);
      return { image, ratio:image.naturalWidth/image.naturalHeight, order:index+1 };
    };
    // The public site allows large original panels. Decode batches so a long
    // comic does not open 20 image/decode requests simultaneously on mobile.
    for (let i=0;i<sorted.length;i+=4) {
      const batch = sorted.slice(i,i+4);
      panels.push(...await Promise.all(batch.map((value,j)=>loadOne(value,i+j))));
    }
    return panels;
  }
  function createRows(panels) {
    const rows=[];
    for(let index=0;index<panels.length;) {
      const a=panels[index], b=panels[index+1];
      const heightForPair=b ? Math.min((paperWidth-gutter)/(a.ratio+b.ratio),96) : 0;
      const pair=b && a.ratio<1.55 && b.ratio<1.55
        && Math.max(a.ratio,b.ratio)/Math.min(a.ratio,b.ratio) < 1.8
        && Math.min(a.ratio,b.ratio)*heightForPair >= 57;
      const row=pair?[a,b]:[a];
      const height=pair?heightForPair:Math.min(paperWidth/a.ratio,panels.length===1?artHeight:127);
      rows.push({panels:row,height});
      index+=row.length;
    }
    return rows;
  }
  function paginate(rows) {
    // Preserve reading order. Add another sheet before shrinking artwork by
    // more than 13%. Among equally short layouts, choose balanced sheets.
    const best = Array(rows.length+1);
    best[rows.length] = { cost:0, pages:[] };
    for(let start=rows.length-1;start>=0;start--) {
      let height=0;
      for(let end=start+1;end<=Math.min(rows.length,start+3);end++) {
        height+=rows[end-1].height;
        const gaps=(end-start-1)*gutter;
        const scale=Math.min(1,(artHeight-gaps)/height);
        if(scale<.87) break;
        const used=height*scale+gaps;
        const cost=100000 + (artHeight-used)**2 + 2500*(1-scale) + best[end].cost;
        if(!best[start] || cost<=best[start].cost+1e-6) best[start]={cost,pages:[{rows:rows.slice(start,end),scale},...best[end].pages]};
      }
    }
    return best[0].pages;
  }
  function canonical(id, lang) {
    return official+archive+'?'+new URLSearchParams({ episode:id, lang });
  }
  function makeQr(url) {
    const code = window.qrcode(0,'M');
    code.addData(url,'Byte');
    code.make();
    const modules = code.getModuleCount();
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns,'svg');
    svg.setAttribute('viewBox',`0 0 ${modules+8} ${modules+8}`);
    svg.setAttribute('aria-hidden','true');
    const bg = document.createElementNS(ns,'rect');
    bg.setAttribute('width','100%'); bg.setAttribute('height','100%'); bg.setAttribute('fill','#fff');
    const dark = document.createElementNS(ns,'path');
    let d='';
    for(let row=0;row<modules;row++) for(let col=0;col<modules;col++) {
      if(code.isDark(row,col)) d+=`M${col+4} ${row+4}h1v1h-1z`;
    }
    dark.setAttribute('d',d);
    dark.setAttribute('fill','#000');
    svg.setAttribute('shape-rendering','crispEdges');
    svg.append(bg,dark);
    return svg;
  }
  function titleFor(entry) {
    const translated = entry.title?.[locale];
    const title = locale === 'en' && /^episode\s+\d+$/i.test(translated||'') ? entry.title.es : translated || entry.title?.es;
    if (typeof title !== 'string' || !title.trim()) throw new Error(words.noPrint);
    return title.trim();
  }
  function renderPage(spec, n, pages, entry, title, url, qr, logo) {
    const sheet=node('article','print-sheet');
    const masthead=node('header','print-masthead');
    const identity=node('div','print-identity');
    const number=`${words.episode} ${entry.episodeNumber}${entry.poster ? ' · '+words.animation : entry.format === 'special' ? ' · '+words.special : ''}`;
    identity.append(node('p','print-kicker',number),node(n===1?'h1':'h2','print-heading',title));
    const wordmark=node('a','print-wordmark'); wordmark.href=official+'/';
    wordmark.append(logo.cloneNode());
    masthead.append(identity,wordmark);
    sheet.append(masthead);
    for (const row of spec.rows) {
      const strip=node('div','print-row');
      for(const panel of row.panels) {
        const figure=node('figure','print-panel');
        figure.dataset.panelOrder=String(panel.order);
        figure.style.width = `${100*row.height*panel.ratio*spec.scale/paperWidth}%`;
        figure.append(panel.image);
        strip.append(figure);
      }
      sheet.append(strip);
    }
    const footer=node('footer','print-colophon');
    const credit=node('div','print-credit');
    const web=node('a','print-episode-link','mandarinita.art');
    web.href=url;
    const signature=node('p','print-signature','© Mauricio Quezada y Yosdina García · Mandarinita®');
    const folio=node('p','print-folio');
    folio.append(web,document.createTextNode(pages===1?'':' · '+words.page(n,pages)));
    credit.append(signature,folio);
    const code=node('a','print-qr');
    code.href=url;
    const codeLabel=entry.poster ? words.animationNote : words.scanned;
    code.setAttribute('aria-label',codeLabel); code.title=codeLabel;
    if(entry.poster) credit.append(node('p','print-video-note',words.animationNote));
    code.append(qr.cloneNode(true));
    footer.append(credit,code);
    sheet.append(footer);
    return sheet;
  }
  async function run() {
    if(!idPattern.test(id||'')) throw new Error(words.noPrint);
    const entry=await findEpisode();
    const title=titleFor(entry);
    const [panels,logo]=await Promise.all([loadPanels(entry),loadImage(logoPath,'Mandarinita®')]);
    const pages=paginate(createRows(panels));
    const url=canonical(id,locale);
    const qr=makeQr(url);
    const fragment=document.createDocumentFragment();
    pages.forEach((spec,index)=>fragment.append(renderPage(spec,index+1,pages.length,entry,title,url,qr,logo)));
    area.append(fragment);
    area.hidden=false;
    back.href=archiveHere(id);
    back.querySelector('span').textContent=words.episodeBack;
    document.title=title+' · '+words.title+' · Mandarinita®';
    status.textContent=entry.poster ? words.animationReady : words.summary(panels.length,pages.length);
    print.disabled=false;
  }
  run().catch(error=>{
    const recognized = [words.noPrint,words.unavailable,words.failed].includes(error?.message);
    status.classList.add('print-loading-error');
    status.textContent=recognized?error.message:words.failed;
  });
})();
