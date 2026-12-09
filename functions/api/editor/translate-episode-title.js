import { authorizeProjectRequest } from '../../_lib/projects.js';
import { json } from '../../_lib/session.js';

const cache = { 'Cache-Control': 'no-store' };
const maxBodyBytes = 2048;
const maxTitleLength = 180;

async function smallJson(request) {
  if (!request.body || Number(request.headers.get('Content-Length')) > maxBodyBytes) throw new Error();
  const reader = request.body.getReader(), decoder = new TextDecoder();
  let bytes = 0, text = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    bytes += value.byteLength;
    if (bytes > maxBodyBytes) {
      await reader.cancel();
      throw new Error();
    }
    text += decoder.decode(value, { stream: true });
  }
  return JSON.parse(text + decoder.decode());
}

export async function onRequestPost(context) {
  const auth = await authorizeProjectRequest(context, true);
  if (auth.response) return auth.response;
  const { request, env } = context;
  if (!env.AI?.run) return json({ error: 'La traducción automática aún no está activa. Puedes escribir el título en inglés.' }, 503, cache);
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get('Content-Type') || '')) return json({ error: 'Formato no válido.' }, 415, cache);
  let body;
  try { body = await smallJson(request); }
  catch { return json({ error: 'No pude leer el título.' }, 400, cache); }
  const text = typeof body?.text === 'string' ? body.text.trim() : '';
  if (!text || text.length > maxTitleLength || /[\r\n]/.test(text)) return json({ error: 'Escribe un título de hasta 180 caracteres.' }, 400, cache);
  try {
    const result = await env.AI.run('@cf/meta/m2m100-1.2b', { text, source_lang: 'es', target_lang: 'en' });
    const translation = typeof result?.translated_text === 'string' ? result.translated_text.trim().replace(/\s+/g, ' ') : '';
    if (!translation || translation.length > maxTitleLength) throw new Error();
    return json({ translation }, 200, cache);
  } catch {
    return json({ error: 'No pude sugerir una traducción. Puedes intentarlo de nuevo o escribirla a mano.' }, 502, cache);
  }
}
