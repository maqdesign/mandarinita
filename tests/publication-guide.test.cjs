'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const code=fs.readFileSync(path.join(__dirname,'../editor.js'),'utf8'), html=fs.readFileSync(path.join(__dirname,'../editor.html'),'utf8'), worker=fs.readFileSync(path.join(__dirname,'../editor-service-worker.js'),'utf8');
const from=code.indexOf('  function bleedSignatureLayout'),to=code.indexOf('  const FORMAT',from),vFrom=code.indexOf('  function refreshPublicationGuide'),vTo=code.indexOf('  function render() {\n    syncQaLibraryButton',vFrom);
const geom=code.slice(from,to),view=code.slice(vFrom,vTo);
const mockCtx={measureText:text=>({width:text.length*10*Number(mockCtx.font?.match(/([\d.]+)px/)?.[1]||20)/20})};
const {bleedSignatureLayout,signatureOnArtboard,guideIntersects}=vm.runInNewContext(geom+';({bleedSignatureLayout,signatureOnArtboard,guideIntersects})');
const formats=[[1200,800,400],[1080,1080,600],[1080,1350,750],[1080,1920,600*16/9],[1920,1080,600*9/16]];
for(const [w,h,lh] of formats){
 test('signature matches exported coordinates '+w+'x'+h,()=>{
  const r=bleedSignatureLayout(mockCtx,w,h,405/151,2026),p=signatureOnArtboard(r,w,h,600,lh);
  assert.ok(p&&p.x>=0&&p.y>=0);
  const k=w/600;assert.ok(Math.abs((p.x+p.w)*k-(w-22*w/1080))<.0001);
  assert.ok(Math.abs((p.y+p.h)*k-(h-22*w/1080))<.0001);
 });
}
test('fallback text seal is finite, nonzero and uses same inset',()=>{const r=bleedSignatureLayout(mockCtx,1080,1350,0,2026);assert.equal(r.logoW,0);assert.ok(r.signature.includes('Mandarinita'));assert.equal(r.x+r.w,1058);});
test('aspect mismatch clamps to logical drawing or returns no visible overlap',()=>{assert.equal(signatureOnArtboard({x:990,y:790,w:5,h:5},1000,800,600,600),null);});
test('intersection uses area, not merely edge contact',()=>{const a={x:10,y:10,w:5,h:5};assert.equal(guideIntersects(a,{x:15,y:10,w:1,h:5}),false);assert.equal(guideIntersects(a,{x:14,y:10,w:1,h:5}),true);});
function fixture({style='bleed',guide=true,contentType='episode',items=[]}={}){
 const children=[],notes=[],toggle={setAttribute(){},hidden:false};
 const make=()=>({style:{},setAttribute(){},classList:{toggle(k,v){this[k]=v}},remove(){}});
 const heading={querySelector(){return notes.at(-1)??null},append(x){notes.push(x)}};
 const board={dataset:{panelIndex:'0'},closest(){return {querySelector:()=>heading}},querySelector(){return children.at(-1)??null},append(x){children.push(x)}};
 const state={format:'portrait',pageHeight:750,contentType,projectId:'mock',exportStyle:style,panels:[{items}]};
 const before=JSON.stringify(state);
 const dom={state,publicationGuide:guide,brandAssets:[{src:'logo.svg'}],FORMAT:{portrait:{width:1080,height:1350}},LOGICAL_WIDTH:600,DEFAULT_EXPORT_STYLE:'bleed',isArchiveProject:()=>false,isClosingPanel:()=>false,$:()=>toggle,$$:()=>[board],document:{createElement:tag=>tag==='canvas'?{getContext:()=>mockCtx}:make()}};
 vm.runInNewContext(geom+view+';refreshPublicationGuide()',dom);
 assert.equal(JSON.stringify(state),before);
 return {children,notes,toggle};
}
test('guide offline uses DOM only and warns potential bubble overlap',()=>{const x=fixture({items:[{type:'bubble',x:510,y:700,w:80,h:49}]});assert.equal(x.children.length,1);assert.equal(x.notes[0].textContent,'Posible solape con firma');assert.ok(x.children[0].classList['guide-overlap']);});
test('classic, cream and footer leave mark outside the artwork',()=>{for(const style of ['classic','cream','footer']){const x=fixture({style});assert.equal(x.children.length,0);assert.equal(x.notes[0].textContent,'Firma fuera del dibujo');}});
test('toggle hides overlays, design has no automatic branding',()=>{assert.equal(fixture({guide:false}).children.length,0);assert.equal(fixture({contentType:'design'}).children.length,0);});
test('export uses shared signature layout and does not reference the guide DOM',()=>{const exportFn=code.slice(code.indexOf('async function renderPanelPng('),code.indexOf('function roundedRect(',code.indexOf('async function renderPanelPng(')));assert.ok(exportFn.includes('bleedSignatureLayout(ctx,output.width,output.height'));assert.ok(!exportFn.includes('publication-signature-guide'));});
test('offline app-shell pre-caches exact editor JS/CSS versions',()=>{for(const asset of html.match(/editor\.(?:css|js)\?v=[^"]+/g))assert.ok(worker.includes('/'+asset),asset);assert.ok(worker.includes('/assets/mandarinita-logo.svg'));assert.ok(worker.includes('/assets/fonts/work-sans-latin.woff2'));});
