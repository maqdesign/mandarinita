(() => {
  const view = document.querySelector('#resumen');
  if (!view) return;
  const format = new Intl.NumberFormat('es-DO');
  const dateFormat = new Intl.DateTimeFormat('es-DO', { dateStyle: 'medium', timeZone: 'UTC' });
  const sdDay = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Santo_Domingo' });
  const refresh = view.querySelector('#reload-admin-summary');
  const status = view.querySelector('#admin-summary-status');
  const find = (section, slot) => view.querySelector(`[data-summary="${section}"] [data-slot="${slot}"]`);
  const fill = (section, main, detail) => {
    find(section, 'main').textContent = main;
    find(section, 'detail').textContent = detail;
  };
  const unavailable = (section, label) => fill(section, 'No disponible', label);
  const get = async (url) => {
    const response = await fetch(url, { credentials: 'same-origin', cache: 'no-store' });
    if (!response.ok) throw new Error('No disponible');
    return response.json();
  };
  const count = n => Number.isInteger(n) && n >= 0;
  const fraction = (n, singular, plural) => `${format.format(n)} ${n === 1 ? singular : plural}`;
  const clean = value => typeof value === 'string' ? value.trim().slice(0, 120) : '';
  // Display editorial text without decorative emoji or a duplicate episode label.
  function overviewTitle(value, number) {
    const text = clean(value).replace(/[\p{Extended_Pictographic}\uFE0E\uFE0F\u200D]/gu, '').trim();
    return text.replace(new RegExp(`^(?:ep(?:isodio)?\\.?\\s*|#)0*${number}\\s*[-–—:.·]\\s*`, 'i'), '');
  }
  const validDay = d => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d));
  function recentEpisodes(catalog, published, today) {
    if (!Array.isArray(catalog?.episodes) || !Array.isArray(published?.episodes) || !Array.isArray(published.overrides)) throw new Error('Catálogo incompleto');
    const updates = new Map(published.overrides.filter(row => row?.id).map(row => [row.id, row]));
    const legacy = new Set(catalog.episodes.map(entry => entry?.id));
    const entries = catalog.episodes.filter(Boolean).map(entry => {
      const update = updates.get(entry.id);
      return update ? { ...entry, ...update, title: update.title || entry.title } : entry;
    }).concat(published.episodes.filter(entry => entry?.id && !legacy.has(entry.id)));
    const visible = entries.filter(e => (e.status === 'published' || (e.status === 'scheduled' && validDay(e.publishedAt) && e.publishedAt <= today))
      && (!validDay(e.unpublishAt) || e.unpublishAt > today)
      && e.complete === true && ['comic','reel'].includes(e.type) && Array.isArray(e.panels) && e.panels.length
      && Number.isInteger(e.episodeNumber) && e.episodeNumber > 0);
    const unique = new Map();
    visible.sort((a,b) => String(b.publishedAt || '').localeCompare(String(a.publishedAt || '')) || b.episodeNumber-a.episodeNumber);
    for (const entry of visible) if (!unique.has(entry.episodeNumber)) unique.set(entry.episodeNumber, entry);
    return [...unique.values()];
  }
  let loading = false;
  let loadedAt = 0;
  status.textContent = '';
  async function load(force = false) {
    if (loading || (!force && Date.now() - loadedAt < 45_000)) return;
    loading = true;
    refresh.disabled = true;
    view.setAttribute('aria-busy', 'true');
    status.textContent = 'Consultando el resumen…';
    const results = await Promise.allSettled([
      get('/api/admin/summary').then(data => {
        const banners = data.banners, inbox = data.inbox;
        if (count(banners?.active) && count(banners?.scheduled)) {
          fill('site', fraction(banners.active, 'banner visible', 'banners visibles'),
            banners.scheduled ? fraction(banners.scheduled,'programado','programados') : 'Ningún banner programado');
        } else unavailable('site', 'No se pudieron leer los banners.');
        if (count(inbox?.new)) {
          fill('inbox', inbox.new ? fraction(inbox.new,'consulta nueva','consultas nuevas') : 'Al día',
            inbox.new ? 'Pendientes de revisar' : 'No hay consultas nuevas');
        } else unavailable('inbox', 'No se pudo consultar el buzón.');
      }).catch(() => {
        unavailable('site', 'No se pudieron leer los banners.');
        unavailable('inbox', 'No se pudo consultar el buzón.');
        throw new Error('Resumen privado no disponible');
      }),
      get('/api/admin/analytics').then(data => {
        if (!count(data.visits) || !Array.isArray(data.days)) throw new Error('Datos inválidos');
        fill('analytics', fraction(data.visits,'vista de página','vistas de página'), 'Últimos 7 días · Santo Domingo');
        const graph = view.querySelector('#admin-overview-sparkline');
        const days = data.days.filter(day => validDay(day?.date) && count(day?.visits)).slice(-7);
        const peak = Math.max(1, ...days.map(day => day.visits));
        graph.hidden = !days.length;
        graph.replaceChildren(...days.map(day => {
          const bar = document.createElement('span');
          bar.style.setProperty('--bar-height', `${Math.max(6, Math.round(day.visits/peak*100))}%`);
          return bar;
        }));
        if (days.length) graph.setAttribute('aria-label', days.map(day => `${dateFormat.format(new Date(day.date))}: ${fraction(day.visits,'vista','vistas')}`).join('; '));
        else graph.removeAttribute('aria-label');
      }).catch(() => {
        unavailable('analytics', 'No se pudieron leer las visitas.');
        view.querySelector('#admin-overview-sparkline').hidden = true;
        throw new Error('Visitas no disponibles');
      }),
      Promise.all([get('/episodes.json'), get('/api/published-episodes')]).then(([catalog, published]) => {
        const episodes = recentEpisodes(catalog,published,sdDay.format(new Date()));
        const latest = episodes[0];
        const title = overviewTitle(typeof latest?.title === 'string' ? latest.title : latest?.title?.es, latest?.episodeNumber);
        if (latest) {
          fill('episodes', `Último: #${latest.episodeNumber}${title ? ' · '+title : ''}`,
            fraction(episodes.length,'episodio visible en la web','episodios visibles en la web'));
        } else fill('episodes','No hay episodios visibles','Abre el Taller para empezar un borrador.');
      }).catch(() => {
        unavailable('episodes','No se pudo consultar el catálogo público.');
        throw new Error('Catálogo no disponible');
      })
    ]);
    status.textContent = results.some(r => r.status === 'rejected') || [...view.querySelectorAll('[data-slot="main"]')].some(e => e.textContent === 'No disponible')
      ? 'Algunos datos no cargaron. Puedes volver a intentar.' : 'Resumen actualizado.';
    loading = false;
    loadedAt = Date.now();
    refresh.disabled = false;
    view.removeAttribute('aria-busy');
  }
  refresh.addEventListener('click', () => load(true));
  // Admin selects views only after its existing private session check.
  window.addEventListener('mandarinita:admin-summary-opened', () => load());
  window.addEventListener('pageshow', event => { if (event.persisted && !view.hidden && view.classList.contains('is-active')) load(); });
})();
