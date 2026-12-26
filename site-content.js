(() => {
  const textTargets = [...document.querySelectorAll('[data-live-content]')];
  const heroImage = document.querySelector('.hero-family-image');
  const defaultHeroSrc = '/assets/hero-mandy-mando-morita.webp';
  const STATIC_HERO_SRCSET='/assets/hero-mandy-mando-morita-480.webp 480w, /assets/hero-mandy-mando-morita-720.webp 720w, /assets/hero-mandy-mando-morita-1080.webp 1080w';
  const isStaticHero = url => url.origin===location.origin && /^\/assets\/hero-mandy-mando-morita\.(?:png|webp)$/.test(url.pathname);
  const defaultHeroAlt = 'Mandy, Mando y Morita';
  const HERO_PREVIEW_SIZES='(max-width: 680px) 82vw, (max-width: 1100px) 46vw, 575px';
  const heroPicture=document.querySelector('picture.hero-responsive-picture');
  const heroFormats=['avif','webp'];
  const findSource=format=>heroPicture?.querySelector(`source.hero-preview-${format}`);
  function setSource(format,srcset=''){
    if(!heroPicture)return;
    let source=findSource(format);
    if(!srcset){source?.remove();return;}
    if(!source){
      source=document.createElement('source');
      source.className=`hero-preview-${format}`;source.type=`image/${format}`;
      source.setAttribute('sizes',HERO_PREVIEW_SIZES);source.setAttribute('srcset',srcset);
      if(format==='avif')heroPicture.prepend(source);else heroPicture.insertBefore(source,heroImage);
      return;
    }
    if(source.getAttribute('sizes')!==HERO_PREVIEW_SIZES)source.setAttribute('sizes',HERO_PREVIEW_SIZES);
    if(source.getAttribute('srcset')!==srcset)source.setAttribute('srcset',srcset);
  }
  function clearResponsiveHero(){for(const format of heroFormats)setSource(format);}
  function safePreviewSrcset(image,responsive,format){
    try {
      const original=new URL(image,location.origin);
      if(isStaticHero(original))return format==='webp'?STATIC_HERO_SRCSET:'';
      const match=/^\/api\/published-episodes\/(ep-[A-Za-z0-9_-]{1,96}\/[1-9][0-9]?)\.png$/.exec(original.pathname);
      const rev=original.searchParams.get('v');
      if(original.origin!==location.origin||!match||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(rev||''))return '';
      const entries=responsive?.preview?.[format];if(!Array.isArray(entries))return '';
      return entries.flatMap(item=>{
        const width=Number(item?.width), expected=`/api/published-episodes/${match[1]}-${width}.${format}?v=${rev}`;
        return [480,720,1080].includes(width)&&item.url===expected?[expected+' '+width+'w']:[];
      }).join(', ');
    }catch{return '';}
  }
  function applyResponsiveHero(image,responsive){
    const absolute=new URL(image,location.origin).href;
    if(heroImage.src!==absolute)delete heroImage.dataset.previewFallback;
    const dims=responsive?.dimensions;
    if(Number.isInteger(dims?.width)&&Number.isInteger(dims?.height)&&dims.width>0&&dims.height>0&&Math.max(dims.width,dims.height)<=16384){
      heroImage.width=dims.width;heroImage.height=dims.height;
      heroImage.dataset.declaredRatio=dims.width+' / '+dims.height;
    }else if(heroImage.src!==absolute){
      delete heroImage.dataset.declaredRatio;
      if(isStaticHero(new URL(absolute))){heroImage.width=1448;heroImage.height=1086;}
      else {heroImage.removeAttribute('width');heroImage.removeAttribute('height');}
    }
    if(heroImage.src!==absolute)heroImage.src=image;
    for(const format of heroFormats)setSource(format,heroImage.dataset.previewFallback===absolute?'':safePreviewSrcset(image,responsive,format));
  }
  function recoverHeroImage(){
    if(!heroImage)return;
    const hadDerivatives=heroFormats.some(format=>findSource(format)?.hasAttribute('srcset'));
    if(hadDerivatives&&heroImage.dataset.previewFallback!==heroImage.src){
      heroImage.dataset.previewFallback=heroImage.src;
      clearResponsiveHero();
      return; // The picture reselects the same signed PNG when sources are cleared.
    }
    restoreHeroArt();
  }
  function restoreHeroArt() {
    if (!heroImage || heroImage.getAttribute('src') === defaultHeroSrc) return;
    clearResponsiveHero();
    delete heroImage.dataset.declaredRatio;
    heroImage.width=1448;heroImage.height=1086;
    heroImage.alt = defaultHeroAlt;
    heroImage.src = defaultHeroSrc;
    setSource('webp',STATIC_HERO_SRCSET);
  }
  heroImage?.addEventListener('error', recoverHeroImage);
  if (heroImage?.complete && !heroImage.naturalWidth && heroImage.hasAttribute('data-server-hero-src')) recoverHeroImage();
  const orbit = document.querySelector('.hero-episode-orbit');
  const controls = document.querySelector('#hero-carousel-controls');
  const status = document.querySelector('#hero-carousel-status');
  const dots = document.querySelector('#hero-carousel-dots');
  const previous = document.querySelector('#hero-carousel-previous');
  const next = document.querySelector('#hero-carousel-next');
  const toggle = document.querySelector('#hero-carousel-toggle');
  const toggleLabel = document.querySelector('#hero-carousel-toggle-label');
  const progress = document.querySelector('#hero-carousel-progress');
  const progressFill = document.querySelector('#hero-carousel-progress-fill');
  const timing = document.querySelector('#hero-carousel-timing');
  const hero = document.querySelector('.hero');
  const heroArt = document.querySelector('.hero-art-family');
  const heroArtLink = document.querySelector('.hero-art-link');
  const heroCta = document.querySelector('.hero-copy .button-dark');
  const fallbackHref = heroCta?.getAttribute('href') || '/episodios?view=calendario';
  const heroBannerStickers = document.querySelector('#hero-banner-stickers');
  const previewMode = new URLSearchParams(location.search).has('admin-banner-preview');
  const editLabels = {
    'hero.eyebrow': { es: 'frase de entrada', en: 'intro line' },
    'hero.title.first': { es: 'primera línea del título', en: 'first title line' },
    'hero.title.second': { es: 'segunda línea del título', en: 'second title line' },
    'hero.description': { es: 'descripción', en: 'description' },
    'hero.cta': { es: 'texto del botón', en: 'button text' },
    'hero.episode': { es: 'episodio destacado', en: 'featured episode' }
  };
  if (previewMode) {
    heroArtLink?.removeAttribute('href');
    document.body.classList.add('hero-only-preview');
    document.querySelectorAll('#main > :not(.hero)').forEach(section => { section.hidden = true; });
  }
  const language = () => document.documentElement.dataset.lang === 'en' ? 'en' : 'es';
  function bannerDestination(value, lang) {
    const destination = typeof value === 'string' && value.trim() ? value.trim() : fallbackHref;
    if (/^#[A-Za-z0-9_-]+$/.test(destination)) return destination;
    let url;
    try {
      // Use the site root so relative editorial paths work on all home aliases.
      url = new URL(destination, location.origin + '/');
      if (url.origin !== location.origin || url.username || url.password || !/^https?:$/.test(url.protocol)) {
        url = new URL(fallbackHref, location.origin + '/');
      }
    } catch {
      url = new URL(fallbackHref, location.origin + '/');
    }
    const localized = ['/', '/index.html', '/episodios', '/episodios.html', '/personajes', '/personajes.html', '/bocetos', '/bocetos.html', '/servicios', '/servicios.html', '/colorea', '/colorea.html'];
    if (localized.includes(url.pathname)) {
      if (lang === 'en') url.searchParams.set('lang', 'en');
      else if (url.searchParams.has('lang')) url.searchParams.set('lang', 'es');
    }
    return url.pathname + url.search + url.hash;
  }

  function updateEpisodeFrame() {
    if (!heroImage || !heroArt) return;
    if(heroArt.dataset.featured==='episode'&&heroImage.dataset.declaredRatio){heroImage.style.setProperty('--episode-aspect-ratio',heroImage.dataset.declaredRatio);return;}
    if (heroArt.dataset.featured !== 'episode' || !heroImage.naturalWidth || !heroImage.naturalHeight) {
      heroImage.style.removeProperty('--episode-aspect-ratio');
      return;
    }
    heroImage.style.setProperty('--episode-aspect-ratio', `${heroImage.naturalWidth} / ${heroImage.naturalHeight}`);
  }
  function renderBannerStickers(fields) {
    if (!heroBannerStickers) return;
    heroBannerStickers.replaceChildren();
    if (fields['hero.mediaType']?.es !== 'episode') return;
    let stickers = [];
    try {
      const value = fields['hero.stickers']?.es;
      stickers = Array.isArray(value) ? value : JSON.parse(value || '[]');
    } catch { stickers = []; }
    if (!Array.isArray(stickers)) return;
    for (const sticker of stickers.slice(0, 4)) {
      const src = safeImage(sticker?.asset);
      if (!src) continue;
      const image = document.createElement('img');
      image.className = 'hero-banner-sticker';
      image.src = src;
      image.alt = '';
      image.setAttribute('aria-hidden', 'true');
      image.draggable = false;
      image.style.left = `${Math.max(5, Math.min(95, Number(sticker.x) || 50))}%`;
      image.style.top = `${Math.max(5, Math.min(95, Number(sticker.y) || 50))}%`;
      image.style.width = `${Math.max(8, Math.min(45, Number(sticker.size) || 28))}%`;
      image.style.transform = `translate(-50%,-50%) rotate(${Math.max(-12, Math.min(12, Number(sticker.rotation) || 0))}deg)`;
      heroBannerStickers.append(image);
    }
  }
  heroImage?.addEventListener('load', updateEpisodeFrame);
  if (previewMode) {
    for (const target of textTargets) {
      const key = target.dataset.liveContent;
      if (!editLabels[key]) continue;
      if (key === 'hero.cta') {
        target.title = language() === 'en' ? 'Click to edit this button text' : 'Haz clic para editar el texto del botón';
        continue;
      }
      target.tabIndex = 0;
      target.setAttribute('role', 'button');
      target.setAttribute('aria-label', language() === 'en' ? `Edit ${editLabels[key].en}` : `Editar ${editLabels[key].es}`);
      target.title = language() === 'en' ? 'Click to edit this text' : 'Haz clic para editar este texto';
    }
    if (heroImage) {
      heroImage.tabIndex = 0;
      heroImage.setAttribute('role', 'button');
      heroImage.setAttribute('aria-label', language() === 'en' ? 'Choose a different banner image' : 'Elegir otra imagen para el banner');
      heroImage.title = language() === 'en' ? 'Click to change this image' : 'Haz clic para cambiar esta imagen';
    }
    document.addEventListener('keydown', event => {
      if ((event.key !== 'Enter' && event.key !== ' ') || !(event.target instanceof Element)) return;
      const target = event.target.closest('[data-live-content], .hero-family-image');
      if (!target) return;
      event.preventDefault();
      target.click();
    });
  }
  const safeImage = path => {
    if (typeof path !== 'string' || !(path.startsWith('assets/') || path.startsWith('/api/site-content/image/') || /^\/api\/published-episodes\/ep-[A-Za-z0-9_-]{1,96}\/[1-9][0-9]?\.png\?v=[0-9a-f-]{36}$/i.test(path))) return null;
    const url = new URL(path, location.href);
    return url.origin === location.origin ? url.href : null;
  };
  let banners = [];
  let current = -1;
  let autoPlay = false;
  let previewAutoPlayEnabled = false;
  let progressElapsed = 0;
  let progressStartedAt = 0;
  let progressFrame = 0;
  let lastProgressAnnouncement = -1;
  let transitionSequence = 0;
  let hasDisplayedBanner = false;
  let scheduledBanners = [];
  let scheduledBannerSignature = '';
  let scheduledBannerTimer = 0;
  let hasAppliedSchedule = false;
  const BANNER_DURATION = 8000;
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');

  function stopProgress(preserve = true) {
    if (progressFrame) cancelAnimationFrame(progressFrame);
    progressFrame = 0;
    if (preserve && progressStartedAt) progressElapsed = Math.min(BANNER_DURATION, progressElapsed + performance.now() - progressStartedAt);
    progressStartedAt = 0;
    renderProgress(progressElapsed);
  }
  function renderProgress(elapsed) {
    const fraction = Math.max(0, Math.min(1, elapsed / BANNER_DURATION));
    if (progressFill) progressFill.style.transform = `scaleX(${fraction})`;
    const value = Math.floor(fraction * 100);
    if (progress && value !== lastProgressAnnouncement) {
      progress.setAttribute('aria-valuenow', String(value));
      const seconds = Math.max(0, Math.ceil((BANNER_DURATION - elapsed) / 1000));
      progress.setAttribute('aria-valuetext', language() === 'en' ? `${seconds} seconds remaining` : `Quedan ${seconds} segundos`);
      lastProgressAnnouncement = value;
    }
  }
  function progressTick(now) {
    if (!autoPlay || (banners.length < 2 && !previewMode) || document.visibilityState !== 'visible') {
      stopProgress(true);
      return;
    }
    const elapsed = Math.min(BANNER_DURATION, progressElapsed + now - progressStartedAt);
    renderProgress(elapsed);
    if (elapsed >= BANNER_DURATION) {
      progressElapsed = 0;
      progressStartedAt = 0;
      progressFrame = 0;
      renderProgress(0);
      void applyBanner(current + 1);
      return;
    }
    progressFrame = requestAnimationFrame(progressTick);
  }
  function resumeProgress() {
    if (!autoPlay || (banners.length < 2 && !previewMode) || document.visibilityState !== 'visible' || progressFrame || progressStartedAt) return;
    progressStartedAt = performance.now();
    progressFrame = requestAnimationFrame(progressTick);
  }
  function resetProgress() {
    stopProgress(false);
    progressElapsed = 0;
    renderProgress(0);
    resumeProgress();
  }
  function updateToggle() {
    if (!toggle) return;
    const playIcon = toggle.querySelector('[data-carousel-icon="play"]');
    const pauseIcon = toggle.querySelector('[data-carousel-icon="pause"]');
    const active = autoPlay;
    // SVGElement does not reflect the HTMLElement `hidden` property consistently.
    // Toggle the actual attribute so the visible icon always matches the action.
    playIcon?.toggleAttribute('hidden', active);
    pauseIcon?.toggleAttribute('hidden', !active);
    if (toggleLabel) toggleLabel.textContent = active ? (language() === 'en' ? 'Pause' : 'Pausar') : (language() === 'en' ? 'Resume' : 'Reanudar');
    toggle.setAttribute('aria-pressed', String(active));
    toggle.setAttribute('aria-label', active
      ? (language() === 'en' ? 'Pause automatic rotation' : 'Pausar rotación automática')
      : (language() === 'en' ? 'Resume automatic rotation' : 'Reanudar rotación automática'));
    if (status) status.setAttribute('aria-live', active ? 'off' : 'polite');
    if (timing) timing.textContent = active ? (language() === 'en' ? '8 s per banner' : '8 s por banner') : (language() === 'en' ? 'Paused' : 'En pausa');
  }
  function updateControlLabels() {
    if (!controls) return;
    const lang = language();
    controls.setAttribute('aria-label', lang === 'en' ? 'Homepage carousel controls' : 'Controles del carrusel de portada');
    previous?.setAttribute('aria-label', lang === 'en' ? 'Previous banner' : 'Banner anterior');
    next?.setAttribute('aria-label', lang === 'en' ? 'Next banner' : 'Banner siguiente');
    dots?.setAttribute('aria-label', lang === 'en' ? 'Choose banner' : 'Elegir banner');
    if (dots) [...dots.children].forEach((dot, index) => {
      const title = banners[index]?.fields?.['hero.title.first']?.[lang] || '';
      dot.setAttribute('aria-label', lang === 'en' ? `Show banner ${index + 1}: ${title}` : `Mostrar banner ${index + 1}: ${title}`);
    });
  }
  async function preloadImage(url) {
    if (!url) return;
    const image = new Image();
    image.src = url;
    if (!image.decode) return;
    await new Promise(resolve => {
      const timeout = setTimeout(resolve, 1200);
      image.decode().catch(() => {}).then(() => { clearTimeout(timeout); resolve(); });
    });
  }
  async function applyBanner(index, { animate = true } = {}) {
    if (!banners.length) return;
    const nextIndex = (index + banners.length) % banners.length;
    const changing = hasDisplayedBanner && nextIndex !== current;
    const sequence = ++transitionSequence;
    stopProgress(false);
    const banner = banners[nextIndex];
    const lang = language();
    const fields = banner.fields || {};
    const shouldAnimate = changing && animate && !reduceMotion.matches && !previewMode;
    if (shouldAnimate) {
      const incomingImage = safeImage(fields['hero.image']?.es);
      // The responsive picture selects one variant; do not separately fetch the full PNG.
      if (incomingImage && heroImage?.src !== new URL(incomingImage, location.origin).href && !safePreviewSrcset(incomingImage,banner.imageResponsive,'avif') && !safePreviewSrcset(incomingImage,banner.imageResponsive,'webp')) await preloadImage(incomingImage);
      if (sequence !== transitionSequence) return;
      hero?.classList.add('is-banner-transitioning');
      await new Promise(resolve => setTimeout(resolve, 150));
      if (sequence !== transitionSequence) return;
    }
    current = nextIndex;
    for (const target of textTargets) {
      const value = fields[target.dataset.liveContent];
      if (typeof value?.[lang] !== 'string') continue;
      target.textContent = value[lang];
      if(target.dataset.liveContent==='hero.description'){
        const paragraph=target.closest('.hero-description')||target;
        paragraph.hidden=!value[lang].trim();
      }
      target.dataset.es = value.es;
      target.dataset.en = value.en;
    }
    const image = safeImage(fields['hero.image']?.es);
    if (heroImage && image) {
      const alt = fields['hero.image.alt']?.[lang];
      heroImage.alt = typeof alt === 'string' ? alt : defaultHeroAlt;
      applyResponsiveHero(image,banner.imageResponsive);
    } else if (fields['hero.image']) restoreHeroArt();
    const featuredEpisode = fields['hero.mediaType']?.es === 'episode';
    const isNewEpisode = featuredEpisode && fields['hero.isNew']?.es === 'true';
    const angle = fields['hero.mediaStyle']?.es;
    const composition = angle === 'tilt-left' || angle === 'tilt-right' ? 'full' : 'paper';
    if (heroImage) {
      heroImage.dataset.tilt = fields['hero.mediaStyle']?.es || 'straight';
      heroImage.dataset.shadow = fields['hero.mediaShadow']?.es || 'soft';
    }
    if (hero) {
      hero.dataset.featured = featuredEpisode ? 'episode' : 'image';
      hero.dataset.isNew = String(isNewEpisode);
      hero.classList.toggle('hero-paper-banner', featuredEpisode && composition === 'paper' && !previewMode);
    }
    if (heroArt) {
      heroArt.dataset.featured = featuredEpisode ? 'episode' : 'image';
      heroArt.dataset.composition = featuredEpisode ? composition : '';
      heroArt.dataset.angle = angle === 'tilt-left' ? 'left' : 'right';
      heroArt.dataset.shadow = fields['hero.mediaShadow']?.es || 'soft';
      heroArt.dataset.isNew = String(isNewEpisode);
      updateEpisodeFrame();
    }
    renderBannerStickers(fields);
    const destination = bannerDestination(banner.ctaHref, lang);
    heroCta?.setAttribute('href', destination);
    if (!previewMode) heroArtLink?.setAttribute('href', destination);
    const effect = fields['hero.effect']?.es === 'still' ? 'still' : 'orbit';
    if (orbit) {
      orbit.dataset.effect = effect;
      orbit.hidden = effect !== 'orbit';
      window.dispatchEvent(new CustomEvent('mandarinita:hero-effect', { detail: effect }));
    }
    if (status) {
      status.textContent = lang === 'en'
        ? `Banner ${current + 1} of ${banners.length}`
        : `Banner ${current + 1} de ${banners.length}`;
    }
    updateControlLabels();
    if (dots) [...dots.children].forEach((dot, dotIndex) => {
      dot.setAttribute('aria-current', dotIndex === current ? 'true' : 'false');
    });
    hasDisplayedBanner = true;
    if (shouldAnimate) {
      requestAnimationFrame(() => {
        if (sequence === transitionSequence) hero?.classList.remove('is-banner-transitioning');
      });
    } else {
      hero?.classList.remove('is-banner-transitioning');
    }
    updateToggle();
    resetProgress();
  }
  function buildDots() {
    if (!dots) return;
    const existing=[...dots.children];
    const reuse=existing.length===banners.length&&existing.every((dot,index)=>dot.tagName==='BUTTON'&&dot.dataset.bannerId===String(banners[index].id));
    if(!reuse)dots.replaceChildren();
    banners.forEach((banner, index) => {
      const dot = reuse?existing[index]:document.createElement('button');
      dot.dataset.bannerId=String(banner.id);
      dot.type = 'button';
      dot.className = 'hero-carousel-dot';
      dot.setAttribute('aria-current', index === current ? 'true' : 'false');
      const title = banner.fields?.['hero.title.first']?.[language()] || '';
      dot.setAttribute('aria-label', language() === 'en' ? `Show banner ${index + 1}: ${title}` : `Mostrar banner ${index + 1}: ${title}`);
      dot.onclick=()=>applyBanner(index);
      if(!reuse)dots.append(dot);
    });
  }
  function initializeCarousel(items, initialIndex = 0, { animate = false } = {}) {
    banners = items;
    document.body.classList.remove('hero-schedule-empty');
    document.body.classList.toggle('hero-preview-single', previewMode && banners.length < 2);
    current = Math.max(0, Math.min(initialIndex, banners.length - 1));
    if (!controls) { applyBanner(current); return; }
    const showControls = banners.length >= 2 || previewMode;
    controls.hidden = !showControls;
    controls.removeAttribute('inert');
    if (!showControls) {
      autoPlay = false;
      applyBanner(current);
      return;
    }
    if (banners.length >= 2) buildDots();
    else dots?.replaceChildren();
    autoPlay = previewMode ? previewAutoPlayEnabled && !reduceMotion.matches : !reduceMotion.matches;
    updateToggle();
    applyBanner(current, { animate });
  }

  function scheduleIsActive(banner, now) {
    const start = Date.parse(banner.fields?.['hero.startAt']?.es || '');
    const end = Date.parse(banner.fields?.['hero.endAt']?.es || '');
    return (!Number.isFinite(start) || start <= now) && (!Number.isFinite(end) || end > now);
  }
  function applyScheduledBanners() {
    if (previewMode || !scheduledBanners.length) return;
    const now = Date.now();
    const active = scheduledBanners.filter(banner => scheduleIsActive(banner, now));
    const signature = active.map(banner => banner.id).join('|');
    if (signature !== scheduledBannerSignature) {
      const currentId = banners[current]?.id;
      const currentIndex = active.findIndex(banner => banner.id === currentId);
      scheduledBannerSignature = signature;
      if (!active.length) {
        document.body.classList.add('hero-schedule-empty');
        stopProgress(false);
        if (controls) controls.hidden = true;
      } else {
        initializeCarousel(active, currentIndex >= 0 ? currentIndex : 0, { animate: hasAppliedSchedule });
      }
      hasAppliedSchedule = true;
    }
    window.clearTimeout(scheduledBannerTimer);
    const boundaries = scheduledBanners.flatMap(banner => [
      Date.parse(banner.fields?.['hero.startAt']?.es || ''),
      Date.parse(banner.fields?.['hero.endAt']?.es || '')
    ]).filter(time => Number.isFinite(time) && time > now);
    if (boundaries.length) {
      scheduledBannerTimer = window.setTimeout(refreshScheduledBanners, Math.max(50, Math.min(2147483647, Math.min(...boundaries) - now + 80)));
    }
  }

  previous?.addEventListener('click', () => applyBanner(current - 1));
  next?.addEventListener('click', () => applyBanner(current + 1));
  toggle?.addEventListener('click', () => {
    autoPlay = !autoPlay;
    if (previewMode) previewAutoPlayEnabled = autoPlay;
    updateToggle();
    if (autoPlay) resumeProgress();
    else stopProgress(true);
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      applyScheduledBanners();
      resumeProgress();
    } else stopProgress(true);
  });
  reduceMotion.addEventListener?.('change', () => {
    if (reduceMotion.matches) { autoPlay = false; stopProgress(true); }
    updateToggle();
  });
  document.querySelector('.language-toggle')?.addEventListener('click', () => {
    if (banners.length) applyBanner(current);
  });
  window.addEventListener('message', event => {
    if (!previewMode || event.origin !== location.origin || event.source !== window.parent) return;
    if (event.data?.type !== 'mandarinita:preview-banner') return;
    const items = Array.isArray(event.data.banners) ? event.data.banners.filter(item => item?.fields) : (event.data.banner?.fields ? [event.data.banner] : []);
    if (!items.length) return;
    document.body.classList.toggle('hero-preview-horizontal', event.data.layout === 'horizontal');
    document.body.classList.toggle('hero-preview-vertical', event.data.layout === 'vertical');
    initializeCarousel(items, Number.isInteger(event.data.selectedIndex) ? event.data.selectedIndex : 0);
  });
  if (previewMode) {
    document.addEventListener('click', event => {
      const target = event.target instanceof Element ? event.target : null;
      const linkTarget = target?.closest('a');
      const editableText = target?.closest('[data-live-content]') || (event.detail === 0 ? linkTarget?.querySelector('[data-live-content]') : null);
      const editableImage = target?.closest('.hero-family-image');
      const editable = editableText || editableImage;
      if (editable) {
        const imageEditField = 'hero.image';
        const field = editableText?.dataset.liveContent || imageEditField;
        if (editLabels[field] || field === 'hero.image') {
          event.preventDefault();
          event.stopImmediatePropagation();
          window.parent.postMessage({
            type: 'mandarinita:preview-edit',
            field,
            language: language(),
            bannerId: typeof banners[current]?.id === 'string' ? banners[current].id : ''
          }, location.origin);
          return;
        }
      }
      const link = target?.closest('a') || null;
      if (!link) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      window.parent.postMessage({
        type: 'mandarinita:preview-action',
        label: (link.textContent || '').trim().slice(0, 100),
        href: link.getAttribute('href') || ''
      }, location.origin);
    }, true);
  }

  let refreshing = false;
  function refreshScheduledBanners() {
    if (refreshing || previewMode) return;
    refreshing = true;
    fetch('/api/site-content', { cache: 'no-store' })
      .then(response => response.ok ? response.json() : null)
      .then(result => {
        if (Array.isArray(result?.banners)) scheduledBanners = result.banners.filter(banner => banner?.fields);
        applyScheduledBanners();
      })
      .catch(() => { applyScheduledBanners(); })
      .finally(() => { refreshing = false; });
  }
  let seeded = false;
  if (!previewMode) {
    try {
      const initial = JSON.parse(document.getElementById('public-hero-banners')?.textContent || 'null');
      if (Array.isArray(initial)) {
        scheduledBanners = initial.filter(item => item?.fields);
        seeded = true;
        applyScheduledBanners();
      }
    } catch { /* Fetch once if the SSR seed is unavailable. */ }
  }
  if (!seeded) refreshScheduledBanners();
})();
