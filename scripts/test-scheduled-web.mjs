import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import {readdir,readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
// Uses only in-memory bindings and a synthetic clock.
const cwd=fileURLToPath(new URL('../', import.meta.url));
const mod=path=>import(pathToFileURL(resolve(cwd,path)));
const [episode,image,banner,publicBanner,session]=await Promise.all([
  'functions/api/published-episodes.js',
  'functions/api/published-episodes/[id]/[panel].js',
  'functions/api/admin/banners.js',
  'functions/api/site-content.js',
  'functions/_lib/session.js',
].map(mod));
const database=new DatabaseSync(':memory:');
for(const f of (await readdir(resolve(cwd,'migrations'))).filter(f=>f.endsWith('.sql')).sort()){
  database.exec(await readFile(resolve(cwd,'migrations',f),'utf8'));
}
const db={prepare(sql){
  const sqlStatement=database.prepare(sql);
  function wrap(...v){return {
    async run(){return sqlStatement.run(...v)},async first(){return sqlStatement.get(...v)??null},async all(){return {results:sqlStatement.all(...v)}},
    bind(...params){return wrap(...params)},
  }}
  return wrap();
}};
const clock=globalThis.Date;
let now='2026-12-03T03:55:00.000Z';
globalThis.Date=class extends clock {
  constructor(...v){super(...(v.length?v:[now]));}
  static now(){return clock.parse(now);}
};
const current=new Map();
const bucket={
  async get(key){
    const value=current.get(key);
    return value===undefined ? null : {json:async()=>JSON.parse(value),body:value,httpEtag:'testetag'};
  },
  async put(key, value){current.set(key, typeof value==='string' ? value : await new Response(value).arrayBuffer());},
  async list({prefix}){return {objects:[...current.keys()].filter(k=>k.startsWith(prefix)).map(key=>({key}))};},
};
const env={MANDARINITA_PROJECTS:bucket, MANDARINITA_INBOX:db, SESSION_SECRET:'ephemeral-test', GITHUB_CLIENT_ID:'dummy',GITHUB_CLIENT_SECRET:'dummy',MANDARINITA_SYNC_EMAIL:'test@example.test'};
const cookie=(await session.makeSessionCookie({email:env.MANDARINITA_SYNC_EMAIL},env.SESSION_SECRET)).split(';')[0];
globalThis.fetch=async(url)=>{assert.equal(new URL(url).pathname,'/episodes.json');return Response.json({episodes:[]});};
const origin='https://mandarinita.local.test';
const context=(path,method='GET',body=undefined)=>({request:new Request(origin+path,{method,body,headers:{origin,cookie,...(typeof body==='string'?{'Content-Type':'application/json'}:{})}}),env});
const manifest=Object.freeze({id:'ep-fixture',projectId:'fixture',episodeNumber:4000,title:{es:'Prueba privada',en:'Private fixture'},publishedAt:'2026-12-03',unpublishAt:'2026-12-05',panels:[{order:1,alt:{es:'Imagen de prueba',en:'A test image'}}]});
const form=new FormData();
form.set('metadata', JSON.stringify(manifest));
form.set('panel-1',new File([new Uint8Array([137,80,78,71,13,10,26,10])],'fixture.png',{type:'image/png'}));
const posted=await episode.onRequestPost(context('/api/published-episodes','POST',form));
assert.equal(posted.status,200);
const result=await posted.json();
assert.equal(result.scheduled,true);
const listed=()=>episode.onRequestGet({env});
const panel=async()=>image.onRequestGet({...context(result.episode.panels[0].src),params:{id:manifest.id,panel:'1.png'}});
const isListed=async()=> (await (await listed()).json()).episodes.some(e=>e.id===manifest.id);
assert.equal(await isListed(),false);
assert.equal((await panel()).status,404);
const bannerCtx=()=>context('/api/admin/banners','POST',JSON.stringify({episodeBanner:{episodeId:manifest.id,isNew:true,copyVersion:1,descriptionEs:"¿Quién leyó la caja?",descriptionEn:""}}));
const bannerPost=await banner.onRequestPost(bannerCtx());
assert.equal(bannerPost.status,201,await bannerPost.clone().text());
const created=(await bannerPost.json()).banner;
assert.equal(created.enabled,true);
assert.deepEqual(created.fields['hero.description'], { es: '¿Quién leyó la caja?', en: '' });
const heroData=async()=> (await (await publicBanner.onRequestGet({env})).json()).banners.find(e=>e.id===created.id);
const featured=await heroData();
assert.equal(featured.fields['hero.startAt'].es,'2026-12-03T04:00:00.000Z');
assert.equal(featured.fields['hero.endAt'].es,'2026-12-05T04:00:00.000Z');
const activeSource=(await readFile(resolve(cwd,'site-content.js'),'utf8')).match(/function scheduleIsActive\(banner, now\) \{\n[\s\S]*?\n  \}/)?.[0];
assert.ok(activeSource);
const active=new Function(activeSource+'\nreturn scheduleIsActive;')();
assert.equal(active(featured, Date.now()),false);
now='2026-12-03T04:00:00.000Z';
assert.equal(await isListed(),true);
assert.equal((await panel()).status,200);
assert.equal(active(featured, Date.now()),true);
assert.equal((await listed()).headers.get('Cache-Control'),'no-store'); // A scheduled retirement must stay fresh.

now='2026-12-05T04:00:00.000Z';
assert.equal(await isListed(),false);
assert.equal((await panel()).status,404);
assert.equal(active(featured, Date.now()),false);
assert.equal(featured.fields['hero.eyebrow'].es,'Nuevo episodio');
assert.equal(featured.fields['hero.isNew'].es,'true');
async function checkFeatured(projectId, date, explicitRecovery) {
  const id = 'ep-' + projectId;
  const importForm = new FormData();
  importForm.set('metadata',JSON.stringify({...manifest,id,projectId,episodeNumber: projectId==='ig-7600' ? 76 : projectId==='legacy-fix' ? 75 : 73,
    publishedAt:date,unpublishAt:null,recoveredFromInstagram:explicitRecovery}));
  importForm.set('panel-1',form.get('panel-1'));
  const ep = await episode.onRequestPost(context('/api/published-episodes','POST',importForm));
  assert.equal(ep.status,200,await ep.clone().text());
  const posted = await banner.onRequestPost(context('/api/admin/banners','POST',JSON.stringify({episodeBanner:{
    episodeId:id,isNew:true,descriptionEs:'Una nueva historieta',descriptionEn:'New comic'
  }})));
  assert.equal(posted.status,201,await posted.clone().text());
  const f = (await posted.json()).banner.fields;
  assert.equal(f['hero.eyebrow'].es,'Episodio destacado');
  assert.equal(f['hero.eyebrow'].en,'Featured episode');
  assert.equal(f['hero.isNew'].es,'false');
  assert.deepEqual(f['hero.description'], { es: '', en: '' }); // Old clients cannot publish non-editorial prose.
}
await checkFeatured('ig-7600','2026-12-05',false); // Legacy ID overrides even today's date.
await checkFeatured('legacy-fix','2026-12-05',true);
await checkFeatured('older-original','2022-08-13',false);
console.log('PASS: episode scheduling and retirement; recovered and backdated banners are featured, not premieres. No real writes.');
