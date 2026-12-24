import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync, existsSync} from 'node:fs';
import {onRequest} from '../functions/_middleware.js';
import {activeBanner,embeddedBannerJson} from '../functions/_lib/public-banners.js';
const old='00000000-0000-4000-8000-000000000001',current='00000000-0000-4000-8000-000000000002';
const path=v=>'/api/published-episodes/ep-fixture/1.png?v='+v;
const banner={id:'banner',image_path:path(old),episode_id:'ep-fixture',media_type:'episode',alt_es:'Viñeta uno',title_first_es:'Texto de portada',cta_href:'/episodios?x=1',starts_at:'',ends_at:''};
function envStatus(status, extras={}){
 const ops=[];
 const prepare=query=>({bind:()=>({run:async()=>{},first:async()=>null,all:async()=>({results:[]})}),all:async()=>({results:query.includes('hero_banners')?[{...banner,...extras}]:[]})});
 return [{MANDARINITA_INBOX:{prepare},MANDARINITA_PROJECTS:{get:async()=>({json:async()=>({id:'ep-fixture',revision:current,status,complete:true,panels:[{order:1}]})})}},ops];
}
async function capture(status,pathSuffix='/',extras={}){
 const [env,ops]=envStatus(status,extras);
 globalThis.HTMLRewriter=class{
  on(selector,{element}){const row={selector,attrs:{},append:''};ops.push(row);
   element({setAttribute:(k,v)=>row.attrs[k]=v,getAttribute:k=>k==='data-live-content'?'hero.title.first':'hero',
    append:(s)=>row.append=s,setInnerContent:t=>row.copy=t,remove(){},removeAttribute(){}});return this;}
  transform(r){return r;}
 };
 const r=await onRequest({request:new Request('https://mandarinita.art'+pathSuffix),env,
  next:async()=>new Response('<html></html>',{headers:{'Content-Type':'text/html','ETag':'x'}}),waitUntil(){}});
 return {r,ops};
}
test('initial HTML picks current published image and same seed as public client',async()=>{
 const {r,ops}=await capture('published');
 const img=ops.find(x=>x.selector==='img.hero-family-image');
 assert.equal(img.attrs.src,'https://mandarinita.art'+path(current));
 assert.equal(img.attrs.alt,'Viñeta uno');assert.equal(r.headers.get('etag'),null);
 const seed=ops.find(x=>x.selector==='section.hero').append;
 assert.ok(seed.includes('public-hero-banners')&&seed.includes(current)&&!seed.includes(old));
 assert.equal(ops.find(x=>x.selector==='.hero [data-live-content]').copy,'Texto de portada');
});
test('nonpublic art and future banners do not replace the initial fallback image',async()=>{
 assert.ok(!(await capture('unpublished')).ops.some(x=>x.selector==='img.hero-family-image'));
 assert.ok(!(await capture('published','/',{starts_at:'2099-01-01T12:00:00Z'})).ops.some(x=>x.selector==='img.hero-family-image'));
 assert.equal(activeBanner([],new Date()),null);
});
test('JSON seed cannot terminate its script element',()=>{
 const fixture=[{x:'</script><script>example</script>'}];
 assert.ok(!embeddedBannerJson(fixture).includes('<'));
 assert.deepEqual(JSON.parse(embeddedBannerJson(fixture)),fixture);
});
test('all 14 portrait sources have responsive small copies, preserving full downloads',()=>{
 const text=readFileSync('index.html','utf8'), links=[...text.matchAll(/<img[^>]*data-download-src="([^"]+)"[^>]*>/g)];
 assert.equal(links.length,14);
 for(const [tag,download] of links){
  assert.match(download,/^assets\/watermarked\/characters\//);assert.ok(existsSync(download));
  assert.match(tag,/sizes="/);assert.match(tag,/loading="lazy"/);
  for(const f of tag.matchAll(/assets\/home-portraits\/[\w.-]+\.webp/g))assert.ok(existsSync(f[0]),f[0]);
 }
});
