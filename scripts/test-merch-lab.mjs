import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PRODUCTS,PHOTO,surfaceSlices,layerGeometry,exportStickerCanvas} from '../merch-surface.js';
import {ART,designError,INITIAL,parseDraft,serializeDraft,DRAFT_KEY} from '../merch-model.js';
for(const [key,p] of Object.entries(PRODUCTS))test(key+' geometry and design validation',()=>{
  const d={...INITIAL,product:key,color:Object.keys(p.colors)[0],size:p.sizes[0]};
  assert.equal(designError(d),'');assert.equal(parseDraft(serializeDraft(d)).product,key);
  const slices=surfaceSlices(key,p.zone);assert.equal(slices.length,key==='mug'?64:32);assert.ok(slices.every(z=>z.clip.width>0&&z.matrix.every(Number.isFinite)));
  assert.deepEqual(layerGeometry({scale:100,x:100,y:-100},p.zone),p.zone);
});
test('487 existing catalog assets, separate private draft key',()=>{assert.equal(ART.length,487);assert.equal(Object.keys(PRODUCTS).length,9);assert.equal(DRAFT_KEY,'mandarinita-merch-lab-private-v1');});
test('sticker WebP size target, compression, and unsupported format',async()=>{
  const blob=await exportStickerCanvas({width:512,height:512,toBlob(cb,type,q){cb({type,size:q>.5?170000:40000})}});
  assert.equal(blob.size,40000);
  await assert.rejects(()=>exportStickerCanvas({width:500,height:512}));
  await assert.rejects(()=>exportStickerCanvas({width:512,height:512,toBlob(cb){cb({type:'image/png',size:100})}}));
  await assert.rejects(()=>exportStickerCanvas({width:512,height:512,toBlob(cb){cb({type:'image/webp',size:120000})}}));
});
test('private lab has no analytics or quote submission and every private file guarded',async()=>{
  const app=await readFile(new URL('../editor-merch-lab.js',import.meta.url),'utf8'),html=await readFile(new URL('../editor-merch-lab.html',import.meta.url),'utf8'),mid=await readFile(new URL('../functions/_middleware.js',import.meta.url),'utf8');
  assert.ok(!app.includes('/api/'));assert.ok(!html.includes('audience-insights.js'));
  for(const path of ['/editor-merch-lab','/editor-merch-lab.html','/editor-merch-lab.js','/merch-model.js','/merch-catalog.js','/merch-surface.js','/merch-workshop.css'])assert.ok(mid.includes("'"+path+"'"));
  assert.ok(html.includes('href="/editor"'));
});

test('mug print uses cylindrical projection with compressed edge arcs and raised sides',()=>{
  const zone=PHOTO.mug.zone,[x,y,w]=zone,s=surfaceSlices('mug',zone),mid=s[32],left=s[0],right=s.at(-1);
  const xy=(m,px,py)=>[m[0]*px+m[2]*py+m[4],m[1]*px+m[3]*py+m[5]];
  assert.ok(mid.matrix[0]>1.30);assert.ok(left.matrix[0]<.5);assert.ok(right.matrix[0]<.5);
  assert.ok(Math.abs(xy(mid.matrix,x+w/2,y)[1]-y)<.0001);
  assert.ok(xy(left.matrix,x,y)[1]<y-10);assert.ok(xy(right.matrix,x+w,y)[1]<y-10);
  assert.ok(Math.abs(xy(left.matrix,x,y)[0]-x)<.0001);assert.ok(Math.abs(xy(right.matrix,x+w,y)[0]-(x+w))<.0001);
  assert.ok(s.every((v,i)=>i===0||v.clip.x>s[i-1].clip.x));
});
test('all physical products have measured photo print zones with stable local paths',()=>{
  for(const [key,photo] of Object.entries(PHOTO)){const [x,y,w,h]=photo.zone;assert.ok(PRODUCTS[key]);assert.ok(x>=0&&y>=0&&x+w<=520&&y+h<=410);assert.ok(['/assets/merch-blank-studio.png','/assets/merch-blank-stationery.png'].includes(photo.src));assert.equal(photo.base.length,3);}
  assert.equal(Object.keys(PHOTO).length,8);assert.equal(PHOTO.sticker,undefined);
});