(() => {
  'use strict';

  const ORIGIN = 'https://mandarinita-taller-qa.pages.dev';
  const PRODUCTION = 'https://mandarinita.art';
  const PROFILE = 'https://www.instagram.com/mandarinita.art/';
  const MAX_CHARS = 2200;
  const DEFAULT_TAGS = '#Mandarinita #CómicDominicano #Cómic';
  const label = (title, number, kind) => {
    const name = String(title || '').trim();
    const prefix = kind==='publication'?'Gajitos':Number.isSafeInteger(Number(number)) && Number(number) > 0 ? 'Episodio ' + Number(number) : 'Nuevo episodio';
    return name && name !== 'Episodio nuevo' ? prefix + ': «' + name + '»' : prefix + ' de Mandarinita';
  };
  const models = {
    new: (title, number, kind, count) => '🍊 ' + label(title, number, kind) + (kind==='publication'||count===1?'.':'.\n\nDesliza para leerlo.'),
    tease: (title, number, kind, count) => label(title, number, kind) + (kind==='publication'||count===1?'. 🍊':'.\n\nNo te daño el remate. Desliza hasta la última viñeta. 🍊'),
    question: (title, number, kind) => label(title, number, kind) + (kind==='publication'?'.\n\n¿Qué te parece?':'.\n\nY tú, ¿qué habrías hecho? 👀'),
    blank: () => ''
  };

  const $ = id => document.getElementById(id);
  const dialog = $('instagram-publisher');
  if (!dialog) return;
  const caption = $('ig-caption'), tags = $('ig-tags'), template = $('ig-template');
  const close = $('ig-publisher-close'), prev = $('ig-prev'), next = $('ig-next');
  const test = $('ig-test'), publish = $('ig-publish'), status = $('ig-result'), link = $('ig-post-link');
  let job = null, page = 0, busy = false, enabled = false, published = false, checked = false, canSchedule = false;

  function storageKey() { return 'mandarinita-instagram-caption:' + job.projectId + (job.publicationKind==='publication'?':publication':''); }
  function save() {
    if (!job?.projectId) return;
    try { localStorage.setItem(storageKey(), JSON.stringify({ template: template.value, caption: caption.value, tags: tags.value })); } catch {}
  }
  function stored() {
    if (!job?.projectId) return null;
    try { return JSON.parse(localStorage.getItem(storageKey()) || 'null'); } catch { return null; }
  }
  function draft() {
    const tokens = tags.value.trim().split(/[\s,]+/u).filter(Boolean);
    const valid = tokens.every(tag => /^#?[\p{L}\p{M}\p{N}_]+$/u.test(tag));
    const normalized = [...new Map(tokens.map(tag => ['#' + tag.replace(/^#/, '').toLocaleLowerCase('es'), '#' + tag.replace(/^#/, '')])).values()];
    const text = [caption.value.trim(), normalized.join(' ')].filter(Boolean).join('\n\n');
    if (!valid || normalized.length > 5) return { text, error: 'Usa hasta 5 hashtags sin espacios dentro de cada etiqueta.' };
    if (text.length > MAX_CHARS) return { text, error: 'Reduce el texto y los hashtags a 2,200 caracteres en total.' };
    return { text, error: '' };
  }
  function refresh() {
    const d = draft();
    $('ig-char-count').textContent = d.text.length.toLocaleString('es') + ' / 2,200';
    $('ig-preview-text').textContent = d.text || 'Sin texto ni hashtags.';
    $('ig-action-note').textContent = d.error || (job?.previewOnly
      ? 'Modo de prueba: el contenido no se publica ni en la web ni en Instagram.'
      : job?.fromWeb ? webState() + (job.webScheduled
        ? canSchedule ? ' Elige una fecha propia para Instagram o publica de inmediato.' : ' Si confirmas la publicación en Instagram, sale ahora, no en la fecha de la web.'
        : ' La prueba solo comprueba Instagram.')
      : checked && !enabled ? 'Puedes hacer la prueba. La publicación real no está habilitada.'
      : 'La prueba solo comprueba Instagram. No cambia la web.');
    test.disabled = busy || Boolean(d.error);
    $('ig-open-schedule').hidden = job?.files.length === 1 || !canSchedule || job?.previewOnly === true;
    $('ig-open-schedule').disabled = busy || published || Boolean(d.error);
    publish.hidden = job?.previewOnly === true;
    publish.disabled = busy || !enabled || published || Boolean(d.error);
    close.disabled = busy;
    template.disabled = busy;
    caption.disabled = busy;
    tags.disabled = busy;
    return d;
  }
  function displaySlide() {
    const image = $('ig-preview-slide');
    image.src = job.images[page];
    image.alt = job.images.length === 1 ? 'Imagen de la publicación' : 'Viñeta ' + (page + 1) + ' del carrusel';
    $('ig-preview-nav').hidden = job.images.length === 1;
    $('ig-slide-number').textContent = (page + 1) + ' de ' + job.images.length;
    prev.disabled = page === 0;
    next.disabled = page === job.images.length - 1;
  }
  function fillModel(value) {
    caption.value = models[value](job.title, job.episodeNumber,job.publicationKind,job.files.length);
    tags.value = value === 'blank' ? '' : DEFAULT_TAGS;
  }
  function webState() { return job.webScheduled ? 'La publicación web ya quedó programada.' : 'El contenido ya se publicó en la web.'; }
  function showStatus(message) { status.hidden = false; status.textContent = message; }

  async function send(real) {
    if (!job || busy || (real && (job.previewOnly || !enabled || published))) return;
    const d = refresh();
    if (d.error) return;
    const description = job.files.length === 1 ? 'esta imagen' : 'estas ' + job.files.length + ' viñetas';
    const question = real
      ? '¿Publicar ahora ' + description + ' con el texto de la vista previa en @mandarinita.art? No se publicará en la web.'
      : 'Meta recibirá ' + description + ' y el texto para la prueba. No se publicará nada. ¿Enviar?';
    if (!window.confirm(question)) return;
    busy = true;
    refresh();
    link.hidden = true;
    showStatus(real ? 'Preparando y publicando en Instagram…' : 'Probando con Meta…');
    try {
      const body = new FormData();
      for (const { name, data } of job.files) body.append('slide', new Blob([data], { type: 'image/jpeg' }), name);
      body.set('caption', d.text);
      if (real) body.set('confirm', 'publish-to-mandarinita-art');
      const res = await fetch('/instagram-qa?episode=1' + (real ? '&publish=1' : ''), {
        method: 'POST', credentials: 'same-origin', mode: 'same-origin',
        redirect: 'error', referrerPolicy: 'same-origin', body
      });
      const out = await res.json();
      const result = (out.message || 'No recibimos el resultado de Instagram.').replace(/No se publicó nada\./g, 'No se publicó en Instagram.');
      showStatus(!real && job.fromWeb && !job.previewOnly ? result + ' ' + webState() : result);
      if (out.published || out.uncertain) {
        published = true;
        link.href = typeof out.permalink === 'string' && /^https:\/\/www\.instagram\.com\/p\/[A-Za-z0-9_-]+\/?$/.test(out.permalink) ? out.permalink : PROFILE;
        link.hidden = false;
      }
    } catch {
      showStatus(real ? 'No se pudo confirmar el resultado. Revisa tu perfil antes de volver a publicar.' : 'No se recibió el resultado. El botón de prueba no publica.');
      if (real) { published = true; link.href = PROFILE; link.hidden = false; }
    } finally {
      busy = false;
      refresh();
    }
  }

  template.addEventListener('change', () => {
    if (!job || !Object.hasOwn(models, template.value)) return;
    const previous = template.dataset.applied;
    if (Object.hasOwn(models, previous) && (caption.value !== models[previous](job.title, job.episodeNumber,job.publicationKind,job.files.length) || tags.value !== (previous === 'blank' ? '' : DEFAULT_TAGS))
      && !window.confirm('¿Reemplazar el texto y los hashtags editados por esta plantilla?')) { template.value = previous; return; }
    template.dataset.applied = template.value;
    fillModel(template.value); save(); refresh();
  });
  for (const field of [caption, tags]) field.addEventListener('input', () => { save(); refresh(); });
  prev.addEventListener('click', () => { if (page > 0) { page--; displaySlide(); } });
  next.addEventListener('click', () => { if (page < job.images.length - 1) { page++; displaySlide(); } });
  close.addEventListener('click', () => { if (!busy) dialog.close(); });
  dialog.addEventListener('cancel', event => { if (busy) event.preventDefault(); });
  $('ig-open-schedule').onclick = () => {
    if (!canSchedule || !job || job.previewOnly || busy || published) return;
    const current = refresh();
    if (current.error) return;
    window.MandarinitaInstagramSchedule.open({
      projectId:job.projectId,files:job.files.slice(),text:current.text,
      onScheduled:when => { published = true; showStatus('Programado para el ' + when + '. Aún no se publicó.'); refresh(); }
    });
  };
  test.addEventListener('click', () => send(false));
  publish.addEventListener('click', () => send(true));

  window.MandarinitaInstagramPublisher = {
    productionEnabled: false,
    async open(options) {
      if (![ORIGIN, PRODUCTION].includes(location.origin) || busy || dialog.open || options.files.length < 1
          || options.files.length > 8 || options.images.length !== options.files.length) return;
      job = options; if (job.files.length === 1 && location.origin === ORIGIN) job.previewOnly = true; page = 0; enabled = false; published = false; checked = false; canSchedule = false;
      const saved = stored();
      template.value = saved && Object.hasOwn(models, saved.template) ? saved.template : 'new';
      template.dataset.applied = template.value;
      fillModel(template.value);
      if (saved && typeof saved.caption === 'string' && typeof saved.tags === 'string') { caption.value = saved.caption; tags.value = saved.tags; }
      $('ig-publisher-subtitle').textContent = (job.fromWeb ? 'Paso 2 de 2 · ' : '') + (job.files.length === 1 ? 'Imagen individual' : job.files.length + ' viñetas') + ' · @mandarinita.art';
      $('ig-form-kind').textContent=job.files.length === 1 ? 'MANDARINITA · IMAGEN' : 'MANDARINITA · CARRUSEL';
      test.textContent=job.files.length === 1 ? 'Probar imagen con Meta' : 'Probar carrusel con Meta';
      link.hidden = true; status.hidden = true;
      displaySlide(); refresh(); dialog.showModal();
      if (!options.previewOnly && options.files.length > 1 && window.MandarinitaInstagramSchedule) {
        window.MandarinitaInstagramSchedule.available().then(available => {
          if (job !== options || !dialog.open) return;
          canSchedule = available; refresh();
        });
      }
      try {
        const res = await fetch('/instagram-qa?capabilities=1', { credentials: 'same-origin', mode: 'same-origin', cache: 'no-store' });
        const available = res.ok && (await res.json()).publishEnabled === true;
        if (job === options && dialog.open) enabled = available && !job.previewOnly;
      } catch {}
      if (job === options && dialog.open) { checked = true; refresh(); }
    }
  };
  if (location.origin === PRODUCTION) fetch('/instagram-qa?capabilities=1', { credentials: 'same-origin', cache: 'no-store' })
    .then(async response => { if (response.ok) window.MandarinitaInstagramPublisher.productionEnabled = (await response.json()).publishEnabled === true; })
    .catch(() => {});
})();
