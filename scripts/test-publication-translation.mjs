import assert from 'node:assert/strict';
import { onRequestPost } from '../functions/api/editor/translate-episode-title.js';
import { makeSessionCookie } from '../functions/_lib/session.js';

const origin = 'https://taller.test';
const secret = 'local-test-key-with-no-production-credentials';
const email = 'writer@example.test';
const cookie = (await makeSessionCookie({ email }, secret)).split(';')[0];
let modelCalls = 0;
const env = {
  GITHUB_CLIENT_ID: 'test', GITHUB_CLIENT_SECRET:'test', SESSION_SECRET: secret,
  MANDARINITA_SYNC_EMAIL: email, MANDARINITA_PROJECTS: {},
  AI: { run: async (model, input) => {
    modelCalls++;
    assert.equal(model, '@cf/meta/m2m100-1.2b');
    assert.deepEqual(input, { text: 'Una prueba', source_lang: 'es', target_lang: 'en' });
    return { translated_text:'A test' };
  }}
};
const request = (headers = {}, body = JSON.stringify({text:'Una prueba'})) => new Request(origin+'/api/editor/translate-episode-title',{
  method:'POST', headers: { Cookie: cookie, Origin: origin, 'Content-Type':'application/json', ...headers }, body
});
assert.equal((await onRequestPost({request:request({Cookie:''}),env})).status,401);
assert.equal((await onRequestPost({request:request({Origin:'https://outside.test'}),env})).status,403);
assert.equal((await onRequestPost({request:request(),env:{...env,AI:null}})).status,503);
assert.equal((await onRequestPost({request:request({},JSON.stringify({text:'X'.repeat(5000)})),env})).status,400);
assert.equal(modelCalls,0);
const valid=await onRequestPost({request:request(),env});
assert.equal(valid.status,200);
assert.equal(valid.headers.get('Cache-Control'),'no-store');
assert.deepEqual(await valid.json(),{translation:'A test'});
assert.equal(modelCalls,1);
console.log('Translation contract: authorized and same-origin only, size cap, manual fallback, no cache.');
