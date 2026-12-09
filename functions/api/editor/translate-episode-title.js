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

const GOOGLE_URL = 'https://translation.googleapis.com/language/translate/v2';
const AZURE_URL = 'https://api.cognitive.microsofttranslator.com/translate?api-version=3.0&from=es&to=en&textType=plain&category=general';
const quotaReasons = new Set(['dailyLimitExceeded', 'userRateLimitExceeded', 'rateLimitExceeded', 'quotaExceeded']);
const noTranslation = 'No pude sugerir una traducción. Puedes escribirla a mano.';
const outOfQuota = 'El traductor llegó a su límite. Puedes escribir el título en inglés.';

function providers(env) {
  return [
    ...(env.GOOGLE_TRANSLATE_API_KEY ? ['Google'] : []),
    ...(env.AZURE_TRANSLATOR_KEY ? ['Microsoft'] : [])
  ];
}

export async function onRequestGet(context) {
  const auth = await authorizeProjectRequest(context);
  if (auth.response) return auth.response;
  return json({ providers: providers(context.env) }, 200, cache);
}

async function translate(url, headers, body, send) {
  const response = await send(url, {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(5000),
    headers: { 'Content-Type':'application/json', ...headers },
    body: JSON.stringify(body)
  });
  const data = await response.json().catch(() => null);
  return { status: response.status, ok: response.ok, data };
}

function googleQuota({status, data}) {
  const error = data?.error;
  return status === 429 || (status === 403 && (
    error?.errors?.some?.(({reason}) => quotaReasons.has(reason)) ||
    /^((Daily Limit|User Rate Limit) Exceeded|Quota exceeded)/i.test(error?.message ?? '')
  ));
}

export async function translateEpisodeTitle(context, send = fetch) {
  const auth = await authorizeProjectRequest(context, true);
  if (auth.response) return auth.response;
  const { request, env } = context;
  if (!providers(env).length) return json({error:'La traducción automática aún no está activa. Puedes escribir el título en inglés.'}, 503, cache);
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get('Content-Type') || '')) return json({error:'Formato no válido.'}, 415, cache);
  let body;
  try { body = await smallJson(request); }
  catch { return json({error:'No pude leer el título.'}, 400, cache); }
  const text = typeof body?.text === 'string' ? body.text.trim() : '';
  if (!text || text.length > maxTitleLength || /[\r\n]/.test(text)) return json({error:'Escribe un título de hasta 180 caracteres.'}, 400, cache);

  const answer = (value, provider) => {
    const translation = typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '';
    return translation && translation.length <= maxTitleLength
      ? json({translation, provider}, 200, cache)
      : json({error:noTranslation}, 502, cache);
  };
  try {
    if (env.GOOGLE_TRANSLATE_API_KEY) {
      const google = await translate(GOOGLE_URL,
        {'x-goog-api-key':env.GOOGLE_TRANSLATE_API_KEY},
        {q:text, source:'es', target:'en', format:'text', model:'nmt'}, send);
      if (google.ok) return answer(google.data?.data?.translations?.[0]?.translatedText, 'google');
      if (!googleQuota(google)) return json({error:noTranslation}, 502, cache);
      if (!env.AZURE_TRANSLATOR_KEY) return json({error:outOfQuota}, 429, cache);
    }
    const azure = await translate(AZURE_URL, {
      'Ocp-Apim-Subscription-Key':env.AZURE_TRANSLATOR_KEY,
      ...(env.AZURE_TRANSLATOR_REGION ? {'Ocp-Apim-Subscription-Region':env.AZURE_TRANSLATOR_REGION} : {})
    }, [{Text:text}], send);
    if (azure.ok) return answer(azure.data?.[0]?.translations?.[0]?.text, 'azure');
    if (azure.status === 429 || [403001, 403002].includes(azure.data?.error?.code)) {
      return json({error:outOfQuota}, 429, cache);
    }
  } catch { /* Do not expose titles, credentials or provider responses. */ }
  return json({error:noTranslation}, 502, cache);
}

export function onRequestPost(context) {
  return translateEpisodeTitle(context);
}
