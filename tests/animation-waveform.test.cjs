'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const sandbox={window:{}};
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../editor-animation.js'),'utf8'),sandbox);
const {waveformPeaks,waveformColumns}=sandbox.window.MandarinitaAnimation;
const arr=x=>Array.from(x);
const fake=(...channels)=>({length:channels[0].length,numberOfChannels:channels.length,getChannelData:i=>channels[i]});
test('nonuniform bins include final sample of existing decoded data',()=>{
  assert.deepEqual(arr(waveformPeaks(fake([0,0,0,0,1]),2)),[0,1]);
});
test('right channel and negative amplitudes are represented',()=>{
  assert.deepEqual(arr(waveformPeaks(fake([0,0,0,0],[0,-.5,0,-1]),4)),[0,.5,0,1]);
});
test('short buffers have no empty trailing bins',()=>{
  assert.deepEqual(arr(waveformPeaks(fake([.125,1,0]))),[.125,1,0]);
});
test('silent or empty decoded data remains silent',()=>{
  assert.deepEqual(arr(waveformPeaks(fake([]))),[]);
  assert.deepEqual(arr(waveformPeaks(fake([0,0,0]),2)),[0,0]);
});
test('original full-track waveform starts where samples start',()=>{
  assert.deepEqual(arr(waveformColumns([.125,.25,.5,1],4,{at:0,in:0,out:4},0,4,4)),[.125,.25,.5,1]);
});
test('trim, move and clear silent regions are applied on the montage overview',()=>{
  assert.deepEqual(arr(waveformColumns([.125,.25,.5,1],4,{at:1,in:2,out:4},0,4,4)),[0,.5,1,0]);
});
test('the timeline clip uses the same source with the correct cropped range',()=>{
  assert.deepEqual(arr(waveformColumns([.125,.25,.5,1],4,{at:1,in:2,out:4},1,3,4)),[.5,.5,1,1]);
});
test('downsampled columns retain a transient',()=>{
  assert.deepEqual(arr(waveformColumns([0,1,0,.5],4,{at:0,in:0,out:4},0,4,2)),[1,.5]);
});
test('invalid or absent data remains an empty wave',()=>{
  assert.deepEqual(arr(waveformColumns(null,3,{at:0,in:0,out:3},0,3,4)),[0,0,0,0]);
  assert.deepEqual(arr(waveformColumns([1],0,{at:0,in:0,out:0},0,3,4)),[0,0,0,0]);
});
test('negative and out-of-range sample magnitudes are clamped',()=>{
  assert.deepEqual(arr(waveformPeaks(fake([-1.5,.25]),2)),[1,.25]);
});
