import {test} from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {BRAND_PALETTE,getBrandVariant} from '../assets/brand/brand-palette.mjs';
const source=readFileSync(new URL('../editor.js',import.meta.url),'utf8');
const insertion=source.slice(source.indexOf('  function addResource('),source.indexOf('  const SPEECH_COMPONENTS'));
const duplicate=source.slice(source.indexOf('  function duplicateLayer('),source.indexOf('  function copyLayer('));
const setup=new Function('archiveBySource','toast','LOGICAL_WIDTH','state','placeWithoutOverlap','snapshot','id','currentPanel','selectItem','commit','sourceFromArchive','applyCharacterArtwork','episodeCanvasPose','episodeCanvasPoint','setActivePanel','insertCustomComponent',insertion+'\n'+duplicate+'\nreturn {addResource,dropResourceAt,duplicateLayer};');
test('all 10 allowed logo variations insert as independent, unlocked image layers in active and dropped panels',()=>{
  const variants=BRAND_PALETTE.flatMap(s=>['imagotipo','simbolo'].map(lockup=>{const v=getBrandVariant(s.id,lockup);return {id:v.id,name:lockup+' · '+s.label,src:v.path,aspect:(lockup==='imagotipo'?405:120)/151,category:'brand',approvedCutout:true,qaBrandVariant:true,ink:v.ink};}));
  assert.equal(variants.length,10);
  const sentinel={id:'existing',type:'image',src:'/assets/mandarinita-logo.svg',name:'Original'};
  const state={pageHeight:750,active:0,panels:[{items:[sentinel]},{items:[]}]};
  let count=0,selected=null,snapshots=0,commits=0;
  const api=setup(new Map(),()=>{},600,state,()=>({x:40+count,y:30+count}),()=>snapshots++,()=>String(++count),()=>state.panels[state.active],id=>selected=id,()=>commits++,()=>null,()=>undefined,()=>({visible:true}),()=>({x:240,y:320}),i=>state.active=i,()=>undefined);
  for(const resource of variants)api.addResource(resource);
  assert.equal(state.panels[0].items.length,11);assert.equal(state.panels[0].items[0],sentinel);assert.equal(new Set(state.panels[0].items.slice(1).map(i=>i.id)).size,10);
  for(const [i,item] of state.panels[0].items.slice(1).entries()){assert.equal(item.type,'image');assert.equal(item.category,'brand');assert.equal(item.locked,false);assert.equal(item.src,variants[i].src);assert.equal(item.brandVariantId,variants[i].id);assert.equal(item.resourceId,variants[i].id);assert.equal(item.brandInk,variants[i].ink);assert.ok(item.w>0&&item.h>0);assert.equal(item.rotation,0);}
  const first=state.panels[0].items[1],before=state.panels[0].items[2].x;
  first.x=90;first.w*=1.2;const copy=api.duplicateLayer(first);
  assert.notEqual(copy.id,first.id);assert.equal(copy.src,first.src);assert.equal(copy.brandVariantId,first.brandVariantId);assert.equal(copy.x,first.x+24);assert.equal(copy.w,first.w);assert.equal(state.panels[0].items[2].x,before);
  api.dropResourceAt(variants[0],1,{},100,100);assert.equal(state.active,1);assert.equal(state.panels[1].items.length,1);assert.equal(state.panels[0].items.length,11);assert.equal(selected,state.panels[1].items[0].id);assert.equal(snapshots,11);assert.equal(commits,11);
});
test('gallery uses existing insertion flow and only the fixed-QA allowlist; original master stays first',()=>{
  assert.match(source,/const brandAssets = \[\s*\{name:'Logotipo oficial',src:'\/assets\/mandarinita-logo\.svg'/);
  assert.ok(source.includes("if(!['mandarinita-taller-qa.pages.dev','mandarinita.art'].includes(location.hostname)||qaBrandState!=='idle')return"));
  assert.match(source,/for\(const swatch of BRAND_PALETTE\)for\(const lockup of \['imagotipo','simbolo'\]\)/);
  assert.match(source,/const variant=getBrandVariant\(swatch\.id,lockup\)/);
  assert.match(source,/const pool=\[\.\.\.brandAssets,\.\.\.customResources/);
  assert.match(source,/else addResource\(resource,resource\.searchVariant\|\|0\)/);
});

test('private lab catalog only adds the ten approved logo variants in fixed QA',async()=>{
  const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
  const dataUrl=s=>'data:text/javascript;base64,'+Buffer.from(s).toString('base64');
  const paletteUrl=dataUrl(read('assets/brand/brand-palette.mjs'));
  const catalogSource=read('merch-catalog.js').replace("import('/assets/brand/brand-palette.mjs')",()=> 'import('+JSON.stringify(paletteUrl)+')');
  const originalLocation=globalThis.location;
  try{
    globalThis.location={hostname:'mandarinita-taller-qa.pages.dev'};
    const qa=await import(dataUrl(catalogSource)+'#fixed-qa');
    const variants=qa.ART.filter(a=>a.id.startsWith('brand-'));
    assert.equal(qa.ART.length,497);assert.equal(variants.length,10);
    for(const variant of variants)assert.ok(BRAND_PALETTE.some(s=>['imagotipo','simbolo'].some(kind=>{const v=getBrandVariant(s.id,kind);return variant.id===v.id&&variant.src===v.path&&variant.ink===v.ink;})));
    globalThis.location={hostname:'mandarinita.art'};
    const production=await import(dataUrl(catalogSource)+'#non-qa');
    assert.equal(production.ART.length,497);assert.equal(production.ART.filter(a=>a.id.startsWith('brand-')).length,10);
    globalThis.location={hostname:'unrelated.example.test'};const other=await import(dataUrl(catalogSource)+'#unrelated');assert.equal(other.ART.length,487);
  }finally{if(originalLocation===undefined)delete globalThis.location;else globalThis.location=originalLocation;}
});
