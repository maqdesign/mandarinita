import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const source=fs.readFileSync(new URL('../editor.js',import.meta.url),'utf8');
const extract=(a,b)=>source.slice(source.indexOf(a),source.indexOf(b));
const geom=extract('  function inkGeometry(', '  function canStartInk(');
const fill=extract('  function bucketRegionContains(', '  function studioInkPocket(');
const type=extract('  function bubbleTypography(', '  function bubbleLines(');
const {inkGeometry,updateDrawingBounds,projectPointToInk,bucketPocket,bucketRegionContains,bubbleTypography}=new Function(geom+fill+type+`
const state={pageHeight:1350},LOGICAL_WIDTH=1080;
const inkPath=(stroke,x,y)=>stroke.points.map((p,i)=>(i?'L':'M')+(p.x-x).toFixed(2)+','+(p.y-y).toFixed(2)).join(' ');
return {inkGeometry,updateDrawingBounds,projectPointToInk,bucketPocket,bucketRegionContains,bubbleTypography}
`)();
const stroke={brush:'pencil',inkVersion:2,strokeWidth:7,color:'#333',points:[{x:33.3,y:33.3},{x:120,y:63.3}]};
test('legacy graphite recovers the original coordinates from its cached path',()=>{
 const old={x:170,y:60,w:113.3,h:56.6,path:'M13.30,13.30 L100.00,43.30',strokes:[stroke]};
 const frame=inkGeometry(old);
 assert.ok(Math.abs(frame.x-20)<.001&&Math.abs(frame.y-20)<.001);
 assert.ok(Math.abs(projectPointToInk(old,{x:old.x+old.w/2,y:old.y+old.h/2}).x-frame.x-frame.w/2)<1e-6);
});
test('new artwork and its box remain aligned when translated, resized and flipped',()=>{
 const art={x:0,y:0,w:1,h:1,strokes:[stroke]};
 updateDrawingBounds(art);
 const frame=structuredClone(art.inkFrame);
 art.x+=140;art.y-=14;art.w*=1.5;art.h*=1.5;art.rotation=90;art.flipX=true;
 assert.deepEqual(inkGeometry(art),frame);
 const p=projectPointToInk(art,{x:art.x+art.w/2,y:art.y+art.h/2});
 assert.ok(Math.abs(p.x-frame.x-frame.w/2)<1e-6);assert.ok(Math.abs(p.y-frame.y-frame.h/2)<1e-6);
});
test('bucket detects separate joined walls, preserves an island, and refuses a leak',()=>{
 const w=34,h=30,mask=new Uint8Array(w*h);
 function square(x1,y1,x2,y2){
  for(let x=x1;x<=x2;x++)mask[y1*w+x]=mask[y2*w+x]=1;
  for(let y=y1;y<=y2;y++)mask[y*w+x1]=mask[y*w+x2]=1;
 }
 square(4,4,27,24);square(11,10,16,15);
 const p=bucketPocket(mask,w,h,8,9);
 assert.equal(p.rings.length,2);
 assert.ok(bucketRegionContains(p.rings,{x:8,y:9}));
 assert.ok(!bucketRegionContains(p.rings,{x:13,y:13}));
 const area=ring=>ring.reduce((s,a,i)=>{const b=ring[(i+1)%ring.length];return s+a.x*b.y-b.x*a.y;},0);
 assert.ok(area(p.rings[0])*area(p.rings[1])<0);
 mask[4*w+20]=0;assert.equal(bucketPocket(mask,w,h,8,9),null);
});
test('sound effects use heavy display lettering without changing dialogue',()=>{
 assert.equal(bubbleTypography({kind:'sfx',w:210}).family,'Lilita One');
 assert.equal(bubbleTypography({kind:'sfx',w:210}).size,58);
 assert.equal(bubbleTypography({kind:'sfx',fontSize:42,w:210}).size,42);
 assert.equal(bubbleTypography({kind:'dialogue',w:210}).family,'Comic Neue');
});
