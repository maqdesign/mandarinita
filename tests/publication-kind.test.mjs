import test from 'node:test';
import assert from 'node:assert/strict';
import {onRequestPost,onRequestGet} from '../functions/api/published-episodes.js';
import {onRequestPatch} from '../functions/api/editor/episodes.js';
import {makeSessionCookie} from '../functions/_lib/session.js';
import {readFileSync} from 'node:fs';
test('unnumbered posts are isolated from numbered episode allocation, timing and editing',async()=>{
 const stored=new Map();
 const bucket={async get(k){const v=stored.get(k);return v===undefined?null:{json:async()=>JSON.parse(v),body:v}},async put(k,v){stored.set(k,typeof v==='string'?v:await new Response(v).arrayBuffer())},async list({prefix}){return {objects:[...stored.keys()].filter(k=>k.startsWith(prefix)).map(key=>({key}))};}};
 const env={MANDARINITA_PROJECTS:bucket,SESSION_SECRET:'test-only',GITHUB_CLIENT_ID:'dummy',GITHUB_CLIENT_SECRET:'dummy',MANDARINITA_SYNC_EMAIL:'test@example.test'};
 const cookie=(await makeSessionCookie({email:env.MANDARINITA_SYNC_EMAIL},env.SESSION_SECRET)).split(';')[0];
 const origin='https://mandarinita.local.test';
 const ctx=(method,body,endpoint='/api/published-episodes')=>({env,request:new Request(origin+endpoint,{method,body,headers:{origin,cookie,...(typeof body==='string'?{'Content-Type':'application/json'}:{})}})});
 const previous=globalThis.fetch;globalThis.fetch=async()=>Response.json({episodes:[]});
 const base={title:{es:'Texto de prueba',en:'Test content'},publishedAt:'2020-01-01',panels:[{order:1,alt:{es:'Una imagen de prueba',en:'An image for testing'}}]};
 function form(projectId,kind,number,extra={}){const f=new FormData();f.set('metadata',JSON.stringify({...base,id:'ep-'+projectId,projectId,publicationKind:kind,episodeNumber:number,...extra}));f.set('panel-1',new File([new Uint8Array([137,80,78,71,13,10,26,10])],'dummy.png',{type:'image/png'}));return f;}
 try{
  assert.equal((await onRequestPost(ctx('POST',form('post-fixture','publication',null)))).status,200);
  assert.equal((await onRequestPost(ctx('POST',form('post-two','publication',null)))).status,200);
  assert.equal((await onRequestPost(ctx('POST',form('numbered','episode',101)))).status,200);
  assert.equal((await onRequestPost(ctx('POST',form('numbered-duplicate','episode',101)))).status,409);
  assert.equal((await onRequestPost(ctx('POST',form('bad-post','publication',102)))).status,400);
  assert.equal((await onRequestPost(ctx('POST',form('post-fixture','episode',102)))).status,409);
  assert.equal((await onRequestPost(ctx('POST',form('post-future','publication',null,{publishedAt:'2099-01-01'})))).status,200);
  let result=await (await onRequestGet({env})).json();
  assert.deepEqual(result.episodes.map(e=>e.episodeNumber),[101]);
  assert.equal(result.publications.length,2);assert.ok(result.publications.every(p=>p.episodeNumber===null&&p.type==='publication'));
  const patch={id:'ep-post-fixture',episodeNumber:null,title:base.title,status:'unpublished',publishedAt:base.publishedAt};
  assert.equal((await onRequestPatch(ctx('PATCH',JSON.stringify(patch),'/api/editor/episodes'))).status,200);
  result=await (await onRequestGet({env})).json();assert.equal(result.publications.length,1);assert.equal(result.episodes.length,1);
 }finally{globalThis.fetch=previous;}
});
test('editor separates kind and channel; disables number and does not convert the project',()=>{
 const html=readFileSync('editor.html','utf8'),js=readFileSync('editor.js','utf8');
 assert.match(html,/id="channel-publication-kind"/);assert.match(html,/id="publish-kind"/);
 assert.match(js,/field.disabled=post; field.required=!post/);
 assert.match(js,/publicationKind:kind, episodeNumber/);
 assert.match(js,/if\(post\)flag.checked=false/);
 assert.match(js,/post\?'publicaciones':'episodios'/);
 assert.match(js,/state.publicationKind=kind/);
 const publicJS=readFileSync('publicaciones.js','utf8');assert.match(publicJS,/data.publications/);
});
