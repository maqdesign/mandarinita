import { onRequestPost as receiveInquiry } from './inquiries.js';
import { json, isAuthConfigured } from '../_lib/session.js';
import { PRODUCTS, artFor, designError, quoteMessage, compositionFor } from '../../merch-model.js';

const PRODUCTION = new Set(['mandarinita.art','www.mandarinita.art']);
const CAN_ACCEPT = (url, env) => PRODUCTION.has(url.hostname) && env.MERCH_QUOTE_ENABLED==='true' &&
  !!env.MANDARINITA_INBOX && isAuthConfigured(env);
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export async function onRequestGet({request,env}){
  return json({ accepting: CAN_ACCEPT(new URL(request.url),env) });
}
export async function sendOwnerNotice(env,id,product,fetcher=fetch){
  // A fixed merchant recipient, never an arbitrary email supplied by the visitor.
  // The actual customer data stays in the authenticated inbox.
  if(env.MERCH_EMAIL_ENABLED!=='true'||!env.MERCH_EMAIL_TOKEN||
    !/^[a-f0-9]{32}$/i.test(env.MERCH_EMAIL_ACCOUNT||'')||
    !EMAIL.test(env.MERCH_EMAIL_FROM||'')||!EMAIL.test(env.MERCH_EMAIL_TO||'')){
    return 'Pendiente: correo no activado.';
  }
  const text='Nueva solicitud de mercancía: '+product+'\nCódigo: '+id+'\nRevisar en el buzón privado: https://mandarinita.art/admin-buzon.html';
  try{
    const r=await fetcher('https://api.cloudflare.com/client/v4/accounts/'+env.MERCH_EMAIL_ACCOUNT+'/email/sending/send',{
      method:'POST',headers:{Authorization:'Bearer '+env.MERCH_EMAIL_TOKEN,'Content-Type':'application/json'},
      body:JSON.stringify({to:env.MERCH_EMAIL_TO,from:env.MERCH_EMAIL_FROM,subject:'Mandarinita · Nueva solicitud de cotización',text}),
      signal:AbortSignal.timeout(7000)
    });
    const data=await r.json().catch(()=>({}));
    if(!r.ok||!data?.success)return 'Pendiente: el servicio de correo rechazó el aviso.';
    const result=data.result||{};
    if(result.delivered?.includes(env.MERCH_EMAIL_TO))return 'Aviso de correo: entregado según proveedor.';
    if(result.queued?.includes(env.MERCH_EMAIL_TO))return 'Aviso de correo: en cola del proveedor.';
    return 'Pendiente: correo aceptado sin confirmación de entrega.';
  }catch{return 'Pendiente: no se pudo confirmar el aviso por correo.'}
}
async function recordNotice(env,id,product){
  const outcome=await sendOwnerNotice(env,id,product);
  try {await env.MANDARINITA_INBOX.prepare('UPDATE inquiries SET message = message || ? WHERE id = ?').bind('\n\n'+outcome,id).run()}
  catch{console.error('Merch notice status unavailable',{id})}
}
export async function onRequestPost(context){
  const {request,env}=context;
  const url=new URL(request.url);
  if(request.headers.get('Origin')!==url.origin)return json({error:'Origen no permitido.'},403);
  if(!CAN_ACCEPT(url,env))return json({error:'El taller está en prueba. No recibe solicitudes reales todavía.'},503);
  if(request.headers.get('Content-Type')?.split(';')[0]!=='application/json')return json({error:'Formato no válido.'},415);
  if(Number(request.headers.get('Content-Length')||0)>12000)return json({error:'Solicitud demasiado larga.'},413);
  let body;
  try{
    const reader=request.body?.getReader();if(!reader)return json({error:'Solicitud no válida.'},400);
    let length=0;const chunks=[];
    for(;;){const {done,value}=await reader.read();if(done)break;length+=value.byteLength;
      if(length>12000){await reader.cancel();return json({error:'Solicitud demasiado larga.'},413)}chunks.push(value)}
    const bytes=new Uint8Array(length);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength}
    body=JSON.parse(new TextDecoder().decode(bytes));
  }catch{return json({error:'Solicitud no válida.'},400)}
  if(!body||typeof body!=='object'||Array.isArray(body))return json({error:'Solicitud no válida.'},400);
  const error=designError(body.design);
  if(error)return json({error},400);
  let message;
  try {message=quoteMessage(body.design,body)}catch(err){return json({error:err.message},400)}
  // Reuse production inbox's honeypot, consent, rate-limit, validation and UUID.
  const normalized={name:body.name,email:body.email,project:'Mercancía · '+PRODUCTS[body.design.product].label,
    message,website:body.website,consent:body.consent===true,startedAt:body.startedAt};
  const headers=new Headers(request.headers);headers.delete('Content-Length');
  const rewritten=new Request(request.url,{method:'POST',headers,body:JSON.stringify(normalized)});
  const art=artFor(body.design.artId), merchDesign={...body.design,category:art.category,episodeId:art.episodeId||null,composition:compositionFor(body.design)};
  let response;try{response=await receiveInquiry({...context,request:rewritten,merchDesign})}
  catch{console.error('Could not store merchandise request');return json({error:'No pudimos confirmar la recepción. Intenta de nuevo más tarde.'},503)}
  if(response.status===201){
    const result=await response.clone().json();
    if(typeof result.id==='string'){
      const pending=recordNotice(env,result.id,PRODUCTS[body.design.product].label);
      if(typeof context.waitUntil==='function')context.waitUntil(pending);else await pending;
    }
  }
  return response;
}
