import { ART, PRODUCTS, INITIAL, artFor, artLabel, geometry, designError, searchArt, designFromQuery, layersFor, compositionFor, layerError, textPolicy, INKS, BACKGROUNDS, FONTS, MAX_LAYERS, DRAFT_KEY, serializeDraft, parseDraft, dragPosition } from './merch-model.js?v=7';
const restored=designFromQuery(location.search,location.hash);
const d={...INITIAL,...restored};
d.layers=layersFor(d).map(l=>({...l}));d.background=d.background||'ninguno';let active=0;
const $=s=>document.querySelector(s);
const all=s=>Array.from(document.querySelectorAll(s));
const form=$('#merch-form'),status=$('#quote-status'),send=$('#quote-send');
const artGrid=$('#art-results'),query=$('#art-search');
let category=artFor(d.artId)?.category||'personaje',limit=12,guide=true,startedAt=Date.now(),sending=false,accepting=false;
const artNotes={
  personaje:'Retratos originales del archivo. El acabado como sticker se revisará antes de imprimir.',
  episodio:'Viñetas publicadas. La vista conserva el arte completo; la versión final de impresión se confirma aparte.',
  logo:'El logotipo oficial de Mandarinita, sin modificar sus colores ni proporciones.',
  sticker:'Portadas públicas de los siete paquetes de stickers. Confirma el sticker individual en las notas si lo prefieres.',
  objeto:'Viñetas con objetos del episodio 85. El recorte de cada objeto para sticker queda sujeto a revisión de arte.',
  frase:'Títulos originales de los episodios, compuestos como texto para la simulación. No son frases inventadas.'
};
function pressButtons(selector,key,val){all(selector).forEach(b=>b.setAttribute('aria-pressed',String(b.dataset[key]===val)))}
const pretty=(v)=>v[0].toUpperCase()+v.slice(1);
function renderProductControls(){
  const p=PRODUCTS[d.product];pressButtons('[data-product]','product',d.product);
  const colors=$('#product-colors');colors.replaceChildren();
  for(const [name,color] of Object.entries(p.colors)){
    const b=document.createElement('button');b.type='button';b.title=pretty(name);b.setAttribute('aria-label',pretty(name));b.setAttribute('aria-pressed',String(name===d.color));
    const swatch=document.createElement('span');swatch.style.setProperty('--swatch',color);swatch.setAttribute('aria-hidden','true');b.append(swatch);
    b.onclick=()=>{d.color=name;renderProductControls();renderPreview();colors.querySelector('[aria-pressed="true"]').focus()};
    colors.append(b);
  }
  const size=$('#product-size');size.replaceChildren(...p.sizes.map(s=>{const o=document.createElement('option');o.value=s;o.textContent=s;return o}));size.value=d.size;
  size.onchange=()=>{d.size=size.value;renderPreview()};
}
function card(a){
  const b=document.createElement('button');b.type='button';b.className='art-card';b.dataset.artId=a.id;b.setAttribute('aria-pressed',String(d.layers.some(l=>l.kind==='art'&&l.artId===a.id)));b.setAttribute('aria-label',artLabel(a));
  const sample=document.createElement('span');sample.className='art-sample';
  if(a.src){const img=document.createElement('img');img.src=a.thumb||a.src;img.alt='';img.loading='lazy';img.decoding='async';img.addEventListener('error',()=>{if(!img.dataset.retried){img.dataset.retried='1';img.src=(a.thumb||a.src)+'?retry=1'}else{img.hidden=true;sample.textContent='Arte disponible para vista previa';sample.classList.add('phrase')} });sample.append(img)}
  else{sample.classList.add('phrase');sample.textContent=a.text}
  const name=document.createElement('span');name.className='art-name';name.textContent=a.title;b.append(sample,name);
  if(a.number!=null){const s=document.createElement('small');s.textContent='Ep. '+a.number+(a.panel!=null?' · Viñeta '+a.panel:'');b.append(s)}
  b.onclick=event=>{
    const found=d.layers.findIndex(l=>l.kind==='art'&&l.artId===a.id);
    if(found>=0)active=found;
    else if(d.layers.length<MAX_LAYERS){const first=d.layers.length===1&&d.layers[0].scale===75&&d.layers[0].x===0&&d.layers[0].y===0;if(first)Object.assign(d.layers[0],{scale:55,x:-85,y:-35});d.layers.push({kind:'art',artId:a.id,scale:50,x:85,y:-35});active=d.layers.length-1}
    else{$('#layer-status').textContent='Hasta cinco capas. Elimina una para agregar esta.';return}
    refreshLayers();renderPreview();all('[data-art-id]').forEach(n=>n.setAttribute('aria-pressed',String(d.layers.some(l=>l.kind==='art'&&l.artId===n.dataset.artId))));
    if(event.isTrusted)window.MandarinitaAudience?.artTrial(d.product,a.id);
  };return b;
}
function renderArt(){
  pressButtons('[data-category]','category',category);$('#art-note').textContent=artNotes[category];
  const results=searchArt(category,query.value);artGrid.replaceChildren(...results.slice(0,limit).map(card));$('#art-empty').hidden=results.length!==0;
  $('#more-art').hidden=results.length<=limit;$('#more-art').textContent='Ver más ('+(Math.max(0,results.length-limit))+' disponibles)';
}
function phraseLines(text,max=18){
  const words=text.split(/\s+/),lines=[];
  let line='';
  for(const word of words){if(line&&line.length+word.length+1>max){lines.push(line);line=''}line+=(line?' ':'')+word}
  if(line)lines.push(line);return lines;
}
const NS='http://www.w3.org/2000/svg';
function svg(tag,attrs={},parent){const el=document.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,String(v));if(parent)parent.append(el);return el}
function renderPhrase(value,rect,g,ink,font){
  const [x,y,w,h]=rect,lines=phraseLines(value,16),maxLength=Math.max(...lines.map(l=>l.length),1);
  let fs=Math.min(48,w/(maxLength*.65),h/(lines.length*1.2));fs=Math.max(fs,5);
  for(let i=0;i<lines.length;i++)svg('text',{x:x+w/2,y:y+h/2+(i-(lines.length-1)/2)*fs*1.15,'dominant-baseline':'middle','text-anchor':'middle','font-family':font,'font-weight':600,'font-size':fs,fill:ink},g).textContent=lines[i];
}
function rectAttrs([x,y,width,height]){return{x,y,width,height}}
function setRect(node,rect){for(const [k,v] of Object.entries(rectAttrs(rect)))node.setAttribute(k,v)}
function syncPrimary(){const l=d.layers.find(v=>v.kind==='art');Object.assign(d,{artId:l.artId,scale:l.scale,x:l.x,y:l.y})}
function layerName(l){return l.kind==='text'?(l.text.trim()||'Texto nuevo'):artLabel(artFor(l.artId))}
function layerIcon(type){const svgEl=svg('svg',{width:19,height:19,viewBox:'0 0 24 24',fill:'none','aria-hidden':'true'});svg('path',{d:{up:'m6 15 6-6 6 6',down:'m6 9 6 6 6-6',remove:'M5 7h14M9 7V4h6v3m2 0-1 13H8L7 7m4 3v7m2-7v7'}[type],stroke:'currentColor','stroke-width':1.8,'stroke-linecap':'round','stroke-linejoin':'round'},svgEl);return svgEl}
function refreshLayers(){
  $('#composition-count').textContent=d.layers.length+' '+(d.layers.length===1?'capa':'capas')+' · Editar';
  const list=$('#layer-list');list.replaceChildren();
  d.layers.forEach((l,i)=>{
    const row=document.createElement('div');row.className='layer-row';row.dataset.active=String(i===active);
    const select=document.createElement('button');select.type='button';select.className='layer-select';select.setAttribute('aria-pressed',String(i===active));
    const badge=document.createElement('span');badge.className='layer-number';badge.textContent=String(i+1);
    const title=document.createElement('span');title.textContent=layerName(l);title.dataset.layerName=String(i);select.append(badge,title);select.onclick=()=>{active=i;refreshLayers();renderPreview();list.children[i].querySelector('.layer-select').focus()};row.append(select);
    for(const [action,label,disabled] of [['up','Traer hacia delante',i===d.layers.length-1],['down','Enviar hacia atrás',i===0],['remove','Eliminar capa',l.kind==='art'&&d.layers.filter(v=>v.kind==='art').length===1]]){
      const b=document.createElement('button');b.type='button';b.className='layer-action';b.title=label;b.setAttribute('aria-label',label+': '+layerName(l));b.disabled=disabled;b.append(layerIcon(action));
      b.onclick=()=>{if(action==='remove'){d.layers.splice(i,1);active=Math.min(active,d.layers.length-1)}else{const j=i+(action==='up'?1:-1);[d.layers[i],d.layers[j]]=[d.layers[j],d.layers[i]];active=j}refreshLayers();renderArt();renderPreview();list.children[active].querySelector('.layer-select').focus()};row.append(b);
    }list.append(row);
  });
  $('#background').value=d.background;$('#add-text').disabled=d.layers.length>=MAX_LAYERS;
  const l=d.layers[active];$('#text-controls').hidden=l.kind!=='text';
  if(l.kind==='text'){$('#custom-text').value=l.text;$('#text-ink').value=l.ink;$('#text-font').value=l.font;}const err=l.kind==='text'?textPolicy(l.text):'';$('#custom-text').setCustomValidity(err);$('#custom-text').setAttribute('aria-invalid',String(!!err));
  $('#art-scale').value=l.scale;$('#art-x').value=l.x;$('#art-y').value=l.y;syncPrimary();
  $('#layer-status').textContent=d.layers.length+' de '+MAX_LAYERS+' capas · la última queda delante.';
}
function updateText(){
  const l=d.layers[active];l.text=$('#custom-text').value;
  const err=textPolicy(l.text);$('#custom-text').setCustomValidity(err);$('#custom-text').setAttribute('aria-invalid',String(!!err));
  const label=$('[data-layer-name="'+active+'"]');if(label){label.textContent=layerName(l);const row=label.closest('.layer-row');for(const [i,b] of Array.from(row.querySelectorAll('.layer-action')).entries())b.setAttribute('aria-label',['Traer hacia delante','Enviar hacia atrás','Eliminar capa'][i]+': '+layerName(l));}
  $('#layer-status').textContent=err||'Frase lista para revisión humana.';renderPreview();
}
$('#composition-count').onclick=()=>{$('#composicion').scrollIntoView({block:'start'});$('#background').focus({preventScroll:true})};
$('#background').onchange=e=>{d.background=e.target.value;renderPreview()};
$('#add-text').onclick=()=>{if(d.layers.length>=MAX_LAYERS)return;d.layers.push({kind:'text',text:'Exprime el día',ink:'tinta',font:'redondo',scale:35,x:0,y:100});active=d.layers.length-1;refreshLayers();renderPreview();$('#custom-text').focus();$('#custom-text').select()};
$('#custom-text').oninput=updateText;
$('#text-ink').onchange=e=>{d.layers[active].ink=e.target.value;renderPreview()};
$('#text-font').onchange=e=>{d.layers[active].font=e.target.value;renderPreview()};
const PHOTO={mug:{zone:[118,128,211,202],transform:'translate(68 -195) scale(.76)'},hoodie:{zone:[188,143,143,115],transform:'translate(-162 -47) scale(.55)'},tote:{zone:[163,176,194,167],transform:'translate(-420 -30) scale(.53)'}};
let photoReady=false,activeZone=null,drag=null;
const mockAsset=new Image();mockAsset.onload=()=>{photoReady=true;renderPreview()};mockAsset.onerror=()=>{photoReady=false;renderPreview()};mockAsset.src='/assets/merch-blank-studio.png';
function drawPhoto(p){
  const scene=$('#photo-scene');scene.replaceChildren();if(!photoReady)return p;
  const spec=PHOTO[d.product];
  svg('rect',{x:0,y:0,width:520,height:410,fill:'#faeedf'},scene);
  const g=svg('g',{transform:spec.transform,'clip-path':'url(#crop-'+d.product+')'},scene);
  svg('use',{href:'#mock-photo'},g);
  const rgb=p.colors[d.color].slice(1).match(/../g).map(v=>parseInt(v,16));
  const base=d.product==='mug'?[248,241,231]:d.product==='hoodie'?[233,223,202]:[234,219,191];
  const ratio=rgb.map((v,i)=>Math.min(1.18,v/base[i]));
  $('#tint-matrix').setAttribute('values',ratio[0]+' 0 0 0 0  0 '+ratio[1]+' 0 0 0  0 0 '+ratio[2]+' 0 0  0 0 0 1 0');
  if(d.color!==(d.product==='tote'?'natural':'crema'))svg('use',{href:'#mock-photo','clip-path':'url(#tint-'+d.product+')',filter:'url(#photo-tint)'},g);
  return {...p,zone:spec.zone};
}
function layerGeometry(l,zone){const[x,y,w,h]=zone,vw=w*l.scale/100,vh=h*l.scale/100;return [x+(w-vw)/2+l.x/100*(w-vw)/2,y+(h-vh)/2+l.y/100*(h-vh)/2,vw,vh]}
function renderSurface(p){
  const flat=$('#flat-composition'),clips=$('#surface-clips'),surface=$('#surface-print'),finish=$('#surface-finish');
  flat.replaceChildren();clips.replaceChildren();surface.replaceChildren();finish.replaceChildren();
  const [zx,zy,zw,zh]=p.zone;
  if(d.background!=='ninguno')svg('rect',{...rectAttrs(p.zone),rx:4,fill:BACKGROUNDS[d.background]},flat);
  for(const l of d.layers){
    if(layerError(l))continue;
    const rect=layerGeometry(l,p.zone);
    if(l.kind==='text')renderPhrase(l.text,rect,flat,INKS[l.ink],FONTS[l.font]);
    else {const a=artFor(l.artId);if(a.src)svg('image',{href:a.src,...rectAttrs(rect),preserveAspectRatio:'xMidYMid meet'},flat);else renderPhrase(a.text,rect,flat,d.color==='negro'?'#fffaf3':'#3b322b',FONTS.redondo)}
  }
  // Map the actual flat art to a cylindrical or subtly folded surface via narrow affine strips. No AI redraw.
  const N=32,cx=zx+zw/2,project=t=>d.product==='mug'?(Math.sin(t*1.05)/Math.sin(1.05)):t+Math.sin(t*7)*.009;
  for(let i=0;i<N;i++){
    const x0=zx+zw*i/N,x1=zx+zw*(i+1)/N,t0=(x0-cx)/(zw/2),t1=(x1-cx)/(zw/2);
    const dx0=cx+project(t0)*zw/2,dx1=cx+project(t1)*zw/2,k=(dx1-dx0)/(x1-x0);
    const vertical=t=>d.product==='mug'?5*(1-Math.cos(t*1.04)):Math.sin(t*8)*1.4;
    const dy0=vertical(t0),dy1=vertical(t1),skew=(dy1-dy0)/(x1-x0);
    const id='slice-'+i,clip=svg('clipPath',{id,clipPathUnits:'userSpaceOnUse'},clips);
    svg('rect',{x:dx0-.48,y:zy-2,width:dx1-dx0+.96,height:zh+10},clip);
    const g=svg('g',{'clip-path':'url(#'+id+')'},surface);
    svg('use',{href:'#flat-composition',transform:'matrix('+k+' '+skew+' 0 1 '+(dx0-k*x0)+' '+(dy0-skew*x0)+')'},g);
  }
  // Surface sheen follows the printed alpha (not an opaque box around the design).
  const mask=svg('mask',{id:'ink-mask',maskUnits:'userSpaceOnUse',x:0,y:0,width:520,height:410,style:'mask-type:alpha'},clips);svg('use',{href:'#surface-print'},mask);
  svg('rect',{...rectAttrs(p.zone),height:zh+8,fill:d.product==='mug'?'url(#mug-shade)':'url(#cloth-shade)',opacity:d.product==='mug'?.43:.33,mask:'url(#ink-mask)'},finish);
  if(d.product!=='mug')svg('rect',{...rectAttrs(p.zone),height:zh+8,fill:'url(#weave)',opacity:.22,mask:'url(#ink-mask)'},finish);
}
function renderPreview(){
  syncPrimary();let p=PRODUCTS[d.product];const a=artFor(d.artId),l=d.layers[active];
  for(const g of all('[data-shape]'))g.style.display=!photoReady&&g.dataset.shape===d.product?'':'none';
  all('.product-fill').forEach(n=>n.setAttribute('fill',p.colors[d.color]));all('.product-stroke').forEach(n=>n.setAttribute('stroke',p.colors[d.color]));
  p=drawPhoto(p);activeZone=p.zone;setRect($('#drag-layer'),layerGeometry(l,p.zone));$('#drag-layer').style.display=l.scale===100||layerError(l)?'none':'';setRect($('#print-zone'),p.zone);$('#print-zone').setAttribute('stroke',d.color==='negro'?'#fbf2dc':'#6f654f');$('#print-zone').style.display=guide?'':'none';
  renderSurface(p);
  if(photoReady&&d.product==='hoodie'){
    const finish=$('#surface-finish'),defs=$('#surface-clips'),cord=svg('clipPath',{id:'hood-cords'},defs);
    svg('path',{d:'M744 285 Q752 302 749 374 L749 466 L741 468 L739 374 Q743 315 737 289 Z M795 285 Q803 300 803 374 L804 466 L795 468 L793 374 Q797 316 790 289 Z'},cord);
    const g=svg('g',{transform:PHOTO.hoodie.transform,'clip-path':'url(#hood-cords)'},finish);svg('use',{href:'#mock-photo',filter:d.color==='crema'?'none':'url(#photo-tint)'},g);
  }
  $('#product-preview').setAttribute('aria-label',p.label+' '+d.color+' con '+d.layers.length+(d.layers.length===1?' capa':' capas')+', simulación.');
  $('#product-view-label').textContent=p.label+' · '+d.color;$('#preview-title-copy').textContent=d.layers.length===1?artLabel(a):'Tu mezcla · '+d.layers.length+' capas';$('#preview-spec').textContent=d.quantity+' '+(d.quantity===1?'unidad':'unidades')+' · '+pretty(d.color)+(d.product==='hoodie'?' · '+d.size:'');
  $('#quote-summary').textContent=p.label+' · '+d.layers.length+' '+(d.layers.length===1?'capa':'capas')+' · '+d.quantity+' '+(d.quantity===1?'unidad':'unidades')+(d.product==='hoodie'?' · Talla '+d.size:'');
  $('#placement-notice').textContent=l.scale===100?'Reduce el tamaño para desplazar esta capa.':'';
  $('#art-x').disabled=l.scale===100;$('#art-y').disabled=l.scale===100;
  $('#scale-value').textContent=l.scale+'%';$('#x-value').textContent=l.x===0?'Centro':Math.abs(l.x)+'% '+(l.x<0?'izquierda':'derecha');$('#y-value').textContent=l.y===0?'Centro':Math.abs(l.y)+'% '+(l.y<0?'arriba':'abajo');
}
// Only the selected layer catches the gesture. The rest of the preview remains scrollable.
const dragTarget=$('#drag-layer'),previewSvg=$('#product-preview');
function svgPoint(e){
  const matrix=previewSvg.getScreenCTM();if(!matrix)return null;
  return new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse());
}
dragTarget.addEventListener('pointerdown',e=>{
  if(!e.isPrimary||e.button!==0||!activeZone||d.layers[active].scale===100)return;
  const start=svgPoint(e);if(!start)return;
  drag={id:e.pointerId,start,layer:d.layers[active],initial:{...d.layers[active]},zone:[...activeZone]};
  dragTarget.setPointerCapture(e.pointerId);dragTarget.classList.add('dragging');e.preventDefault();
});
dragTarget.addEventListener('pointermove',e=>{
  if(!drag||e.pointerId!==drag.id)return;
  const p=svgPoint(e);if(!p)return;
  Object.assign(drag.layer,dragPosition(drag.initial,drag.zone,p.x-drag.start.x,p.y-drag.start.y));
  $('#art-x').value=drag.layer.x;$('#art-y').value=drag.layer.y;renderPreview();e.preventDefault();
});
function finishDrag(e){if(drag?.id!==e.pointerId)return;drag=null;dragTarget.classList.remove('dragging');}
for(const event of ['pointerup','pointercancel','lostpointercapture'])dragTarget.addEventListener(event,finishDrag);
const draftStatus=$('#draft-status'),restoreButton=$('#restore-design');
function getSavedDesign(){try{return parseDraft(localStorage.getItem(DRAFT_KEY))}catch{return null}}
restoreButton.disabled=!getSavedDesign();
$('#save-design').onclick=()=>{
  const raw=serializeDraft(d);if(!raw){draftStatus.textContent='Revisa el diseño antes de guardarlo.';return;}
  try{localStorage.setItem(DRAFT_KEY,raw);restoreButton.disabled=false;draftStatus.textContent='Guardado en este dispositivo.';}
  catch{draftStatus.textContent='No pudimos guardar en este navegador.';}
};
restoreButton.onclick=()=>{
  const saved=getSavedDesign();if(!saved){restoreButton.disabled=true;draftStatus.textContent='No hay un diseño guardado.';return;}
  Object.assign(d,saved);active=0;category=artFor(d.artId).category;query.value='';limit=12;
  $('#quantity').value=d.quantity;renderProductControls();renderArt();refreshLayers();renderPreview();
  draftStatus.textContent='Diseño recuperado.';
};
for(const button of all('[data-product]')) button.onclick=event=>{
  d.product=button.dataset.product;const p=PRODUCTS[d.product];d.color=Object.keys(p.colors)[0];d.size=d.product==='hoodie'?'M':p.sizes[0];renderProductControls();renderPreview();
  if(event.isTrusted)for(const layer of d.layers)if(layer.kind==='art')window.MandarinitaAudience?.artTrial(d.product,layer.artId);
};
for(const button of all('[data-category]'))button.onclick=()=>{category=button.dataset.category;query.value='';limit=12;renderArt()};
query.oninput=()=>{limit=12;renderArt()};
$('#more-art').onclick=()=>{const old=artGrid.children.length;limit+=12;renderArt();if(artGrid.children[old])artGrid.children[old].focus()};
$('#quantity').oninput=e=>{d.quantity=Number(e.target.value);renderPreview()};
for(const [id,key] of [['#art-scale','scale'],['#art-x','x'],['#art-y','y']])$(id).oninput=e=>{d.layers[active][key]=Number(e.target.value);renderPreview()};
$('#reset-placement').onclick=()=>{Object.assign(d.layers[active],{scale:75,x:0,y:0});$('#art-scale').value='75';$('#art-x').value=$('#art-y').value='0';renderPreview()};
$('#toggle-guide').onclick=e=>{guide=!guide;e.currentTarget.setAttribute('aria-pressed',String(guide));e.currentTarget.textContent=guide?'Ocultar área de impresión':'Mostrar área de impresión';renderPreview()};
function message(text,kind='info'){status.textContent=text;status.dataset.kind=kind}
async function sessionMode(){
  try{const r=await fetch('/api/merch-quote',{cache:'no-store',credentials:'omit'});if(r.ok){const data=await r.json();accepting=data.accepting===true;}}
  catch{}
  $('#merch-mode').textContent=accepting?'Simulación · solicita una cotización sin pagar. Disponibilidad y precio por confirmar.':'Vista de prueba · puedes personalizar y simular la solicitud. No se envía correo ni se registra un pedido.';
  send.textContent=accepting?'Enviar solicitud de cotización':'Probar solicitud (sin enviar)';
}
form.addEventListener('submit',async e=>{
  e.preventDefault();if(sending)return;
  const bad=designError(d);if(bad){message(bad,'error');$('#quantity').reportValidity();return}
  if(!form.reportValidity())return;
  if(Date.now()-startedAt<1800){message('Espera un momento antes de enviar.','error');return}
  const fields=Object.fromEntries(new FormData(form));
  sending=true;send.disabled=true;message(accepting?'Enviando solicitud…':'Comprobando el formulario…');
  try{
    const payload={design:{...d,...compositionFor(d)},name:fields.name,email:fields.email,city:fields.city,notes:fields.notes,website:fields.website,consent:fields.consent==='on',startedAt};
    if(!accepting){message('Prueba correcta. Cuando se active el taller, se enviará al buzón privado de Mandarinita. No se enviaron datos.');return}
    const r=await fetch('/api/merch-quote',{method:'POST',credentials:'omit',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});const result=await r.json().catch(()=>({}));
    if(!r.ok||!result.id)throw new Error(result.error||'No pudimos confirmar la recepción. Revisa tu conexión y vuelve a intentar.');
    message('Solicitud recibida. Código: '+result.id+'. Te contactaremos por correo para cotizar.');form.reset();startedAt=Date.now();
  }catch(err){message(err.message||'No pudimos recibirla. Inténtalo de nuevo.','error')}
  finally{sending=false;send.disabled=false}
});
if(restored){$('#quantity').value=String(d.quantity);$('#art-scale').value=String(d.scale);$('#art-x').value=String(d.x);$('#art-y').value=String(d.y)}
const expanded=$('#expanded-preview'),expandedStage=$('#expanded-stage');
$('#expand-preview').onclick=()=>{const copy=$('#product-preview').cloneNode(true);copy.removeAttribute('id');copy.querySelector('#drag-layer')?.remove();const ids=new Map();copy.querySelectorAll('[id]').forEach(n=>{ids.set(n.id,'large-'+n.id);n.id='large-'+n.id});copy.querySelectorAll('*').forEach(n=>{for(const attr of Array.from(n.attributes)){let v=attr.value;if(attr.name==='href'&&v.startsWith('#')&&ids.has(v.slice(1)))n.setAttribute(attr.name,'#'+ids.get(v.slice(1)));else if(v.includes('url(#'))n.setAttribute(attr.name,v.replace(/url\(#([^)]+)\)/g,(m,id)=>ids.has(id)?'url(#'+ids.get(id)+')':m));}});expandedStage.replaceChildren(copy);expanded.showModal();$('#close-preview').focus()};
$('#close-preview').onclick=()=>expanded.close();expanded.addEventListener('close',()=>{$('#expand-preview').focus()});
renderProductControls();renderArt();refreshLayers();renderPreview();sessionMode();
