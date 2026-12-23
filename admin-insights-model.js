(() => {
  const number = new Intl.NumberFormat('es-DO');
  const engagementMetric = mode => mode==='finish'?{num:'finishes',den:'eligibleOpens',label:'llegadas al final'}:mode==='next'?{num:'nexts',den:'trackedOpens',label:'saltos al siguiente'}:null;
  const rate=(n,d)=>d>0&&n>=0&&n<=d?n/d:null;
  const metric = (mode) => engagementMetric(mode) || (mode === 'direct'
    ? { value:'directViews', comparable:'directComparable', current:'currentCompleteDirectViews', previous:'previousDirectViews', label:'visitas a enlaces' }
    : { value:'readerOpens', comparable:'readerComparable', current:'currentCompleteReaderOpens', previous:'previousReaderOpens', label:'aperturas del lector' });

  function rank(metrics, mode, names = new Map(), query = '') {
    if (!metrics || !Array.isArray(metrics.episodes)) return [];
    const spec = metric(mode), needle = query.trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
    const clean = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
    const engagement=engagementMetric(mode);
    if(engagement){
      return metrics.episodes.map(row=>{const d=names.get(row.id), numerator=Number(row[engagement.num])||0,denominator=Number(row[engagement.den])||0;return {id:row.id,title:d?.title||'Episodio no identificado',episodeNumber:d?.episodeNumber,link:d?.link,count:rate(numerator,denominator),numerator,denominator,change:null};}).filter(row=>row.count!==null).sort((a,b)=>Number(b.denominator>=5)-Number(a.denominator>=5)||b.count-a.count||b.denominator-a.denominator||a.title.localeCompare(b.title)).map((row,index)=>({...row,position:index+1})).filter(row=>!needle||clean(row.title+' '+row.id+' '+(row.episodeNumber||'')).includes(needle));
    }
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
    const engagement=engagementMetric(mode);
    if(engagement){
      const rows=rank(metrics,mode,names),qualified=rows.filter(row=>row.denominator>=5);
      if(!qualified.length)return {title:'Aún no hay una muestra suficiente',detail:'Espera al menos cinco aperturas medidas por episodio antes de comparar porcentajes. No estamos midiendo personas únicas.'};
      const best=qualified[0],least=qualified.at(-1);
      if(best.numerator===0)return {title:'Prueba una nueva invitación a continuar',detail:'Todavía no se observan '+engagement.label+' en los episodios con muestra suficiente. Revisa el cierre y la navegación.'};
      if(qualified.length===1)return {title:'Una primera señal',detail:best.title+' registra '+best.numerator+' de '+best.denominator+' '+engagement.label+'. Aún faltan otros episodios comparables.'};
      if(best.count===least.count)return {title:'Señales muy parecidas',detail:'Los episodios con muestra suficiente tienen porcentajes similares. Espera más datos antes de cambiar el contenido.'};
      return {title:mode==='next'?'Busca lo que anima a seguir':'Compara cómo se sostiene el interés',detail:best.title+' lidera con '+best.numerator+' de '+best.denominator+'. Compáralo con '+least.title+' ('+least.numerator+' de '+least.denominator+') para formular una hipótesis editorial, no una conclusión definitiva.'};
    }
    const rows = rank(metrics,mode,names), count = mode==='direct'?metrics?.directTotal:metrics?.readerTotal;
    if (!rows.length) return { title:'Primero, reunir señales de interés', detail: mode==='reader'?'Las aperturas internas empiezan a contarse desde que se activa la medición. Mientras tanto, consulta los enlaces directos.':'Todavía no hay visitas directas registradas para este periodo.' };
    const first=rows[0], ties=rows.filter(row=>row.count===first.count).length, spec=metric(mode);
    if (first.count < 5 || count < 15) return { title:'Aún hay pocas señales', detail: ties>1 ? 'Hay varios episodios empatados. Observa un periodo más largo antes de decidir cuál destacar.' : first.title+' lidera con '+number.format(first.count)+' '+spec.label+'. Es una pista inicial, no una preferencia demostrada.' };
    if (ties>1) return {title:'Prueba con los episodios empatados',detail:ties+' episodios comparten el primer lugar con '+number.format(first.count)+' '+spec.label+' cada uno. Dales la misma oportunidad y compara.'};
    if (!first.link) return {title:'Identifica el episodio que lidera',detail:'La entrada principal tiene '+number.format(first.count)+' '+spec.label+'. Comprueba el vínculo antes de destacarla.'};
    return {title:'Una oportunidad para volver a destacar',detail:first.title+' registra '+number.format(first.count)+' '+spec.label+'. Prueba destacarlo en la portada y compara periodos completos antes y después.'};
  }
  // Editorial suggestions compare only episodes with a usable, common denominator.
  function opportunities(metrics,names){
    const qualified=rank(metrics,'next',names).filter(row=>row.denominator>=10&&row.link);
    if(qualified.length<3)return {qualified:qualified.length,medianOpens:null,medianRate:null,items:[]};
    const median=values=>{const sorted=[...values].sort((a,b)=>a-b),i=Math.floor(sorted.length/2);return sorted.length%2?sorted[i]:(sorted[i-1]+sorted[i])/2;};
    const medianOpens=median(qualified.map(row=>row.denominator)),medianRate=median(qualified.map(row=>row.count));
    const candidate=(key,title,detail,rows,order)=>{const row=rows.sort(order)[0];return row?{...row,key,actionTitle:title,detail}:null;};
    const items=[
      candidate('feature','Volver a destacar','Pocas aperturas relativas y continuidad superior a la mediana. Prueba un espacio en portada.',qualified.filter(r=>r.denominator<medianOpens&&r.count>medianRate),(a,b)=>b.count-a.count||b.denominator-a.denominator),
      candidate('review','Revisar el paso al siguiente','Muchas aperturas relativas, pero menor continuidad. Comprueba el cierre y el botón Siguiente.',qualified.filter(r=>r.denominator>=medianOpens&&r.count<medianRate),(a,b)=>b.denominator-a.denominator||a.count-b.count),
      candidate('reference','Usar como referencia','Alcance y continuidad relativamente altos. Observa qué elementos conviene repetir.',qualified.filter(r=>r.denominator>=medianOpens&&r.count>medianRate),(a,b)=>b.denominator-a.denominator||b.count-a.count)
    ].filter(Boolean);
    return {qualified:qualified.length,medianOpens,medianRate,items};
  }
  const api = {rank, nextAction, metric, engagementMetric, rate, opportunities};
  if (typeof module !== 'undefined') module.exports = api;
  else globalThis.MandarinitaInsights = api;
})();
