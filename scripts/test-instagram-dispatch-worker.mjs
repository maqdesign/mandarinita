import assert from 'node:assert/strict';
import worker from '../workers/instagram-scheduler.js';
import { signDispatch, verifyDispatch } from '../functions/_lib/instagram-scheduler-auth.js';

const signingKey = 'fictional-worker-dispatch-test-secret-key';
const rows = [];
const env = {
  META_INSTAGRAM_SCHEDULER_SECRET:signingKey,
  META_INSTAGRAM_SCHEDULE_DB:{prepare(sql){
    assert.match(sql,/insert into instagram_scheduler_dispatch/i);
    return {bind(...values){return {async run(){rows.push(values)}}}};
  }}
};
let started = 0;
let returned = Response.json({ok:true});
globalThis.fetch = async(input,init) => {
  started++;
  const req = new Request(input,init);
  assert.equal(await verifyDispatch(req,signingKey),true);
  return returned.clone();
};
await worker.scheduled({},env);
assert.equal(started,1);
assert.deepEqual(rows.at(-1).slice(1),['ok',200]);
returned = Response.json({error:'scheduler_disabled'}, {status:503});
await assert.rejects(worker.scheduled({},env),/scheduler_disabled_503/);
assert.deepEqual(rows.at(-1).slice(1),['scheduler_disabled',503]);
await assert.rejects(worker.scheduled({},{...env,META_INSTAGRAM_SCHEDULER_SECRET:''}),/missing_secret/);
assert.equal(started,2);
assert.deepEqual(rows.at(-1).slice(1),['missing_secret',null]);
const callback='https://mandarinita.art/api/internal/instagram-scheduler';
const headers=await signDispatch(signingKey);
const stream=new ReadableStream({start(controller){controller.close();}});
assert.equal(await verifyDispatch(new Request(callback,{method:'POST',headers,body:stream,duplex:'half'}),signingKey),true);
assert.equal(await verifyDispatch(new Request(callback,{method:'POST',headers,body:'{}'}),signingKey),false);
assert.equal(await verifyDispatch(new Request(callback+'?unexpected=1',{method:'POST',headers}),signingKey),false);
assert.equal(await verifyDispatch(new Request(callback,{method:'POST',headers,body:''}),'other-secret-value-which-is-not-the-same'),false);
console.log('Cron dispatch authenticated; bounded diagnostics cover callback and local binding failures. No external requests.');
