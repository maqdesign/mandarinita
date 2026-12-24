import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFile } from 'node:fs/promises';
import { makeSessionCookie } from '../functions/_lib/session.js';
import { onRequest as planner } from '../functions/api/editor/instagram-schedule.js';
import { onRequest as dispatcher, runDue } from '../functions/api/internal/instagram-scheduler.js';
import { DISPATCH_PATH, SITE_ORIGIN, signDispatch, verifyDispatch } from '../functions/_lib/instagram-scheduler-auth.js';

const db = new DatabaseSync(':memory:');
db.exec(await readFile(new URL('../migrations/0008_instagram_schedule.sql',import.meta.url), 'utf8'));
const d1 = { prepare(sql) {
  const statement = db.prepare(sql);
  const wrap = (...args) => ({
    first: async () => statement.get(...args),
    all: async () => ({ results: statement.all(...args) }),
    run: async () => ({ meta: statement.run(...args) }),
    bind: (...values) => wrap(...values)
  });
  return wrap();
}};
const values = new Map();
const media = {
  put: async (k,v,options) => {
    if (options?.onlyIf?.get('If-None-Match') === '*' && values.has(k)) return null;
    const bytes = typeof v === 'string' ? new TextEncoder().encode(v) : new Uint8Array(v);
    const buffer = bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
    const object = { size: bytes.byteLength, uploaded: new Date(), arrayBuffer:async()=>buffer,
      json:async()=>JSON.parse(new TextDecoder().decode(bytes)) };
    values.set(k,object); return object;
  },
  get: async k => values.get(k) ?? null,
  delete: async keys => { for (const key of keys) values.delete(key); }
};
const secret = 'no-real-secrets-use-local-32-byte-fixture';
const email = 'taller@example.test';
const env = {
  META_INSTAGRAM_SCHEDULER_SECRET:secret, META_INSTAGRAM_SCHEDULER_ENABLED:'true',
  META_INSTAGRAM_PRODUCTION_TOKEN:'test-token-never-transmitted', META_INSTAGRAM_SCHEDULE_DB:d1,
  META_INSTAGRAM_PRODUCTION_MEDIA:media, MANDARINITA_SYNC_EMAIL:email, SESSION_SECRET:'local-session-secret'
};
const P = SITE_ORIGIN + '/api/editor/instagram-schedule';
const D = SITE_ORIGIN + DISPATCH_PATH;
const originalNow = Date.now;
let now = Date.parse('2030-01-01T10:00:00.000Z');
Date.now = () => now;
const cookie = (await makeSessionCookie({email},env.SESSION_SECRET)).split(';')[0];
const other = (await makeSessionCookie({email:'other@example.test'},env.SESSION_SECRET)).split(';')[0];
globalThis.fetch = async () => { throw new Error('network_forbidden_for_this_test'); };
function req(method, { requestId=crypto.randomUUID(), date='2030-01-01T10:03:00.000Z', caption='Prueba privada', confirm='schedule-to-mandarinita-art', origin=SITE_ORIGIN, from=cookie, id }={}) {
  const headers = { Cookie:from, Origin:origin };
  let body;
  if (method === 'POST') {
    body=new FormData();
    const jpg = new Blob([Uint8Array.of(255,216,255,1,255,217)], {type:'image/jpeg'});
    body.append('slide',jpg,'a.jpg'); body.append('slide',jpg,'b.jpg'); body.set('caption',caption);
    body.set('confirm',confirm); body.set('scheduledAt',date); body.set('idempotencyKey',requestId);
  }
  return planner({ request:new Request(P + (id?'?id='+id:''),{ method,body,headers }), env });
}

try {
  assert.equal((await req('GET',{from:''})).status,401);
  assert.equal((await req('GET',{from:other})).status,401);
  assert.equal((await req('POST',{origin:'https://evil.invalid'})).status,403);
  assert.equal((await dispatcher({request:new Request(D,{method:'POST'}),env})).status,404);
  const h = await signDispatch(secret,now);
  assert.equal(await verifyDispatch(new Request(D,{method:'POST',headers:h}),secret,now),true);
  assert.equal(await verifyDispatch(new Request(D,{method:'POST',headers:h}),secret,now+91000),false);
  assert.equal(await verifyDispatch(new Request(D+'?job=made-up',{method:'POST',headers:h}),secret,now),false);
  assert.equal(await verifyDispatch(new Request(D,{method:'POST',headers:h,body:'{}'}),secret,now),false);
  assert.equal(await verifyDispatch(new Request(D,{method:'POST',headers:h}),secret+'different',now),false);
  assert.equal((await (await req('GET')).json()).enabled,false);
  assert.equal((await req('POST')).status,503);
  assert.equal((await dispatcher({ request:new Request(D,{method:'POST',headers:h}), env })).status,200);
  assert.equal((await (await req('GET')).json()).enabled,true);
  assert.equal((await req('POST',{confirm:'publish-to-mandarinita-art'})).status,400);
  assert.equal((await req('POST',{date:'2030-01-01T10:01:00.000Z'})).status,400);
  assert.equal((await req('POST',{date:'2030-01-01T10:04:01.000Z'})).status,400);
  assert.equal((await req('POST',{date:'2031-01-01T10:04:00.000Z'})).status,400);

  const requestId=crypto.randomUUID();
  const [r1,r2]=await Promise.all([req('POST',{requestId}),req('POST',{requestId})]);
  assert.deepEqual([r1.status,r2.status].sort(),[200,201]);
  const one=(await r1.json()).job;
  assert.equal((await r2.json()).job.id,one.id);
  assert.equal((await req('POST',{requestId,caption:'cambiado'})).status,409);
  assert.equal((await req('POST',{date:'2030-01-01T10:04:00.000Z'})).status,409);
  const second=(await (await req('POST',{caption:'Creativo distinto',date:'2030-01-01T10:07:00.000Z'})).json()).job;
  assert.equal((await req('DELETE',{id:second.id})).status,200);
  assert.equal((await req('DELETE',{id:second.id})).status,200);
  const next=(await (await req('POST',{caption:'Distinto segundo',date:'2030-01-01T10:06:00.000Z'})).json()).job;

  let calls = 0;
  async function publish(token,_,__,urls,{caption,beforePublish}){
    assert.equal(token,env.META_INSTAGRAM_PRODUCTION_TOKEN);
    assert.equal(urls.length,2);
    assert.ok(urls.every(url=>url.startsWith(SITE_ORIGIN+'/instagram-qa?media=') && !url.includes('ig-scheduled')));
    assert.equal(caption,'Prueba privada');
    await beforePublish();
    calls++;
    return { id:'6789', status:'PUBLISHED', permalink:'https://www.instagram.com/p/Test123/' };
  }
  now=Date.parse('2030-01-01T10:02:59.999Z');
  assert.equal(await runDue(env,publish),0);
  now++;
  await Promise.all([runDue(env,publish),runDue(env,publish)]);
  assert.equal(calls,1);
  const after=(await (await req('GET')).json()).jobs.find(job=>job.id===one.id);
  assert.equal(after.status,'published'); assert.equal(after.permalink,'https://www.instagram.com/p/Test123/');
  assert.equal((await req('DELETE',{id:one.id})).status,409);
  assert.equal(values.size,3); // one shared receipt + two private images for the only remaining planned job

  now=Date.parse('2030-01-01T10:06:00.000Z');
  let attempted=0;
  await runDue(env,async(...args)=>{await args[4].beforePublish(); attempted++; throw new Error('transport_uncertain');});
  assert.equal((await (await req('GET')).json()).jobs.find(job=>job.id===next.id).status,'uncertain');
  assert.equal(await runDue(env,()=>{throw new Error('must never retry');}),0);
  assert.equal(attempted,1);
  const extra=(await (await req('POST',{caption:'Fuera de tiempo',date:'2030-01-01T10:09:00.000Z'})).json()).job;
  now=Date.parse('2030-01-01T10:40:00.000Z');
  assert.equal(await runDue(env,()=>{throw new Error('must never publish late');}),0);
  const timeline=(await (await req('GET')).json()).jobs;
  assert.equal(timeline.find(job=>job.id===extra.id).status,'failed');
  assert.equal(timeline.find(job=>job.id===second.id).status,'cancelled');
  assert.equal([...values.keys()].every(k=>k.startsWith('ig-publish-receipts/')),true);
  env.META_INSTAGRAM_SCHEDULER_ENABLED='false';
  assert.equal((await (await req('GET')).json()).enabled,false);
  assert.equal((await req('POST')).status,503);
  console.log('Instagram scheduler: HMAC, owner, fixed dates, heartbeat, persistence, cancellation, duplicate submit, two concurrent dispatches, uncertain and expired jobs PASS; zero external calls.');
} finally { Date.now=originalNow; db.close(); }
