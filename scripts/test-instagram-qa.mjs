import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { onRequest } from '../functions/instagram-qa.js';
import { FIXTURES } from '../functions/_lib/instagram-qa-fixtures.js';
import { makeSessionCookie } from '../functions/_lib/session.js';

const origin = 'https://mandarinita-taller-qa.pages.dev';
const js = await readFile(new URL('../editor-instagram-publisher.js', import.meta.url), 'utf8');
const html = await readFile(new URL('../editor.html', import.meta.url), 'utf8');
const photos = FIXTURES.map(base64 => Buffer.from(base64, 'base64'));
const files = photos.map((data, i) => ({ data, name: `vineta-0${i + 1}.jpg` }));
const env = { SESSION_SECRET: 'local-test-only', MANDARINITA_SYNC_EMAIL: 'artist@example.test', META_INSTAGRAM_QA_TOKEN: 'local-test-only', META_INSTAGRAM_PUBLISH_ENABLED: 'true' };
const cookie = (await makeSessionCookie({ email: env.MANDARINITA_SYNC_EMAIL }, env.SESSION_SECRET)).split(';')[0];
const entries = new Map();
const bucket = env.META_INSTAGRAM_QA_MEDIA = {
  async put(key, bytes, options) {
    if (options?.onlyIf?.get('If-None-Match') === '*' && entries.has(key)) return null;
    const meta = { size: bytes.byteLength ?? bytes.length, uploaded: new Date() };
    entries.set(key, { ...meta, body: bytes, json: async () => JSON.parse(bytes) }); return meta;
  },
  async get(key) { return entries.get(key); },
  async head(key) { return entries.get(key); },
  async delete(keys) { for (const key of keys) entries.delete(key); }
};
const call = (url, options) => onRequest({ request: new Request(url, options), env });
const post = (body, extra = {}, real = false) => call(origin + '/instagram-qa?episode=1' + (real ? '&publish=1' : ''), { method: 'POST', body, headers: { Origin: origin, Cookie: cookie, ...extra } });
const form = ({ items = files, caption = '', confirmed = false } = {}) => {
  const body = new FormData();
  for (const { data, name } of items) body.append('slide', new Blob([data], { type: 'image/jpeg' }), name);
  body.set('caption', caption);
  if (confirmed) body.set('confirm', 'publish-to-mandarinita-art');
  return body;
};
let publishCalls = 0, quotaError = false, publishError = false;
const captionCalls = [], sent = [];
globalThis.fetch = async (target, opts) => {
  const url = new URL(target);
  assert.equal(url.origin, 'https://graph.facebook.com');
  assert.equal(opts.redirect, 'manual');
  assert.equal(opts.headers.Authorization, 'Bearer local-test-only');
  if (url.pathname.endsWith('/content_publishing_limit')) return quotaError
    ? Response.json({ error: { code: 190 } }, { status: 400 }) : Response.json({ data: [{ quota_usage: 0 }] });
  if (url.pathname.endsWith('/media_publish')) {
    publishCalls++;
    assert.equal(opts.method, 'POST');
    assert.deepEqual(JSON.parse(opts.body), { creation_id: '200' });
    if (publishError) throw new TypeError('simulated timeout after sending');
    return Response.json({ id: '300' });
  }
  if (url.searchParams.get('fields') === 'permalink') return Response.json({ permalink: 'https://www.instagram.com/p/test_id/' });
  if (opts.method === 'GET') return Response.json({ status_code: 'FINISHED' });
  const body = JSON.parse(opts.body);
  if (body.image_url) {
    const dest = new URL(body.image_url);
    assert.equal(dest.origin, origin);
    const index = Number(dest.searchParams.get('media').slice(-6, -4)) - 1;
    assert.equal((await call(dest, { method: 'HEAD' })).status, 200);
    const image = await call(dest);
    assert.equal(image.headers.get('content-type'), 'image/jpeg');
    assert.equal(image.headers.get('cache-control'), 'no-store');
    assert.deepEqual(Buffer.from(await image.arrayBuffer()), photos[index]);
    sent[index] = dest.href;
    if (!body.is_carousel_item) {
      assert.deepEqual(Object.keys(body).sort(), ['caption','image_url']);
      captionCalls.push(body.caption ?? '');
      return Response.json({ id: '200' });
    }
    return Response.json({ id: String(100 + index) });
  }
  assert.equal(body.media_type, 'CAROUSEL');
  assert.equal(body.children, '100,101');
  captionCalls.push(body.caption ?? '');
  return Response.json({ id: '200' });
};

const controls = {};
const $ = id => controls[id] ??= {
  value: '', dataset: {}, handlers: {}, open: false,
  addEventListener(type, fn) { this.handlers[type] = fn; },
  showModal() { this.open = true; },
  close() { this.open = false; },
  fire(type) { return this.handlers[type]?.(); }
};
const browser = { confirm: () => allowed };
let allowed = false, clientCalls = 0;
const clientFetch = (path, options) => {
  assert.equal(options.credentials, 'same-origin');
  if (!options.body) return call(origin + path, { headers: { Cookie: cookie } });
  clientCalls++;
  assert.equal(options.referrerPolicy, 'same-origin');
  return post(options.body, {}, path.includes('&publish=1'));
};
const cache = new Map();
new Function('document', 'location', 'window', 'localStorage', 'fetch', js)(
  { getElementById: $ }, { origin }, browser, { setItem: (k,v) => cache.set(k,v), getItem: k => cache.get(k) }, clientFetch
);
assert.match(html, /Elegir dónde publicar/);
assert.match(html, /id="ig-publish"[^>]*disabled/);
await browser.MandarinitaInstagramPublisher.open({ projectId: 'fake', title: 'La Trampa', episodeNumber: 88, images: ['blob:1','blob:2'], files });
assert.match($('ig-caption').value, /Episodio 88: «La Trampa»/);
assert.match($('ig-preview-text').textContent, /#Mandarinita/);
$('ig-next').fire('click'); assert.equal($('ig-preview-slide').src, 'blob:2');
$('ig-template').value = 'question'; $('ig-template').fire('change');
assert.match($('ig-caption').value, /qué habrías hecho/);
$('ig-caption').value = 'Mi texto editado'; $('ig-caption').fire('input');
$('ig-template').value = 'tease'; $('ig-template').fire('change');
assert.equal($('ig-caption').value, 'Mi texto editado');
$('ig-tags').value = 'Mandarinita, Cómic'; $('ig-tags').fire('input');
const expected = 'Mi texto editado\n\n#Mandarinita #Cómic';
assert.equal($('ig-preview-text').textContent, expected);
await $('ig-test').fire('click'); await $('ig-publish').fire('click');
assert.equal(clientCalls, 0);
allowed = true;
await $('ig-test').fire('click');
assert.match($('ig-result').textContent, /Meta aceptó/);
assert.equal(captionCalls.at(-1), expected);
assert.equal(publishCalls, 0);
assert.equal(entries.size, 0);
assert.equal((await call(sent[0])).status, 404);
await $('ig-publish').fire('click');
assert.match($('ig-result').textContent, /Publicado en/);
assert.equal($('ig-post-link').href, 'https://www.instagram.com/p/test_id/');
assert.equal(captionCalls.at(-1), expected);
assert.equal(publishCalls, 1);
assert.equal((await post(form({ caption: expected, confirmed: true }), {}, true)).status, 200);
assert.equal(publishCalls, 1);
assert.equal((await post(form(), {}, true)).status, 400);
assert.equal((await post(form({ confirmed: true }))).status, 400);
assert.equal((await post(form(), { Cookie: '' })).status, 401);
assert.equal((await post(form(), { Origin: 'https://example.test' })).status, 403);
assert.equal((await post(form({ items: files.slice(0, 1), caption:'Imagen QA' }))).status, 200);
assert.equal(captionCalls.at(-1), 'Imagen QA');
assert.equal((await post(form({ items: files.slice(0, 1), confirmed: true }), {}, true)).status, 403);
assert.equal(publishCalls, 1);
assert.equal(entries.size, 1);
assert.equal((await post(form({ items: [{ data: 'bad', name: 'bad.jpg' }, files[0]] }))).status, 400);
const production = 'https://mandarinita.art';
const productionCaps = () => call(production + '/instagram-qa?capabilities=1', { headers: { Cookie: cookie } });
assert.equal((await (await productionCaps()).json()).publishEnabled, false);
assert.equal((await call(production + '/instagram-qa?episode=1&publish=1', { method: 'POST' })).status, 401);
assert.equal((await call('https://mandarinita-bbb.pages.dev/instagram-qa?episode=1&publish=1', { method: 'POST' })).status, 404);
env.META_INSTAGRAM_PRODUCTION_TOKEN = 'prod-test-only';
assert.equal((await (await productionCaps()).json()).publishEnabled, false);
env.META_INSTAGRAM_PRODUCTION_MEDIA = bucket;
assert.equal((await (await productionCaps()).json()).publishEnabled, true);
assert.equal((await call(production + '/instagram-qa?episode=1&publish=1', {
  method: 'POST', headers: { Origin: origin, Cookie: cookie }, body: form({ confirmed: true })
})).status, 403);
delete env.META_INSTAGRAM_PRODUCTION_TOKEN;
delete env.META_INSTAGRAM_PRODUCTION_MEDIA;
env.META_INSTAGRAM_PUBLISH_ENABLED = 'false';
assert.equal((await post(form({ confirmed: true }), {}, true)).status, 403);
env.META_INSTAGRAM_PUBLISH_ENABLED = 'true';
quotaError = true;
await post(form({ caption: 'Never reached publish', confirmed: true }), {}, true);
assert.equal(entries.size, 1);
quotaError = false;
publishError = true;
let result = await post(form({ caption: 'Simulated uncertain', confirmed: true }), {}, true);
assert.equal((await result.json()).uncertain, true);
result = await post(form({ caption: 'Simulated uncertain', confirmed: true }), {}, true);
assert.equal((await result.json()).uncertain, true);
assert.equal(publishCalls, 2);
assert.equal(entries.size, 2);
assert.ok([...entries.keys()].every(key => key.startsWith('ig-publish-receipts/')));
console.log('Passed templates, caption preview, consent, isolated routes, no-op test, mocked publish, duplicate prevention and cleanup.');

$('instagram-publisher').close();
await browser.MandarinitaInstagramPublisher.open({projectId:'single',title:'Gajito de prueba',publicationKind:'publication',images:['blob:single'],files:files.slice(0,1)});
assert.equal($('ig-preview-nav').hidden,true);
assert.equal($('ig-publish').hidden,true);
assert.equal($('ig-open-schedule').hidden,true);
assert.match($('ig-caption').value,/Gajitos: «Gajito de prueba»/);
assert.doesNotMatch($('ig-caption').value,/Desliza/);
await $('ig-test').fire('click');
assert.match($('ig-result').textContent,/aceptó la imagen de prueba/);
const before=publishCalls;await $('ig-publish').fire('click');assert.equal(publishCalls,before);
console.log('Passed single-image Gajito/QA preview, JPEG container and server-side real-publish guard.');
const editorSource = await readFile(new URL('../editor.js', import.meta.url), 'utf8');
for (const destination of ['web', 'instagram', 'both', 'rehearsal']) assert.match(html, new RegExp('data-publish-channel="' + destination + '"'));
const choose = editorSource.slice(editorSource.indexOf('  function selectPublishChannel('), editorSource.indexOf('  async function openExportPreview('));
const chooseDest = new Function('$', 'location', 'openInstagramAfterWeb', 'instagramJob', 'openPublishEpisodeDialog','state', choose + '\nreturn selectPublishChannel;');
const routed = [];
const invoke = site => chooseDest(() => ({ close() {}, value:'publication' }), { origin: site }, (job, values, previewOnly, fromWeb) => routed.push({ direct:job, values, previewOnly, fromWeb }), () => ({ files }), args => routed.push(args), {episodeNumber:104});
invoke(origin)('web');
invoke(origin)('both');
invoke(origin)('instagram');
invoke('https://mandarinita.art')('both');
invoke('https://mandarinita.art')('rehearsal');
const publication = {files,publicationKind:'publication',episodeNumber:null};
assert.deepEqual(routed, [{publicationKind:'publication',previewOnly:true, instagram:null}, {publicationKind:'publication',previewOnly:true, instagram:publication}, {direct:publication,values:{},previewOnly:true,fromWeb:false}, {publicationKind:'publication',previewOnly:false,instagram:publication}, {publicationKind:'publication',previewOnly:true,instagram:publication}]);
assert.match(editorSource, /Este paso no es una prueba/);
assert.match(editorSource, /openInstagramAfterWeb\(options\.instagram, \{ title: titleEs, episodeNumber: post\?null:Number/);
assert.match(editorSource, /if \(options\.instagram\) openInstagramAfterWeb\(options\.instagram, \{ title: title\.es, episodeNumber, publicationKind:kind, webScheduled:/);
console.log('Passed channel selection and rehearsal routing.');
const events = editorSource.slice(editorSource.indexOf('  function installEvents('));
assert.match(events, /#export-preview-meta'\)\.onclick = openPublishChannels/);
assert.match(events, /#publish-channels-close'\)\.onclick/);
assert.match(events, /button\.onclick = \(\) => selectPublishChannel\(button\.dataset\.publishChannel\)/);
assert.doesNotMatch(editorSource, /\bopenInstagramPublisher\b/);
