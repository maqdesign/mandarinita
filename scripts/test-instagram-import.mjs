import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
import {onRequest} from '../functions/api/editor/instagram-import.js';
import {makeSessionCookie} from '../functions/_lib/session.js';

const origin = 'https://mandarinita.art', testPath = '/api/editor/instagram-import';
const owner = 'qa@example.com';
const env = {SESSION_SECRET:'qa-only',MANDARINITA_SYNC_EMAIL:owner,META_INSTAGRAM_PRODUCTION_TOKEN:'graph-test-only'};
const cookie = (await makeSessionCookie({email:owner},env.SESSION_SECRET)).split(';')[0];
const account = '17841401877310483';
const media = {
  id:'1234',caption:'Prueba sintética 👍\n#Mandarinita',media_type:'CAROUSEL_ALBUM',
  timestamp:'2026-05-01T10:33:00+0000',permalink:'https://www.instagram.com/p/mockABC/'
};
const imageUrls = ['https://scontent.cdninstagram.com/a.jpg?auth=signed1','https://scontent.fbcdn.net/a.jpg?auth=signed2'];
let requests = [], changes = {}, edge;

globalThis.fetch = async (input,init) => {
  const url = new URL(input);
  requests.push({url,init});
  assert.equal(init.method,'GET');
  assert.equal(init.redirect,'manual');
  if (url.hostname === 'graph.facebook.com') {
    assert.equal(init.headers.Authorization,'Bearer graph-test-only');
    assert(!url.searchParams.has('access_token'));
    if (url.pathname === '/v27.0/'+account+'/media') {
      if (edge) return edge;
      return Response.json({
        data:[media,{...media,id:'1235',media_type:'VIDEO'},{...media,id:'1236',permalink:'https://other.example/p/mock'}],
        paging:{next:'https://attacker.example/?access_token=replace-me',cursors:{after:'cur=='}}
      });
    }
    if (url.pathname === '/v27.0/1234') return Response.json({...media,...changes.item});
    if (url.pathname === '/v27.0/1234/children') return Response.json(changes.children || {
      data:imageUrls.map(media_url => ({media_type:'IMAGE',media_url}))
    });
    throw new Error('Unexpected Graph path');
  }
  assert(imageUrls.includes(url.href));
  assert(!init.headers.Authorization);
  if (changes.redirect) return new Response(null,{status:301,headers:{Location:'https://private.example/img'}});
  if (changes.big) return new Response(new Uint8Array([255,216,255,16,217]),{headers:{'Content-Type':'image/jpeg','Content-Length':'3145729'}});
  return new Response(new Uint8Array(changes.fakeSignature ? [1,2,3,4,5] : [255,216,255,16,217]),{headers:{'Content-Type':'image/jpeg'}});
};

const call = (options = {}) => onRequest({request:new Request((options.origin || origin)+testPath+(options.query || ''),{
  method:options.method || 'GET',
  headers:{...(options.auth === false ? {} : {Cookie:cookie}),...(options.body && {Origin:options.requestOrigin || origin,'Content-Type':'application/json'})},
  ...(options.body && {body:JSON.stringify(options.body)})
}),env: options.env || env});

assert.equal((await call({auth:false})).status,401);
assert.equal((await call({origin:'https://www.mandarinita.art'})).status,404);
assert.equal((await call({env:{...env,META_INSTAGRAM_PRODUCTION_TOKEN:''}})).status,424);
assert.equal(requests.length,0);
let response = await call();
assert.equal(response.status,200);
assert.equal(response.headers.get('cache-control'),'private, no-store');
const list = await response.json();
assert.equal(list.posts.length,1);
assert.equal(list.nextCursor,'cur==');
assert.equal(list.posts[0].caption,media.caption);
assert(!JSON.stringify(list).includes('attacker'));
assert(!JSON.stringify(list).includes('signed'));
await call({query:'?cursor=cur%3D%3D'});
assert.equal(requests.at(-1).url.searchParams.get('after'),'cur==');
assert.equal((await call({query:'?cursor=http%3A%2F%2Fexample.org'})).status,400);
const body = {id:list.posts[0].id,ticket:list.posts[0].ticket};
let before = requests.length;
assert.equal((await call({method:'POST',body:{...body,id:'5678'}})).status,403);
assert.equal((await call({method:'POST',body:{...body,ticket:'incorrect'}})).status,403);
assert.equal((await call({method:'POST',requestOrigin:'https://other.example',body})).status,403);
assert.equal(requests.length,before);
response = await call({method:'POST',body});
assert.equal(response.status,200);
const recovered = await response.json();
assert.deepEqual(recovered.images.map(img=>img.body),[btoa(String.fromCharCode(255,216,255,16,217)),btoa(String.fromCharCode(255,216,255,16,217))]);
assert(!JSON.stringify(recovered).includes('signed'));
assert.equal(recovered.post.permalink,media.permalink);

for (const dangerous of ['http://scontent.fbcdn.net/a.jpg','https://fbcdn.net.attacker.example/a.jpg','https://127.0.0.1/a.jpg',
   'https://someone@fbcdn.net/a.jpg','https://fbcdn.net:8443/a.jpg']) {
  changes.children={data:[{media_type:'IMAGE',media_url:dangerous}]};
  before = requests.length;
  assert.equal((await call({method:'POST',body})).status,502);
  assert(requests.slice(before).every(r=>r.url.hostname==='graph.facebook.com'));
}
changes.children={data:[{media_type:'VIDEO',media_url:imageUrls[0]}]};
assert.equal((await call({method:'POST',body})).status,422);
changes={redirect:true};
assert.equal((await call({method:'POST',body})).status,502);
changes={big:true};
assert.equal((await call({method:'POST',body})).status,413);
changes={fakeSignature:true};
assert.equal((await call({method:'POST',body})).status,502);
changes={};

const coverQuery = '?thumbnail='+encodeURIComponent(body.id)+'&ticket='+encodeURIComponent(body.ticket);
before = requests.length;
assert.equal((await call({auth:false,query:coverQuery})).status,401);
assert.equal((await call({query:coverQuery.replace('1234','9876')})).status,403);
assert.equal((await call({query:'?thumbnail=1234&ticket=missing'})).status,403);
assert.equal(requests.length,before);
response = await call({query:coverQuery});
assert.equal(response.status,200);
assert.equal(response.headers.get('content-type'),'image/jpeg');
assert.equal(response.headers.get('cache-control'),'private, no-store');
assert.equal(response.headers.get('cross-origin-resource-policy'),'same-origin');
assert.deepEqual(Array.from(new Uint8Array(await response.arrayBuffer())),[255,216,255,16,217]);
assert.equal(requests.length-before,3);
assert.equal(requests.at(-2).url.searchParams.get('limit'),'1');
assert.equal(requests.at(-1).url.href,imageUrls[0]);
assert(!response.headers.has('location'));

changes={item:{media_type:'IMAGE',media_url:imageUrls[1]}};
before = requests.length;
assert.equal((await call({query:coverQuery})).status,200);
assert.equal(requests.length-before,2);
assert.equal(requests.at(-1).url.href,imageUrls[1]);
changes={children:{data:[{media_type:'VIDEO',media_url:imageUrls[0]}]}};
before = requests.length;
assert.equal((await call({query:coverQuery})).status,422);
assert.equal(requests.length-before,2);
changes={children:{data:[{media_type:'IMAGE',media_url:'https://cdninstagram.com.evil.example/file.jpg'}]}};
before = requests.length;
assert.equal((await call({query:coverQuery})).status,502);
assert.equal(requests.length-before,2);
changes={redirect:true};
assert.equal((await call({query:coverQuery})).status,502);
changes={big:true};
assert.equal((await call({query:coverQuery})).status,413);
changes={fakeSignature:true};
assert.equal((await call({query:coverQuery})).status,502);
changes={};

edge = Response.json({error:{code:200,message:'private response details and tokens'}},{status:400});
response = await call();
assert.equal(response.status,424);
const permission = await response.json();
assert.equal(permission.code,'meta_read_permission_required');
assert(!JSON.stringify(permission).includes('tokens'));
assert(requests.every(r=>!r.url.pathname.includes('publish')));

const window = {};
class LocalImage {
  constructor() { this.naturalWidth=1080; this.naturalHeight=1350; }
  set src(_) { queueMicrotask(()=>this.onload()); }
}
const template = await readFile(new URL('../editor-instagram-import.js',import.meta.url),'utf8');
vm.runInNewContext(template,{
  window,location:{origin},Image:LocalImage,crypto,Date,URLSearchParams,
  document:{createElement:()=>({getContext:()=>({fillRect(){},drawImage(){}}),toDataURL:()=>'data:image/jpeg;base64,AA=='})},
  fetch: async (path,opts) => {
    assert.equal(path,testPath);
    assert.equal(opts.credentials,'same-origin');
    assert.equal(opts.redirect,'error');
    return Response.json(opts.method==='POST' ? recovered : list);
  }
});
const clientList = await window.MandarinitaInstagramImport.list();
assert.equal(window.MandarinitaInstagramImport.thumbnail(clientList.posts[0]),testPath+coverQuery);
assert.equal(window.MandarinitaInstagramImport.thumbnail({id:'http',ticket:body.ticket}),'');
assert.equal(window.MandarinitaInstagramImport.thumbnail({id:'1234',ticket:'bad'}),'');
const draft = await window.MandarinitaInstagramImport.prepare(clientList.posts[0]);
assert.equal(draft.status,'review');
assert.equal(draft.projectId,'ig-1234');
assert.equal(draft.instagramSource.caption,media.caption);
assert.equal(draft.instagramSource.permalink,media.permalink);
assert.equal(draft.panels.length,2);
assert.equal(draft.panels[0].items[0].src,'data:image/jpeg;base64,AA==');
assert.equal(draft.panels[0].items[0].w,600);
assert.equal(draft.panels[0].items[0].h,750);
assert(!Object.hasOwn(draft,'publishedAt'));
console.log('Private Instagram reads, signed selections, private covers, redirect/host/cap guards and editable review project passed; no publishing calls.');
