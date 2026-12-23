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
export function designError(d){
  if(!d||typeof d!=='object'||Array.isArray(d))return 'El diseño no es válido.';
  const p=PRODUCTS[d.product]; if(!p||!Object.hasOwn(PRODUCTS,d.product))return 'Elige un producto.';
  if(typeof d.artId!=='string'||!artFor(d.artId))return 'Elige una ilustración del catálogo.';
  if(!Object.hasOwn(p.colors,d.color))return 'Elige un color disponible en la simulación.';
  if(!p.sizes.includes(d.size))return 'Elige una talla.';
  if(!int(d.quantity,1,100))return 'Indica de 1 a 100 unidades.';
  if(!int(d.scale,35,100)||!int(d.x,-100,100)||!int(d.y,-100,100))return 'Ajustes de posición fuera de rango.';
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
    'Cantidad: '+d.quantity,'Composición: '+d.scale+'% · horizontal '+d.x+' · vertical '+d.y,
    'Ciudad/país: '+(city||'Por confirmar'),'Notas: '+(notes||'Sin notas'),
    'Simulación, no orden pagada. Confirmar arte de imprenta, disponibilidad, medidas, precio y envío con el cliente.'].join('\n');
}
export function normalizeQuery(v){return String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim()}
export function searchArt(category, query){
  const q=normalizeQuery(query);
  return ART.filter(a=>(category==='todo'||a.category===category)&&(!q||normalizeQuery([a.title,a.id,a.number!=null?'ep '+a.number:'',a.panel!=null?'viñeta '+a.panel:''].join(' ')).includes(q)));
}

export function designFromQuery(search){
  const q=new URLSearchParams(search);
  if(!q.has('art'))return null;
  const candidate={product:q.get('product'),artId:q.get('art'),color:q.get('color'),size:q.get('size'),
    quantity:Number(q.get('quantity')),scale:Number(q.get('scale')),x:Number(q.get('x')),y:Number(q.get('y'))};
  return designError(candidate)?null:candidate;
}
