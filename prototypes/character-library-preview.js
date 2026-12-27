const hostname=typeof location!=='undefined'?location.hostname:'';
const allowed=hostname==='localhost'||hostname==='127.0.0.1'||['mandarinita-taller-qa.pages.dev','mandarinita.art'].includes(hostname);
const $=s=>document.querySelector(s);
function el(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;}
function img(src,alt){const e=el('img');e.src=src;e.alt=alt;e.loading='lazy';e.decoding='async';return e;}
function btn(text,cls,fn){const e=el('button',cls,text);e.type='button';e.addEventListener('click',fn);return e;}
export function normalize(s){return String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();}
export function poseRef(character,pose){return 'character:'+character.id+'/pose:'+pose.id+'@'+pose.revision;}
export function assetRef(collection,asset){return (collection==='objects'?'object':'background')+':'+asset.id+'@'+asset.revision;}
function matches(q,values){const terms=normalize(q).split(/\s+/).filter(Boolean),body=normalize(values.join(' '));return terms.every(t=>body.includes(t));}
function artTerms(p){return [p.label,p.kind,p.partKey,...(p.aliases??[]),...(p.tags??[]),p.provenance?'episodio '+p.provenance.number+' '+p.provenance.number+'.'+p.provenance.panel:''];}
export function filterCharacters(characters,q='',filter='all'){return characters.filter(c=>matches(q,[c.name,...c.aliases,...c.poses.flatMap(artTerms)])&&(filter!=='multi'||c.poses.length>1)&&(filter!=='source'||c.poses.some(p=>p.provenance))&&(filter!=='parts'||c.poses.some(p=>p.kind==='pieza')));}
export function filterAssets(assets,q=''){return assets.filter(p=>matches(q,artTerms(p)));}
export function relatedEpisodes(data,characterId){return data.episodes.filter(e=>e.characters.includes(characterId)).sort((a,b)=>(b.number??0)-(a.number??0)||a.title.localeCompare(b.title,'es'));}
export function validateCatalog(data){
 if(data.schemaVersion!==1||!Array.isArray(data.characters)||!Array.isArray(data.episodes)||!Array.isArray(data.objects)||!Array.isArray(data.backgrounds))throw Error('Esquema incompatible');
 const ids=new Set(),refs=new Set(),paths=new Set();
 function check(p,key,owner){
  if(refs.has(key)||paths.has(p.src)||!/^\/assets\/(?:characters|taller-revision)\/[\w.-]+\.(?:png|webp)$/.test(p.src)||p.revision!==1)throw Error('Recorte incompatible');
  refs.add(key);paths.add(p.src);
  if(p.provenance&&!data.episodes.some(e=>e.id===p.provenance.episode&&e.number===p.provenance.number&&(!owner||e.characters.includes(owner))))throw Error('Origen no verificable');
  if(p.kind==='pieza'&&!p.partKey)throw Error('Pieza sin identificación');
  if(p.src.startsWith('/assets/taller-revision/')&&(!p.provenance?.source||!p.note))throw Error('Origen original sin evidencia');
 }
 for(const c of data.characters){if(ids.has(c.id)||!c.poses.length)throw Error('Personaje duplicado o sin recorte');ids.add(c.id);for(const p of c.poses)check(p,poseRef(c,p),c.id);}
 for(const collection of ['objects','backgrounds'])for(const p of data[collection])check(p,assetRef(collection,p),null);
 return data;
}
function episodeLink(e,label){const link=el('a','episode-link',label??e.title);link.href='/episodios?episode='+encodeURIComponent(e.id);link.target='_blank';link.rel='noopener noreferrer';link.setAttribute('aria-label','Ver '+e.title+' en el archivo de prueba');return link;}
async function init(){if(!allowed){$('#blocked').hidden=false;return;}$('#app').hidden=false;
 let data;
 try{const res=await fetch('./character-library-preview.json');if(!res.ok)throw Error('catálogo');data=validateCatalog(await res.json());}catch{$('#cards').append(el('p','empty','No se pudo leer el catálogo. Vuelve a cargar la página.'));return;}
 let collection='characters',selected=data.characters[0]?.id,poseId=data.characters[0]?.poses[0].id,filter='all',query='';
 $('#count-characters').textContent=data.characters.length;
 $('#count-poses').textContent=data.characters.reduce((n,c)=>n+c.poses.length,0);
 $('#count-objects').textContent=data.objects.length;
 $('#count-backgrounds').textContent=data.backgrounds.length;
 $('#count-episodes').textContent=data.episodes.length;
 const isCharacter=()=>collection==='characters';
 function updateNav(){for(const b of document.querySelectorAll('[data-collection]'))b.setAttribute('aria-pressed',String(b.dataset.collection===collection));$('.filters').hidden=!isCharacter();$('#catalog-heading').textContent=isCharacter()?'Reparto':collection==='objects'?'Objetos originales':'Fondos originales';}
 function renderCards(){
  const list=isCharacter()?filterCharacters(data.characters,query,filter):filterAssets(data[collection],query),wrap=$('#cards');wrap.replaceChildren();$('#results').textContent=list.length+' de '+data[collection].length;
  if(!list.length){wrap.append(el('p','empty','No hay coincidencias. Cambia el filtro o la búsqueda.'));$('#inspector').hidden=true;return;}
  if(!list.some(c=>c.id===selected)){selected=list[0].id;poseId=isCharacter()?list[0].poses[0].id:null;}
  if(isCharacter()&&query){const current=list.find(c=>c.id===selected),exact=current.poses.find(p=>matches(query,artTerms(p)));if(exact&&!matches(query,[current.name,...current.aliases]))poseId=exact.id;}
  for(const c of list){const card=btn('','card',()=>{selected=c.id;poseId=isCharacter()?c.poses[0].id:null;renderCards();if(matchMedia('(max-width:820px)').matches)$('#inspector').scrollIntoView({block:'start',behavior:'auto'});});card.setAttribute('aria-pressed',String(c.id===selected));const art=el('div','art');art.append(img(isCharacter()?c.poses[0].src:c.src,''));const subtitle=isCharacter()?c.poses.length+' '+(c.poses.length===1?'recorte':'recortes')+' · '+relatedEpisodes(data,c.id).length+' ep. etiquetados':'Episodio '+c.provenance.number+' · viñeta '+c.provenance.panel;card.append(art,el('strong','',isCharacter()?c.name:c.label),el('small','',subtitle));wrap.append(card);}renderInspector();
 }
 function renderInspector(){
  const c=data[collection].find(x=>x.id===selected),p=isCharacter()?c?.poses.find(x=>x.id===poseId):c,wrap=$('#inspector');if(!c||!p)return;wrap.hidden=false;wrap.replaceChildren();const related=isCharacter()?relatedEpisodes(data,c.id):[];
  const head=el('div','inspector-header'),headText=el('div');const count=isCharacter()?c.poses.length+' '+(c.poses.length===1?'recorte original':'recortes originales')+' · '+related.length+' episodios etiquetados':'Recorte original · '+p.kind;
  headText.append(el('h2','',isCharacter()?c.name:c.label),el('p','sub',count));head.append(headText);wrap.append(head);
  const hero=el('div','hero');const main=img(p.src,p.label+(isCharacter()?' de '+c.name:''));main.loading='eager';hero.append(main);wrap.append(hero);
  const row=el('div','hero-label');row.append(el('strong','',isCharacter()?p.label:'Origen del recorte'),el('span','kind',p.kind==='pieza'?'pieza · no es una pose':p.kind));wrap.append(row);
  const source=el('p','source');if(p.provenance){const e=data.episodes.find(e=>e.id===p.provenance.episode);source.textContent='Origen catalogado: episodio '+p.provenance.number+', viñeta '+p.provenance.panel+' · '+e.title+'.';wrap.append(source);const link=episodeLink(e,'Ver episodio de origen ↗');link.className='asset-link';wrap.append(link);}else{source.textContent='Recorte aprobado en el catálogo del editor. Origen del episodio aún no documentado.';wrap.append(source);}
  if(p.note)wrap.append(el('p','metadata-note',p.note));
  if(p.width&&p.height)wrap.append(el('p','notice',p.width+' × '+p.height+' px · tamaño del recorte original'));
  const ref=isCharacter()?poseRef(c,p):assetRef(collection,p),code=el('div','code'),status=el('p','','');status.id='copy-status';status.setAttribute('role','status');const refText=el('code','',ref);const copy=btn('Copiar referencia','',async()=>{try{await navigator.clipboard.writeText(ref);status.textContent='Referencia copiada.';}catch{status.textContent='No se pudo copiar automáticamente. Puedes seleccionar el texto.';}});code.append(refText,copy);wrap.append(code,status);
  if(!isCharacter()){const relatedAssets=el('section','section'),others=[...data.objects,...data.backgrounds].filter(x=>x.id!==p.id&&x.provenance?.episode===p.provenance?.episode);relatedAssets.append(el('h3','','Otros recursos de este episodio'));
   if(others.length)for(const o of others){const b=btn(o.label,'collapse',()=>{collection=data.objects.some(a=>a.id===o.id)?'objects':'backgrounds';query='';$('#search').value='';selected=o.id;updateNav();renderCards();});relatedAssets.append(b);}else relatedAssets.append(el('p','notice','No hay más objetos o fondos catalogados de este episodio.'));wrap.append(relatedAssets);return;}
  const groups=[['Poses y expresiones',c.poses.filter(p=>p.kind!=='pieza')],['Piezas aisladas',c.poses.filter(p=>p.kind==='pieza')]];
  for(const [title,variants] of groups){if(!variants.length)continue;const poses=el('section','section');poses.append(el('h3','',title+' · '+variants.length));const poseList=el('div','pose-list');for(const variant of variants){const choice=btn('','pose',()=>{poseId=variant.id;renderInspector();});choice.setAttribute('aria-pressed',String(variant.id===p.id));const thumb=el('div','thumb');thumb.append(img(variant.src,''));choice.append(thumb,el('span','',variant.label));poseList.append(choice);}poses.append(poseList);wrap.append(poses);}
  const episodeSection=el('section','section');episodeSection.append(el('h3','','Episodios donde aparece'),el('p','notice','Según las etiquetas editoriales. No indica cuántas veces se utilizó este recorte.'));if(related.length){const list=el('div','episodes');for(const e of related){const item=el('div','episode');item.append(el('b','',e.number==null?'—':'#'+String(e.number).padStart(2,'0')),episodeLink(e));list.append(item);}episodeSection.append(list);}else{episodeSection.append(el('p','empty','Aún no hay episodios publicados etiquetados con este personaje.'));}wrap.append(episodeSection);
 }
 $('#search').addEventListener('input',e=>{query=e.target.value;renderCards();});
 for(const button of document.querySelectorAll('[data-filter]'))button.addEventListener('click',()=>{filter=button.dataset.filter;for(const b of document.querySelectorAll('[data-filter]'))b.setAttribute('aria-pressed',String(b===button));renderCards();});
 for(const b of document.querySelectorAll('[data-collection]'))b.addEventListener('click',()=>{collection=b.dataset.collection;selected=null;poseId=null;updateNav();renderCards();});
 updateNav();renderCards();
}
if(typeof document!=='undefined')init();