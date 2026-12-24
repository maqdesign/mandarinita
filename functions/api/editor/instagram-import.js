import { isAllowedEmail, readSession } from '../../_lib/session.js';

// Same account, API version and production-only secret as the configured publisher.
// This route never issues Meta writes or writes to any Cloudflare storage.
const GRAPH = 'https://graph.facebook.com/v27.0/';
const ACCOUNT = '17841401877310483';
const ORIGIN = 'https://mandarinita.art';
const HEADERS = {
  'Cache-Control': 'private, no-store',
  'X-Robots-Tag': 'noindex, nofollow',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer'
};
const PHOTO = 'IMAGE';
const CAROUSEL = 'CAROUSEL_ALBUM';
const MEDIA_ID = /^\d{1,32}$/;
const CURSOR = /^[A-Za-z0-9_.=-]{1,1024}$/;
const PERMALINK = /^https:\/\/(?:www\.)?instagram\.com\/p\/[A-Za-z0-9_-]{1,80}\/?$/;
const MAX_IMAGES = 20;
const MAX_IMAGE_BYTES = 3 * 1024 * 1024;
const MAX_THUMBNAIL_BYTES = 768 * 1024;
const MAX_TOTAL_BYTES = 12 * 1024 * 1024;
const PAGE_SIZE = 12;
const TICKET_MS = 15 * 60 * 1000;
const enc = new TextEncoder();
class ImportError extends Error {
  constructor(code, status, message) {
    super(message);
    this.code = code;
    this.status = status;
  }
}
const fail = (code, status, message) => { throw new ImportError(code, status, message); };
const json = (data, status = 200) => Response.json(data, {status, headers: HEADERS});
const unsupported = () => fail('unsupported_media', 422, 'Solo se pueden recuperar fotos o carruseles compuestos por fotos.');
const graphFailure = () => fail('meta_unavailable', 502, 'Meta no respondió correctamente. Inténtalo de nuevo.');
const invalidImage = () => fail('invalid_image', 502, 'Meta no devolvió una imagen compatible. No se creó ningún borrador.');
const tooLarge = () => fail('media_too_large', 413, 'Las imágenes exceden el tamaño de recuperación. No se creó ningún borrador.');

function base64(bytes) {
  let str = '';
  for (let offset = 0; offset < bytes.length; offset += 0x8000) str += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  return btoa(str);
}

async function tokenKey(secret) {
  return crypto.subtle.importKey('raw', enc.encode(secret), {name:'HMAC',hash:'SHA-256'}, false, ['sign','verify']);
}

const grantText = (email,id,expires) => ['mandarinita:ig-recovery:v1', ACCOUNT, email, id, expires].join('\n');
async function makeTicket(key,email,id) {
  const expires = Date.now() + TICKET_MS;
  const signature = new Uint8Array(await crypto.subtle.sign('HMAC',key,enc.encode(grantText(email,id,expires))));
  return expires + '.' + Array.from(signature, n => n.toString(16).padStart(2,'0')).join('');
}

async function validTicket(key,email,id,ticket) {
  if (typeof ticket !== 'string' || !/^\d{13}\.[a-f0-9]{64}$/.test(ticket)) return false;
  const [exp,signature] = ticket.split('.');
  const expires = Number(exp), now = Date.now();
  if (expires < now || expires > now + TICKET_MS) return false;
  const bytes = Uint8Array.from(signature.match(/.{2}/g), value => parseInt(value,16));
  return crypto.subtle.verify('HMAC',key,bytes,enc.encode(grantText(email,id,expires)));
}

async function boundedBody(response,max,oversize) {
  const expected = Number(response.headers.get('content-length') || 0);
  if (expected > max) return oversize();
  const reader = response.body?.getReader();
  if (!reader) return new Uint8Array();
  const chunks = [];
  let length = 0;
  try {
    while (true) {
      const {value,done} = await reader.read();
      if (done) break;
      length += value.length;
      if (length > max) { void reader.cancel().catch(() => {}); return oversize(); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk,offset); offset += chunk.length; }
  return bytes;
}

async function graph(token,path,params) {
  const url = new URL(path,GRAPH);
  Object.entries(params).forEach(([key,value]) => url.searchParams.set(key,value));
  let response, data;
  try {
    response = await fetch(url,{
      method:'GET', redirect:'manual', signal:AbortSignal.timeout(8000),
      headers:{Authorization:'Bearer '+token,Accept:'application/json'}
    });
    if (response.status >= 300 && response.status < 400) return graphFailure();
    data = JSON.parse(new TextDecoder().decode(await boundedBody(response,512*1024,graphFailure)));
  } catch { return graphFailure(); }
  const code = data?.error?.code;
  if (code === 190 || code === 102 || response.status === 401) fail('meta_session_expired', 424, 'La conexión con Meta necesita renovarse.');
  if (code === 10 || code === 200 || response.status === 403) fail('meta_read_permission_required', 424, 'La conexión con Meta no permite leer las publicaciones de Mandarinita todavía.');
  if ([4,17,32,613,80002].includes(code) || response.status === 429) fail('meta_rate_limited', 429, 'Meta pidió esperar. Inténtalo de nuevo más tarde.');
  if (!response.ok || !data || data.error) return graphFailure();
  return data;
}

function metadata(post) {
  if (typeof post?.id !== 'string' || !MEDIA_ID.test(post.id) || ![PHOTO,CAROUSEL].includes(post.media_type)) return null;
  if (typeof post.permalink !== 'string' || !PERMALINK.test(post.permalink)) return null;
  const publishedAt = typeof post.timestamp === 'string' && Number.isFinite(Date.parse(post.timestamp)) ? new Date(post.timestamp).toISOString() : null;
  return {id:post.id,type:post.media_type,caption:typeof post.caption === 'string' ? post.caption.slice(0,4000) : '',permalink:post.permalink,publishedAt};
}
const FIELDS = 'id,media_type,caption,permalink,timestamp';


/** Resolve only IDs that received a ticket from the fixed account feed. No media bytes or Meta writes. */
export async function recoverSelectedInstagramMetadata(env, email, selections) {
  const token = env.META_INSTAGRAM_PRODUCTION_TOKEN;
  if (typeof token !== 'string' || !token.trim() || !env.SESSION_SECRET) {
    return fail('meta_not_configured', 424, 'La recuperación desde Instagram todavía no está conectada.');
  }
  if (!Array.isArray(selections) || !selections.length || selections.length > PAGE_SIZE
    || selections.some(selection => typeof selection?.id !== 'string' || !MEDIA_ID.test(selection.id))
    || new Set(selections.map(selection => selection.id)).size !== selections.length) {
    return fail('invalid_selection',400,'Selecciona las publicaciones de la página actual.');
  }
  const key = await tokenKey(env.SESSION_SECRET);
  const authorized = await Promise.all(selections.map(({ id,ticket }) => validTicket(key,email,id,ticket)));
  if (authorized.some(granted => !granted)) return fail('invalid_selection',403,'Actualiza la lista de publicaciones.');
  const posts = [];
  for (let offset = 0; offset < selections.length; offset += 3) {
    const batch = await Promise.all(selections.slice(offset,offset+3).map(async ({id}) => {
      const item = await graph(token,id,{fields:FIELDS});
      const post = metadata(item);
      if (!post || post.id !== id) return fail('invalid_meta_post',502,'Meta no confirmó una publicación solicitada.');
      return post;
    }));
    posts.push(...batch);
  }
  return posts;
}

function cdnUrl(raw) {
  let url;
  try { url = new URL(raw); } catch { return invalidImage(); }
  const cdn = /(?:^|\.)(?:cdninstagram\.com|fbcdn\.net)$/i.test(url.hostname);
  if (!cdn || url.protocol !== 'https:' || url.username || url.password || url.port || !url.pathname.startsWith('/') || url.href.length > 4600) return invalidImage();
  return url;
}

function mediaType(bytes) {
  if (bytes.length > 4 && bytes[0]===255 && bytes[1]===216 && bytes[2]===255) return 'image/jpeg';
  if (bytes.length > 24 && [137,80,78,71,13,10,26,10].every((n,i) => bytes[i]===n)) return 'image/png';
  if (bytes.length > 12 && [82,73,70,70].every((n,i) => bytes[i]===n) && [87,69,66,80].every((n,i) => bytes[i+8]===n)) return 'image/webp';
  return null;
}

async function fetchPhoto(raw, max) {
  const url = cdnUrl(raw);
  let response;
  try { response = await fetch(url,{method:'GET',redirect:'manual',signal:AbortSignal.timeout(12000),headers:{Accept:'image/jpeg, image/png, image/webp'}}); }
  catch { return invalidImage(); }
  if (!response.ok || response.redirected) return invalidImage();
  const type = response.headers.get('content-type')?.split(';',1)[0].trim().toLowerCase();
  if (!['image/jpeg','image/png','image/webp'].includes(type)) return invalidImage();
  const bytes = await boundedBody(response,max,tooLarge);
  if (mediaType(bytes) !== type) return invalidImage();
  return {type,bytes};
}

async function coverOf(token,id,key,email,ticket) {
  if (!MEDIA_ID.test(id) || !await validTicket(key,email,id,ticket)) {
    return json({code:'invalid_selection',error:'Actualiza la lista para volver a ver la miniatura.'},403);
  }
  const item = await graph(token,id,{fields:'id,media_type,media_url'});
  if (item.id !== id || ![PHOTO,CAROUSEL].includes(item.media_type)) return unsupported();

  let raw = item.media_url;
  if (item.media_type === CAROUSEL) {
    // Use the carousel's actual first frame instead of fetching every member.
    const {data} = await graph(token,id+'/children',{fields:'id,media_type,media_url',limit:'1'});
    if (!Array.isArray(data) || !data.length) return invalidImage();
    if (data[0]?.media_type !== PHOTO) return unsupported();
    raw = data[0].media_url;
  }
  const {type,bytes} = await fetchPhoto(raw,MAX_THUMBNAIL_BYTES);
  return new Response(bytes,{headers:{
    ...HEADERS,'Content-Type':type,'Cross-Origin-Resource-Policy':'same-origin'
  }});
}

async function photosOf(token,post) {
  if (post.media_type === PHOTO) return [post.media_url];
  if (post.media_type !== CAROUSEL) return unsupported();
  const {data,paging} = await graph(token,post.id+'/children',{fields:'id,media_type,media_url',limit:String(MAX_IMAGES+1)});
  if (!Array.isArray(data) || !data.length) return graphFailure();
  if (data.length > MAX_IMAGES || paging?.next) fail('too_many_images',422,'El carrusel supera el límite de 20 imágenes por borrador.');
  if (data.some(child => child?.media_type !== PHOTO)) return unsupported();
  return data.map(child => child.media_url);
}

export async function onRequest({request,env}) {
  const url = new URL(request.url);
  if (url.origin !== ORIGIN) return json({code:'not_found',error:'No disponible en este entorno.'},404);
  const session = await readSession(request,env.SESSION_SECRET);
  if (!isAllowedEmail(env, session?.email)) return json({code:'unauthorized',error:'Inicia sesión con tu cuenta autorizada de GitHub.'},401);
  if (request.method !== 'GET' && request.method !== 'POST') return json({code:'method',error:'Método no permitido.'},405);
  const token = env.META_INSTAGRAM_PRODUCTION_TOKEN;
  if (!token || !env.SESSION_SECRET) return json({code:'meta_not_configured',error:'La recuperación desde Instagram todavía no está conectada en este taller.'},424);
  if (request.method === 'POST' && request.headers.get('Origin') !== url.origin) return json({code:'origin',error:'Origen no permitido.'},403);
  try {
    const key = await tokenKey(env.SESSION_SECRET);
    if (request.method === 'GET') {
      if (url.searchParams.has('thumbnail')) {
        return await coverOf(token,url.searchParams.get('thumbnail') || '',key,session.email,url.searchParams.get('ticket'));
      }
      const cursor = url.searchParams.get('cursor') || '';
      if (cursor && !CURSOR.test(cursor)) return json({code:'invalid_cursor',error:'Actualiza la lista de publicaciones.'},400);
      const {data,paging} = await graph(token,ACCOUNT+'/media',{fields:FIELDS,limit:String(PAGE_SIZE),...(cursor && {after:cursor})});
      if (!Array.isArray(data)) return graphFailure();
      const posts = await Promise.all(data.slice(0,PAGE_SIZE).map(metadata).filter(Boolean).map(async post => ({
        ...post,ticket:await makeTicket(key,session.email,post.id)
      })));
      const next = paging?.cursors?.after;
      return json({account:'mandarinita.art',posts,nextCursor:paging?.next && typeof next === 'string' && CURSOR.test(next) && next !== cursor ? next : null});
    }

    let requested;
    try {
      requested = JSON.parse(new TextDecoder().decode(await boundedBody(request,1024,() => { throw new Error('Invalid request'); })));
    } catch { return json({code:'invalid_request',error:'Selecciona una publicación de la lista.'},400); }
    const {id,ticket} = requested || {};
    if (typeof id !== 'string' || !MEDIA_ID.test(id) || !await validTicket(key,session.email,id,ticket)) {
      return json({code:'invalid_selection',error:'Actualiza la lista y vuelve a seleccionar la publicación.'},403);
    }
    const item = await graph(token,id,{fields:FIELDS+',media_url'});
    const post = metadata(item);
    if (!post || post.id !== id) return unsupported();
    const urls = await photosOf(token,item);
    // Validate all Graph-provided URLs before requesting any media bytes.
    urls.forEach(cdnUrl);
    const images = [];
    let total = 0;
    for (const url of urls) {
      if (total >= MAX_TOTAL_BYTES) return tooLarge();
      const {type,bytes} = await fetchPhoto(url,Math.min(MAX_IMAGE_BYTES,MAX_TOTAL_BYTES-total));
      total += bytes.length;
      images.push({mime:type,body:base64(bytes)});
    }
    return json({post,images});
  } catch (error) {
    if (error instanceof ImportError) return json({code:error.code,error:error.message},error.status);
    return json({code:'meta_unavailable',error:'No se pudo recuperar la publicación. No se creó ningún borrador.'},502);
  }
}
