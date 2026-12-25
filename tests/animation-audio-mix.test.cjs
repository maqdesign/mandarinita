'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../editor-animation.js'),'utf8'),sandbox={window:{}};
vm.runInNewContext(source,sandbox);
const {validateAudioEdit,fitAudioMix,audioEnvelope,waveformColumns}=sandbox.window.MandarinitaAnimation;
const clean=x=>JSON.parse(JSON.stringify(x));
test('optional volume and fades validate while old projects retain their shape',()=>{
 const trim={at:1,in:0,out:3};
 assert.deepEqual(clean(validateAudioEdit(trim,4)),trim);
 assert.deepEqual(clean(validateAudioEdit({...trim,gain:.5,fadeIn:.5,fadeOut:1},4)),{...trim,gain:.5,fadeIn:.5,fadeOut:1});
 assert.deepEqual(clean(validateAudioEdit({...trim,gain:0},4)),{...trim,gain:0});
 for(const values of [{gain:1.1},{gain:NaN},{gain:-1},{fadeIn:-.1},{fadeOut:Infinity},{fadeIn:2,fadeOut:2}])assert.equal(validateAudioEdit({...trim,...values},4),null);
});
test('linear envelope attenuates original samples, fades both edges and permits silence',()=>{
 const edit={at:1,in:2,out:6,gain:.8,fadeIn:1,fadeOut:1};
 assert.equal(audioEnvelope(edit,0),0);assert.equal(audioEnvelope(edit,.5),.4);
 assert.equal(audioEnvelope(edit,2),.8);assert.equal(audioEnvelope(edit,3.5),.4);assert.equal(audioEnvelope(edit,4),0);
 assert.equal(audioEnvelope({...edit,gain:0},2),0);assert.equal(audioEnvelope({at:0,in:0,out:1},.5),1);
 assert.equal(audioEnvelope(edit,5),0);
});
test('trimming a mixed clip scales fades proportionally without mutating prior edit; moving keeps levels',()=>{
 const source={at:0,in:0,out:1,gain:.5,fadeIn:1,fadeOut:1};
 const fitted=fitAudioMix(source);
 assert.equal(fitted.fadeIn,.5);assert.equal(fitted.fadeOut,.5);assert.equal(source.fadeIn,1);
 const moved=fitAudioMix({...fitted,at:4});assert.equal(moved.fadeIn,.5);assert.equal(moved.gain,.5);
});
test('waveform displays the moved and attenuated original peak envelope',()=>{
 const raw=[1,1,1,1];
 const mixed=Array.from(waveformColumns(raw,4,{at:0,in:0,out:4,gain:.5,fadeIn:2,fadeOut:2},0,4,4));
 assert.deepEqual(mixed,[.25,.5,.5,.25]);
 const silent=Array.from(waveformColumns(raw,4,{at:0,in:0,out:4,gain:0},0,4,4));assert.deepEqual(silent,[0,0,0,0]);
 assert.deepEqual(raw,[1,1,1,1]);
});
test('same aligned local file is used in playback and video export; original data remains unmodified',()=>{
 assert.match(source,/const level=audioEnvelope\(edit,i\/rate\)/);
 assert.match(source,/channels\[ch\]\[input\+i\]\*level/);
 assert.match(source,/const track=model.audioEdit\?await makeAlignedSound/);
 assert.match(source,/playbackFile=track/);
 assert.match(source,/file:playbackFile,silentDuration:total\(\)/);
 assert.match(source,/const audioChanged=JSON.stringify\(before.audioEdit\)!==JSON.stringify\(next.audioEdit\)/);
 assert.match(source,/e\('audio-restore'\).onclick=\(\)=>void applyAudioEdit\(null\)/);
 for(const field of ['audio-gain','audio-fade-in','audio-fade-out','gain-value'])assert.ok(source.includes('data-a="'+field+'"'));
});
test('curve visualizes the actual volume envelope, no artificial waveform',()=>{
 const {mixCurve}=sandbox.window.MandarinitaAnimation;
 assert.equal(mixCurve({at:0,in:0,out:4,gain:.5,fadeIn:1,fadeOut:1}),'0.00,44.00 60.00,25.00 180.00,25.00 240.00,44.00');
 assert.equal(mixCurve({at:0,in:0,out:4,gain:0}),'0.00,44.00 0.00,44.00 240.00,44.00 240.00,44.00');
 assert.match(source,/anim-trim-fields/);assert.match(source,/anim-mix-envelope/);assert.match(source,/anim-mix-actions/);
});
