'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const code=fs.readFileSync(path.join(__dirname,'../editor.js'),'utf8');
const start=code.indexOf('  function engravingInkRange('),end=code.indexOf('  // A range retains',start);
assert.ok(start>=0&&end>start);
const render=vm.runInNewContext(code.slice(start,end)+'; engravingInkRange;');
const points=[{x:12,y:15,pressure:.3},{x:25,y:23,pressure:.7},{x:49,y:31,pressure:.9}];
const stroke=(brush,pointsOverride=points)=>({brush,strokeWidth:20,points:pointsOverride,inkVersion:2,color:'#000000'});
const draw=(s,a=0,b=s.points.length)=>render(s,0,0,a,b).profilePath;
for(const brush of ['dryink','hatch','stippling']){
  test(brush+' produces finite, closed vector shapes',()=>{const d=draw(stroke(brush));assert.ok(d.startsWith('M')&&d.endsWith('Z'));assert.ok(!/NaN|Infinity|undefined/.test(d));});
  test(brush+' is stable across rendering, chunks and persisted JSON',()=>{const s=stroke(brush);assert.equal(draw(s),draw(JSON.parse(JSON.stringify(s))));assert.equal(draw(s),draw(s,0,1)+draw(s,1,2)+draw(s,2,3));});
  test(brush+' varies with stylus pressure',()=>{const light=stroke(brush,points.map(p=>({...p,pressure:.1}))),heavy=stroke(brush,points.map(p=>({...p,pressure:1})));assert.notEqual(draw(light),draw(heavy));});
  test(brush+' handles tap and repeated sample without invalid paths',()=>{const s=stroke(brush,[points[0],points[0]]);assert.equal(draw(s),draw(stroke(brush,[points[0]])));assert.ok(!/NaN|Infinity/.test(draw(s)));});
}
test('strokes have visibly distinct geometry',()=>assert.equal(new Set(['dryink','hatch','stippling'].map(brush=>draw(stroke(brush)))).size,3));
test('rayado follows hand direction',()=>{const turn=points.map(p=>({...p,x:p.y,y:p.x}));assert.notEqual(draw(stroke('hatch',points)),draw(stroke('hatch',turn)));});
test('all brushes enter the existing vector rendering path, not a separate raster layer',()=>assert.ok(code.includes('if(isEngravingInk(stroke.brush))return engravingInkRange(stroke,x,y,start,end);')));
