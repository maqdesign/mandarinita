import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { onRequest } from '../functions/instagram-qa.js';
import { FIXTURES } from '../functions/_lib/instagram-qa-fixtures.js';
import { makeSessionCookie } from '../functions/_lib/session.js';

const origin = 'https://mandarinita-taller-qa.pages.dev';
const editor = await readFile(new URL('../editor.js', import.meta.url), 'utf8');
const html = await readFile(new URL('../editor.html', import.meta.url), 'utf8');
const controls = {};
const $ = id => controls[id] ??= {};
const photos = FIXTURES.map(base64 => Buffer.from(base64, 'base64'));
const files = photos.map((data, i) => ({ data, name: `vineta-0${i + 1}.jpg` }));
let confirm = false, attempts = 0;
const env = { SESSION_SECRET: 'local-test-only', MANDARINITA_SYNC_EMAIL: 'artist@example.test', META_INSTAGRAM_QA_TOKEN: 'local-test-only' };
const cookie = (await makeSessionCookie({ email: env.MANDARINITA_SYNC_EMAIL }, env.SESSION_SECRET)).split(';')[0];
const data = new Map();
const bucket = env.META_INSTAGRAM_QA_MEDIA = {
  async put(key, bytes) {
    const meta = { size: bytes.byteLength, uploaded: new Date() };
    data.set(key, { ...meta, body: bytes }); return meta;
  },
  async get(key) { return data.get(key); },
  async head(key) { return data.get(key); },
  async delete(keys) { for (const key of keys) data.delete(key); }
};
const call = (url, options) => onRequest({ request: new Request(url, options), env });
const post = (body, extra = {}) => call(origin + '/instagram-qa?episode=1', { method: 'POST', body, headers: { Origin: origin, Cookie: cookie, ...extra } });
const form = (items = files) => {
  const body = new FormData();
  for (const { data, name } of items) body.append('slide', new Blob([data], { type: 'image/jpeg' }), name);
  return body;
};
const sent = [];
globalThis.fetch = async (target, opts) => {
  const url = new URL(target);
  assert.equal(url.origin, 'https://graph.facebook.com');
  assert.equal(opts.redirect, 'manual');
  assert.equal(opts.headers.Authorization, 'Bearer local-test-only');
  assert.ok(!url.pathname.includes('media_publish'));
  if (url.pathname.endsWith('/content_publishing_limit')) return Response.json({ data: [{ quota_usage: 0 }] });
  if (opts.method === 'GET') return Response.json({ status_code: 'FINISHED' });
  const body = JSON.parse(opts.body);
  if (body.is_carousel_item) {
    const dest = new URL(body.image_url);
    assert.equal(dest.origin, origin);
    const index = Number(dest.searchParams.get('media').slice(-6, -4)) - 1;
    const head = await call(dest, { method: 'HEAD' });
    assert.equal(head.status, 200);
    const image = await call(dest);
    assert.equal(image.headers.get('content-type'), 'image/jpeg');
    assert.equal(image.headers.get('cache-control'), 'no-store');
    assert.deepEqual(Buffer.from(await image.arrayBuffer()), photos[index]);
    sent[index] = dest.href;
    return Response.json({ id: String(100 + index) });
  }
  assert.deepEqual(body, { media_type: 'CAROUSEL', children: '100,101' });
  return Response.json({ id: '200' });
};

const action = editor.slice(editor.indexOf('  const META_QA_ORIGIN'), editor.indexOf('  async function openExportPreview()'));
const init = new Function('$', 'location', 'window', 'instagramPreviewFiles', 'fetch', action + '\nreturn sendInstagramPreviewToMeta;');
const simulate = (site, images = files) => init($, { origin: site }, { confirm: () => confirm }, images, async (path, options) => {
  attempts++;
  assert.equal(path, '/instagram-qa?episode=1');
  assert.equal(options.credentials, 'same-origin');
  assert.equal(options.referrerPolicy, 'same-origin');
  return post(options.body);
});
assert.match(html, /id="export-preview-meta"[^>]*hidden>Probar con Meta/);
const trigger = simulate(origin);
await trigger();
assert.equal(attempts, 0);
confirm = true;
await simulate('https://mandarinita.art')();
await simulate(origin, files.slice(0,1))();
assert.equal(attempts, 0);
await trigger();
assert.equal(attempts, 1);
assert.match(controls['#export-preview-meta-status'].textContent, /Meta aceptó el carrusel/);
assert.equal(data.size, 0);
assert.equal(sent.length, 2);
assert.equal((await call(sent[0])).status, 404);
assert.equal((await post(form(), { Cookie: '' })).status, 401);
assert.equal((await post(form(), { Origin: 'https://example.test' })).status, 403);
assert.equal((await post(form(files.slice(0, 1)))).status, 400);
assert.equal((await post(form([{ data: 'bad', name: 'bad.jpg' }, files[0]]))).status, 400);
assert.equal((await call('https://mandarinita.art/instagram-qa?episode=1', { method: 'POST' })).status, 404);
const staleKey = 'ig-qa/' + 'a'.repeat(32) + '/01.jpg';
await bucket.put(staleKey, photos[0]);
data.get(staleKey).uploaded = new Date(Date.now() - 11 * 60 * 1000);
assert.equal((await call(origin + '/instagram-qa?media=' + staleKey.slice(6))).status, 404);

globalThis.fetch = async () => Response.json({ error: { code: 190 } }, { status: 400 });
const failed = await post(form());
assert.equal(failed.status, 502);
assert.match((await failed.json()).message, /190/);
assert.deepEqual([...data.keys()], [staleKey]);
console.log('Passed editor consent, image order and exact bytes, QA scope, authentication, cleanup and no publication.');
