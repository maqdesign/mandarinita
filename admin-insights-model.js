(() => {
  const number = new Intl.NumberFormat('es-DO');
  const metric = (mode) => mode === 'direct'
    ? { value:'directViews', comparable:'directComparable', current:'currentCompleteDirectViews', previous:'previousDirectViews', label:'visitas a enlaces' }
    : { value:'readerOpens', comparable:'readerComparable', current:'currentCompleteReaderOpens', previous:'previousReaderOpens', label:'aperturas del lector' };

  function rank(metrics, mode, names = new Map(), query = '') {
    if (!metrics || !Array.isArray(metrics.episodes)) return [];
    const spec = metric(mode), needle = query.trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
    const clean = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
    return metrics.episodes.map(row => {
      const data = names.get(row.id);
      const title = data?.title || 'Episodio no identificado';
      const count = Number(row[spec.value]) || 0;
      const current = Number(row[spec.current]) || 0, previous = Number(row[spec.previous]) || 0;
      return {id:row.id,title,episodeNumber:data?.episodeNumber,link:data?.link,count,current,previous,
        change:metrics[spec.comparable] && previous > 0 ? (current - previous) / previous : null };
    }).filter(row => row.count > 0).sort((a,b)=>b.count-a.count || a.title.localeCompare(b.title) || a.id.localeCompare(b.id))
      .map((row,index)=>({...row,position:index+1})).filter(row=>!needle || clean(row.title+' '+row.id+' '+(row.episodeNumber || '')).includes(needle));
  }
  function nextAction(metrics, mode, names) {
    const rows = rank(metrics,mode,names), count = mode==='direct'?metrics?.directTotal:metrics?.readerTotal;
    if (!rows.length) return { title:'Primero, reunir señales de interés', detail: mode==='reader'?'Las aperturas internas empiezan a contarse desde que se activa la medición. Mientras tanto, consulta los enlaces directos.':'Todavía no hay visitas directas registradas para este periodo.' };
    const first=rows[0], ties=rows.filter(row=>row.count===first.count).length, spec=metric(mode);
    if (first.count < 5 || count < 15) return { title:'Aún hay pocas señales', detail: ties>1 ? 'Hay varios episodios empatados. Observa un periodo más largo antes de decidir cuál destacar.' : first.title+' lidera con '+number.format(first.count)+' '+spec.label+'. Es una pista inicial, no una preferencia demostrada.' };
    if (ties>1) return {title:'Prueba con los episodios empatados',detail:ties+' episodios comparten el primer lugar con '+number.format(first.count)+' '+spec.label+' cada uno. Dales la misma oportunidad y compara.'};
    if (!first.link) return {title:'Identifica el episodio que lidera',detail:'La entrada principal tiene '+number.format(first.count)+' '+spec.label+'. Comprueba el vínculo antes de destacarla.'};
    return {title:'Una oportunidad para volver a destacar',detail:first.title+' registra '+number.format(first.count)+' '+spec.label+'. Prueba destacarlo en la portada y compara periodos completos antes y después.'};
  }
  const api = {rank, nextAction, metric};
  if (typeof module !== 'undefined') module.exports = api;
  else globalThis.MandarinitaInsights = api;
})();
