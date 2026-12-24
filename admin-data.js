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


  const episodeMetricsButtons = [...document.querySelectorAll('[data-episode-metric]')];
  let episodeReport = null, episodeMode = null, episodeChoice = false, episodeExpanded = false, namesPromise;
  const namesByID = new Map();
  const formatChange = n => new Intl.NumberFormat('es-DO', { style:'percent', maximumFractionDigits:0, signDisplay:'exceptZero'}).format(n);
  function episodeNames() {
    if (!namesPromise) namesPromise = Promise.all([
      fetch('/episodes.json', {cache:'no-cache'}).then(r=>r.ok?r.json():null).catch(()=>null),
      fetch('/api/published-episodes',{cache:'no-store'}).then(r=>r.ok?r.json():null).catch(()=>null)
    ]).then(([archive,live])=>{
      const array = value => Array.isArray(value) ? value : [];
      const overrides = new Map(array(live?.overrides).filter(x=>x&&x.id).map(x=>[x.id,x]));
      const current = new Map(array(archive?.episodes).filter(x=>x&&x.id).map(entry=>[entry.id,{...entry,...overrides.get(entry.id)}]));
      for (const entry of array(live?.episodes).filter(x=>x&&x.id)) current.set(entry.id,entry);
      for (const [id,entry] of current) {
        if (!/^ep-[a-zA-Z0-9_-]{1,96}$/.test(id) || entry.status!=='published' || entry.complete!==true) continue;
        const title = entry.title?.es || entry.title?.en;
        if (!title) continue;
        namesByID.set(id,{title,episodeNumber:entry.episodeNumber,link:'/episodios?episode='+encodeURIComponent(id)});
      }
      return namesByID;
    });
    return namesPromise;
  }
  function renderOpportunities(){
    const box=document.querySelector('#editorial-opportunities');
    if(!box||!episodeReport||!globalThis.MandarinitaInsights)return;
    const model=globalThis.MandarinitaInsights.opportunities(episodeReport,namesByID);
    const summary=document.querySelector('#opportunity-summary'),actions=document.querySelector('#opportunity-actions');
    const pct=n=>new Intl.NumberFormat('es-DO',{style:'percent',maximumFractionDigits:0}).format(n);
    const medianNumber=n=>new Intl.NumberFormat('es-DO',{maximumFractionDigits:1}).format(n);
    actions.replaceChildren();
    if(model.qualified<3){summary.textContent='Faltan datos: '+model.qualified+' de al menos 3 episodios con muestra suficiente. Cuando haya historial, aparecerán experimentos concretos.';return;}
    summary.textContent=number.format(model.qualified)+' episodios comparables · medianas: '+medianNumber(model.medianOpens)+' aperturas medidas y '+pct(model.medianRate)+' de continuidad.';
    if(!model.items.length){summary.textContent+=' No hay diferencias suficientes para sugerir un experimento por ahora.';return;}
    actions.replaceChildren(...model.items.map(item=>{
      const article=element('article',undefined,'opportunity-action');article.dataset.type=item.key;
      const title=element('h4',item.actionTitle),link=element('a',item.title);link.href=item.link;
      const evidence=element('div',undefined,'opportunity-evidence');
      evidence.append(element('span',number.format(item.denominator)+' aperturas'),element('strong',pct(item.count)+' continúa'),element('span',number.format(item.numerator)+' de '+number.format(item.denominator)));
      article.append(title,link,evidence,element('p',item.detail));return article;
    }));
  }
  function renderEpisodeRanking() {
    const panel = document.querySelector('#episode-insights');
    if (!panel || !globalThis.MandarinitaInsights || !episodeReport) return;
    const {rank,nextAction,metric,engagementMetric,rate} = globalThis.MandarinitaInsights;
    const spec=metric(episodeMode), engagement=engagementMetric(episodeMode);
    const percent=n=>new Intl.NumberFormat('es-DO',{style:'percent',maximumFractionDigits:0}).format(n);
    const search=document.querySelector('#episode-rank-search').value;
    const all=rank(episodeReport,episodeMode,namesByID), rows=rank(episodeReport,episodeMode,namesByID,search);
    const total=episodeMode==='reader'?episodeReport.readerTotal:episodeReport.directTotal;
    document.querySelector('#episode-opens-total').textContent=episodeReport.readerAvailable && episodeReport.readerSince ? number.format(episodeReport.readerTotal) : '—';
    document.querySelector('#episode-direct-total').textContent=episodeReport.directSince ? number.format(episodeReport.directTotal || 0) : '—';
    const totals=episodeReport.engagementTotals;
    for(const [kind,num,den] of [['finish','finishes','eligibleOpens'],['next','nexts','trackedOpens']]){
      const n=Number(totals?.[num])||0,d=Number(totals?.[den])||0,p=rate(n,d);
      document.querySelector('#episode-'+kind+'-total').textContent=p!==null&&d>=5?percent(p):'—';
      document.querySelector('#episode-'+kind+'-sample').textContent=d?n+' de '+d+' aperturas'+(d<5?' · poca muestra':''):episodeReport.engagementAvailable?'Sin muestra todavía':'Sin medición todavía';
    }
    episodeMetricsButtons.forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.episodeMetric===episodeMode)));
    const note=document.querySelector('#episode-metric-note');
    note.textContent=engagement ? !episodeReport.engagementAvailable?'Medición de continuidad todavía no activada.':!episodeReport.engagementSince?'Aún no hay aperturas medidas para continuidad.':(episodeMode==='finish'?'Última viñeta cargada en episodios de varias viñetas o video terminado. No equivale a lectura completa.':'Uso de Siguiente episodio desde el lector, incluso antes de llegar al final.')+' Ordenamos primero los episodios con cinco o más aperturas medidas.' : episodeMode==='reader'
      ? !episodeReport.readerAvailable ? 'Medición de aperturas aún no activada.' : episodeReport.readerSince ? 'Aperturas registradas desde el '+readableDate(episodeReport.readerSince)+'. Una apertura por episodio y carga de página.' : 'Aún no hay aperturas registradas.'
      : 'Visitas a enlaces individuales (español e inglés agrupados). No incluyen todas las aperturas dentro del archivo.';
    if(!engagement&&episodeReport[spec.comparable])note.textContent+=' Las variaciones comparan días completos, sin contar hoy.';
    const decision=nextAction(episodeReport,episodeMode,namesByID);
    document.querySelector('#episode-decision').hidden=false;
    document.querySelector('#episode-decision-title').textContent=decision.title;
    document.querySelector('#episode-decision-detail').textContent=decision.detail;
    const list=document.querySelector('#episode-rank'), max=Math.max(1,...all.map(row=>row.count));
    list.replaceChildren(...(episodeExpanded?rows:rows.slice(0,6)).map(row=>{
      const li=element('li',undefined,'episode-rank-item'), pos=element('span',String(row.position),'episode-rank-position');
      const details=element('div',undefined,'episode-rank-details'), title=element(row.link?'a':'span',row.title,'episode-rank-title');
      if(row.link)title.href=row.link;
      const sub=element('small',row.episodeNumber?'Episodio '+row.episodeNumber:row.link?'Historieta':'Registro histórico','episode-rank-subtitle');
      details.append(title,sub);
      const value=element('div',undefined,'episode-rank-value');if(engagement){value.append(element('strong',row.denominator>=5?percent(row.count):'—'),element('small',number.format(row.numerator)+' de '+number.format(row.denominator)));if(row.denominator<5)value.append(element('small','Poca muestra','sample-warning'));}else value.append(element('strong',number.format(row.count)),element('small',total>0?percent(row.count/total):'—'));
      if(row.change!==null){const delta=element('span',formatChange(row.change),'episode-rank-change');delta.title='Frente al periodo anterior (días completos, sin contar hoy)';delta.dataset.direction=row.change>0?'up':row.change<0?'down':'flat';delta.setAttribute('aria-label','Cambio en días completos: '+formatChange(row.change));value.append(delta);}
      const track=element('span',undefined,'episode-rank-track'),fill=element('span',undefined,'episode-rank-fill');track.setAttribute('aria-hidden','true');fill.style.setProperty('--rank-width',Math.min(100,engagement?row.count*100:row.count/max*100)+'%');track.append(fill);if(!engagement||row.denominator>=5)details.append(track);
      li.append(pos,details,value);return li;
    }));
    const empty=document.querySelector('#episode-rank-empty');empty.hidden=rows.length>0;empty.textContent=search?'Ningún episodio coincide con tu búsqueda.':'No hay datos de esta métrica en el periodo seleccionado.';
    const more=document.querySelector('#episode-rank-more');more.hidden=rows.length<=6 || episodeExpanded;more.textContent='Ver los '+number.format(rows.length)+' episodios';
  }
  async function renderEpisodes(metrics,signal) {
    const panel=document.querySelector('#episode-insights');if(!panel)return;
    episodeReport=metrics||{episodes:[],directTotal:0,readerTotal:null,readerAvailable:false};
    if(!episodeChoice)episodeMode=episodeReport.readerSince&&episodeReport.readerTotal>0?'reader':'direct';
    episodeExpanded=false;renderEpisodeRanking();renderOpportunities();
    await episodeNames().catch(()=>null);
    if(!signal.aborted){renderEpisodeRanking();renderOpportunities();}
  }
  for(const button of episodeMetricsButtons)button.addEventListener('click',()=>{episodeChoice=true;episodeMode=button.dataset.episodeMetric;episodeExpanded=false;renderEpisodeRanking();});
  document.querySelector('#episode-rank-search')?.addEventListener('input',()=>{episodeExpanded=false;renderEpisodeRanking();});
  document.querySelector('#episode-rank-more')?.addEventListener('click',()=>{episodeExpanded=true;renderEpisodeRanking();});

  function renderAudience(result){
    const root=document.querySelector('#audience-health');if(!root)return;
    const a=result.audience||{},m=result.merchandise||{},rows=Array.isArray(a.rows)?a.rows:[],metric=result.episodeMetrics||{};
    const labels={instagram:'Instagram',facebook:'Facebook',whatsapp:'WhatsApp',search:'Buscadores',shared:'Enlaces compartidos',direct:'Directo / interno',other:'Otros'};
    const stageLabels=[['arrival','Visitas con interacción'],['open','Abren episodio'],['eligible','Abren episodios con final medible'],['finish','Llegan al final'],['next','Abren el siguiente'],['returned','Regresan otro día']];
    const sum=(key)=>rows.filter(x=>x.stage===key).reduce((n,x)=>n+(Number(x.count)||0),0);
    const totals=Object.fromEntries(stageLabels.map(([k])=>[k,sum(k)]));
    const available=!!a.enabled&&Array.isArray(a.rows),arrivals=totals.arrival;
    const source=rows.filter(x=>x.stage==='arrival'&&Object.hasOwn(labels,x.channel)).sort((a,b)=>b.count-a.count);
    const channels=document.querySelector('#audience-channels'),funnel=document.querySelector('#audience-funnel'),merch=document.querySelector('#merch-insights');
    channels.replaceChildren();funnel.replaceChildren();merch.replaceChildren();
    const empty=(target,message)=>target.append(element('p',message,'audience-state'));
    const show=(target,label,count,max,detail)=>{
      const row=element('div',undefined,'audience-row');row.append(element('span',label),element('strong',number.format(count)));
      if(max>0&&count<=max){const meter=element('meter');meter.min=0;meter.max=max;meter.value=count;meter.setAttribute('aria-label',detail||label);row.append(meter)}
      target.append(row);
    };
    root.textContent=metric.engagementAvailable===false?'Instrumentación de episodios sin migración. No interpretar el cero.':!metric.engagementSince?'No hay aperturas medidas todavía. Verificar instrumentación y esperar lecturas orgánicas.':'Lecturas medidas desde '+readableDate(metric.engagementSince)+'.';
    if(!available){empty(channels,'Medición de origen pendiente de activación.');empty(funnel,'Embudo voluntario pendiente de activación.')}
    else if(!arrivals){empty(channels,'Sin interacciones consentidas en este periodo.');empty(funnel,'Aún no hay muestra; no se calculan tasas.')}
    else{for(const x of source)show(channels,labels[x.channel],x.count,arrivals);
      for(const [key,label] of stageLabels)show(funnel,label,totals[key],arrivals);
      empty(funnel,'Regresos son navegadores que aceptaron medir y volvieron otro día; no personas únicas. Continuar y llegar al final son señales distintas.');}
    const trials=Array.isArray(m.trials)?m.trials:[],quotes=Array.isArray(m.quotes)?m.quotes:[];
    const productLabels={mug:'Taza',tote:'Totebag',hoodie:'Hoodie'};
    function human(x){return (productLabels[x.product]||'Producto')+' · '+x.art_category+' · '+(x.episode_id||x.art_id||'').replace(/^ep-\d+-|^char-/,'').replaceAll('-',' ');}
    if(!m.enabled&&!quotes.length){empty(merch,'El taller aún no registra pruebas reales; las solicitudes aparecerán al habilitarlo.')}
    else if(!trials.length&&!quotes.length){empty(merch,'Sin diseños probados ni solicitudes registradas.')}
    else{const ranked=[...trials].sort((a,b)=>b.trials-a.trials).slice(0,5);for(const x of ranked)show(merch,human(x),x.trials,ranked[0]?.trials,'Pruebas de diseño');if(ranked.length)empty(merch,'Pruebas de arte por producto, no ventas.');
      for(const x of quotes.slice(0,5))show(merch,human(x)+' · solicitudes',x.requests,0);if(quotes.length)empty(merch,'Solicitudes reales de cotización, no compras; arte principal.');}
    document.querySelector('#audience-action').textContent=arrivals>=10?'Próximo experimento: compara canales y continuidad en el mismo periodo; si hay solicitudes, valida precios con fabricación bajo pedido.':'Próximo paso: reunir una muestra orgánica antes de recomendar canales o fabricar mercancía.';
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
      renderAudience(result);
      void renderEpisodes(result.episodeMetrics,control.signal);
      const peak = result.days.slice(0, -1).reduce((best, day) => day.inHistory && day.visits > (best?.visits || 0) ? day : best, null);
      const peakLabel = document.querySelector('#insights-peak');
      peakLabel.hidden = !peak;
      peakLabel.textContent = peak ? `Día con más vistas: ${readableDate(peak.date)} (${number.format(peak.visits)}).` : '';
      const completeDays=result.days.slice(0,-1).filter(day=>day.inHistory);
      const average=document.querySelector('#insights-average');if(average){average.hidden=!completeDays.length;average.textContent=completeDays.length?'Media por día completo: '+number.format(Math.round(completeDays.reduce((n,day)=>n+day.visits,0)/completeDays.length))+' vistas ('+completeDays.length+' días).':'';}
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
