import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { makeSessionCookie } from '../functions/_lib/session.js';
import { SECTIONS, readSectionFields, renderPublicSections } from '../functions/_lib/site-sections.js';
import { onRequestGet, onRequestPut } from '../functions/api/admin/site-content/sections.js';

const origin = 'https://mandarinita.test';
const url = origin + '/api/admin/site-content/sections';
const email = 'owner@example.test';
const requestEnv = { GITHUB_CLIENT_ID: 'fake', GITHUB_CLIENT_SECRET: 'fake', SESSION_SECRET: 'synthetic-secret', MANDARINITA_SYNC_EMAIL: email };
const owner = (await makeSessionCookie({ email }, requestEnv.SESSION_SECRET)).split(';')[0];
const other = (await makeSessionCookie({ email: 'other@example.test' }, requestEnv.SESSION_SECRET)).split(';')[0];
const statement = (database, sql) => database.prepare(sql);

function fixture() {
  const database = new DatabaseSync(':memory:');
  database.exec(readFileSync(new URL('../migrations/0002_site_content.sql', import.meta.url), 'utf8'));
  const db = {
    prepare(sql) {
      return {
        bind(...args) { return { all: () => ({ results: statement(database, sql).all(...args) }),
          run: () => statement(database, sql).run(...args) }; }
      };
    },
    batch(statements) {
      database.exec('BEGIN');
      try {
        const result = statements.map(query => query.run());
        database.exec('COMMIT');
        return result;
      } catch (error) { database.exec('ROLLBACK'); throw error; }
    }
  };
  const env = { ...requestEnv, MANDARINITA_INBOX: db };
  const history = SECTIONS[0];
  const fields = () => Object.fromEntries(history.fields.map(field => [field.key, { es: field.es, en: field.en }]));
  const put = (input, cookie = owner, sender = origin) => onRequestPut({
    env, request: new Request(url, { method: 'PUT', headers: {
      Cookie: cookie, Origin: sender, 'Content-Type': 'application/json'
    }, body: JSON.stringify(input) })
  });
  return { database, env, fields, put };
}

test('admin uses the private session; defaults match markup and no credentials leak', async () => {
  const { env } = fixture();
  for (const cookie of ['', other]) {
    const result = await onRequestGet({ env, request: new Request(url, { headers: { Cookie: cookie } }) });
    assert.equal(result.status,401);
  }
  const response = await onRequestGet({ env, request: new Request(url,{ headers: { Cookie: owner } }) });
  assert.equal(response.status,200);
  assert.equal(response.headers.get('Cache-Control'),'no-store');
  const { sections } = await response.json();
  assert.equal(sections.length,5);
  assert.equal(JSON.stringify(sections).includes(email),false);
  for (const section of SECTIONS) {
    const html = readFileSync(new URL('../' + section.page, import.meta.url),'utf8');
    for (const field of section.fields) {
      assert.ok(html.includes(`data-site-section="${field.key}" data-es="${field.es}" data-en="${field.en}"`),field.key);
    }
  }
});

test('reject unknown, blank and cross-origin input; publish only the chosen section', async () => {
  const { env, fields, put } = fixture();
  const values = fields();
  assert.equal((await put({ section: 'historia', fields: values }, other)).status,401);
  assert.equal((await put({ section: 'historia', fields: values }, owner, 'https://elsewhere.test')).status,403);
  assert.equal((await put({ section:'hero', fields: values })).status,400);
  assert.equal((await put({ section:'historia', fields: { ...values, 'hero.cta': { es:'no', en:'no' } } })).status,400);
  values['historia.titulo'].es = '  ';
  assert.equal((await put({ section:'historia', fields: values })).status,400);
  values['historia.titulo'].es = ' Una mandarina & <sus gajos> ';
  assert.equal((await put({ section:'historia', fields: values })).status,200);
  const stored = await readSectionFields(env.MANDARINITA_INBOX);
  assert.equal(stored.get('historia.titulo').es,'Una mandarina & <sus gajos>');
  assert.equal(stored.size,SECTIONS[0].fields.length);
  assert.equal(stored.has('hero.cta'),false);
});

test('transaction failure does not leave the first fields changed', async () => {
  const { database, env, fields, put } = fixture();
  database.exec(`CREATE TRIGGER abort_text BEFORE INSERT ON site_content
    WHEN NEW.content_key = 'historia.descripcion' BEGIN SELECT RAISE(ABORT,'fixture'); END;`);
  assert.equal((await put({ section:'historia', fields: fields() })).status,503);
  assert.equal((await readSectionFields(env.MANDARINITA_INBOX)).size,0);
});

test('public response changes both translations using escaped text, and safely falls back', async () => {
  const { env, fields, put } = fixture();
  const values = fields();
  values['historia.titulo'] = { es:'<b>Historia</b>', en:'<i>History</i>' };
  await put({ section:'historia', fields: values });
  let changed;
  globalThis.HTMLRewriter = class {
    on(selector, handler) {
      assert.equal(selector,'[data-site-section]');
      const attrs = {};
      handler.element({
        getAttribute: ()=>'historia.titulo',
        setAttribute: (name,value) => attrs[name]=value,
        setInnerContent: (value, options) => changed={ attrs, value, options }
      });
      return this;
    }
    transform(response) { return response; }
  };
  const fallback = () => new Response('<h2>Original</h2>',{headers:{'Content-Type':'text/html'}});
  const preview = await renderPublicSections(new Request(origin+'/?admin-banner-preview=1'),env,fallback());
  assert.equal(changed,undefined);
  assert.equal(await preview.text(),'<h2>Original</h2>');
  await renderPublicSections(new Request(origin+'/?lang=en'),env,fallback());
  assert.deepEqual(changed,{attrs:{ 'data-es':'<b>Historia</b>', 'data-en':'<i>History</i>' },value:'<i>History</i>',options:{html:false}});
  const offline = await renderPublicSections(new Request(origin+'/'),{ MANDARINITA_INBOX:{ prepare(){throw Error('offline');} } },fallback());
  assert.equal(await offline.text(),'<h2>Original</h2>');
  delete globalThis.HTMLRewriter;
});

test('managed public pages bypass validators for the static HTML and private pages still require a session', async () => {
  const { onRequest } = await import('../functions/_middleware.js');
  const request = new Request('https://mandarinita.art/servicios', {
    headers: { 'If-None-Match':'"static"', 'If-Modified-Since':'Wed, 01 Jan 2025 00:00:00 GMT' }
  });
  const env = { MANDARINITA_INBOX: { prepare: () => ({ bind: () => ({ all: async () => ({results: []}), run: async () => ({}) }) }) } };
  const response = await onRequest({ request, env, waitUntil: () => {},
    next: async forwarded => {
      assert.equal(forwarded.headers.get('if-none-match'), null);
      assert.equal(forwarded.headers.get('if-modified-since'), null);
      return new Response('<h1>Texto original</h1>', {
        headers: { 'Content-Type':'text/html','ETag':'"static"','Last-Modified':'Wed, 01 Jan 2025 00:00:00 GMT' }
      });
    }
  });
  assert.equal(response.headers.get('etag'), null);
  assert.equal(response.headers.get('last-modified'), null);
  assert.equal(response.headers.get('cache-control'), 'no-cache, max-age=0');
  assert.match(await response.text(), /Texto original/);
  const privatePage = await onRequest({
    request: new Request('https://mandarinita.art/admin-secciones.html'),
    env: { ...env, GITHUB_CLIENT_ID:'test',GITHUB_CLIENT_SECRET:'test',SESSION_SECRET:'test',
      MANDARINITA_SYNC_EMAIL:'owner@example.test' },
    next: async () => assert.fail('private page must not be served without a session')
  });
  assert.equal(privatePage.status,302);
  assert.equal(privatePage.headers.get('location'),'/login.html?area=admin');
});
