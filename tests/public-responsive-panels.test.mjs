import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { pngDimensions, matchesPreview, getPreviewSpecs, panelPreviewUrls, panelPreviewKey, acceptedFirstPanelPreviews } from '../functions/_lib/responsive-panels.js';
import { onRequestGet } from '../functions/api/published-episodes/[id]/[panel].js';

const id='ep-fixture';
const revision='12345678-1234-1234-1234-123456789abc';
const prefix='published/episodes/';
const png=(width,height)=>{
  const bytes=new Uint8Array(256);
  bytes.set([137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82]);
  const view=new DataView(bytes.buffer);view.setUint32(16,width);view.setUint32(20,height);
  return bytes;
};
const webp=(width,height)=>{
  const bytes=new Uint8Array(30);const view=new DataView(bytes.buffer);
  bytes.set(Buffer.from('RIFF'));view.setUint32(4,22,true);bytes.set(Buffer.from('WEBPVP8X'),8);view.setUint32(16,10,true);
  const w=width-1,h=height-1;bytes.set([w&255,(w>>8)&255,(w>>16)&255,h&255,(h>>8)&255,(h>>16)&255],24);
  return bytes;
};
const box=(type,...parts)=>{const payload=Buffer.concat(parts);const header=Buffer.alloc(8);header.writeUInt32BE(payload.length+8);header.write(type,4,'ascii');return Buffer.concat([header,payload]);};
const avif=(width,height)=>{
  const geometry=Buffer.alloc(12);geometry.writeUInt32BE(width,4);geometry.writeUInt32BE(height,8);
  return Buffer.concat([box('ftyp',Buffer.from('avif'),Buffer.alloc(4),Buffer.from('avif')),box('meta',Buffer.alloc(4),box('iprp',box('ipco',box('ispe',geometry))))]);
};
const spec={format:'webp',width:480,height:600,bytes:30};
const panel={order:1,width:1080,height:1350,previews:[spec]};
const record={id,revision,complete:true,episodeNumber:106,status:'published',publishedAt:'2025-01-01',panels:[panel]};

test('header validators accept actual geometry and reject spoofed format/dimensions',()=>{
  assert.deepEqual(pngDimensions(png(1080,1350)),{width:1080,height:1350});
  assert.equal(pngDimensions(new Uint8Array(24)),null);
  assert.equal(matchesPreview(webp(480,600),'webp',480,600),true);
  assert.equal(matchesPreview(webp(480,600),'webp',480,480),false);
  assert.equal(matchesPreview(avif(720,900),'avif',720,900),true);
  assert.equal(matchesPreview(avif(720,900),'webp',720,900),false);
});
test('manifest URLs only advertise valid no-upscale derivative dimensions and known formats',()=>{
  const invalid={...panel,previews:[spec,spec,{format:'svg',width:720,height:900,bytes:20},{format:'webp',width:720,height:100,bytes:25}]};
  assert.deepEqual(getPreviewSpecs(invalid),[spec]);
  assert.deepEqual(panelPreviewUrls(id,revision,invalid),{dimensions:{width:1080,height:1350},preview:{webp:[{url:`/api/published-episodes/${id}/1-480.webp?v=${revision}`,width:480,height:600}],avif:[]}});
  assert.equal(panelPreviewUrls(id,revision,{order:1}),null);
  assert.deepEqual(getPreviewSpecs({width:320,height:400,previews:[spec]}),[]);
});
test('multipart derivatives are optional, strictly sized, smaller than PNG and within remaining budget',async()=>{
  const form=new FormData(),source=new File([png(1080,1350)],'1.png',{type:'image/png'});
  form.set('preview-1-480-webp',new File([webp(480,600)],'valid.webp',{type:'image/webp'}));
  form.set('preview-1-720-webp',new File([webp(720,400)],'bad.webp',{type:'image/webp'}));
  form.set('preview-1-720-avif',new File([avif(720,900)],'valid.avif',{type:'image/avif'}));
  assert.deepEqual((await acceptedFirstPanelPreviews(form,{file:source,width:1080,height:1350},500)).map(x=>[x.format,x.width]),[['webp',480],['avif',720]]);
  assert.equal((await acceptedFirstPanelPreviews(form,{file:source,width:1080,height:1350},30)).length,1);
  assert.deepEqual(await acceptedFirstPanelPreviews(form,{file:source},500),[]);
});
function fixtureBucket({missingPreview=false,unavailable=false,missingManifest=false}={}){
  return {async get(key){
    if(key===`${prefix}${id}/manifest.json`)return missingManifest?null:{json:async()=>unavailable?{...record,status:'unpublished'}:record};
    if(key===panelPreviewKey(prefix,id,revision,1,'webp',480))return missingPreview?null:{body:webp(480,600),httpEtag:'"preview"'};
    if(key===`${prefix}${id}/releases/${revision}/panels/01.png`)return {body:png(1080,1350),httpEtag:'"original"'};
    return null;
  }};
}
const request=(panel,options={},v=revision,extra='')=>onRequestGet({params:{id,panel},env:{MANDARINITA_PROJECTS:fixtureBucket(options)},request:new Request(`https://mandarinita.art/api/published-episodes/${id}/${panel}?v=${v}${extra}`)});
test('public variant route preserves revision/availability/manifest checks and original download',async()=>{
  const good=await request('1-480.webp');assert.equal(good.status,200);assert.equal(good.headers.get('Content-Type'),'image/webp');
  assert.equal((await request('1-480.webp',{unavailable:true})).status,404);
  assert.equal((await request('1-480.webp',{missingManifest:true})).status,404);
  assert.equal((await request('1-720.webp')).status,404);
  assert.equal((await request('1-480.webp',{},'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa')).status,404);
  assert.equal((await request('1-480.webp',{},revision,'&download=1')).status,404);
  const fallback=await request('1-480.webp',{missingPreview:true});assert.equal(fallback.status,307);assert.equal(fallback.headers.get('location'),`/api/published-episodes/${id}/1.png?v=${revision}`);assert.equal(fallback.headers.get('cache-control'),'no-store');
  const download=await request('1.png',{},revision,'&download=1');assert.equal(download.status,200);assert.equal(download.headers.get('content-type'),'image/png');assert.match(download.headers.get('content-disposition'),/^attachment/);
});
test('SSR and carousel preserve original fallback and only request one preferred LCP preload',()=>{
  const root=new URL('../',import.meta.url);
  const index=fs.readFileSync(new URL('index.html',root),'utf8');
  const middle=fs.readFileSync(new URL('functions/_middleware.js',root),'utf8');
  const client=fs.readFileSync(new URL('site-content.js',root),'utf8');
  const editor=fs.readFileSync(new URL('editor.js',root),'utf8');
  assert.match(index,/<picture class="hero-responsive-picture">(?:<source[^>]+>)?<img class="hero-family-image"/);
  assert.match(middle,/const preferred=avif\|\|webp/);
  assert.match(middle,/node\.append\(preload,\{html:true\}\)/);
  assert.match(client,/heroImage\.dataset\.previewFallback/);
  assert.match(client,/safePreviewSrcset\(incomingImage,banner\.imageResponsive,'avif'\)/);
  assert.match(editor,/payload\.append\(`panel-\$\{index \+ 1\}`, image/);
  assert.match(editor,/preview-1-\$\{width\}-\$\{format\}/);
});

test('audited legacy cover resolves only its exact public revision and panel',()=>{
 const episode='ep-b55551b8-ced1-4e8c-a6e7-a26e5755a2a2';
 const rev='1af295f2-45cd-4ec8-a2f3-b9342c1d5115';
 const legacy={order:1,alt:{es:'Viñeta 1'}};
 const result=panelPreviewUrls(episode,rev,legacy);
 assert.deepEqual(result.dimensions,{width:1080,height:1350});
 assert.deepEqual(result.preview.webp.map(x=>x.width),[480,720,1080]);
 assert.deepEqual(result.preview.avif.map(x=>x.width),[480,720,1080]);
 assert.equal(panelPreviewUrls(episode,revision,legacy),null);
 assert.equal(panelPreviewUrls(id,rev,legacy),null);
 assert.equal(panelPreviewUrls(episode,rev,{order:2}),null);
 assert.deepEqual(legacy,{order:1,alt:{es:'Viñeta 1'}});
 assert.deepEqual(panelPreviewUrls(episode,rev,{...legacy,width:100,height:125}).preview,{avif:[],webp:[]});
});
test('legacy cover route requires current published manifest and preserves PNG',async()=>{
 const episode='ep-b55551b8-ced1-4e8c-a6e7-a26e5755a2a2';
 const rev='1af295f2-45cd-4ec8-a2f3-b9342c1d5115';
 const legacy={...record,id:episode,revision:rev,panels:[{order:1}]};
 const prefix='published/episodes/'+episode;
 const make=async(panel,manifest=legacy,missing=false,revision=rev)=>{
  const bucket={get:async key=>{
   if(key===prefix+'/manifest.json')return {json:async()=>manifest};
   if(missing&&key.endsWith('.webp'))return null;
   return {body:new Uint8Array([1,2,3]),httpEtag:'test'};
  }};
  return onRequestGet({params:{id:episode,panel},env:{MANDARINITA_PROJECTS:bucket},request:new Request('https://example.com/api/published-episodes/'+episode+'/'+panel+'?v='+revision)});
 };
 assert.equal((await make('1-480.webp')).headers.get('content-type'),'image/webp');
 assert.equal((await make('1-1080.avif')).headers.get('content-type'),'image/avif');
 assert.equal((await make('1-480.webp',{...legacy,status:'draft'})).status,404);
 assert.equal((await make('1-480.webp',{...legacy,revision})).status,404);
 assert.equal((await make('1-480.webp',legacy,true)).status,307);
 assert.equal((await make('1.png')).headers.get('content-type'),'image/png');
});
