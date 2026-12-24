import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const source=fs.readFileSync(new URL("../editor.js",import.meta.url),"utf8");
const bounds=source.slice(source.indexOf("  function livingInkRadius("),source.indexOf("  const INK_PREVIEW_CHUNK"));
const path=new Function(bounds+"\nreturn liveInkRange")();
const radii=d=>Array.from(d.matchAll(/A([0-9.]+),/g),m=>+m[1]).filter((_,i)=>i%2===0);
function render(points,start=0){return path({points,strokeWidth:5},0,0,start,points.length).profilePath;}
test("real Pencil pressure and mouse movement affect ink differently",()=>{
 const points=[{x:0,y:0},{x:1,y:0},{x:13,y:0},{x:14,y:0}];
 const mouse=radii(render(points.map(point=>({...point,pointerType:"mouse",pressure:.5}))));
 assert.ok(mouse[1]>mouse[2]&&mouse[2]<mouse[3]);
 const pencil=radii(render(points.map((point,i)=>({...point,pressure:.2+i*.2}))));
 assert.deepEqual(pencil.slice().sort((a,b)=>a-b),pencil);
});
test("the live tail and export use the same geometry, including at chunk boundaries",()=>{
 const points=Array.from({length:900},(_,i)=>({x:i*3,y:20+Math.sin(i/8)*10,pressure:.55+Math.sin(i/9)*.35}));
 const full=render(points);
 for(const start of [1,40,400,899])assert.ok(full.endsWith(render(points,start)));
 assert.ok(!full.includes("NaN"));
});
test("paper grain is visible at constant pressure and keeps legacy ink unchanged",()=>{
 const points=Array.from({length:160},(_,i)=>({x:i*1.4,y:20,pressure:.6}));
 const smooth=render(points);
 const paper={points,strokeWidth:5,liveInkPaper:1};
 const textured=path(paper,0,0,0,points.length).profilePath;
 assert.ok(!smooth.includes("Q")&&textured.includes("Q"));
 assert.ok(Math.max(...radii(textured))-Math.min(...radii(textured))>.8);
 assert.ok(textured.endsWith(path(paper,0,0,40,points.length).profilePath));
 assert.equal(path(paper,0,0,0,points.length).profilePath,textured);
 assert.ok(!textured.includes("NaN"));
});
