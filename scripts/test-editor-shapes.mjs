import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';
const editor=await readFile(new URL('../editor.js',import.meta.url),'utf8');
const context={};
const shapes=editor.slice(editor.indexOf('  function shapeColor('),editor.indexOf('  function addShape('));
const validate=editor.slice(editor.indexOf('  function validateEditableProject('),editor.indexOf('  function readZipProject('));
vm.runInNewContext(shapes+validate+'\nthis.exports={shapeAppearance,shapeMarkup,paintShape,validateEditableProject};',context);
const {shapeAppearance,shapeMarkup,paintShape,validateEditableProject}=context.exports;
const rect={type:'shape',shapeKind:'rect',x:0,y:0,w:400.75,h:80,cornerRadius:90,strokeWidth:2.25,strokeColor:'#112233',fillColor:'#FFAA00'};
const line={...rect,shapeKind:'line',strokeWidth:5.75};
test('rounded rectangle clamps radius at drawing time and never the stored editable preference',()=>{
  assert.equal(shapeAppearance(rect).radius,40);
  assert.equal(rect.cornerRadius,90);
  assert.match(shapeMarkup(rect),/<rect.*width="400.75".*rx="40".*stroke-width="2.25".*fill="#FFAA00"/);
  assert.match(shapeMarkup(rect,true),/<rect.*width="100%".*rx="90"/);
  assert.match(shapeMarkup({...rect,shapeFillEnabled:false}),/fill="none"/);
});
test('line preserves decimal stroke thickness and uses symmetric round endpoints',()=>{
  assert.match(shapeMarkup(line),/<line x1="0" y1="40" x2="400.75" y2="40".*stroke-width="5.75" stroke-linecap="round"/);
});
test('the canvas renderer draws the same shape in center-pivot coordinates',()=>{
  const calls=[];
  const ctx=vm.runInNewContext('({})');
  context.roundedRect=(...args)=>calls.push(['rect',...args.slice(1)]);
  for(const name of ['fill','stroke','beginPath','moveTo','lineTo'])ctx[name]=(...args)=>calls.push([name,...args]);
  paintShape(ctx,rect);
  assert.equal(ctx.strokeStyle,'#112233');
  assert.deepEqual(calls[0],['rect',-200.375,-40,400.75,80,40]);
  assert.deepEqual(calls.slice(1),[['fill'],['stroke']]);
  calls.length=0;paintShape(ctx,line);
  assert.deepEqual(calls,[['beginPath'],['moveTo',-200.375,0],['lineTo',200.375,0],['stroke']]);
  assert.equal(ctx.lineCap,'round');
  assert.equal(ctx.lineWidth,5.75);
});
test('editable drafts accept finite positive custom dimensions without a size ceiling and reject invalid shape attributes',()=>{
  const project=item=>({schemaVersion:1,panels:[{items:[item]}]});
  assert.doesNotThrow(()=>validateEditableProject(project({...rect,w:50000.5})));
  for(const draft of [{...rect,w:0},{...rect,cornerRadius:-1},{...rect,strokeColor:'#fff" onload="'},{...rect,shapeKind:'triangle'},{...line,strokeWidth:0}])
    assert.throws(()=>validateEditableProject(project(draft)),/forma con medidas/);
});
