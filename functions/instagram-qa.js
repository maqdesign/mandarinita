import { isAllowedEmail, readSession } from './_lib/session.js';
import { FIXTURES } from './_lib/instagram-qa-fixtures.js';

const ORIGIN = 'https://mandarinita-taller-qa.pages.dev';
const PRODUCTION = 'https://mandarinita.art';
const GRAPH = 'https://graph.facebook.com/v27.0';
const ACCOUNT = '17841401877310483';
const IMAGE_IDS = ['01', '02'];
const SAMPLE_URLS = IMAGE_IDS.map(id => ORIGIN + '/instagram-qa?slide=' + id);
const MAX_SLIDES = 8;
const MAX_SLIDE_BYTES = 8 * 1024 * 1024;
const MAX_BODY_BYTES = 24 * 1024 * 1024;
const IMAGE_ACCESS_MS = 10 * 60 * 1000;
const OBJECT_PREFIX = 'ig-qa/';
const RECEIPT_PREFIX = 'ig-publish-receipts/';
const CONFIRMATION = 'publish-to-mandarinita-art';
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

export async function testCarousel(token, request = fetch, pause = ms => new Promise(resolve => setTimeout(resolve, ms)), imageUrls = SAMPLE_URLS, options = {}) {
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
  let parent;
  if (imageUrls.length === 1) {
    parent = validId(await graph('/' + ACCOUNT + '/media', 'crear la imagen', {
      image_url: imageUrls[0], ...(options.caption ? { caption: options.caption } : {})
    }));
  } else {
    const children = [];
    // Keep concurrent Graph requests below the Worker connection limit.
    for (let offset = 0; offset < imageUrls.length; offset += 3) {
      const urls = imageUrls.slice(offset, offset + 3);
      const batch = await Promise.all(urls.map((image_url, i) => graph('/' + ACCOUNT + '/media', 'lámina ' + (offset + i + 1), {
        image_url,
        is_carousel_item: true
      }).then(validId)));
      const readiness = await Promise.all(batch.map(waitFor));
      if (readiness.some(s => s !== 'FINISHED')) throw failure('láminas no listas (' + readiness.join(', ') + ')');
      children.push(...batch);
    }
    parent = validId(await graph('/' + ACCOUNT + '/media', 'crear el carrusel', {
      media_type: 'CAROUSEL',
      children: children.join(','),
      ...(options.caption ? { caption: options.caption } : {})
    }));
  }
  const status = await waitFor(parent);
  if (status !== 'FINISHED' || !options.beforePublish) return { parent, status };
  await options.beforePublish();
  const id = validId(await graph('/' + ACCOUNT + '/media_publish', 'publicar en Instagram', { creation_id: parent }));
  let permalink;
  try {
    const media = await graph('/' + id + '?fields=permalink', 'enlace de Instagram');
    if (typeof media.permalink === 'string' && /^https:\/\/www\.instagram\.com\/p\/[A-Za-z0-9_-]+\/?$/.test(media.permalink)) permalink = media.permalink;
  } catch {}
  return { parent, status: 'PUBLISHED', id, permalink };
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

function json(message, status = 200, details = {}) {
  return Response.json({ message, ...details }, { status, headers: HEADER });
}

function resultMessage(status, single = false) {
  if (single && status === 'FINISHED') return 'Meta aceptó la imagen de prueba. No se publicó nada.';
  if (single && status === 'IN_PROGRESS') return 'Meta recibió la imagen y sigue preparándola. No se publicó nada.';
  if (status === 'FINISHED') return 'Meta aceptó el carrusel de prueba. No se publicó nada.';
  if (status === 'IN_PROGRESS') return 'Meta recibió las viñetas y sigue preparando el carrusel. No se publicó nada.';
  return 'Estado devuelto por Meta: ' + status + '. El taller no hizo ninguna llamada de publicación.';
}

function safeError(error) {
  return error instanceof Error && /^No se pudo completar: [a-zA-Záéíóúñ0-9 ,()/.]+$/.test(error.message)
    ? error.message : 'No se pudo completar la prueba. No se publicó nada.';
}

async function serveEpisodeImage(url, method, bucket) {
  const key = url.searchParams.get('media');
  if (!bucket || !/^[a-f0-9]{32}\/[01][0-9]\.jpg$/.test(key ?? '')) return new Response(null, { status: 404, headers: HEADER });
  const object = await (method === 'HEAD' ? bucket.head(OBJECT_PREFIX + key) : bucket.get(OBJECT_PREFIX + key));
  if (!object || !(Date.now() - object.uploaded.getTime() < IMAGE_ACCESS_MS)) {
    return new Response(null, { status: 404, headers: HEADER });
  }
  return new Response(method === 'HEAD' ? null : object.body, {
    headers: { ...HEADER, 'Content-Type': 'image/jpeg', 'Content-Length': String(object.size) }
  });
}

export async function readEpisode(request, extraFields = [], minSlides = 2) {
  const type = request.headers.get('Content-Type') ?? '';
  if (!/^multipart\/form-data;\s*boundary=/i.test(type) || !request.body) return null;
  if (Number(request.headers.get('Content-Length')) > MAX_BODY_BYTES) return null;
  let size = 0;
  const bounded = request.body.pipeThrough(new TransformStream({
    transform(chunk, controller) {
      size += chunk.byteLength;
      if (size > MAX_BODY_BYTES) throw new Error('Too large');
      controller.enqueue(chunk);
    }
  }));
  const form = await new Response(bounded, { headers: { 'Content-Type': type } }).formData();
  const slides = form.getAll('slide');
  const allowed = new Set(['slide', 'caption', 'confirm', ...extraFields]);
  if (slides.length < minSlides || slides.length > MAX_SLIDES || [...form.keys()].some(key => !allowed.has(key))) return null;
  if (['caption', 'confirm', ...extraFields].some(key => form.getAll(key).length > 1)) return null;
  const rawCaption = form.get('caption') ?? '';
  const caption = typeof rawCaption === 'string' ? rawCaption.replace(/\r\n?/g, '\n') : null;
  const confirmation = form.get('confirm') ?? '';
  if (typeof caption !== 'string' || caption.length > 2200 || typeof confirmation !== 'string') return null;
  for (const file of slides) {
    if (!(file instanceof Blob) || file.type !== 'image/jpeg' || file.size < 4 || file.size > MAX_SLIDE_BYTES) return null;
    const start = new Uint8Array(await file.slice(0, 3).arrayBuffer());
    const end = new Uint8Array(await file.slice(-2).arrayBuffer());
    if (start[0] !== 255 || start[1] !== 216 || start[2] !== 255 || end[0] !== 255 || end[1] !== 217) return null;
  }
  return { slides, caption, confirmation, fields: Object.fromEntries(extraFields.map(key => [key, form.get(key)])) };
}

async function sha256(value) {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', value));
  return Array.from(hash, n => n.toString(16).padStart(2, '0')).join('');
}

export async function episodeDigest(slides, caption) {
  const hashes = [];
  for (const slide of slides) hashes.push(await sha256(await slide.arrayBuffer()));
  return sha256(new TextEncoder().encode(JSON.stringify([ACCOUNT, caption, ...hashes])));
}

const uncertain = () => json('No se pudo confirmar el resultado. Revisa @mandarinita.art antes de volver a publicar.', 409, { uncertain: true });
const published = (receipt, existing = false) => json(
  existing ? 'Esta publicación ya se publicó en @mandarinita.art. No se volvió a publicar.' : 'Publicado en @mandarinita.art. No se publicó en tu web.',
  200, { published: true, ...(receipt.permalink ? { permalink: receipt.permalink } : {}) }
);

async function testEpisode(request, token, bucket, real = false, origin = ORIGIN) {
  if (!bucket) return json('Falta el almacenamiento temporal del taller. No se publicó nada.', 503);
  const input = await readEpisode(request, [], 1).catch(() => null);
  if (!input) return json('Revisa el texto y las imágenes: de 1 a 8 JPG, hasta 8 MB por imagen y 24 MB en total.', 400);
  const { slides, caption, confirmation } = input;
  if (real && slides.length === 1 && origin !== PRODUCTION) return json('La imagen individual solo se puede probar en este taller. No se publicó nada.', 403);
  if ((real && confirmation !== CONFIRMATION) || (!real && confirmation)) return json('La publicación no se confirmó.', 400);
  const batch = crypto.randomUUID().replaceAll('-', '');
  const files = slides.map((slide, i) => ({ slide, key: batch + '/' + String(i + 1).padStart(2, '0') + '.jpg' }));
  const keys = files.map(({ key }) => OBJECT_PREFIX + key);
  let receiptKey, claimed = false, triedPublish = false, uploaded = false;
  try {
    if (real) {
      receiptKey = RECEIPT_PREFIX + await episodeDigest(slides, caption);
      claimed = Boolean(await bucket.put(receiptKey, '{"pending":true}', { onlyIf: new Headers({ 'If-None-Match': '*' }) }));
      if (!claimed) {
        const old = await bucket.get(receiptKey);
        const receipt = old ? await old.json().catch(() => ({})) : {};
        return /^\d{1,32}$/.test(receipt.id ?? '') ? published(receipt, true) : uncertain();
      }
    }
    uploaded = true;
    for (let offset = 0; offset < files.length; offset += 3) {
      const writes = await Promise.allSettled(files.slice(offset, offset + 3).map(async ({ key, slide }) =>
        bucket.put(OBJECT_PREFIX + key, await slide.arrayBuffer(), { httpMetadata: { contentType: 'image/jpeg' } })));
      if (writes.some(result => result.status !== 'fulfilled' || !result.value)) throw failure('almacenamiento temporal');
    }
    const urls = files.map(({ key }) => origin + '/instagram-qa?media=' + key);
    const result = await testCarousel(token, undefined, undefined, urls, {
      caption, ...(real ? { beforePublish: () => { triedPublish = true; } } : {})
    });
    if (real && result.id) {
      const receipt = { id: result.id, permalink: result.permalink };
      await bucket.put(receiptKey, JSON.stringify(receipt)).catch(() => {});
      return published(receipt);
    }
    if (real && result.status === 'IN_PROGRESS') return json('Meta aún prepara la publicación. Todavía no se publicó; vuelve a intentarlo en un momento.', 409);
    const ok = result.status === 'FINISHED' || result.status === 'IN_PROGRESS';
    return json(resultMessage(result.status, slides.length === 1), ok ? 200 : 502);
  } catch (error) {
    return triedPublish ? uncertain() : json(safeError(error), 502);
  } finally {
    const cleanup = [];
    if (uploaded) cleanup.push(...keys);
    if (claimed && !triedPublish) cleanup.push(receiptKey);
    if (cleanup.length) await bucket.delete(cleanup).catch(() => {});
  }
}

export async function onRequest({ request, env }) {
  const url = new URL(request.url);
  if (url.origin !== ORIGIN && url.origin !== PRODUCTION) {
    return new Response(null, { status: 404, headers: HEADER });
  }
  const tokenSetting = url.origin === ORIGIN ? env.META_INSTAGRAM_QA_TOKEN : env.META_INSTAGRAM_PRODUCTION_TOKEN;
  const media = url.origin === ORIGIN ? env.META_INSTAGRAM_QA_MEDIA : env.META_INSTAGRAM_PRODUCTION_MEDIA;
  if (['GET', 'HEAD'].includes(request.method) && url.searchParams.has('media')) {
    return serveEpisodeImage(url, request.method, media);
  }
  if (url.origin === ORIGIN && request.method === 'GET' && url.searchParams.has('slide')) {
    const index = IMAGE_IDS.indexOf(url.searchParams.get('slide'));
    if (index < 0) return new Response(null, { status: 404, headers: HEADER });
    return new Response(Uint8Array.from(atob(FIXTURES[index]), ch => ch.charCodeAt(0)), {
      headers: { ...HEADER, 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=3600' }
    });
  }
  if (!['GET', 'POST'].includes(request.method)) return new Response(null, { status: 405, headers: { ...HEADER, Allow: 'GET, POST' } });
  const episode = request.method === 'POST' && url.searchParams.get('episode') === '1';
  const capabilities = request.method === 'GET' && url.searchParams.get('capabilities') === '1';
  const real = episode && url.searchParams.get('publish') === '1';
  const user = await readSession(request, env.SESSION_SECRET);
  if (!isAllowedEmail(env, user?.email)) {
    if (episode || capabilities) return json('Tu sesión ya no está activa. Vuelve al taller e inicia sesión.', 401);
    if (request.method !== 'GET') return page({ message: 'Tu sesión ya no está activa. Vuelve al taller e inicia sesión.', status: 401 });
    return new Response(null, { status: 303, headers: { ...HEADER, Location: '/editor' } });
  }
  if (url.origin === PRODUCTION && !episode && !capabilities) return new Response(null, { status: 404, headers: HEADER });
  if (request.method === 'POST' && request.headers.get('Origin') !== url.origin) {
    if (episode) return json('Recarga el editor antes de volver a intentar la prueba.', 403);
    return page({ message: 'El navegador no pudo enviar la prueba. <a href="/instagram-qa">Recarga la página de prueba</a> y vuelve a intentarlo.', status: 403 });
  }
  const token = typeof tokenSetting === 'string' ? tokenSetting.trim() : '';
  const publishFlag = env.META_INSTAGRAM_PUBLISH_ENABLED;
  const publishEnabled = Boolean(token && media) && publishFlag !== 'false';
  if (capabilities) return Response.json({ publishEnabled }, { headers: HEADER });
  if (real && !publishEnabled) return json('La publicación real no está habilitada.', 403);
  if (!token) return episode ? json((url.origin === PRODUCTION ? 'Falta el token de Meta de producción en Cloudflare.' : 'Falta configurar el token de prueba en Cloudflare.'), 503)
    : page({ message: 'Falta configurar el token de prueba en Cloudflare.', status: 503 });
  if (episode) return testEpisode(request, token, media, real, url.origin);
  if (request.method === 'GET') return page({ enabled: true });
  try {
    const result = await testCarousel(token);
    const ok = result.status === 'FINISHED' || result.status === 'IN_PROGRESS';
    return page({ message: resultMessage(result.status), status: ok ? 200 : 502 });
  } catch (error) {
    return page({ message: safeError(error), status: 502 });
  }
}
