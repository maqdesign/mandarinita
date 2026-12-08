import assert from 'node:assert/strict';
import { makeSessionCookie } from '../functions/_lib/session.js';
import { onRequest as list } from '../functions/api/editor/instagram-import.js';
import { onRequestPost as sync } from '../functions/api/editor/instagram-links-sync.js';
import { onRequestPost as decide } from '../functions/api/editor/instagram-links.js';
import { onRequestGet as publicLinks } from '../functions/api/instagram-episode-links.js';
import { INSTAGRAM_PUBLIC_CACHE } from '../functions/_lib/instagram-public-links.js';

const site = 'https://mandarinita.art';
const publicPath = 'https://mandarinita.art/api/instagram-episode-links';
const media = (id,code,caption) => ({ id,media_type:'IMAGE',permalink:'https://instagram.com/p/'+code,caption,timestamp:'2020-05-15T16:00:00Z' });
const post = new Map([
  ['101',media('101','SafeUno','Solo el contenido editorial.')],
  ['102',media('102','SafeDos','Episodio 2: La cena dorada.')],
  ['103',media('103','Privado','Episodio 3: Una viñeta secreta.')],
  ['104',media('104','OtroDos','Episode 2: La cena dorada.')],
  ['105',media('105','Manual','Foto original sin episodio')],
  ['106',media('106','Boceto','Episodio 4: El puente naranja.')]
]);
const published = (id,number,title,props={}) => ({
  id,episodeNumber:number, title:{es:title},status:'published',complete:true,type:'comic',publishedAt:'2020-05-15',
  panels:[{order:1,asset:'/img.png'}],...props
});
const a=published('ep-a',1,'Primera fruta',{source:{instagramMediaId:'101'}});
const b=published('ep-b',2,'La cena dorada');
const c=published('ep-c',3,'Una viñeta secreta',{status:'unpublished'});
const d=published('ep-d',4,'El puente naranja',{complete:false});
const catalog=[a,published('ep-other',99,'La escena sin relación')];
const drive = new Map();
const puts = [];
const fetches = [];
const reads = [];
let sequence=0;
const bkey = 'published/episodes/'+b.id+'/manifest.json';
const ckey = 'published/episodes/'+c.id+'/manifest.json';
const dkey = 'published/episodes/'+d.id+'/manifest.json';
const akey = 'published/episodes/overrides/'+a.id+'.json';
const fixture = (key,object) => drive.set(key,{ etag:'"'+(++sequence)+'"',body:JSON.stringify(object) });
fixture(bkey,b);fixture(ckey,c);fixture(dkey,d);
const bucket = {
  async get(key) {
    reads.push(key);
    const copy=drive.get(key);
    return copy && {httpEtag:copy.etag,json:async()=>JSON.parse(copy.body)};
  },
  async list({prefix}) {
    reads.push('LIST '+prefix);
    return {objects:[...drive.keys()].filter(key=>key.startsWith(prefix)).map(key=>({key}))};
  },
  async put(key,body,{onlyIf}={}) {
    const current=drive.get(key);
    if (onlyIf?.get('If-None-Match') === '*' && current) return null;
    if (onlyIf?.has('If-Match') && onlyIf.get('If-Match') !== current?.etag) return null;
    puts.push(key); const stored={etag:'"'+(++sequence)+'"',body};drive.set(key,stored);return stored;
  }
};
const email = 'user@example.test', fakeToken = 'test-no-real-network';
const env = { MANDARINITA_PROJECTS:bucket, MANDARINITA_SYNC_EMAIL:email, GITHUB_CLIENT_ID:'local',
  GITHUB_CLIENT_SECRET:'local', SESSION_SECRET:'test-secret', META_INSTAGRAM_PRODUCTION_TOKEN:fakeToken,
  ASSETS:{fetch:async request=>{assert.equal(request.url,site+'/episodes.json');return Response.json({episodes:catalog});}} };
const cookie = (await makeSessionCookie({email},env.SESSION_SECRET)).split(';')[0];
const otherCookie = (await makeSessionCookie({email:'different@example.test'},env.SESSION_SECRET)).split(';')[0];
globalThis.fetch = async (input, options={}) => {
  const url = new URL(input);
  fetches.push(url.origin+url.pathname);
  if (url.origin === site && url.pathname === '/episodes.json') return Response.json({episodes:catalog});
  assert.equal(url.origin,'https://graph.facebook.com');
  assert.equal(options.method,'GET');
  assert.equal(options.redirect,'manual');
  assert.equal(options.headers.Authorization,'Bearer '+fakeToken);
  if (url.pathname.endsWith('/17841401877310483/media')) return Response.json({data:[...post.values()]});
  const id = url.pathname.split('/').at(-1);
  assert.ok(post.has(id));
  return Response.json(post.get(id));
};
const request = (path, data, headers={}) => new Request(site+path,{
  method:data===undefined?'GET':'POST', body:data===undefined?undefined:JSON.stringify(data),
  headers:{Cookie:cookie,Origin:site,'Content-Type':'application/json',...headers}
});
const route = async (fn,path,data,headers={}) => fn({request:request(path,data,headers),env});
const syncIt = (selections,headers={}) => route(sync,'/api/editor/instagram-links-sync',{selections},headers);
const visible = async ids => {
  const before = fetches.length;
  const access = reads.length;
  const out = await publicLinks({request:new Request(publicPath+(ids?'?ids='+ids.join(','):'')),env});
  assert.doesNotMatch(out.headers.get('Cache-Control'),/\bmax-age=/);
  assert.equal(fetches.length,before);
  assert.ok(reads.slice(access).every(r=>!r.startsWith('LIST ')));
  const body=await out.json();
  assert.deepEqual(Object.keys(body),['links']);
  return body.links;
};

const source = await route(list,'/api/editor/instagram-import');
assert.equal(source.status,200);
const grants = (await source.json()).posts;
const verified = id => { const {ticket}=grants.find(post=>post.id===id);return {id,ticket}; };
assert.deepEqual(await visible(),{});
const issued = fetches.length;
assert.equal((await syncIt([verified('101')],{Cookie:''})).status,401);
assert.equal((await syncIt([verified('101')],{Cookie:otherCookie})).status,401);
assert.equal((await syncIt([verified('101')],{Origin:'https://example.test'})).status,403);
assert.equal((await syncIt([{id:'9999999',ticket:verified('101').ticket}])).status,403);
assert.equal((await syncIt([verified('101'),{...verified('102'),ticket:'broken'}])).status,403);
assert.equal((await syncIt(Array(13).fill(verified('101')))).status,400);
assert.equal(fetches.length,issued);
assert.deepEqual(puts,[]);

let response=await syncIt(['101','102','103','106'].map(verified));
assert.equal(response.status,200,await response.clone().text());
assert.deepEqual(await response.json(),{ok:true,updated:2,matched:2});
const accepted = {'ep-a':'https://www.instagram.com/p/SafeUno/','ep-b':'https://www.instagram.com/p/SafeDos/'};
assert.deepEqual(await visible(),accepted);
assert.deepEqual(await visible(['ep-b','ep-c','ep-d']),{'ep-b':accepted['ep-b']});
assert.equal((await (await syncIt(['101','102','103','106'].map(verified))).json()).updated,0);
assert.equal(puts.length,1);

fixture(bkey,{...b,status:'unpublished'});
assert.deepEqual(await visible(),{'ep-a':accepted['ep-a']});
fixture(bkey,{...b,archiveListHidden:true});
assert.deepEqual(await visible(),{'ep-a':accepted['ep-a']});
fixture(bkey,{...b,status:'scheduled',publishedAt:'2099-01-01'});
assert.deepEqual(await visible(),{'ep-a':accepted['ep-a']});
fixture(bkey,b);fixture(akey,{id:a.id,status:'unpublished'});
assert.deepEqual(await visible(),{'ep-b':accepted['ep-b']});
drive.delete(akey);
const reject = {postId:'101',episodeId:a.id,decision:'rejected'};
assert.equal((await route(decide,'/api/editor/instagram-links',reject)).status,200);
assert.deepEqual(await visible(),{'ep-b':accepted['ep-b']});
assert.equal((await route(decide,'/api/editor/instagram-links',{...reject,decision:'linked'})).status,200);
assert.deepEqual(await visible(),accepted);
const manual={postId:'105',episodeId:'ep-other',decision:'linked'};
assert.equal((await route(decide,'/api/editor/instagram-links',manual)).status,200);
// A private manual pair cannot reveal a post that has not been account-verified.
assert.deepEqual(await visible(['ep-other']),{});
response=await syncIt(['104','105'].map(verified));
assert.equal(response.status,200);
assert.deepEqual(await response.json(),{ok:true,updated:1,matched:1});
const manualUrl='https://www.instagram.com/p/Manual/';
assert.deepEqual(await visible(),{'ep-a':accepted['ep-a'],'ep-other':manualUrl});
assert.deepEqual(await visible(['ep-other']),{'ep-other':manualUrl});
const otherKey='published/episodes/overrides/ep-other.json';
fixture(otherKey,{id:'ep-other',archiveListHidden:true});
assert.deepEqual(await visible(['ep-other']),{});
drive.delete(otherKey);
assert.equal((await route(decide,'/api/editor/instagram-links',{...manual,decision:'rejected'})).status,200);
assert.deepEqual(await visible(['ep-other']),{});
assert.equal(puts.every(k=>k.startsWith('users/mauricio/editor-private/')),true);

const prior = drive.get(INSTAGRAM_PUBLIC_CACHE);
const corrupted = JSON.parse(prior.body);
corrupted.links[0].permalink='https://www.instagram.com/p/Foreign/';
fixture(INSTAGRAM_PUBLIC_CACHE,corrupted);
assert.deepEqual(await visible(),{});
drive.set(INSTAGRAM_PUBLIC_CACHE,prior);
catalog.splice(0,1);
assert.deepEqual(await visible(),{});
// Existing cached metadata need not have a date. Re-observing a title-only post
// grants the link after exact original-date corroboration, through the same owner routes.
const stamp = '2020-05-15T16:00:00.000Z';
const dating = published('ep-dated',9,'¡La mandarina voladora!');
catalog.push(dating);
post.set('109',media('109','SameDate','¡La mandarina voladora!\nUn clásico de Mandarinita.'));
const datedList = await route(list,'/api/editor/instagram-import');
const dated = (await datedList.json()).posts.find(item=>item.id==='109');
response=await syncIt([{id:dated.id,ticket:dated.ticket}]);
assert.equal(response.status,200);
assert.deepEqual(await visible(),{'ep-dated':'https://www.instagram.com/p/SameDate/'});
const datedIndex = JSON.parse(drive.get(INSTAGRAM_PUBLIC_CACHE).body);
assert.equal(datedIndex.posts.find(entry=>entry.id==='109').publishedAt,stamp);
assert.equal(datedIndex.links.find(entry=>entry.episodeId==='ep-dated').reason,'title-and-date');
console.log('Public Instagram links: signed fixed account, zero visitor Meta or bucket listings, private/archived/retired filtering, manual opt-out, cross-page ambiguity and strictly whitelisted output PASS.');
