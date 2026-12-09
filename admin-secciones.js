(() => {
  const route = '/api/admin/site-content/sections';
  const $ = id => document.getElementById(id);
  const layout = $('sections-layout'), choices = $('section-choices'), form = $('section-form');
  const publish = $('section-publish'), status = $('section-save-status'), loadStatus = $('sections-load-status');
  const retry = $('sections-retry');
  let sections = [];
  let current;
  let saving = false;
  const drafts = new Map();
  const allowedSiteLinks = new Set(['/#historia', '/#descargas', '/personajes', '/servicios', '/servicios#inquiry-title']);

  async function request(options) {
    const result = await fetch(route, { credentials: 'same-origin', cache: 'no-store', ...options });
    const data = await result.json().catch(() => ({}));
    if (!result.ok) throw new Error(data.error || 'No se pudo conectar con el sitio.');
    return data;
  }
  const original = section => Object.fromEntries(section.fields.map(field => [field.key, { es: field.es, en: field.en }]));
  const draft = section => drafts.get(section.id) || original(section);
  const changed = section => section.fields.some(field => ['es','en'].some(lang =>
    draft(section)[field.key][lang].trim() !== field[lang]));
  function saveStatus(message, isError = false) {
    status.textContent = message;
    status.dataset.error = String(isError);
  }
  function updateButtons() {
    publish.disabled = saving || !current || !changed(current);
    [...choices.children].forEach((button, i) => {
      button.disabled = saving;
      button.querySelector('small').hidden = !changed(sections[i]);
    });
  }
  function showSection(section, focus = false) {
    current = section;
    $('section-title').textContent = section.title;
    $('section-description').textContent = section.description;
    const open = $('section-open');
    open.hidden = !allowedSiteLinks.has(section.href);
    if (!open.hidden) open.href = section.href;
    [...choices.children].forEach((button, i) => button.setAttribute('aria-current', String(sections[i].id === section.id)));
    const fragment = document.createDocumentFragment();
    for (const field of section.fields) {
      const group = document.createElement('fieldset');
      group.className = 'section-field';
      const legend = document.createElement('legend');
      legend.className = 'section-field-name';
      legend.textContent = field.label;
      group.append(legend);
      const languages = document.createElement('div');
      languages.className = 'section-languages';
      for (const lang of ['es','en']) {
        const label = document.createElement('label');
        label.className = 'section-language';
        label.append(lang === 'es' ? 'Español' : 'Inglés');
        const input = document.createElement(field.max > 180 ? 'textarea' : 'input');
        input.setAttribute('lang', lang);
        input.required = true;
        input.maxLength = field.max;
        input.value = draft(section)[field.key][lang];
        input.addEventListener('input', () => {
          const values = draft(section);
          values[field.key][lang] = input.value;
          drafts.set(section.id, values);
          saveStatus(changed(section) ? 'Cambios sin publicar.' : 'Sin cambios.');
          updateButtons();
        });
        label.append(input);
        languages.append(label);
      }
      group.append(languages);
      fragment.append(group);
    }
    $('section-fields').replaceChildren(fragment);
    saveStatus(changed(section) ? 'Cambios sin publicar.' : 'Sin cambios.');
    updateButtons();
    if (focus) $('section-title').focus();
  }

  async function load() {
    retry.hidden = true;
    loadStatus.hidden = false;
    loadStatus.textContent = 'Cargando secciones…';
    try {
      const data = await request();
      if (!Array.isArray(data.sections) || !data.sections.length) throw new Error('No hay secciones disponibles.');
      sections = data.sections;
      choices.replaceChildren(...sections.map(section => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'section-choice';
        const name = document.createElement('span'), state = document.createElement('small');
        name.textContent = section.title;
        state.textContent = 'Sin publicar';
        state.hidden = true;
        button.append(name, state);
        button.addEventListener('click', () => showSection(section, true));
        return button;
      }));
      loadStatus.hidden = true;
      layout.hidden = false;
      showSection(sections[0]);
    } catch (error) {
      retry.hidden = false;
      loadStatus.textContent = error.message;
    }
  }

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (!current || saving || !changed(current)) return;
    const section = current;
    const submitted = structuredClone(draft(section));
    saving = true;
    updateButtons();
    $('section-fields').querySelectorAll('input,textarea').forEach(input => { input.disabled = true; });
    saveStatus('Publicando textos…');
    try {
      const data = await request({ method: 'PUT', headers: { 'Content-Type':'application/json' },
        body: JSON.stringify({ section: section.id, fields: submitted }) });
      for (const field of section.fields) Object.assign(field, data.fields[field.key]);
      drafts.delete(section.id);
      showSection(section);
      saveStatus('Textos publicados.');
    } catch (error) { saveStatus(error.message, true); }
    finally {
      saving = false;
      $('section-fields').querySelectorAll('input,textarea').forEach(input => { input.disabled = false; });
      updateButtons();
    }
  });
  window.addEventListener('mandarinita:before-workspace-refresh', event => {
    if (!(saving || sections.some(changed))) return;
    event.preventDefault();
    event.detail.block('Guarda tus cambios antes de recargar.');
  });
  window.addEventListener('beforeunload', event => {
    if (!saving && !sections.some(changed)) return;
    event.preventDefault();
    event.returnValue = '';
  });
  retry.addEventListener('click', load);
  load();
})();
