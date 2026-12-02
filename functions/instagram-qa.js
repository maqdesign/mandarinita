import { isAllowedEmail, readSession } from './_lib/session.js';
import { FIXTURES } from './_lib/instagram-qa-fixtures.js';

const ORIGIN = 'https://mandarinita-taller-qa.pages.dev';
const GRAPH = 'https://graph.facebook.com/v27.0';
const ACCOUNT = '17841401877310483';
const IMAGE_IDS = ['01', '02'];
const STATUS = new Set(['FINISHED', 'IN_PROGRESS', 'ERROR', 'EXPIRED', 'PUBLISHED']);
const HEADER = {
  'Cache-Control': 'no-store',
  'X-Robots-Tag': 'noindex, nofollow',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer'
};

function failure(stage, { code, error_subcode } = {}) {
  const suffix = Number.isSafeInteger(code) ? ' (' + code + (Number.isSafeInteger(error_subcode) ? '/' + error_subcode : '') + ')' : '';
  return new Error('No se pudo completar: ' + stage + suffix + '. No se publicó nada.');
}

export async function testCarousel(token, request = fetch, pause = ms => new Promise(resolve => setTimeout(resolve, ms))) {
  async function graph(path, stage, body) {
    let response;
    try {
      response = await request(GRAPH + path, {
        method: body ? 'POST' : 'GET',
        redirect: 'manual',
        headers: { Authorization: 'Bearer ' + token, ...(body && { 'Content-Type': 'application/json' }) },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(8000)
      });
    } catch {
      throw failure(stage + ' (fallo de conexión)');
    }
    // Never follow redirects carrying the Meta authorization header.
    if (response.status >= 300 && response.status < 400) throw failure(stage + ' (redirección rechazada)');
    const data = await response.json().catch(() => null);
    if (data?.error) throw failure(stage, data.error);
    if (!response.ok || !data) throw failure(stage + ' (HTTP ' + response.status + ')');
    return data;
  }
  async function waitFor(id) {
    for (let i = 0; i < 3; i++) {
      const { status_code } = await graph('/' + id + '?fields=status_code', 'estado del contenedor');
      if (!STATUS.has(status_code)) throw failure('estado no reconocido');
      if (status_code !== 'IN_PROGRESS') return status_code;
      if (i < 2) await pause(1000);
    }
    return 'IN_PROGRESS';
  }
  function validId(data) {
    if (typeof data.id !== 'string' || !/^\d{1,32}$/.test(data.id)) throw failure('Meta no devolvió un identificador válido');
    return data.id;
  }

  const quota = await graph('/' + ACCOUNT + '/content_publishing_limit', 'acceso a la cuenta de Instagram');
  if (!Array.isArray(quota.data) || !Number.isInteger(quota.data[0]?.quota_usage)) throw failure('respuesta de cuota no reconocida');
  const children = await Promise.all(IMAGE_IDS.map(id => graph('/' + ACCOUNT + '/media', 'lámina ' + id, {
    image_url: ORIGIN + '/instagram-qa?slide=' + id,
    is_carousel_item: true
  }).then(validId)));
  const readiness = await Promise.all(children.map(waitFor));
  if (readiness.some(s => s !== 'FINISHED')) throw failure('láminas no listas (' + readiness.join(', ') + ')');
  const parent = validId(await graph('/' + ACCOUNT + '/media', 'crear el carrusel', {
    media_type: 'CAROUSEL',
    children: children.join(',')
  }));
  return { parent, status: await waitFor(parent) };
}

function page({ message = '', enabled = false, status = 200 } = {}) {
  const photos = IMAGE_IDS.map(id => '<img src="/instagram-qa?slide=' + id + '" width="1080" height="1350" alt="Lámina de prueba ' + id + '">').join('');
  const form = enabled ? '<form method="post" action="/instagram-qa"><button type="submit">Probar con Meta</button></form>' : '';
  return new Response(`<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Prueba de Instagram · Taller Mandarinita</title><style>body{margin:0;background:#fff9ef;color:#30221b;font:16px/1.5 system-ui,sans-serif}main{max-width:36rem;margin:auto;padding:24px}a{color:#853200}h1{line-height:1.15}.slides{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin:20px 0;max-width:320px}.slides img{width:100%;height:auto;border:1px solid #cdb99d}button{font:inherit;font-weight:700;color:#fff;background:#ab3d00;border:0;border-radius:8px;padding:12px 20px}button:focus-visible,a:focus-visible{outline:3px solid #30221b;outline-offset:3px}.result{font-weight:700}</style><main><a href="/editor">Volver al taller</a><h1>Prueba de Instagram</h1><p>Meta recibirá estas dos láminas de prueba. No se publicará nada ni se enviarán tus borradores.</p><div class="slides">${photos}</div><p class="result" role="status">${message}</p>${form}</main></html>`, { status, headers: {
    ...HEADER,
    'Content-Type': 'text/html; charset=utf-8',
    'Referrer-Policy': 'same-origin',
    'Content-Security-Policy': "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"
  } });
}

export async function onRequest({ request, env }) {
  const url = new URL(request.url);
  if (url.origin !== ORIGIN) return new Response(null, { status: 404, headers: HEADER });
  if (request.method === 'GET' && url.searchParams.has('slide')) {
    const index = IMAGE_IDS.indexOf(url.searchParams.get('slide'));
    if (index < 0) return new Response(null, { status: 404, headers: HEADER });
    return new Response(Uint8Array.from(atob(FIXTURES[index]), ch => ch.charCodeAt(0)), {
      headers: { ...HEADER, 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=3600' }
    });
  }
  if (!['GET', 'POST'].includes(request.method)) return new Response(null, { status: 405, headers: { ...HEADER, Allow: 'GET, POST' } });
  const user = await readSession(request, env.SESSION_SECRET);
  if (!isAllowedEmail(env, user?.email)) {
    if (request.method !== 'GET') return page({ message: 'Tu sesión ya no está activa. Vuelve al taller e inicia sesión.', status: 401 });
    return new Response(null, { status: 303, headers: { ...HEADER, Location: '/editor' } });
  }
  if (request.method === 'POST' && request.headers.get('Origin') !== ORIGIN) {
    return page({ message: 'El navegador no pudo enviar la prueba. <a href="/instagram-qa">Recarga la página de prueba</a> y vuelve a intentarlo.', status: 403 });
  }
  const token = typeof env.META_INSTAGRAM_QA_TOKEN === 'string' ? env.META_INSTAGRAM_QA_TOKEN.trim() : '';
  if (!token) return page({ message: 'Falta configurar el token de prueba en Cloudflare.', status: 503 });
  if (request.method === 'GET') return page({ enabled: true });
  try {
    const result = await testCarousel(token);
    if (result.status === 'FINISHED') return page({ message: 'Meta aceptó el carrusel de prueba. No se publicó nada.' });
    if (result.status === 'IN_PROGRESS') return page({ message: 'Meta creó el contenedor, pero aún lo está procesando. No se publicó nada.' });
    return page({ message: 'Estado devuelto por Meta: ' + result.status + '. El taller no hizo ninguna llamada de publicación.', status: 502 });
  } catch (error) {
    const message = error instanceof Error && /^No se pudo completar: [a-zA-Záéíóúñ0-9 ,()/.]+$/.test(error.message) ? error.message : 'No se pudo completar la prueba. No se publicó nada.';
    return page({ message, status: 502 });
  }
}
