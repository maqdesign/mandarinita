(() => {
  const user = document.querySelector('#admin-user');
  const logout = document.querySelector('#admin-logout');
  const number = new Intl.NumberFormat('es-DO');

  async function initializeSession() {
    try {
      const response = await fetch('/api/auth/session', { credentials: 'same-origin', cache: 'no-store' });
      const session = await response.json();
      if (!response.ok || !session.configured) throw new Error('No se pudo verificar la sesión.');
      if (!session.user) { location.replace('/acceso.html?area=admin'); return false; }
      user.textContent = `Sesión: ${session.user.login}`;
      return true;
    } catch {
      location.replace('/acceso.html?area=admin&reason=check');
      return false;
    }
  }

  logout.addEventListener('click', async () => {
    await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' }).catch(() => {});
    location.assign('/');
  });

  function message(text, isError = false) {
    const status = document.querySelector('#inquiry-load-status, #analytics-status');
    if (!status) return;
    status.textContent = text;
    status.classList.toggle('admin-data-error', isError);
  }

  function renderInquiry(item) {
    const card = document.createElement('article');
    card.className = `inquiry-card inquiry-${item.status}`;
    const top = document.createElement('div');
    top.className = 'inquiry-card-top';
    const contact = document.createElement('div');
    const date = document.createElement('p');
    date.className = 'admin-kicker';
    const createdAt = new Date(item.created_at);
    date.textContent = Number.isNaN(createdAt.getTime()) ? 'Fecha no disponible' : createdAt.toLocaleString('es-DO', { dateStyle: 'medium', timeStyle: 'short' });
    const name = document.createElement('h3');
    name.textContent = item.name || 'Sin nombre';
    const email = document.createElement('p');
    email.className = 'inquiry-email';
    email.textContent = item.email || '';
    contact.append(date, name, email);
    const statusLabel = document.createElement('label');
    statusLabel.className = 'inquiry-status-label';
    statusLabel.append(document.createTextNode('Estado'));
    const select = document.createElement('select');
    select.setAttribute('aria-label', `Estado de la consulta de ${item.name || 'cliente'}`);
    for (const [value, label] of [['new', 'Nueva'], ['reviewing', 'Revisando'], ['replied', 'Respondida'], ['archived', 'Archivada']]) {
      const option = document.createElement('option');
      option.value = value;
      option.textContent = label;
      select.append(option);
    }
    select.value = item.status;
    select.addEventListener('change', async () => {
      const previous = item.status;
      select.disabled = true;
      try {
        const response = await fetch('/api/admin/inquiries', {
          method: 'PATCH', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: item.id, status: select.value })
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.error || `No se guardó el cambio (${response.status}).`);
        item.status = select.value;
        card.className = `inquiry-card inquiry-${item.status}`;
        message('Estado actualizado.');
      } catch (error) {
        select.value = previous;
        message(error.message, true);
      } finally { select.disabled = false; }
    });
    statusLabel.append(select);
    top.append(contact, statusLabel);
    card.append(top);
    if (item.project) {
      const project = document.createElement('p');
      project.className = 'inquiry-project';
      project.textContent = item.project;
      card.append(project);
    }
    if(item.merch){
      const code=document.createElement('p');
      code.className='inquiry-project';code.textContent='Código: '+item.id;card.append(code);
      const m=item.merch,params=new URLSearchParams({product:m.product,art:m.art_id,color:m.color,size:m.size,
        quantity:String(m.quantity),scale:String(m.scale_pct),x:String(m.offset_x),y:String(m.offset_y)});
      const preview=document.createElement('a');preview.className='inquiry-reply';
      let fragment='';try{const c=JSON.parse(m.composition_json||'{}');if(Array.isArray(c.layers))fragment='#composicion='+encodeURIComponent(JSON.stringify(c));}catch{}
      preview.href='/mercancia?'+params.toString()+fragment;preview.target='_blank';preview.rel='noopener noreferrer';preview.textContent='Ver simulación del diseño';
      card.append(preview);
    }
    const body = document.createElement('p');
    body.className = 'inquiry-message';
    body.textContent = item.message || '';
    card.append(body);
    const reply = document.createElement('a');
    reply.className = 'inquiry-reply';
    reply.href = `mailto:${encodeURIComponent(item.email || '')}?subject=${encodeURIComponent(item.merch?'Sobre tu cotización · Mandarinita':'Sobre tu proyecto · Mandarinita')}`;
    reply.textContent = 'Responder';
    card.append(reply);
    return card;
  }

  async function loadInbox() {
    const list = document.querySelector('#admin-inquiries-list');
    const count = document.querySelector('#inquiry-count');
    const button = document.querySelector('#refresh-inquiries');
    if (!list || !count || !button) return;
    button.disabled = true;
    message('Consultando el buzón…');
    try {
      const response = await fetch('/api/admin/inquiries?limit=50', { credentials: 'same-origin', cache: 'no-store' });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || `El buzón respondió con un error (${response.status}).`);
      if (!Array.isArray(result.inquiries)) throw new Error('El buzón respondió con un formato inesperado.');
      list.replaceChildren(...result.inquiries.map(renderInquiry));
      const newCount = result.inquiries.filter(item => item.status === 'new').length;
      count.textContent = newCount ? `${newCount} ${newCount === 1 ? "nueva" : "nuevas"}` : 'Al día';
      message(result.inquiries.length ? `${result.inquiries.length} ${result.inquiries.length === 1 ? "consulta cargada" : "consultas cargadas"}.` : 'Todavía no han llegado consultas.');
    } catch (error) {
      count.textContent = 'No disponible';
      message(error.message || 'No se pudo cargar el buzón. Actualiza para volver a intentarlo.', true);
    } finally { button.disabled = false; }
  }

  const periodButtons = [...document.querySelectorAll('[data-insights-days]')];
  const pageLabels = new Map([
    ['/', ['Portada', '/']],
    ['/episodios', ['Archivo de episodios', '/episodios.html']],
    ['/personajes', ['Personajes', '/personajes.html']],
    ['/colorea', ['Láminas para colorear', '/colorea.html']],
    ['/bocetos', ['Bocetos', '/bocetos.html']],
    ['/servicios', ['Servicios', '/servicios.html']],
    ['/share', ['Enlaces directos a episodios']]
  ]);
  const isoDate = date => new Date(`${date}T12:00:00Z`);
  const readableDate = (date, options = { day: 'numeric', month: 'long' }) =>
    isoDate(date).toLocaleDateString('es-DO', { ...options, timeZone: 'UTC' });
  let analyticsPeriod = 7;
  let analyticsRequest;

  function element(tag, text, className) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  function renderDaily(chart, days) {
    const max = Math.max(1, ...days.map(day => day.visits));
    chart.style.setProperty('--insights-count', days.length);
    chart.hidden = days.length === 1;
    chart.replaceChildren(...days.map((day, index) => {
      const last = index === days.length - 1;
      const cell = element('span', undefined, 'insights-chart-cell');
      cell.classList.toggle('is-today', last);
      cell.classList.toggle('is-missing', !day.inHistory);
      cell.title = `${readableDate(day.date)}: ${day.inHistory ? number.format(day.visits) + ' vistas' : 'sin historial'}${last ? ' (hoy)' : ''}`;
      const bar = element('span', undefined, 'insights-chart-bar');
      bar.style.setProperty('--insights-height', `${day.inHistory ? day.visits / max * 100 : 0}%`);
      cell.append(bar);
      if (days.length === 7 || index === 0 || last || (index % 7 === 0 && index < days.length - 3)) {
        const label = days.length === 7
          ? readableDate(day.date, { weekday: 'short' }).replace('.', '')
          : readableDate(day.date, { day: 'numeric' });
        cell.append(element('span', last ? 'Hoy' : label, 'insights-chart-label'));
      }
      return cell;
    }));
    document.querySelector('#insights-day-rows').replaceChildren(...days.slice().reverse().map(day => {
      const row = element('tr');
      const label = element('th', day.date === days.at(-1).date ? `Hoy, ${readableDate(day.date)}` : readableDate(day.date));
      label.scope = 'row';
      row.append(label, element('td', day.inHistory ? number.format(day.visits) : 'Sin historial'), element('td', number.format(day.inquiries)));
      return row;
    }));
  }

  function renderPages(pages, total) {
    const max = Math.max(1, total);
    document.querySelector('#insights-pages').replaceChildren(...pages.map(page => {
      const [label, url] = pageLabels.get(page.path) || [page.path];
      const row = element('li');
      const line = element('div', undefined, 'insights-ranking-line');
      const name = element(url ? 'a' : 'span', label, url ? 'insights-link' : '');
      if (url) name.href = url;
      const share = total > 0 ? new Intl.NumberFormat('es-DO', { style: 'percent' }).format(page.visits / total) : '0 %';
      line.append(name, element('strong', `${number.format(page.visits)} · ${share}`));
      const track = element('span', undefined, 'insights-rank-track');
      track.setAttribute('aria-hidden', 'true');
      const fill = element('span', undefined, 'insights-rank-fill');
      fill.style.setProperty('--insights-width', `${page.visits / max * 100}%`);
      track.append(fill);
      row.append(line, track);
      return row;
    }));
    document.querySelector('#insights-pages-empty').hidden = pages.length > 0;
  }

  function renderComparison(result, length) {
    if (length === 1) return 'El día todavía no ha cerrado.';
    if (result.comparison?.previous > 0) {
      const { current, previous, days } = result.comparison;
      const change = new Intl.NumberFormat('es-DO', { style: 'percent', maximumFractionDigits: 0, signDisplay: 'exceptZero' }).format((current - previous) / previous);
      return `${change} frente al periodo anterior (${days} días completos por periodo, sin contar hoy).`;
    }
    if (result.comparison) return 'El periodo anterior no registró vistas. Aún no hay un porcentaje comparable.';
    return 'Todavía falta historial para comparar con el periodo anterior.';
  }

  async function loadAnalytics() {
    const button = document.querySelector('#refresh-analytics');
    const chart = document.querySelector('#analytics-days');
    const report = document.querySelector('#insights-report');
    if (!button || !chart || !report) return;
    analyticsRequest?.abort();
    const control = new AbortController();
    analyticsRequest = control;
    const length = analyticsPeriod;
    button.disabled = true;
    report.hidden = true;
    message('Consultando las métricas…');
    try {
      const response = await fetch(`/api/admin/analytics?days=${length}`, {
        credentials: 'same-origin', cache: 'no-store', signal: control.signal
      });
      const result = await response.json().catch(() => ({}));
      if (control.signal.aborted) return;
      if (!response.ok) throw new Error(result.error || 'No se pudieron leer las métricas.');
      if (!Array.isArray(result.days) || !Array.isArray(result.pages) || result.days.length !== length) {
        throw new Error('Las métricas respondieron con un formato inesperado. Actualiza para volver a intentarlo.');
      }
      document.querySelector('#analytics-visits').textContent = result.since ? number.format(result.visits) : '—';
      document.querySelector('#analytics-requests').textContent = number.format(result.inquiries);
      document.querySelector('#insights-comparison').textContent = !result.since ? 'Todavía no hay historial de páginas vistas.' : renderComparison(result, length);
      document.querySelector('#insights-inbox-note').textContent = result.inquiries ? 'Mensajes del formulario en el periodo seleccionado.' : 'No llegaron mensajes del formulario en este periodo.';
      renderDaily(chart, result.days);
      renderPages(result.pages, result.visits);
      const peak = result.days.slice(0, -1).reduce((best, day) => day.inHistory && day.visits > (best?.visits || 0) ? day : best, null);
      const peakLabel = document.querySelector('#insights-peak');
      peakLabel.hidden = !peak;
      peakLabel.textContent = peak ? `Día con más vistas: ${readableDate(peak.date)} (${number.format(peak.visits)}).` : '';
      const { start, end } = result.period;
      const range = start === end ? readableDate(end) : `${readableDate(start)} al ${readableDate(end)}`;
      const coverage = result.since && result.since > start ? ` Vistas registradas desde el ${readableDate(result.since)}.` : '';
      message(`${range}. Hora de Santo Domingo.${coverage}`);
      report.hidden = false;
    } catch (error) {
      if (!control.signal.aborted) message(error.message || 'No se pudieron cargar las métricas.', true);
    } finally {
      if (analyticsRequest === control) button.disabled = false;
    }
  }

  for (const button of periodButtons) {
    button.addEventListener('click', () => {
      const nextPeriod = Number(button.dataset.insightsDays);
      if (analyticsPeriod === nextPeriod) return;
      analyticsPeriod = nextPeriod;
      for (const item of periodButtons) item.setAttribute('aria-pressed', String(item === button));
      loadAnalytics();
    });
  }

  initializeSession().then(ok => {
    if (!ok) return;
    if (document.querySelector('#admin-inquiries-list')) loadInbox();
    if (document.querySelector('#analytics-days')) loadAnalytics();
  });
  document.querySelector('#refresh-inquiries')?.addEventListener('click', loadInbox);
  document.querySelector('#refresh-analytics')?.addEventListener('click', loadAnalytics);
})();
