(() => {
  if (location.origin !== 'https://mandarinita.art') return;
  const API = '/api/editor/instagram-schedule';
  const $ = id => document.getElementById(id);
  const dialog = $('ig-schedule-dialog');
  if (!dialog) return;
  const form = $('ig-schedule-form'), date = $('ig-scheduled-at'), status = $('ig-schedule-status'), list = $('ig-schedule-jobs');
  const format = new Intl.DateTimeFormat('es-DO', {dateStyle:'medium',timeStyle:'short',timeZone:'America/Santo_Domingo'});
  let compose, busy = false, requestVersion = 0;
  async function call(init = {}, search = '') {
    const result = await fetch(API + search, {credentials:'same-origin',cache:'no-store',...init});
    const data = await result.json().catch(() => ({}));
    if (!result.ok) throw new Error(data.error || 'No pude contactar el programador. Inténtalo de nuevo.');
    return data;
  }
  function state(enabled) {
    $('ig-schedule-submit').disabled = busy || !enabled;
    date.disabled = busy;
    $('ig-schedule-close').disabled = busy;
    $('ig-schedule-refresh').disabled = busy;
  }
  function render(jobs) {
    list.replaceChildren();
    if (!jobs.length) {
      const empty = document.createElement('p'); empty.textContent = 'Todavía no hay publicaciones en la cola.'; list.append(empty); return;
    }
    const labels = {scheduled:'Programado',processing:'Enviando',published:'Publicado',failed:'No se publicó',cancelled:'Cancelado',uncertain:'Revisa en Instagram'};
    for (const job of jobs) {
      const row = document.createElement('article'); row.className = 'instagram-queue-row';
      const copy = document.createElement('div');
      const planned = Number.isFinite(Date.parse(job.scheduledAt)) ? format.format(new Date(job.scheduledAt)) : 'Sin fecha';
      const title = document.createElement('strong'); title.textContent = job.title || 'Carrusel';
      const meta = document.createElement('p'); meta.textContent = [planned,labels[job.status] || 'Sin estado',job.message].filter(Boolean).join(' · ');
      copy.append(title,meta); row.append(copy);
      if (job.status === 'scheduled') {
        const cancel = document.createElement('button'); cancel.className = 'button'; cancel.type = 'button'; cancel.textContent = 'Cancelar envío';
        cancel.onclick = async () => {
          if (busy || !window.confirm(`¿Cancelar la publicación de Instagram del ${planned}?`)) return;
          cancel.disabled = true;
          try {
            await call({method:'DELETE'}, '?id=' + encodeURIComponent(job.id));
            await refresh('Envío cancelado.');
          } catch (error) { status.textContent = error.message; cancel.disabled = false; }
        }; row.append(cancel);
      } else if (job.status === 'published' && /^https:\/\/www\.instagram\.com\/p\/[A-Za-z0-9_-]+\/?$/.test(job.permalink || '')) {
        const link = document.createElement('a'); link.href = job.permalink; link.target = '_blank'; link.rel = 'noopener noreferrer'; link.textContent = 'Ver post'; row.append(link);
      }
      list.append(row);
    }
  }
  async function refresh(notice = '') {
    const version = ++requestVersion;
    state(false);
    status.textContent = notice || 'Cargando publicaciones…';
    try {
      const data = await call();
      if (version !== requestVersion || !dialog.open) return;
      render(Array.isArray(data.jobs) ? data.jobs : []);
      status.textContent = notice || (data.enabled ? '' : 'La programación en la nube no está disponible ahora. No se hará ningún envío nuevo.');
      state(data.enabled === true);
    } catch (error) {
      if (version !== requestVersion || !dialog.open) return;
      status.textContent = error.message;
    }
  }
  async function keyFor(value, draft) {
    const head = new TextEncoder().encode(JSON.stringify([draft.nonce,draft.projectId,value,draft.text,draft.files.map(x => x.data.byteLength)]));
    const bytes = await new Blob([head,...draft.files.map(x => x.data)]).arrayBuffer();
    const hash = new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)).slice(0,16);
    hash[6] = 0x40 | hash[6] & 0x0f; hash[8] = 0x80 | hash[8] & 0x3f;
    const hex = Array.from(hash,b => b.toString(16).padStart(2,'0')).join('');
    return [hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20)].join('-');
  }
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (!compose || busy || !form.reportValidity()) return;
    const raw = date.value;
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(raw)) { status.textContent = 'Elige la fecha y hora de Santo Domingo.'; return; }
    const chosen = new Date(raw + ':00-04:00'), remaining = chosen.getTime() - Date.now();
    if (!Number.isFinite(remaining) || remaining < 120000 || remaining > 180*86400000) {
      status.textContent = 'Elige una fecha entre 2 minutos y 180 días desde ahora.'; return;
    }
    const readable = format.format(chosen);
    if (!window.confirm(`¿Programar estas ${compose.files.length} viñetas y el texto revisado en @mandarinita.art para el ${readable} (Santo Domingo)? Se enviarán sin abrir el Taller. Esto no cambia la web.`)) return;
    busy = true; state(false);
    status.textContent = 'Guardando el carrusel en la cola…';
    try {
      const when = chosen.toISOString();
      const body = new FormData();
      for (const {name,data} of compose.files) body.append('slide',new Blob([data],{type:'image/jpeg'}),name);
      body.set('caption',compose.text);
      body.set('scheduledAt',when);
      body.set('confirm','schedule-to-mandarinita-art');
      body.set('idempotencyKey',await keyFor(when,compose));
      const result = await call({method:'POST',body});
      if (!result.ok || result.job?.status !== 'scheduled') throw new Error('No pude confirmar si se guardó. Revisa la cola antes de volver a intentarlo.');
      compose.onScheduled?.(readable);
      compose = undefined; form.hidden = true;
      busy = false; await refresh(`Programado para el ${readable}. Aún no se publicó.`);
    } catch (error) { busy = false; state(true); status.textContent = error.message + ' Si no hay confirmación, revisa la cola.'; }
  });
  function open(draft) {
    if (busy || dialog.open) return;
    compose = draft ? {...draft,nonce:crypto.randomUUID()} : undefined;
    date.value = '';
    form.hidden = !draft;
    list.replaceChildren();
    dialog.showModal();
    refresh();
  }
  dialog.addEventListener('cancel',event => { if (busy) event.preventDefault(); });
  dialog.addEventListener('close',() => { compose = undefined; requestVersion++; });
  $('ig-schedule-close').onclick = () => { if (!busy) dialog.close(); };
  $('ig-schedule-refresh').onclick = () => refresh();
  $('open-ig-schedule-home').hidden = false;
  $('open-ig-schedule-home').onclick = () => open();
  window.MandarinitaInstagramSchedule = {open, available: async () => { try { return (await call()).enabled === true; } catch { return false; } }};
})();
