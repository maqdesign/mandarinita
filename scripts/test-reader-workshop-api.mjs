import assert from 'node:assert/strict';
import { makeSessionCookie } from '../functions/_lib/session.js';
import { onRequestGet as session } from '../functions/api/auth/session.js';
import { onRequestGet as episode } from '../functions/api/editor/episodes.js';

const origin = 'https://mandarinita.test';
const env = { SESSION_SECRET:'local-test-secret', GITHUB_CLIENT_ID:'test', GITHUB_CLIENT_SECRET:'test',
  MANDARINITA_SYNC_EMAIL:'owner@example.test', MANDARINITA_PROJECTS:{ async get(key) {
    assert.equal(key,'published/episodes/ep-x/manifest.json');
    return { async json() { return { id:'ep-x', projectId:'private-x', complete:true, status:'published',
      publishedAt:'2026-01-02', type:'comic', episodeNumber:99 }; } };
  } } };
const owner = (await makeSessionCookie({email:'owner@example.test'}, env.SESSION_SECRET)).split(';')[0];
const other = (await makeSessionCookie({email:'other@example.test'}, env.SESSION_SECRET)).split(';')[0];
for (const [cookie, authorized] of [['',false],[owner,true],[other,false],[owner+'bogus',false]]) {
  const request = new Request(origin+'/api/auth/session',{headers:{cookie}});
  const permission = await session({request,env});
  assert.equal(permission.headers.get('cache-control'),'private, no-store');
  assert.equal((await permission.json()).canEditEpisodes, authorized);
  const data = await episode({request:new Request(origin+'/api/editor/episodes?id=ep-x',{headers:{cookie}}),env});
  assert.equal(data.status,authorized ? 200 : 401);
  if (authorized) assert.equal((await data.json()).episodes[0].projectId,'private-x');
  else assert.ok(!JSON.stringify(await data.json()).includes('private-x'));
}
assert.equal((await episode({request:new Request(origin+'/api/editor/episodes?id=bad%2Fpath',{headers:{cookie:owner}}),env})).status,400);
console.log('PASS: signed owner only; reject unrelated or unsigned sessions; no cache and no storage path traversal.');
