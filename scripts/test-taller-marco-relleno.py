"""Regression tests against the real editor functions, with synthetic art only."""
import os
from pathlib import Path

from playwright.sync_api import sync_playwright

source = (Path(__file__).resolve().parents[1] / 'editor.js').read_text()
geom = source[source.index('  function inkGeometry('):source.index('  function canStartInk(')]
bucket = source[source.index('  function bucketRegionPath('):source.index('  const studioBucketEnabled=')]

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get('CHROMIUM_EXECUTABLE'))
    page = browser.new_page()
    result = page.evaluate("""([geom,bucket])=>new Function(geom + bucket + `
        const state={pageHeight:1350},LOGICAL_WIDTH=1080;
        const INK_PROFILES={pen:{width:1}};
        const isEffectInk=()=>false;
        const inkPath=({points})=>points.map((p,i)=>(i?'L':'M')+p.x+','+p.y).join(' ');
        let fillGap=17;
        const assert=(condition,message)=>{if(!condition)throw Error(message)};
        const line=(...coords)=>({brush:'pen',inkVersion:2,strokeWidth:7,points:coords.map(([x,y])=>({x,y}))});
        const old={x:170,y:60,w:113.3,h:56.6,path:'M13.30,13.30 L100,43.30',strokes:[line([33.3,33.3],[120,63.3])]};
        const f=inkGeometry(old);
        assert(Math.abs(f.x-20)<.03&&Math.abs(f.y-20)<.03,'recover brush origin independently of selection');
        const newLine={x:0,y:0,w:1,h:1,strokes:[line([40,80],[180,108])]};
        updateDrawingBounds(newLine);
        const frame=newLine.inkFrame;newLine.x+=140;newLine.y-=14;
        newLine.w*=1.5;newLine.h*=1.5;
        const mid=projectPointToInk(newLine,{x:newLine.x+newLine.w/2,y:newLine.y+newLine.h/2});
        assert(Math.abs(mid.x-frame.x-frame.w/2)<1e-6&&Math.abs(mid.y-frame.y-frame.h/2)<1e-6,'drawing and box agree after move and resize');
        const closed=[line([20,60],[49,35],[78,57]),line([78,57],[101,38],[129,62],[122,92]),line([122,92],[76,78],[21,92],[20,60])];
        const island=line([58,61],[69,61],[69,72],[58,72],[58,61]);closed.push(island);
        const p=studioInkPocket(closed,{x:44,y:69});
        assert(p&&p.rings.length===2&&p.area>1000,'mouth formed by separate strokes fills, leaving islands unpainted');
        assert(bucketRegionContains(p.rings,{x:44,y:69})&&!bucketRegionContains(p.rings,{x:64,y:66}),'hit-test honors the hole');
        assert(!studioInkPocket(closed.slice(0,2),{x:44,y:69}),'does not fill a contour with an opening beyond tolerance');
        assert(!studioInkPocket(closed,{x:27,y:39}),'does not fill outside the outline');
        const gap=[line([20,20],[70,20],[70,62]),line([70,71],[70,105],[20,105],[20,20])];
        fillGap=0;assert(!studioInkPocket(gap,{x:40,y:50}),'open when tolerance is zero');
        fillGap=17;assert(studioInkPocket(gap,{x:40,y:50}),'fills after increasing tolerance');
        return 'Marco: trazo antiguo, arrastre y escala. Relleno: boca de tres trazos, hueco interior, fuga y tolerancia.';
    `)()""", [geom, bucket])
    print(result)
    browser.close()
