import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { makeSessionCookie } from '../functions/_lib/session.js';
import { onRequestGet } from '../functions/api/admin/summary.js';

const db = new DatabaseSync(':memory:');
db.exec(`
  CREATE TABLE hero_banners (enabled INTEGER NOT NULL, starts_at TEXT NOT NULL, ends_at TEXT NOT NULL);
  CREATE TABLE inquiries (status TEXT NOT NULL);
  INSERT INTO hero_banners VALUES (1,'',''), (1,'2000-01-01',''), (1,'','2000-01-01'), (0,'',''),
    (1,'2099-01-01',''), (1,'2099-02-01','2099-01-01');
  INSERT INTO inquiries VALUES ('new'), ('reviewing'), ('new'), ('replied'), ('archived');
`);
let reads = 0;
const d1 = {
  prepare(sql) {
    reads++;
    const statement = db.prepare(sql);
    return {
      async first() { return statement.get(); },
      bind(...args) { return { async first() { return statement.get(...args); } }; }
    };
  }
};
const env = { GITHUB_CLIENT_ID:'test', GITHUB_CLIENT_SECRET:'test-only',
  SESSION_SECRET:'synthetic-signing-key-not-shared', MANDARINITA_SYNC_EMAIL:'owner@example.test',
  MANDARINITA_INBOX:d1 };
const endpoint = 'https://mandarinita.art/api/admin/summary';
const request = (cookie='') => new Request(endpoint, { headers: { cookie } });
const cookie = async email => (await makeSessionCookie({email},env.SESSION_SECRET)).split(';')[0];
assert.equal((await onRequestGet({request:request(),env})).status,401);
assert.equal((await onRequestGet({request:request(await cookie('other@example.test')),env})).status,401);
assert.equal(reads,0);
const owner = request(await cookie(env.MANDARINITA_SYNC_EMAIL));
const response = await onRequestGet({request:owner,env});
assert.equal(response.status,200);
assert.equal(response.headers.get('cache-control'),'no-store');
assert.deepEqual(await response.json(),{banners:{active:2,scheduled:1},inbox:{new:2}});
db.exec('DROP TABLE inquiries');
const partial = await onRequestGet({request:owner,env:{...env,MANDARINITA_INBOX:{
  prepare(sql) {
    if (/\binquiries\b/.test(sql)) return { async first() { throw new Error('synthetic failure'); } };
    return d1.prepare(sql);
  }
}}});
assert.deepEqual(await partial.json(),{banners:{active:2,scheduled:1},inbox:null});
console.log('Unauthorized, active/scheduled/expired counts, unread counts, cache privacy and partial errors passed.');
