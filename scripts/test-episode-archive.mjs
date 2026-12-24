import assert from 'node:assert/strict';
import {onRequestGet as list, onRequestPatch as update} from '../functions/api/editor/episodes.js';
import {onRequestGet as publicList,onRequestPost as publish} from '../functions/api/published-episodes.js';
import {makeSessionCookie} from '../functions/_lib/session.js';
const origin = 'https://mandarinita.art';
const revision = '12345678-1234-1234-1234-123456789012';
const manifest = (id,number,status) => ({id,projectId:id.slice(3),episodeNumber:number,status,complete:true,revision,publishedAt:'2026-11-28',title:{es:'Prueba',en:'Test'},panels:[{order:1,alt:{es:'Imagen ficticia',en:'A fake image'}}]});
const data = new Map();
const key = id => 'published/episodes/'+id+'/manifest.json';
data.set(key('ep-accident'),manifest('ep-accident',104,'unpublished'));
data.set(key('ep-genuine'),manifest('ep-genuine',103,'published'));
data.set('users/mauricio/projects/accident.mandarinita',{title:'Imagen ficticia'});
const writes = [];
const env = {MANDARINITA_SYNC_EMAIL:'fixture@example.test',SESSION_SECRET:'synthetic key, not production',GITHUB_CLIENT_ID:'fixture',GITHUB_CLIENT_SECRET:'fixture',
 MANDARINITA_PROJECTS:{
  async get(k){ const value=data.get(k); return value ? {json:async()=>structuredClone(value),etag:'fixture-version'} : null; },
  async list({prefix}){return {objects:[...data.keys()].filter(k=>k.startsWith(prefix)).map(key=>({key})),truncated:false};},
  async put(k,v){writes.push(k);data.set(k,typeof v==='string' ? JSON.parse(v) : await new Response(v).arrayBuffer());return {etag:'new-version'};}
 }};
const cookie = (await makeSessionCookie({email:env.MANDARINITA_SYNC_EMAIL},env.SESSION_SECRET)).split(';')[0];
globalThis.fetch = async url => {assert.equal(new URL(url).pathname,'/episodes.json');return Response.json({episodes:[]});};
const ctx = (path,options={}) => ({env,request:new Request(origin+path,{...options,headers:{Origin:origin,Cookie:cookie,...options.headers}})});
const internal = '/api/editor/episodes';
const patch = (id,archiveListHidden,headers) => update(ctx(internal,{method:'PATCH',body:JSON.stringify({id,archiveListHidden}),headers}));
const numbers = async (response) => (await response.json()).episodes.map(e=>e.episodeNumber);
assert.deepEqual(await numbers(await list(ctx(internal))),[104,103]);
const previews = (await (await list(ctx(internal))).json()).episodes;
assert.equal(previews.find(entry=>entry.id==='ep-genuine').thumbnail, '/api/published-episodes/ep-genuine/1.png?v=' + revision);
assert.equal(previews.find(entry=>entry.id==='ep-accident').thumbnail,'');
assert.deepEqual(await numbers(await publicList({env})),[103]);
assert.equal((await patch('ep-genuine',true)).status,409);
assert.equal((await patch('ep-accident',true,{Origin:'https://example.test'})).status,403);
assert.equal(writes.length,0);
assert.equal((await patch('ep-accident',true)).status,200);
assert.deepEqual(await numbers(await list(ctx(internal))),[103]);
assert.deepEqual(await numbers(await list(ctx(internal+'?archived=1'))),[104]);
assert.deepEqual(await numbers(await publicList({env})),[103]);
assert.deepEqual(writes,[key('ep-accident')]);
assert.ok(data.has('users/mauricio/projects/accident.mandarinita'));
assert.equal((await patch('ep-accident',false)).status,200);
assert.deepEqual(await numbers(await list(ctx(internal))),[104,103]);
assert.equal((await patch('ep-accident',true)).status,200);
const form=new FormData();const candidate=manifest('ep-replacement',104,'scheduled');
candidate.publishedAt='2028-01-03';form.set('metadata',JSON.stringify(candidate));
form.set('panel-1',new File([new Uint8Array([137,80,78,71])],'fake.png',{type:'image/png'}));
assert.equal((await publish(ctx('/api/published-episodes',{method:'POST',body:form}))).status,200);
assert.equal((await patch('ep-accident',false)).status,409);
assert.deepEqual(await numbers(await publicList({env})),[103]);
console.log('Archived the fictional record only, restored it, reused its number, and retained its private draft. No network calls.');
