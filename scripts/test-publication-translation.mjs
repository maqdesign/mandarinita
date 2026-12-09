import assert from 'node:assert/strict';
import { onRequestGet, translateEpisodeTitle } from '../functions/api/editor/translate-episode-title.js';
import { makeSessionCookie } from '../functions/_lib/session.js';

const origin = 'https://taller.test', secret = 'local-test-secret', email = 'writer@example.test';
const cookie = (await makeSessionCookie({email}, secret)).split(';')[0];
const env = {GITHUB_CLIENT_ID:'test', GITHUB_CLIENT_SECRET:'test', SESSION_SECRET:secret,
  MANDARINITA_SYNC_EMAIL:email, MANDARINITA_PROJECTS:{}};
const google = {GOOGLE_TRANSLATE_API_KEY:'fake-google'};
const azure = {AZURE_TRANSLATOR_KEY:'fake-azure', AZURE_TRANSLATOR_REGION:'eastus'};
const ctx = (config={}, headers={}, body={text:'Una prueba'}, method='POST') => ({
  request:new Request(origin+'/api/editor/translate-episode-title',{
    method, headers:{Cookie:cookie, Origin:origin, 'Content-Type':'application/json', ...headers},
    ...(method === 'POST' && {body:JSON.stringify(body)})
  }), env:{...env,...config}
});
const both = {...google,...azure};
const never = () => { assert.fail('Provider must not be called'); };
for (const [context, expected] of [
  [ctx(both,{Cookie:''}),401],
  [ctx(both,{Origin:'https://outside.test'}),403],
  [ctx(),503],
  [ctx(both,{}, {text:'X'.repeat(190)}),400],
  [ctx(both,{}, {text:'X'.repeat(5000)}),400],
  [ctx(both,{'Content-Type':'text/plain'}),415]
]) {
  let calls = 0;
  assert.equal((await translateEpisodeTitle(context, () => { calls++; return never(); })).status, expected);
  assert.equal(calls,0);
}
assert.deepEqual(await (await onRequestGet(ctx({}, {}, null, 'GET'))).json(),{providers:[]});
assert.deepEqual(await (await onRequestGet(ctx(both, {}, null, 'GET'))).json(),{providers:['Google','Microsoft']});
assert.equal((await onRequestGet(ctx(both,{Cookie:''},null,'GET'))).status,401);

const okGoogle = Response.json({data:{translations:[{translatedText:'A test'}]}});
const okAzure = Response.json([{translations:[{text:'A test'}]}]);
const capGoogle = Response.json({error:{errors:[{reason:'dailyLimitExceeded'}]}},{status:403});
const denyGoogle = Response.json({error:{message:'forbidden'}},{status:403});
const capAzure = Response.json({error:{code:403001}},{status:403});
for (const [config,responses,expected,provider] of [
  [both,[okGoogle],200,'google'],
  [both,[capGoogle,okAzure],200,'azure'],
  [azure,[okAzure],200,'azure'],
  [google,[capGoogle],429],
  [both,[denyGoogle],502],
  [both,[capGoogle,capAzure],429],
  [both,[Response.json({},{status:429}),okAzure],200,'azure']
]) {
  let calls=0;
  const response=await translateEpisodeTitle(ctx(config),async(url,options)=>{
    const queued=responses[calls++];
    assert(queued);
    assert.equal(options.redirect,'error');
    assert.equal(options.method,'POST');
    if (queued===okAzure || queued===capAzure){
      assert.equal(url,'https://api.cognitive.microsofttranslator.com/translate?api-version=3.0&from=es&to=en&textType=plain&category=general');
      assert.equal(options.headers['Ocp-Apim-Subscription-Key'],'fake-azure');
      assert.deepEqual(JSON.parse(options.body),[{Text:'Una prueba'}]);
    } else {
      assert.equal(url,'https://translation.googleapis.com/language/translate/v2');
      assert.equal(options.headers['x-goog-api-key'],'fake-google');
      assert.deepEqual(JSON.parse(options.body),{q:'Una prueba',source:'es',target:'en',format:'text',model:'nmt'});
    }
    return queued.clone();
  });
  assert.equal(response.status,expected);
  assert.equal(response.headers.get('Cache-Control'),'no-store');
  assert.equal(calls,responses.length);
  if (provider) assert.deepEqual(await response.json(),{translation:'A test',provider});
}
console.log('Authorized text only; Google NMT; Azure quota fallback; manual entry on failure.');
