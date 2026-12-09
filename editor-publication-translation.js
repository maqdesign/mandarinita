export function bindPublicationTranslation(doc = document, request = fetch) {
  const dialog = doc.getElementById('publish-episode-dialog');
  const button = doc.getElementById('publish-translate-title');
  const status = doc.getElementById('publish-translation-status');
  const spanish = doc.getElementById('publish-episode-title-es');
  const english = doc.getElementById('publish-episode-title-en');
  if (!dialog || !button || !status || !spanish || !english || button.dataset.translationBound) return;
  button.dataset.translationBound = 'true';

  const controls = doc.getElementById('publish-translation-controls');
  if (controls) request('/api/editor/translate-episode-title', { credentials:'same-origin', cache:'no-store' })
    .then(response => response.ok ? response.json() : null)
    .then(result => {
      if (!Array.isArray(result?.providers) || !result.providers.length) return;
      const note = doc.getElementById('publish-translation-note');
      if (note) note.textContent = 'Solo se envía el título en español a ' + result.providers.join(' o ') + '.';
      controls.hidden = false;
    })
    .catch(() => {});

  let pending;
  const reset = () => {
    pending?.abort();
    pending = undefined;
    status.replaceChildren();
    button.disabled = false;
  };
  spanish.addEventListener('input', reset);
  dialog.addEventListener('close', reset);
  button.addEventListener('click', async () => {
    reset();
    const text = spanish.value.trim();
    if (!text) { status.textContent = 'Escribe primero el título en español.'; spanish.focus(); return; }
    const controller = pending = new AbortController();
    button.disabled = true;
    status.textContent = 'Buscando una traducción…';
    try {
      const response = await request('/api/editor/translate-episode-title', {
        method: 'POST', credentials: 'same-origin', signal: controller.signal,
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text })
      });
      const result = await response.json();
      if (pending !== controller || !dialog.open || spanish.value.trim() !== text) return;
      if (!response.ok || typeof result.translation !== 'string') throw new Error(result.error || 'No pude sugerir una traducción.');
      const suggestion = doc.createElement('span');
      suggestion.lang = 'en';
      suggestion.textContent = result.translation;
      const source = doc.createElement('small');
      source.textContent = result.provider === 'azure' ? 'Microsoft' : 'Google';
      const apply = doc.createElement('button');
      apply.type = 'button';
      apply.textContent = english.value.trim() ? 'Reemplazar título en inglés' : 'Usar sugerencia';
      apply.addEventListener('click', () => {
        if (spanish.value.trim() !== text || !dialog.open) return reset();
        english.value = result.translation;
        english.dispatchEvent(new Event('input', { bubbles: true }));
        status.textContent = 'Sugerencia aplicada. Puedes editarla.';
        english.focus();
      });
      status.replaceChildren(suggestion, source, apply);
    } catch (error) {
      if (pending === controller) status.textContent = error.message === 'Failed to fetch'
        ? 'Sin conexión. Puedes escribir el título en inglés.'
        : error.message || 'No pude sugerir una traducción.';
    } finally {
      if (pending === controller) { pending = undefined; button.disabled = false; }
    }
  });
}

if (typeof document !== 'undefined') bindPublicationTranslation();
