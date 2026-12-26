import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import test from 'node:test';

const source=readFileSync(new URL('../editor-drawing-workspace.js',import.meta.url),'utf8');
function fixture(track, length=3) {
  const controls=new Map(), output=[], opened=[], exit=[];
  const panel={querySelector(selector){const key=/data-frame="([^"]+)"/.exec(selector)[1];
    if(!controls.has(key))controls.set(key,{checked:true,options:[6,8,12,24].map(value=>({value}))});
    return controls.get(key);
  }};
  const globals={document:{createElement:()=>panel},window:{},structuredClone};
  runInNewContext(source,globals);
  let api, guides, guideRefs;
  const dialog={};
  globals.window.MandarinitaDrawingWorkspace.openCel({
    open(options){api=options;return {dialog,
      load(f){opened.push(structuredClone(f));return JSON.stringify(f?.ink?.layers||[]);},
      guides(a,b,layers){guides=[a,b];guideRefs=layers;},settle(){},close(){options.onClose();}
    };},
  },{track,title:'Viñeta 1',orientation:'vertical',length,onEdit:t=>output.push(t),onExit:play=>exit.push(play)});
  return {controls,output,opened,exit,getGuides:()=>guides,getGuideRefs:()=>guideRefs,paint(next){api.onInk(next,JSON.stringify(next));}};
}
const stroke={color:'#774422',size:0.01,points:[[0,0,.65],[.1,.2,.65]]};
test('unmodified legacy frames stay intact and are visible as guides',()=>{
  const track={fps:12,frames:[{strokes:[stroke],hold:3},{strokes:[]}]};
  const f=fixture(track);
  f.controls.get('next').onclick();
  assert.equal(f.output.length,0);
  assert.deepEqual(f.getGuides()[0].strokes,[stroke]);
  assert.deepEqual(track.frames[0].strokes,[stroke]);
});
test('studio vector layers replace only the edited frame and duplicate independently',()=>{
  const initial={fps:12,frames:[{strokes:[stroke],hold:3}]};
  const f=fixture(initial);
  const ink=[{id:'base',strokes:[{brush:'liveink',points:[{x:180,y:70,pressure:.6}]}]}];
  f.paint(ink);
  assert.equal(f.output[0].frames[0].strokes.length,0);
  assert.deepEqual(f.output[0].frames[0].ink.layers,ink);
  assert.equal(f.output[0].frames[0].hold,3);
  f.controls.get('duplicate').onclick();
  assert.equal(f.output[1].frames.length,2);
  assert.equal(f.output[1].frames[1].hold,undefined);
  assert.deepEqual(f.output[1].frames[1].ink.layers,ink);
  f.paint([]);
  assert.deepEqual(f.output[2].frames[0].ink.layers,ink);
  assert.equal(f.output[2].frames[1].ink.layers.length,0);
  f.controls.get('play').onclick();
  assert.deepEqual(f.exit,[true]);
});
test('adding frames and stretching exposure stop at the available time',()=>{
  const f=fixture({fps:6,frames:[{strokes:[],hold:6}]},1);
  assert.equal(f.controls.get('add').disabled,true);
  assert.equal(f.controls.get('longer').disabled,true);
  f.controls.get('add').onclick();
  assert.equal(f.output.length,0);
  f.controls.get('shorter').onclick();
  f.controls.get('add').onclick();
  assert.equal(f.output.at(-1).frames.length,2);
});

test('onion controls change only view preferences, tint directions separately and fade distance',()=>{
  const track={fps:12,frames:[0,1,2,3,4].map(id=>({id,strokes:[stroke]}))};
  const f=fixture(track);
  f.controls.get('strip').onclick({target:{closest:()=>({dataset:{index:'2'}})}});
  assert.equal(f.getGuideRefs().length,2);
  const prior=f.controls.get('before'), later=f.controls.get('after'), opacity=f.controls.get('opacity');
  prior.value=3;prior.onchange();later.value=2;later.onchange();
  opacity.value=60;opacity.oninput();
  assert.deepEqual(Array.from(f.getGuideRefs(),r=>[r.frame.id,r.tint,r.alpha]),[[0,'#df3b59',.3],[4,'#1598bd',.3],[1,'#df3b59',.6],[3,'#1598bd',.6]]);
  const previous=f.controls.get('before-enabled');previous.checked=false;previous.onchange();
  assert.deepEqual(Array.from(f.getGuideRefs(),r=>r.frame.id),[4,3]);
  const guides=f.controls.get('guides');guides.checked=false;guides.onchange();
  assert.equal(f.getGuideRefs().length,0);
  assert.ok(opacity.disabled);
  guides.checked=true;guides.onchange();
  assert.deepEqual(Array.from(f.getGuideRefs(),r=>r.frame.id),[4,3]);
  assert.equal(f.output.length,0);
  assert.equal(track.frames.length,5);
  assert.ok(!('guides' in track));
});
test('frame strip respects boundaries, exposure limits and current indicator',()=>{
  const f=fixture({fps:12,frames:[{strokes:[]},{strokes:[],hold:3}]});
  const strip=f.controls.get('strip');
  strip.onclick({target:{closest:()=>({dataset:{index:'1'}})}});
  assert.equal(f.controls.get('count').textContent,'2 / 2');
  assert.ok(strip.innerHTML.includes('data-index="1" aria-label="Ir al fotograma 2" aria-current="true"'));
  assert.equal(f.getGuideRefs().length,1);
  strip.onclick({target:{closest:()=>({dataset:{index:'100'}})}});
  assert.equal(f.controls.get('count').textContent,'2 / 2');
  assert.equal(f.output.length,0);
});

test('local frame clock observes held exposure and loops exactly without mutating frames',()=>{
 const context={window:{},document:{},structuredClone};runInNewContext(source,context);
 const frames=[{hold:3,strokes:[stroke]},{hold:1,strokes:[]},{hold:2,strokes:[]}],prior=structuredClone(frames);
 const clock=context.window.MandarinitaDrawingWorkspace.makeFrameClock(frames,12,f=>f.hold||1);
 assert.equal(clock.duration,.5);assert.equal(clock.indexAt(0),0);
 assert.equal(clock.indexAt(2/12),0);assert.equal(clock.indexAt(3/12),1);
 assert.equal(clock.indexAt(4/12),2);assert.equal(clock.indexAt(.5),0);
 assert.equal(clock.indexAt(.5+3/12),1);assert.deepEqual(frames,prior);
});
