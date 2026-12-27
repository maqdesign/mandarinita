const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const sketch=require('../editor-author-sketchbook.js');
const stroke={tool:'ink',color:'#302d2a',width:4,points:[[20,30,50],[100,150,80]]};
test('legacy and import validator: malformed strokes discarded, point count bounded, no arbitrary data',()=>{
 assert.deepEqual(sketch.normalize(undefined),[]);
 assert.deepEqual(sketch.normalize([{strokes:[stroke,{...stroke,color:'url(evil)'},{...stroke,tool:'x'},{...stroke,width:4000}]}]),[{strokes:[stroke]}]);
 const large=Object.fromEntries([['strokes',[{...stroke,points:Array.from({length:20000},()=>[3,4,30])}]]]);
 assert.equal(sketch.count(sketch.normalize([large])),sketch.MAX_POINTS);
 assert.equal(sketch.normalize(Array.from({length:20},()=>({strokes:[]}))).length,sketch.MAX_PAGES);
 assert.equal(sketch.hasInk([{strokes:[stroke]}]),true);
 assert.equal(sketch.hasInk([{strokes:[{...stroke,tool:'erase'}]}]),false);
});
function fixture(){
 const ctx={save(){},restore(){},beginPath(){},clearRect(){},arc(){},fill(){},moveTo(){},lineTo(){},stroke(){},fillRect(){},drawImage(){}};
 const els=new Map();
 const dialog={querySelector(id){if(!els.has(id))els.set(id,{attributes:{},events:{},setAttribute(k,v){this.attributes[k]=v},addEventListener(t,l){this.events[t]=l},getContext(){return ctx},getBoundingClientRect(){return {left:0,top:0,width:600,height:450}},setPointerCapture(){}});return els.get(id);}};
 return {dialog,$:id=>dialog.querySelector('#'+id)};
}
test('real controller: tablet scale, Apple Pencil pressure, undo/redo, new sheet, persistence',()=>{
 const f=fixture(),c=sketch.create(f.dialog,()=>{});c.load(undefined);
 f.$('author-tab-sketch').onclick();assert.equal(f.$('author-sketch-panel').hidden,false);
 const pointer=(x,y,pressure)=>({pointerId:1,button:0,pointerType:'pen',clientX:x,clientY:y,pressure,preventDefault(){}});
 let ev=f.$('author-sketch-canvas').events;
 ev.pointerdown(pointer(10,15,.5));ev.pointermove(pointer(50,75,.8));ev.pointerup(pointer(50,75,0));
 let saved=c.value();assert.deepEqual(saved,[{strokes:[stroke]}]);assert.equal(f.$('author-sketch-undo').disabled,false);
 f.$('author-sketch-undo').onclick();assert.deepEqual(c.value(),[]);f.$('author-sketch-redo').onclick();assert.deepEqual(c.value(),saved);
 f.$('author-sheet-add').onclick();assert.equal(f.$('author-sheet-index').textContent,'2 / 2');
 ev.pointerdown(pointer(25,30,.5));ev.pointerup(pointer(25,30,0));
 assert.deepEqual(c.value()[0],saved[0]);assert.equal(c.value().length,2);
 const all=c.value();c.load(all);f.$('author-tab-sketch').onclick();assert.equal(f.$('author-sheet-index').textContent,'1 / 2');
 assert.deepEqual(c.value(),all);
 f.$('author-tool-erase').onclick();ev.pointerdown(pointer(10,15,.5));ev.pointerup(pointer(10,15,0));assert.equal(c.value()[0].strokes[1].tool,'erase');
});
test('editor stores sheets in project source, offers only explicit local PNG, and protects asset',()=>{
 const js=fs.readFileSync('editor.js','utf8'),html=fs.readFileSync('editor.html','utf8'),sw=fs.readFileSync('editor-service-worker.js','utf8'),mid=fs.readFileSync('functions/_middleware.js','utf8');
 assert.match(js,/state\.authorSketches=pages/);assert.match(js,/normalize\(normalized\.authorSketches\)/);
 assert.match(js,/download\(blob,\`\$\{slugify\(state\.title/);
 assert.match(html,/editor-author-sketchbook\.js\?v=1/);assert.match(sw,/editor-author-sketchbook\.js\?v=1/);assert.match(mid,/'\/editor-author-sketchbook\.js'/);
 assert.match(html,/No se publica nada automáticamente/);
});
