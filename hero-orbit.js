(() => {
  const orbit = document.querySelector('.hero-episode-orbit');
  const backLayer = orbit?.querySelector('.episode-orbit-back');
  const frontLayer = orbit?.querySelector('.episode-orbit-front');
  const discovery=document.querySelector('#hero-discover');
  const discoveryList=document.querySelector('#hero-discover-list');
  if (!orbit || !backLayer || !frontLayer || !discovery || !discoveryList || !window.mandarinitaEpisodesCatalogPromise) return;
  let effectEnabled = orbit.dataset.effect !== 'still';
  orbit.hidden = !effectEnabled;
    discovery.hidden = !effectEnabled;

  const language = () => document.documentElement.lang === 'en' ? 'en' : 'es';
  const thumbnail = src => src.replace(/([^/]+)\.(?:png|jpe?g|webp)$/i, 'thumb-320-$1.webp');
  const mix = values => {
    const result = [...values];
    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  };

  const render = episodes => {
    effectEnabled = orbit.dataset.effect !== 'still';
    orbit.hidden = !effectEnabled;
    discovery.hidden = !effectEnabled;
    backLayer.replaceChildren();
    frontLayer.replaceChildren();
    discoveryList.replaceChildren();
    const cards = [];
    mix(episodes).slice(0, 12).forEach((episode, index) => {
      const panel = [...episode.panels].sort((a, b) => a.order - b.order)[0];
      if (!panel) return;
      const anchor = document.createElement('div');
      anchor.className = 'episode-orbit-card';
      anchor.dataset.orbitIndex = index;
      const image = document.createElement('img');
      image.src = thumbnail(panel.sourceSrc || panel.src);
      image.alt = '';
      // The orbit is decorative; let the hero artwork load first and fetch
      // thumbnails only when they approach the viewport.
      image.loading = 'lazy';
      image.fetchPriority = 'low';
      image.decoding = 'async';
      image.width = 320;
      image.height = 320;
      image.addEventListener('error', () => {
        if (image.src !== new URL(panel.src, location.href).href) image.src = panel.sourceSrc || panel.src;
      }, { once: true });
      const label = document.createElement('span');
      label.textContent = `EP. ${episode.episodeNumber}`;
      anchor.append(image, label);
      backLayer.append(anchor);
      const item=document.createElement('li'),link=document.createElement('a');
      const number=document.createElement('span');number.className='hero-discover-number';number.textContent=`EP. ${episode.episodeNumber}`;
      const title=document.createElement('span');title.className='hero-discover-title';
      link.append(number,title);item.append(link);discoveryList.append(item);
      cards.push({ anchor, episode, index, link, title });
    });

    const updateLanguage = () => {
      const lang = language();
      cards.forEach(({ link, title, episode }) => {
        const label=episode.title?.[lang] || episode.title?.es || '';
        title.textContent=label || (lang==='en'?'Read comic':'Leer historieta');
        link.href = `episodios.html?episode=${encodeURIComponent(episode.id)}&lang=${lang}`;
        link.setAttribute('aria-label', lang === 'en'
          ? `Episode ${episode.episodeNumber}: ${title.textContent}`
          : `Episodio ${episode.episodeNumber}: ${title.textContent}`);
      });
    };
    updateLanguage();

    const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
    let visible = true;
    let paused = false;
    let angle = 0;
    let previousTime = 0;
    let frame = 0;
    let hovering = false;
    let focused = false;
    const tilt = -12 * Math.PI / 180;
    let layoutDirty = true;
    const positionCards = () => {
      layoutDirty = false;
      const bounds = orbit.getBoundingClientRect();
      const radiusX = bounds.width * 0.46;
      const radiusY = bounds.height * 0.34;
      const canvasBounds = orbit.closest('.hero')?.getBoundingClientRect() || bounds;
      const circumference = Math.PI * (3 * (radiusX + radiusY)
        - Math.sqrt((3 * radiusX + radiusY) * (radiusX + 3 * radiusY)));
      const cardStyle = getComputedStyle(cards[0]?.anchor || orbit);
      const cardWidth = parseFloat(cardStyle.width) || 58;
      const cardHeight = parseFloat(cardStyle.height) || 52;
      const visibleCount = Math.max(6, Math.min(12, Math.floor(circumference / (cardWidth * 1.35))));
      cards.forEach(({ anchor, index }) => {
        const isVisible = index < visibleCount;
        anchor.hidden = !isVisible;
        if (!isVisible) return;
        const phase = -Math.PI / 2 + Math.PI * 2 * index / visibleCount;
        const theta = phase + angle;
        const orbitX = Math.cos(theta) * radiusX;
        const orbitY = Math.sin(theta) * radiusY;
        const x = orbitX * Math.cos(tilt) - orbitY * Math.sin(tilt);
        const y = orbitX * Math.sin(tilt) + orbitY * Math.cos(tilt);
        // The visible upper half is always the far side; the lower half always
        // comes toward the reader and sits above the character artwork.
        const depthProgress = Math.min(1, Math.abs(y) / Math.max(radiusY, 1));
        const isBackHalf = y < 0;
        const back = isBackHalf ? depthProgress : 0;
        const scale = isBackHalf ? 1 - depthProgress * 0.42 : 1 + depthProgress * 0.42;
        const orbitSpread = isBackHalf ? 1 - depthProgress * 0.28 : 1 + depthProgress * 0.28;
        const halfWidth = cardWidth * scale / 2;
        const halfHeight = cardHeight * scale / 2;
        const centerX = bounds.left + bounds.width / 2;
        const centerY = bounds.top + bounds.height / 2;
        const minX = canvasBounds.left + halfWidth + 6 - centerX;
        const maxX = canvasBounds.right - halfWidth - 6 - centerX;
        const minY = canvasBounds.top + halfHeight + 6 - centerY;
        const maxY = canvasBounds.bottom - halfHeight - 6 - centerY;
        const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
        const positionX = clamp(x * orbitSpread, minX, maxX);
        const positionY = clamp(y * orbitSpread, minY, maxY);
        const targetLayer = isBackHalf ? backLayer : frontLayer;
        if (anchor.parentElement !== targetLayer) targetLayer.append(anchor);
        // Inside each half, let the lowest card paint last. This keeps card
        // overlaps consistent with the orbit's near/far depth at every frame.
        anchor.style.zIndex = String(Math.max(0, Math.round((y + radiusY) * 100)));
        anchor.style.left = '50%';
        anchor.style.top = '50%';
        anchor.style.transform = `translate(-50%,-50%) translate(${positionX}px,${positionY}px) scale(${scale})`;
        // Apply blur only to cards on the far half; front cards avoid an
        // animated filter so the browser can composite them cheaply.
        const blur = isBackHalf ? `${(back * 1.25).toFixed(2)}px` : 'none';
        if (anchor.style.filter !== blur) anchor.style.filter = blur;
        anchor.style.opacity = String((1 - back * 0.16).toFixed(2));
      });
    };
    const tick = time => {
      frame = 0;
      if (!effectEnabled || !visible || paused || reduceMotion.matches || document.visibilityState !== 'visible') {
        previousTime = 0;
        return;
      }
      if (previousTime) angle = (angle + (time - previousTime) * Math.PI * 2 / 76000) % (Math.PI * 2);
      previousTime = time;
      positionCards();
      // Sleep between updates when reduced motion is requested or the page is
      // hidden. The orbit otherwise uses one requestAnimationFrame loop.
      frame = requestAnimationFrame(tick);
    };
    const start = () => { if (!frame && effectEnabled && visible && !paused && !reduceMotion.matches) frame = requestAnimationFrame(tick); };
    const stop = () => { if (frame) cancelAnimationFrame(frame); frame = 0; previousTime = 0; };
    const updatePaused = () => { paused = hovering || focused; if (paused) stop(); else start(); };
    window.addEventListener('mandarinita:hero-effect', event => {
      effectEnabled = event.detail === 'orbit';
      orbit.hidden = !effectEnabled;
    discovery.hidden = !effectEnabled;
      if (effectEnabled) { layoutDirty = true; positionCards(); start(); }
      else stop();
    });
    const art=orbit.closest('.hero-art');
    art?.addEventListener('pointerenter',()=>{hovering=true;updatePaused();});
    art?.addEventListener('pointerleave',()=>{hovering=false;updatePaused();});
    discovery.addEventListener('toggle',()=>{focused=discovery.open;updatePaused();});
    reduceMotion.addEventListener?.('change', () => { if (reduceMotion.matches) stop(); else start(); });
    document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' ? start() : stop());
    if ('IntersectionObserver' in window) {
      const observer = new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        if (visible) start(); else stop();
      }, { threshold: 0.05 });
      observer.observe(orbit);
    }
    if ('ResizeObserver' in window) new ResizeObserver(() => { layoutDirty = true; positionCards(); }).observe(orbit);
    positionCards();
    start();
    return updateLanguage;
  };

  window.mandarinitaEpisodesCatalogPromise.then(catalog => {
    const episodes = catalog.episodes.filter(entry => entry.status === 'published'
      && entry.type === 'comic' && entry.complete === true
      && Number.isInteger(entry.episodeNumber) && entry.panels?.length);
    if (!episodes.length) return;
    const updateLanguage = render(episodes);
    document.querySelector('.language-toggle')?.addEventListener('click', updateLanguage);
  }).catch(() => {orbit.remove();discovery.hidden=true;});
})();
