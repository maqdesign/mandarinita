import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import * as edit from '../functions/api/editor/archive-art.js';
import * as catalog from '../functions/api/published-episodes.js';
import * as panel from '../functions/api/published-episodes/[id]/[panel].js';
import {makeSessionCookie} from '../functions/_lib/session.js';
import {artPointer} from '../functions/_lib/archive-art.js';

const origin='https://mandarinita.local.test';
const id='ep-fixture-archive';
const originals=[
  {id,type:'comic',status:'published',complete:true,episodeNumber:777,publishedAt:'2009-01-02',title:{es:'Original',en:'Original'},source:{externalLinks:[{label:'Histórico',url:'https://example.test'}]},panels:[{order:1,src:'assets/episodes/fixture/original.png',sourceSrc:'assets/episodes/fixture/source.png',alt:{es:'Escena ficticia',en:'A fictitious scene'}}]},
  {id:'ep-video',type:'reel',complete:true,status:'published',panels:[]}
];
originals[0].panels.push({...originals[0].panels[0],order:2,src:'assets/episodes/fixture/untouched.png',sourceSrc:'assets/episodes/fixture/source2.png'});
const originCatalog = {episodes:originals};
const storage=new Map();
let sequence=0,failAsset=false, forceRace=false, pointerReads=0;
const bucket={
  async head(key){return storage.get(key) || null;},
  async get(key){if(key===artPointer(id))pointerReads++;const item=storage.get(key); return item ? {...item,body:item.value,json:async()=>JSON.parse(item.value),httpEtag:'"'+item.etag+'"'} : null;},
  async list({prefix,include}){return {objects:[...storage.keys()].filter(key=>key.startsWith(prefix)).map(key=>({key,customMetadata:include?.includes('customMetadata')?storage.get(key).customMetadata:undefined})),truncated:false};},
  async put(key,body,{onlyIf,customMetadata}={}){
    if (key.includes('/releases/') && failAsset) throw Error('Synthetic upload failure');
    if (key===artPointer(id) && forceRace) return null;
    const prior=storage.get(key);
    if (onlyIf?.etagDoesNotMatch==='*' && prior || onlyIf?.etagMatches && prior?.etag!==onlyIf.etagMatches) return null;
    const next={value:typeof body==='string'?body:await new Response(body).arrayBuffer(),etag:'rev'+(++sequence),customMetadata};
    storage.set(key,next);return next;
  }
};
const env={MANDARINITA_PROJECTS:bucket,SESSION_SECRET:'isolated-fixture',GITHUB_CLIENT_ID:'dummy',GITHUB_CLIENT_SECRET:'dummy',MANDARINITA_SYNC_EMAIL:'editor@example.test'};
const cookie=(await makeSessionCookie({email:env.MANDARINITA_SYNC_EMAIL},env.SESSION_SECRET)).split(';')[0];
globalThis.fetch=async url=>{assert.equal(new URL(url).pathname,'/episodes.json');return Response.json(originCatalog);};
const path='/api/editor/archive-art?id='+id;
const req=(paths=path,{method='GET',body,authorized=true,allowedOrigin=true}={})=>({env,request:new Request(origin+paths,{method,body,headers:{...(authorized?{cookie}:{}),origin:allowedOrigin?origin:'https://elsewhere.example'}})});
const png=new Uint8Array([137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82,0,0,0,1,0,0,0,1,8,6,0,0,0,0,0,0,0]);
const form=(expected='',action='replace',withImage=true,order=1,base={})=>{const f=new FormData();f.set('confirmedId',id);f.set('action',action);f.set('expected',expected);f.set('baseAssets',JSON.stringify(base));if(withImage)f.set('panel-'+order,new File([png],'fixture.png',{type:'image/png'}));return f;};
function panelRequest(revision){return panel.onRequestGet({...req('/api/published-episodes/'+id+'/1.png?v='+revision),params:{id,panel:'1.png'}});}
const save=(expected,action='replace',order=1,base={})=>edit.onRequestPost(req(path,{method:'POST',body:form(expected,action,action==='replace',order,base)}));
const feed=async()=>await (await catalog.onRequestGet({env})).json();

assert.equal((await edit.onRequestGet(req(path,{authorized:false}))).status,401);
assert.equal((await edit.onRequestPost(req(path,{method:'POST',body:form(),allowedOrigin:false}))).status,403);
assert.equal((await edit.onRequestGet(req('/api/editor/archive-art?id=ep-video'))).status,404);
assert.equal((await edit.onRequestPost(req(path,{method:'POST',body:form('','replace',false)}))).status,400);
assert.equal(storage.size,0);
const first=await (await save('')).json();
assert.ok(first.etag && first.revision);
assert.equal(first.number,777);
assert.equal((await panelRequest(first.revision)).status,200);
assert.equal((await feed()).episodes.length,0,'Do not create a second public episode');
assert.equal((await feed()).artwork[0].id,id);
assert.equal((await save('')).status,409);

const source=await readFile(new URL('../app.js', import.meta.url),'utf8');
const merge=source.match(/window\.mandarinitaEpisodesCatalogPromise \|\|= fetch[\s\S]*?return catalog;\n\}\);/)[0];
const previousReads=pointerReads;
const payload=await feed();
assert.equal(pointerReads,previousReads,'Public feed projects active artwork with LIST metadata, not per-record GET');
const vmContext=vm.createContext({window:{},Intl,Date,Map,Set,Array,Object,fetch:async name=>Response.json(name==='episodes.json'?originCatalog:payload)});
vm.runInContext(merge,vmContext);
const merged=JSON.parse(JSON.stringify(await vmContext.window.mandarinitaEpisodesCatalogPromise));
const revised=merged.episodes.filter(e=>e.id===id);
assert.equal(revised.length,1);
assert.deepEqual(revised[0].title,originals[0].title);
assert.equal(revised[0].publishedAt,originals[0].publishedAt);
assert.deepEqual(revised[0].source,originals[0].source);
assert.deepEqual(revised[0].panels[0].alt,originals[0].panels[0].alt);
assert.match(revised[0].panels[0].src,new RegExp(first.revision));
assert.equal(revised[0].panels[0].src,revised[0].panels[0].sourceSrc);
assert.deepEqual(revised[0].panels[1],originals[0].panels[1]);
assert.equal((await save(first.etag)).status,409,'Even fresh preview ETag cannot authorize a stale draft panel');

failAsset=true;
assert.equal((await save(first.etag,'replace',1,first.assets)).status,503);
failAsset=false;
assert.equal((await feed()).artwork[0].revision,first.revision);
forceRace=true;
assert.equal((await save(first.etag,'replace',1,first.assets)).status,409);
forceRace=false;
assert.equal((await feed()).artwork[0].revision,first.revision);
const second=await (await save(first.etag,'replace',2)).json();
assert.deepEqual(second.orders,[1,2]);
assert.equal(second.assets[1],first.revision,'Disjoint retouch inherits prior existing artwork');
assert.equal((await panelRequest(second.revision)).status,200,'Composite current revision serves inherited art');
assert.equal(second.previous,first.revision);
assert.notEqual(second.revision,first.revision);
const previous=await (await save(second.etag,'restore')).json();
assert.equal(previous.revision,first.revision);
assert.equal((await panelRequest(second.revision)).status,404);
const restoredOriginal=await (await save(previous.etag,'restore')).json();
assert.equal(restoredOriginal.revision,null);
assert.deepEqual((await feed()).artwork,[]);
assert.equal((await panelRequest(first.revision)).status,404);
assert.equal(originals[0].panels[0].src,'assets/episodes/fixture/original.png');

const third=await (await save(restoredOriginal.etag)).json();
await bucket.put('published/episodes/overrides/'+id+'.json',JSON.stringify({id,status:'published',episodeNumber:778,title:{es:'Editado con anterioridad',en:'Edited before'}}));
const effective = await (await edit.onRequestGet(req())).json();
assert.equal(effective.number,778);
assert.equal(effective.title.es,'Editado con anterioridad');
await bucket.put('published/episodes/overrides/'+id+'.json',JSON.stringify({id,status:'unpublished'}));
assert.equal((await panelRequest(third.revision)).status,404);
assert.deepEqual((await feed()).artwork,[],'Unpublished artwork is excluded from public feed');
assert.equal((await save(third.etag)).status,404);
console.log('PASS: private mutations, explicit same-ID replacement, same numbering/date/alt/source, no duplicate, stale/racing write handling, upload failure, rollback, and editorial visibility.');
