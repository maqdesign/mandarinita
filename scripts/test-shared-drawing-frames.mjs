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
  let api, guides;
  const dialog={};
  globals.window.MandarinitaDrawingWorkspace.openCel({
    open(options){api=options;return {dialog,
      load(f){opened.push(structuredClone(f));return JSON.stringify(f?.ink?.layers||[]);},
      guides(a,b){guides=[a,b];},settle(){},close(){options.onClose();}
    };},
  },{track,title:'Viñeta 1',orientation:'vertical',length,onEdit:t=>output.push(t),onExit:play=>exit.push(play)});
  return {controls,output,opened,exit,getGuides:()=>guides,paint(next){api.onInk(next,JSON.stringify(next));}};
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
test('local playback honors held exposures, wraps, and reaches frame 50',()=>{
  const globals={document:{},window:{},structuredClone};
  runInNewContext(source,globals);
  const {makeFrameClock}=globals.window.MandarinitaDrawingWorkspace;
  const clock=makeFrameClock(Array.from({length:50},(_,i)=>({hold:i===0?4:1})),12,f=>f.hold);
  assert.equal(clock.indexAt(0),0);
  assert.equal(clock.indexAt(3/12),0);
  assert.equal(clock.indexAt(4/12),1);
  assert.equal(clock.indexAt(52/12),49);
  assert.equal(clock.indexAt(53/12),0);
});
test('move and remove can be undone without rolling back other ink edits',()=>{
  const f=fixture({fps:12,frames:[
    {strokes:[],example:'A'},{strokes:[],example:'B'},{strokes:[],example:'C'}
  ]});
  const order=()=>f.output.at(-1).frames.map(x=>x.example).join('');
  f.controls.get('right').onclick();assert.equal(order(),'BAC');
  f.controls.get('delete').onclick();assert.equal(order(),'BC');
  const ink=[{id:'only',strokes:[{brush:'pen'}]}];
  f.paint(ink);
  f.controls.get('undo-edit').onclick();assert.equal(order(),'BAC');
  f.controls.get('undo-edit').onclick();assert.equal(order(),'ABC');
  assert.deepEqual(f.output.at(-1).frames[2].ink.layers,ink);
});
test('cannot delete the only frame',()=>{
  const f=fixture({fps:12,frames:[{strokes:[stroke]}]});
  assert.equal(f.controls.get('delete').disabled,true);
  f.controls.get('delete').onclick();assert.equal(f.output.length,0);
});
