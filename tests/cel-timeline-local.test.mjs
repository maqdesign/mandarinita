import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const source=readFileSync(new URL('../editor-drawing-workspace.js',import.meta.url),'utf8');

function harness({phone=false,failPainter=false}={}) {
  class Node {
    constructor(tag='div'){
      this.tag=tag;this.attrs=new Map();this.children=[];this.matches=new Map();
      this.dataset={};this.options=[6,8,12,24].map(value=>({value}));this.scrollLeft=0;
      const set=new Set();this.classList={add:x=>set.add(x),remove:x=>set.delete(x),contains:x=>set.has(x),toggle:(x,on)=>on?set.add(x):set.delete(x)};
    }
    querySelector(selector){
      if(selector==='[aria-current="true"]')return null;
      if(!this.matches.has(selector))this.matches.set(selector,new Node(selector));
      return this.matches.get(selector);
    }
    append(...children){this.children.push(...children);for(const child of children)child.parent=this;}
    replaceChildren(...children){this.children=[];this.append(...children);}
    setAttribute(k,v){this.attrs.set(k,String(v));} getAttribute(k){return this.attrs.get(k)??null;}
    removeAttribute(k){this.attrs.delete(k);} addEventListener(k,f){this['on'+k]=f;}
    getBoundingClientRect(){return {left:0,right:300,width:300};}
    before(node){this.preceding=node;node.parent=this;} remove(){this.removed=true;}
    getContext(){return {canvas:this};} toDataURL(){return 'data:image/png;base64,'+(this.label??'blank');}
    focus(){}
  }
  let raf=new Map(),next=1,now=0,output=[],loaded=[],guide=[],art,api,exit=[];
  const dialog=new Node('dialog');dialog.open=true;
  const shelf=dialog.querySelector('.component-studio-drawing');
  art=dialog.querySelector('#component-studio-layer-stack');
  const window={matchMedia:()=>({matches:phone}),MandarinitaAnimationCels:{makePainter:()=>({canvas},w,h,frame)=>{
    if(failPainter)throw Error('synthetic painter failed');canvas.label=String(frame.id??'blank');
  }}};
  const listeners=new Map(),document={createElement:t=>new Node(t),createElementNS:(_,t)=>new Node(t),hidden:false,addEventListener:(k,f)=>listeners.set(k,f),removeEventListener:k=>listeners.delete(k)};
  const globals={document,window,
    performance:{now:()=>now},requestAnimationFrame:f=>{const id=next++;raf.set(id,f);return id;},cancelAnimationFrame:id=>raf.delete(id),structuredClone};
  runInNewContext(source,globals);
  const input={fps:6,frames:[{id:'a',hold:2,strokes:[]},{id:'b',strokes:[]},{id:'c',hold:3,strokes:[]}]};
  window.MandarinitaDrawingWorkspace.openCel({open(options){api=options;return {dialog,
    load(f){loaded.push(f.id);return JSON.stringify(f.ink?.layers||[]);},guides(a,b,refs){guide.push({a:a?.id,b:b?.id,refs});},
    settle(){},close(){dialog.open=false;options.onClose();}
  };}},{track:input,title:'Fixture sintético',orientation:'vertical',length:3,onEdit:t=>output.push(t),onExit:x=>exit.push(x)});
  const timeline=shelf.children[0];
  const get=k=>timeline.querySelector('[data-tl="'+k+'"]');
  const controls=k=>api.toolbar.querySelector('[data-frame="'+k+'"]');
  function advance(ms){now+=ms;const batch=[...raf];raf.clear();for(const [,fn] of batch)fn(now);}
  return {input,dialog,timeline,art,get,controls,shelf,output,loaded,guide,exit,advance,hide(){document.hidden=true;listeners.get('visibilitychange')?.();},show(){document.hidden=false;listeners.get('visibilitychange')?.();},listeners,get pending(){return raf.size;},close(){dialog.open=false;api.onClose();}};
}

test('timeline scrubs and locally previews held frames without writing a draft or closing the editor',()=>{
 const h=harness();const initial=structuredClone(h.input);
 assert.equal(h.get('index').textContent,'1 / 3');
 assert.equal(h.get('scrub').max,'3');
 assert.equal(h.timeline.querySelector('.cel-timeline-rail').children.length,3);
 h.get('scrub').oninput({target:{value:'2'}});h.advance(16);
 assert.equal(h.art.preceding.getAttribute('href'),'data:image/png;base64,b');
 assert.ok(h.dialog.classList.contains('cel-studio-previewing'));
 h.get('scrub').onchange({target:{value:'2'}});
 assert.equal(h.loaded.at(-1),'b');assert.ok(!h.dialog.classList.contains('cel-studio-previewing'));assert.equal(h.guide.at(-1).a,'a');
 h.get('play').onclick();assert.equal(h.get('play').dataset.state,'playing');assert.equal(h.get('index').textContent,'2 / 3');
 h.advance(190);assert.equal(h.get('index').textContent,'3 / 3');
 h.advance(200);assert.equal(h.get('index').textContent,'3 / 3');
 h.get('play').onclick();assert.equal(h.get('play').dataset.state,'paused');assert.equal(h.loaded.at(-1),'c');assert.equal(h.pending,0);
 assert.equal(h.output.length,0);assert.equal(h.dialog.open,true);assert.deepEqual(h.input,initial);
 h.close();assert.equal(h.pending,0);assert.deepEqual(h.exit,[false]);
});

test('small screen starts compact; expanding thumbnails and choosing a frame preserves guides',()=>{
 const h=harness({phone:true});const rail=h.timeline.querySelector('.cel-timeline-rail');
 assert.equal(rail.hidden,true);assert.equal(h.get('collapse').getAttribute('aria-expanded'),'false');
 h.get('collapse').onclick();assert.equal(rail.hidden,false);
 const active=rail.children[0].children[0];
 active.onkeydown({key:'End',preventDefault(){}});
 assert.equal(h.loaded.at(-1),'c');assert.equal(h.get('index').textContent,'3 / 3');
 h.get('collapse').onclick();assert.equal(rail.hidden,true);assert.equal(h.output.length,0);
});

test('failed painter falls back to editable frame and releases playback scheduling',()=>{
 const h=harness({failPainter:true});h.get('play').onclick();
 assert.equal(h.pending,0);assert.equal(h.get('play').dataset.state,'paused');
 assert.ok(!h.dialog.classList.contains('cel-studio-previewing'));
 h.get('scrub').oninput({target:{value:'2'}});h.advance(16);
 assert.equal(h.loaded.at(-1),'b');assert.equal(h.output.length,0);
});


test('pause and resume retain the selected cel and hiding the editor pauses safely',()=>{
 const h=harness(),initial=structuredClone(h.input);
 h.get('play').onclick();h.advance(340);assert.equal(h.get('index').textContent,'2 / 3');
 h.get('play').onclick();assert.equal(h.loaded.at(-1),'b');
 h.get('play').onclick();assert.equal(h.get('index').textContent,'2 / 3');
 h.advance(190);assert.equal(h.get('index').textContent,'3 / 3');
 h.hide();assert.equal(h.get('play').dataset.state,'paused');assert.equal(h.loaded.at(-1),'c');assert.equal(h.pending,0);
 h.advance(30000);h.show();assert.equal(h.get('index').textContent,'3 / 3');assert.equal(h.pending,0);
 h.get('play').onclick();assert.equal(h.get('index').textContent,'3 / 3');
 h.advance(510);assert.equal(h.get('index').textContent,'1 / 3');
 assert.equal(h.output.length,0);assert.deepEqual(h.input,initial);
 h.close();assert.equal(h.pending,0);assert.equal(h.listeners.size,0);
});
