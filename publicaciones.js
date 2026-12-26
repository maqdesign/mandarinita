(() => {
'use strict';
const grid=document.getElementById('gajitos-grid'),status=document.getElementById('gajitos-status');
const demo=location.hostname==='mandarinita-taller-qa.pages.dev'&&new URLSearchParams(location.search).get('demo')==='1';
const lang=()=>document.documentElement.dataset.lang==='en'?'en':'es';
const el=(tag,txt,parent)=>{const node=document.createElement(tag);if(txt!=null)node.textContent=txt;parent?.append(node);return node;};
if(demo){
 status.textContent='Ejemplo visual de QA, no publicado.';
 const a=el('article',null,grid);a.className='gajito';const art=el('div',null,a);art.className='gajito-example';
 art.innerHTML='<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M9 20h25v12a9 9 0 0 1-9 9h-7a9 9 0 0 1-9-9zM34 23h4a6 6 0 0 1 0 12h-4M14 15c-4-5 5-6 1-12M23 15c-4-5 5-6 1-12M32 15c-4-5 5-6 1-12"/></svg>';
 el('span','Un café no siempre quita el sueño. A veces despierta una amistad.',art);el('small','Texto de muestra · arte pendiente del autor',art);el('h2','Un café, una amistad',a);el('small','Gajito · sin número',a);
 return;
}
let records=[];
function render(){
 grid.replaceChildren();
 const l=lang();
 status.textContent=records.length?'':l==='en'?'New little ideas will appear here.':'Aquí aparecerán las próximas ideas pequeñas.';
 for(const entry of records){
  if(entry.type!=='publication'||entry.episodeNumber!==null||!Array.isArray(entry.panels))continue;
  const card=el('article',null,grid);card.className='gajito';card.id=entry.id;
  for(const panel of entry.panels){const src=String(panel.src||'');if(!/^\/api\/published-episodes\/ep-[A-Za-z0-9_-]+\/\d{1,2}\.png\?v=[a-f0-9-]{36}$/i.test(src))continue;const figure=el('figure',null,card),img=el('img',null,figure);img.src=src;img.alt=panel.alt?.[l]||panel.alt?.es||'';img.loading='lazy';}
  el('h2',entry.title?.[l]||entry.title?.es||'',card);
  const date=el('time',entry.publishedAt||'',card);date.dateTime=entry.publishedAt||'';
 }
}
fetch('/api/published-episodes',{cache:'no-store'}).then(r=>{if(!r.ok)throw Error();return r.json();}).then(data=>{records=Array.isArray(data.publications)?data.publications:[];render();}).catch(()=>{status.textContent='No se pudieron cargar las publicaciones. Intenta actualizar.'});
new MutationObserver(render).observe(document.documentElement,{attributes:true,attributeFilter:['data-lang']});
})();
