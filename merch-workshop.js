import { ART, PRODUCTS, INITIAL, artFor, artLabel, geometry, designError, searchArt, designFromQuery } from './merch-model.js?v=3';
const restored=designFromQuery(location.search);
const d={...INITIAL,...restored};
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
  const b=document.createElement('button');b.type='button';b.className='art-card';b.dataset.artId=a.id;b.setAttribute('aria-pressed',String(a.id===d.artId));b.setAttribute('aria-label',artLabel(a));
  const sample=document.createElement('span');sample.className='art-sample';
  if(a.src){const img=document.createElement('img');img.src=a.thumb||a.src;img.alt='';img.loading='lazy';img.decoding='async';sample.append(img)}
  else{sample.classList.add('phrase');sample.textContent=a.text}
  const name=document.createElement('span');name.className='art-name';name.textContent=a.title;b.append(sample,name);
  if(a.number!=null){const s=document.createElement('small');s.textContent='Ep. '+a.number+(a.panel!=null?' · Viñeta '+a.panel:'');b.append(s)}
  b.onclick=()=>{d.artId=a.id;pressButtons('[data-art-id]','artId',d.artId);renderPreview()};return b;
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
function renderPhrase(a,rect){
  const [x,y,w,h]=rect,g=$('#preview-text');g.replaceChildren();
  const lines=phraseLines(a.text,16),maxLength=Math.max(...lines.map(l=>l.length),1);
  let fs=Math.min(48,w/(maxLength*.65),h/(lines.length*1.2));fs=Math.max(fs,5);
  for(let i=0;i<lines.length;i++){
    const text=document.createElementNS('http://www.w3.org/2000/svg','text');
    text.setAttribute('x',x+w/2);text.setAttribute('y',y+h/2+(i-(lines.length-1)/2)*fs*1.15);text.setAttribute('dominant-baseline','middle');text.setAttribute('text-anchor','middle');
    text.setAttribute('font-family','Fredoka, Work Sans, sans-serif');text.setAttribute('font-weight','600');text.setAttribute('font-size',fs);text.setAttribute('fill',d.color==='negro'?'#fffaf3':'#3b322b');
    text.textContent=lines[i];g.append(text);
  }
}
function setRect(node,rect){['x','y','width','height'].forEach((n,i)=>node.setAttribute(n,rect[i]))}
function renderPreview(){
  const p=PRODUCTS[d.product],a=artFor(d.artId);
  for(const g of all('[data-shape]'))g.style.display=g.dataset.shape===d.product?'':'none';
  all('.product-fill').forEach(n=>n.setAttribute('fill',p.colors[d.color]));all('.product-stroke').forEach(n=>n.setAttribute('stroke',p.colors[d.color]));
  setRect($('#print-zone'),p.zone);$('#print-zone').setAttribute('stroke',d.color==='negro'?'#fbf2dc':'#6f654f');$('#print-zone').style.display=guide?'':'none';
  const rect=geometry(d),im=$('#preview-art'),txt=$('#preview-text');
  if(a.src){im.setAttribute('href',a.src);setRect(im,rect);im.style.display='';txt.style.display='none'}else{im.removeAttribute('href');im.style.display='none';renderPhrase(a,rect);txt.style.display=''}
  $('#product-preview').setAttribute('aria-label',p.label+' '+d.color+' con '+artLabel(a)+', simulación.');
  $('#product-view-label').textContent=p.label+' · '+d.color;$('#preview-title-copy').textContent=artLabel(a);$('#preview-spec').textContent=d.quantity+' '+(d.quantity===1?'unidad':'unidades')+' · '+pretty(d.color)+(d.product==='hoodie'?' · '+d.size:'');
  $('#quote-summary').textContent=p.label+' · '+artLabel(a)+' · '+d.quantity+' '+(d.quantity===1?'unidad':'unidades')+(d.product==='hoodie'?' · Talla '+d.size:'');
  $('#placement-notice').textContent=d.scale===100?'Reduce el tamaño para desplazar el arte.':d.color==='negro'&&a.category==='logo'?'El logo conserva sus colores oficiales; confirmaremos el contraste de impresión.':'';
  $('#art-x').disabled=d.scale===100;$('#art-y').disabled=d.scale===100;
  $('#scale-value').textContent=d.scale+'%';$('#x-value').textContent=d.x===0?'Centro':Math.abs(d.x)+'% '+(d.x<0?'izquierda':'derecha');$('#y-value').textContent=d.y===0?'Centro':Math.abs(d.y)+'% '+(d.y<0?'arriba':'abajo');
}
for(const button of all('[data-product]')) button.onclick=()=>{
  d.product=button.dataset.product;const p=PRODUCTS[d.product];d.color=Object.keys(p.colors)[0];d.size=d.product==='hoodie'?'M':p.sizes[0];renderProductControls();renderPreview();
};
for(const button of all('[data-category]'))button.onclick=()=>{category=button.dataset.category;query.value='';limit=12;renderArt()};
query.oninput=()=>{limit=12;renderArt()};
$('#more-art').onclick=()=>{const old=artGrid.children.length;limit+=12;renderArt();if(artGrid.children[old])artGrid.children[old].focus()};
$('#quantity').oninput=e=>{d.quantity=Number(e.target.value);renderPreview()};
for(const [id,key] of [['#art-scale','scale'],['#art-x','x'],['#art-y','y']])$(id).oninput=e=>{d[key]=Number(e.target.value);renderPreview()};
$('#reset-placement').onclick=()=>{d.scale=75;d.x=d.y=0;$('#art-scale').value='75';$('#art-x').value=$('#art-y').value='0';renderPreview()};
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
    const payload={design:{...d},name:fields.name,email:fields.email,city:fields.city,notes:fields.notes,website:fields.website,consent:fields.consent==='on',startedAt};
    if(!accepting){message('Prueba correcta. Cuando se active el taller, se enviará al buzón privado de Mandarinita. No se enviaron datos.');return}
    const r=await fetch('/api/merch-quote',{method:'POST',credentials:'omit',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});const result=await r.json().catch(()=>({}));
    if(!r.ok||!result.id)throw new Error(result.error||'No pudimos confirmar la recepción. Revisa tu conexión y vuelve a intentar.');
    message('Solicitud recibida. Código: '+result.id+'. Te contactaremos por correo para cotizar.');form.reset();startedAt=Date.now();
  }catch(err){message(err.message||'No pudimos recibirla. Inténtalo de nuevo.','error')}
  finally{sending=false;send.disabled=false}
});
if(restored){query.value=artFor(d.artId).title;$('#quantity').value=String(d.quantity);$('#art-scale').value=String(d.scale);$('#art-x').value=String(d.x);$('#art-y').value=String(d.y)}
const expanded=$('#expanded-preview'),expandedStage=$('#expanded-stage');
$('#expand-preview').onclick=()=>{const copy=$('#product-preview').cloneNode(true);copy.removeAttribute('id');copy.querySelectorAll('[id]').forEach(n=>n.removeAttribute('id'));expandedStage.replaceChildren(copy);expanded.showModal();$('#close-preview').focus()};
$('#close-preview').onclick=()=>expanded.close();expanded.addEventListener('close',()=>{$('#expand-preview').focus()});
renderProductControls();renderArt();renderPreview();sessionMode();
