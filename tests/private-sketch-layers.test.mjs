import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const js=fs.readFileSync('editor.js','utf8'),html=fs.readFileSync('editor.html','utf8'),sw=fs.readFileSync('editor-service-worker.js','utf8');
const block=(a,b)=>js.slice(js.indexOf(a),js.indexOf(b,js.indexOf(a)));
test('sketch creation uses existing drawing layer and starts transparent, protected from export',()=>{
 const source=block('  function createEpisodeDrawingLayer','  function syncDrawingLayerControls');
 let snapshots=0,commits=0;
 const panel={items:[]},state={selected:null};
 const ctx=vm.createContext({state,currentPanel:()=>panel,snapshot:()=>snapshots++,commit:()=>commits++,selectedColor:'#000000',tipSizes:{pen:3},brushMode:'pen',id:()=>'new-id',nextDrawingLayerName:()=>'Dibujo 1',drawingObjectId:null,settleInk(){},syncDrawingLayerControls(){},toast(){}});
 vm.runInContext(source+';createEpisodeDrawingLayer(true)',ctx);
 assert.equal(panel.items[0].type,'drawing');assert.equal(panel.items[0].draftSketch,true);assert.equal(panel.items[0].opacity,35);assert.equal(panel.items[0].isolatedInk,true);assert.equal(state.selected,'new-id');assert.equal(ctx.drawingObjectId,'new-id');
 vm.runInContext('createEpisodeDrawingLayer(false)',ctx);
 assert.equal(panel.items[1].type,'drawing');assert.equal(panel.items[1].draftSketch,undefined);assert.equal(panel.items[1].opacity,undefined);assert.equal(snapshots,2);assert.equal(commits,2);
});
test('ink targeting isolates a selected sketch or final layer from eraser/fill/effect',()=>{
 const ctx=vm.createContext({drawingObjectId:null});
 vm.runInContext(block('  function isInkLayerTarget','  function beginDrawing')+';this.target=isInkLayerTarget',ctx);
 const sketch={id:'s',type:'drawing',draftSketch:true},final={id:'f',type:'drawing'};
 assert.equal(ctx.target(sketch),false);assert.equal(ctx.target(final),true);
 ctx.drawingObjectId='s';assert.equal(ctx.target(sketch),true);assert.equal(ctx.target(final),false);assert.equal(ctx.target({...sketch,hidden:true}),false);assert.equal(ctx.target({...sketch,locked:true}),false);
 ctx.drawingObjectId='f';assert.equal(ctx.target(sketch),false);assert.equal(ctx.target(final),true);
 assert.match(block('  function eraseAtPoint','  function refreshErasedEpisodeInk'),/isInkLayerTarget\(item\)/);
 assert.match(block('  function paintBucketTap','  function installInkBucket'),/isInkLayerTarget\(item\)/);
 assert.match(block('  function beginDrawing','  function eraseAtPoint'),/isInkLayerTarget\(item\)/);
});
test('private sketch is omitted in shared PNG compositor, SVG and public color metadata',()=>{
 assert.match(block('  async function renderPanelPng','  async function drawObjectShadowPng'),/if\(!item \|\| item\.draftSketch \|\|/);
 assert.match(block('  async function renderPanelSvg','  async function exportPanelSvg'),/if\(item\.draftSketch\|\|item\.mockupOnly/);
 assert.match(block('  function episodeCanvasMetadata','  function parseExternalLinks'),/filter\(item=>!item\.draftSketch\)/);
 assert.match(block('  function renderItem','  function renderInspector'),/if\(item\.draftSketch&&\(item\.hidden\|\|item\.visible===false\)\)return;/);
});
test('notes icon next to canvas, sketch action in layers and legacy sheet preservation',()=>{
 const bar=html.slice(html.indexOf('<div class="workspace-bar">'),html.indexOf('<div class="workbench-canvas-band">'));
 assert.match(bar,/id="open-author-notes"/);assert.equal((html.match(/id="open-author-notes"/g)||[]).length,1);
 assert.match(html,/id="add-sketch-layer"/);assert.match(html,/id="author-legacy-tabs" hidden/);
 assert.match(block('  function installAuthorNotes','  function normalizeProject'),/hasInk\(state\.authorSketches\)/);
 assert.match(sw,/const CACHE_NAME = 'mandarinita-editor-v146-taller-clean-rc'/);
});
