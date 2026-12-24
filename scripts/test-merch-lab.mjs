import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PRODUCTS,surfaceSlices,layerGeometry,exportStickerCanvas} from '../merch-surface.js';
import {ART,designError,INITIAL,parseDraft,serializeDraft,DRAFT_KEY} from '../merch-model.js';
for(const [key,p] of Object.entries(PRODUCTS))test(key+' geometry and design validation',()=>{
  const d={...INITIAL,product:key,color:Object.keys(p.colors)[0],size:p.sizes[0]};
  assert.equal(designError(d),'');assert.equal(parseDraft(serializeDraft(d)).product,key);
  const slices=surfaceSlices(key,p.zone);assert.equal(slices.length,32);assert.ok(slices.every(z=>z.clip.width>0&&z.matrix.every(Number.isFinite)));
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
