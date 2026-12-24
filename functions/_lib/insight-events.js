import { analyticsDay } from './analytics.js';
export const channels = new Set(['instagram','facebook','whatsapp','search','shared','direct','other']);
export const stages = new Set(['arrival','open','eligible','finish','next','returned']);
const automated = /bot\b|crawler|spider|curl\/|wget\/|headlesschrome|lighthouse|facebookexternalhit|facebookcatalog|meta-external|slackbot/i;
export function allowed(request,env,flag) {
 const url=new URL(request.url);
 return request.method==='POST' && url.origin==='https://mandarinita.art' &&
   request.headers.get('Origin')===url.origin && request.headers.get('Sec-Fetch-Site')!=='cross-site' &&
   !automated.test(request.headers.get('User-Agent')||'') && request.headers.get('DNT')!=='1' &&
   request.headers.get('Sec-GPC')!=='1' && request.headers.get('Content-Type')?.split(';')[0]==='application/json' &&
   env[flag]==='true' && !!env.MANDARINITA_INBOX;
}
export const silent = () => new Response(null,{status:204,headers:{'Cache-Control':'no-store'}});
export async function smallJSON(request) {
 const reader=request.body?.getReader();if(!reader)return null;
 const chunks=[];let size=0;
 for(;;){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>512){await reader.cancel();return null;}chunks.push(value)}
 const bytes=new Uint8Array(size);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.byteLength}
 try{const v=JSON.parse(new TextDecoder().decode(bytes));return v&&typeof v==='object'&&!Array.isArray(v)?v:null}catch{return null}
}
export async function recordJourney(request,env) {
 if(!allowed(request,env,'JOURNEY_METRICS_ENABLED'))return silent();
 try{
 const v=await smallJSON(request);
 if(!v||Object.keys(v).length!==2||!channels.has(v.channel)||!stages.has(v.stage))return silent();
 await env.MANDARINITA_INBOX.prepare('INSERT INTO public_reader_journey_daily(day,channel,stage,events) VALUES(?,?,?,1) ON CONFLICT(day,channel,stage) DO UPDATE SET events=events+1').bind(analyticsDay(),v.channel,v.stage).run();
 }catch(err){console.error('journey metrics unavailable',{name:err?.name||'Error'})}
 return silent();
}
const products=new Set(['mug','hoodie','tote']), categories=new Set(['logo','personaje','episodio','sticker','objeto','frase']);
const assetId=/^[a-zA-Z0-9_-]{1,150}$/;
let catalog,expires=0;
async function publicMerchCatalog(env,request){
 if(!catalog||Date.now()>expires){
  expires=Date.now()+60000;
  catalog=(async()=>{
   if(!env.ASSETS?.fetch)return new Map();
   const r=await env.ASSETS.fetch(new Request(new URL('/merch-catalog.js',request.url)));
   if(!r.ok)return new Map();
   const content=await r.text();if(content.length>1000000)return new Map();
   const prefix='export const ART = ',i=content.indexOf(prefix);if(i<0)return new Map();
   // Only parse the exact JSON array written by the curated catalog, never evaluate JS.
   const end=content.lastIndexOf(';');if(end<i)return new Map();
   const list=JSON.parse(content.slice(i+prefix.length,end));
   if(!Array.isArray(list))return new Map();
   return new Map(list.filter(a=>assetId.test(a?.id||'')&&categories.has(a.category)).map(a=>[a.id,a]));
  })().catch(()=>new Map());
 }
 return catalog;
}
export async function recordMerchInterest(request,env) {
 if(!allowed(request,env,'MERCH_INSIGHTS_ENABLED'))return silent();
 try{
 const v=await smallJSON(request);
 if(!v||Object.keys(v).length!==2||!products.has(v.product)||!assetId.test(v.artId||''))return silent();
 const a=(await publicMerchCatalog(env,request)).get(v.artId);if(!a)return silent();
 const episodeId=/^ep-[a-zA-Z0-9_-]{1,96}$/.test(a.episodeId||'')?a.episodeId:null;
 await env.MANDARINITA_INBOX.prepare('INSERT INTO public_merch_interest_daily(day,product,art_id,art_category,episode_id,trials) VALUES(?,?,?,?,?,1) ON CONFLICT(day,product,art_id) DO UPDATE SET trials=trials+1').bind(analyticsDay(),v.product,a.id,a.category,episodeId).run();
 }catch(err){console.error('merch insight unavailable',{name:err?.name||'Error'})}
 return silent();
}
