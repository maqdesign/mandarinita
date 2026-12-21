import {readFileSync} from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';

const source=readFileSync(new URL('../editor.js',import.meta.url),'utf8');
const html=readFileSync(new URL('../editor.html',import.meta.url),'utf8');
const sw=readFileSync(new URL('../editor-service-worker.js',import.meta.url),'utf8');
const start=source.indexOf('  function snapReleasedInk(');
const end=source.indexOf('  function componentInkScreenProjection(',start);
assert.ok(start>=0&&end>start);
const snap=vm.runInNewContext(source.slice(start,end)+'\nsnapReleasedInk;');
const identity=p=>p;

test('straightens a long stroke without replacing its pressure, tilt or endpoints',()=>{
 const points=[{x:0,y:10,pressure:.3},{x:30,y:12,pressure:.71,tilt:.45},{x:62,y:8,pressure:.39,azimuth:1.4},{x:100,y:10,pressure:.2}];
 const next=snap(points,identity);
 assert.equal(next.length,4);
 assert.ok(next.every(p=>p.y===10));
 assert.equal(next[0],points[0]);
 assert.equal(next.at(-1),points.at(-1));
 assert.equal(next[1].pressure,.71);
 assert.equal(next[1].tilt,.45);
 assert.equal(next[2].azimuth,1.4);
 assert.equal(points[1].y,12);
});
test('retains short handwriting, curves, reversals, and closed contours',()=>{
 for(const points of [
  [{x:0,y:0},{x:17,y:1},{x:45,y:0}],
  [{x:0,y:0},{x:20,y:19},{x:55,y:21},{x:100,y:0}],
  [{x:0,y:0},{x:45,y:0},{x:25,y:0},{x:100,y:0}],
  [{x:0,y:0},{x:74,y:0},{x:74,y:50},{x:0,y:50},{x:0,y:0}],
 ])assert.equal(snap(points,identity),points);
});
test('threshold follows the displayed scale and rotated coordinate frame',()=>{
 const points=[{x:0,y:0},{x:20,y:1.2},{x:35,y:0}];
 assert.equal(snap(points,identity),points);
 const transformed=snap(points,p=>({x:-p.y*2.4,y:p.x*2.4}));
 assert.equal(transformed[1].y,0);
 assert.equal(snap(points,null),points);
});
test('shared opt-in is available in viñetas and parts/onion; only pointer-up applies it',()=>{
 assert.equal((html.match(/data-ink-snap-line/g)||[]).length,2);
 assert.match(source,/let snapReleasedLine = false/);
 assert.match(source,/settleComponentInk\(true,event.type==='pointerup'\)/);
 assert.match(source,/continueDrawing\(event\);\s*settleInk\(true\)/);
 assert.match(source,/if \(belongsToInk\(erasing \|\| drawing, event\)\) settleInk\(\)/);
 assert.equal((source.match(/completedByPointer&&snapReleasedLine&&!closed&&!isEffectInk/g)||[]).length,2);
 assert.match(html,/editor\.js\?v=20261221-controles-mobile/);
 assert.match(sw,/editor\.js\?v=20261221-controles-mobile/);
});
