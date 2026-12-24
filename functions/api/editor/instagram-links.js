import { authorizeProjectRequest } from '../../_lib/projects.js';
import { json } from '../../_lib/session.js';

const STORE_KEY = 'users/mauricio/editor-private/instagram-links.v1.json';
const POST_ID = /^\d{1,32}$/;
const EPISODE_ID = /^ep-[A-Za-z0-9_-]{1,96}$/;
const DECISIONS = new Set(['linked','rejected']);
const LIMIT = 5000;
const BODY_LIMIT = 2048;
const CAS_ATTEMPTS = 4;
const output = (data, status = 200) => json(data, status, { 'X-Robots-Tag':'noindex, nofollow', 'X-Content-Type-Options':'nosniff' });
const error = (message, status) => output({ error:message }, status);
function validPair(value) {
  return typeof value?.postId === 'string' && POST_ID.test(value.postId)
    && typeof value?.episodeId === 'string' && EPISODE_ID.test(value.episodeId)
    && DECISIONS.has(value.decision);
}

async function read(bucket) {
  const existing = await bucket.get(STORE_KEY);
  if (!existing) return { links:[], when:new Headers({ 'If-None-Match':'*' }) };
  const data = await existing.json();
  if (data?.schemaVersion !== 1 || !Array.isArray(data.links) || data.links.length > LIMIT
    || !data.links.every(link => validPair(link) && typeof link.updatedAt === 'string' && Number.isFinite(Date.parse(link.updatedAt)))) {
    throw new Error('invalid_instagram_links');
  }
  const etag = existing.httpEtag || (existing.etag && '"' + existing.etag + '"');
  if (!etag) throw new Error('missing_instagram_links_etag');
  return { links:data.links, when:new Headers({ 'If-Match':etag }) };
}

export async function readInstagramLinkDecisions(bucket) { return (await read(bucket)).links; }

async function readRequest(request) {
  if (!request.body || Number(request.headers.get('Content-Length')) > BODY_LIMIT
    || !/^application\/json(?:\s*;|$)/i.test(request.headers.get('Content-Type') || '')) return null;
  let size = 0;
  const bounded = request.body.pipeThrough(new TransformStream({
    transform(chunk, controller) {
      size += chunk.byteLength;
      if (size > BODY_LIMIT) throw Error('body_limit');
      controller.enqueue(chunk);
    }
  }));
  try {
    const data = await new Response(bounded).json();
    return validPair(data) ? data : null;
  } catch { return null; }
}

export async function onRequestGet(context) {
  const auth = await authorizeProjectRequest(context);
  if (auth.response) return auth.response;
  try {
    const { links } = await read(context.env.MANDARINITA_PROJECTS);
    return output({ links });
  } catch {
    return error('No se pudieron leer los enlaces privados. Intenta recargar.',503);
  }
}

export async function onRequestPost(context) {
  const auth = await authorizeProjectRequest(context,true);
  if (auth.response) return auth.response;
  const input = await readRequest(context.request);
  if (!input) return error('Elige una publicación de Instagram y un episodio válidos.',400);
  const { postId,episodeId,decision } = input;
  const bucket = context.env.MANDARINITA_PROJECTS;
  try {
    for (let attempt = 0; attempt < CAS_ATTEMPTS; attempt++) {
      const { links,when } = await read(bucket);
      const index = links.findIndex(link => link.postId === postId && link.episodeId === episodeId);
      if (index >= 0 && links[index].decision === decision) return output({ ok:true,links });
      if (decision === 'linked' && links.some((link,i) => i !== index && link.decision === 'linked'
          && (link.postId === postId || link.episodeId === episodeId))) {
        return error('Ya existe otro enlace manual para esta publicación o episodio. Desvincúlalo antes de continuar.',409);
      }
      if (index < 0 && links.length >= LIMIT) return error('La lista privada de decisiones llegó a su límite.',409);
      const next = [...links];
      const link = { postId,episodeId,decision,updatedAt:new Date().toISOString() };
      if (index >= 0) next[index] = link; else next.push(link);
      const stored = await bucket.put(STORE_KEY,JSON.stringify({ schemaVersion:1,links:next }),{
        onlyIf:when, httpMetadata:{ contentType:'application/json; charset=utf-8',cacheControl:'private, no-store' }
      });
      if (stored) return output({ ok:true,links:next });
    }
    return error('Los enlaces cambiaron en otro dispositivo. Recarga y vuelve a intentarlo.',409);
  } catch {
    return error('No se pudo confirmar el cambio. Recarga la lista antes de repetir.',503);
  }
}
