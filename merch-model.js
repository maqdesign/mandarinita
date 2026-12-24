import {ART} from './merch-catalog.js';
export {ART};
export const PRODUCTS = {
  mug: {label:'Taza',colors:{crema:'#f8f1e7',blanco:'#ffffff',verde:'#bcc7a3'}, sizes:['Única'], zone:[115,138,230,168]},
  hoodie: {label:'Hoodie',colors:{crema:'#e9dfca',verde:'#c1caa6',negro:'#44413b'}, sizes:['XS','S','M','L','XL','2XL'], zone:[174,140,172,152]},
  tote: {label:'Totebag',colors:{natural:'#eadbbf',blanco:'#f5f4ee',verde:'#bdc8a9'},sizes:['Única'], zone:[156,130,208,206]}
};
const artIndex=new Map(ART.map(a=>[a.id,a]));
export const artFor=id=>artIndex.get(id)||null;
const int=(value,min,max)=>Number.isInteger(value)&&value>=min&&value<=max;
const strictText=v=>typeof v==='string'?v.trim():'';
export const INITIAL={product:'mug', artId:'char-mando-mandarinita', color:'crema', size:'Única', quantity:1, scale:75, x:0,y:0};
export const INKS={tinta:'#3b322b',blanco:'#fffaf3',mandarina:'#d94b00',hoja:'#42642c',azul:'#24587a'};
export const BACKGROUNDS={ninguno:'transparent',crema:'#fff3d7',mandarina:'#ffe0bd',hoja:'#e2edcc',cielo:'#daeef5'};
export const FONTS={redondo:'Fredoka, Work Sans, sans-serif',editorial:'Georgia, serif',limpio:'Work Sans, sans-serif'};
export const MAX_LAYERS=5;
export function defaultLayers(d){return [{kind:'art',artId:d.artId,scale:d.scale,x:d.x,y:d.y}];}
export function layersFor(d){return d.layers||defaultLayers(d);}
export function textPolicy(value){
  if(typeof value!=='string'||!value.trim()||value.length>80||/[\u0000-\u001f\u007f-\u009f]/.test(value))return 'Escribe una frase breve de 1 a 80 caracteres, sin saltos.';
  const t=normalizeQuery(value).replace(/[^\p{L}\p{N}]+/gu,' ');
  if(/\b(?:hitler|nazi|nazis|supremacia blanca|white supremacy|muerte a|kill all|exterminar a|vota por|vote for|partido politico|campana electoral|jesucristo|jesus christ|satanas|satan|coran|quran|aleluya|hallelujah)\b/u.test(t))return 'La frase podría incumplir las reglas de personalización. Elige otra; todas las solicitudes se revisan.';
  return '';
}
export function layerError(layer){
  if(!layer||typeof layer!=='object'||Array.isArray(layer))return 'Capa inválida.';
  if(!int(layer.scale,35,100)||!int(layer.x,-100,100)||!int(layer.y,-100,100))return 'Ajustes de capa fuera de rango.';
  if(layer.kind==='art')return typeof layer.artId==='string'&&artFor(layer.artId)?'':'Elige una ilustración válida.';
  if(layer.kind!=='text'||!Object.hasOwn(INKS,layer.ink)||!Object.hasOwn(FONTS,layer.font))return 'Estilo de texto inválido.';
  return textPolicy(layer.text);
}
export function compositionFor(d){
  return {background:d.background||'ninguno',layers:layersFor(d).map(l=>l.kind==='art'?{kind:'art',artId:l.artId,scale:l.scale,x:l.x,y:l.y}:{kind:'text',text:l.text.trim(),ink:l.ink,font:l.font,scale:l.scale,x:l.x,y:l.y})};
}
export function designError(d){
  if(!d||typeof d!=='object'||Array.isArray(d))return 'El diseño no es válido.';
  const p=PRODUCTS[d.product]; if(!p||!Object.hasOwn(PRODUCTS,d.product))return 'Elige un producto.';
  if(typeof d.artId!=='string'||!artFor(d.artId))return 'Elige una ilustración del catálogo.';
  if(!Object.hasOwn(p.colors,d.color))return 'Elige un color disponible en la simulación.';
  if(!p.sizes.includes(d.size))return 'Elige una talla.';
  if(!int(d.quantity,1,100))return 'Indica de 1 a 100 unidades.';
  if(!int(d.scale,35,100)||!int(d.x,-100,100)||!int(d.y,-100,100))return 'Ajustes de posición fuera de rango.';
  if(d.background!==undefined&&!Object.hasOwn(BACKGROUNDS,d.background))return 'Fondo no disponible.';
  if(d.layers!==undefined){
    if(!Array.isArray(d.layers)||d.layers.length<1||d.layers.length>MAX_LAYERS)return 'Combina hasta cinco capas.';
    for(const l of d.layers){const error=layerError(l);if(error)return error;}
    const first=d.layers.find(l=>l.kind==='art');
    if(!first||first.artId!==d.artId||first.scale!==d.scale||first.x!==d.x||first.y!==d.y)return 'La composición necesita al menos una ilustración.';
  }
  return '';
}
export function artLabel(a){
  return a.number!=null?(a.category==='frase'?'Ep. '+a.number+' · '+a.title:'Ep. '+a.number+' · '+a.title+' · Viñeta '+a.panel):a.title;
}
export function geometry(d){
  const [x,y,w,h]=PRODUCTS[d.product].zone;
  const vw=w*d.scale/100,vh=h*d.scale/100;
  return [x+(w-vw)/2+d.x/100*(w-vw)/2,y+(h-vh)/2+d.y/100*(h-vh)/2,vw,vh];
}
export function quoteMessage(d,body){
  const bad=designError(d);if(bad)throw Error(bad);
  const a=artFor(d.artId),p=PRODUCTS[d.product],notes=strictText(body.notes),city=strictText(body.city);
  if(notes.length>700||city.length>100)throw Error('Revisa la longitud de tus datos.');
  return ['Solicitud de cotización — Taller de mercancía',
    'Producto: '+p.label, 'Arte: '+artLabel(a),'Referencia: '+a.id,'Color: '+d.color,'Talla: '+d.size,
    'Cantidad: '+d.quantity,'Composición: fondo '+compositionFor(d).background,
    ...layersFor(d).map((l,i)=>'Capa '+(i+1)+': '+(l.kind==='art'?artLabel(artFor(l.artId)):'Texto: '+l.text+' · '+l.ink+' · '+l.font)+' · '+l.scale+'% · H '+l.x+' · V '+l.y),
    'Revisión humana de arte y frases pendiente; no se autoriza impresión automática.',
    'Ciudad/país: '+(city||'Por confirmar'),'Notas: '+(notes||'Sin notas'),
    'Simulación, no orden pagada. Confirmar arte de imprenta, disponibilidad, medidas, precio y envío con el cliente.'].join('\n');
}
export function normalizeQuery(v){return String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim()}
export function searchArt(category, query){
  const q=normalizeQuery(query);
  return ART.filter(a=>(category==='todo'||a.category===category)&&(!q||normalizeQuery([a.title,a.id,a.number!=null?'ep '+a.number:'',a.panel!=null?'viñeta '+a.panel:''].join(' ')).includes(q)));
}

export function designFromQuery(search,fragment=''){
  const q=new URLSearchParams(search);
  if(!q.has('art'))return null;
  const candidate={product:q.get('product'),artId:q.get('art'),color:q.get('color'),size:q.get('size'),
    quantity:Number(q.get('quantity')),scale:Number(q.get('scale')),x:Number(q.get('x')),y:Number(q.get('y'))};
  if(fragment.startsWith('#composicion=')){try {const c=JSON.parse(decodeURIComponent(fragment.slice('#composicion='.length)));candidate.layers=c.layers;candidate.background=c.background;}catch{return null}}
  return designError(candidate)?null:candidate;
}

// Drafts contain only the design. Contact, consent and notes never enter storage.
export const DRAFT_KEY='mandarinita-merch-design-v1';
export function serializeDraft(d){
  if(designError(d))return null;
  const {product,artId,color,size,quantity,scale,x,y}=d;
  return JSON.stringify({version:1,design:{product,artId,color,size,quantity,scale,x,y,...compositionFor(d)}});
}
export function parseDraft(raw){
  try{
    const saved=JSON.parse(raw);
    if(saved?.version!==1||designError(saved.design))return null;
    const {product,artId,color,size,quantity,scale,x,y}=saved.design;
    return {product,artId,color,size,quantity,scale,x,y,...compositionFor(saved.design)};
  }catch{return null}
}
export function dragPosition(layer,zone,dx,dy){
  const [, ,w,h]=zone,freeX=w*(1-layer.scale/100)/2,freeY=h*(1-layer.scale/100)/2;
  const clamp=n=>Math.max(-100,Math.min(100,Math.round(n)));
  return {x:freeX>0?clamp(layer.x+dx/freeX*100):layer.x,y:freeY>0?clamp(layer.y+dy/freeY*100):layer.y};
}
