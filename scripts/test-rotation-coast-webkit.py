"""Offline viewport controls: fast twist coasts, reduced-motion and reset don't."""
import mimetypes
import os
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import expect, sync_playwright

ROOT=Path(__file__).resolve().parents[1]

def exercise(browser,width,height,reduced):
    ctx=browser.new_context(viewport={"width":width,"height":height},has_touch=True,is_mobile=width<600,
        service_workers="block",reduced_motion="reduce" if reduced else "no-preference")
    page=ctx.new_page()
    page.set_default_timeout(9500)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    def route(r):
        u=urlparse(r.request.url)
        if u.scheme in ("blob","data"):
            return r.continue_()
        if r.request.method!="GET" or u.hostname!="taller.test":
            return r.abort()
        if u.path=="/api/auth/session":
            return r.fulfill(json={"configured":False,"user":None})
        if u.path.startswith("/api/"):
            return r.fulfill(status=503,json={"error":"fixture"})
        f=ROOT/u.path.lstrip("/")
        return r.fulfill(path=f,content_type=mimetypes.guess_type(f)[0] or "application/octet-stream") if f.is_file() else r.fulfill(status=404)
    ctx.route("**/*",route)
    page.goto("https://taller.test/editor.html",wait_until="domcontentloaded")
    page.locator("#new-project").click()
    page.locator('[data-content-type="episode"]').click()
    page.locator('[data-template="carousel"]').click()
    page.locator('#episode-template-form button[type="submit"]').click()
    def bounds(button):
        box=button.bounding_box()
        assert box and box["x"]>=0 and box["x"]+box["width"]<=width+.5 and box["y"]>=0 and box["y"]+box["height"]<=height+.5,box
    for component in (False,True):
        if component:
            page.locator("#focus-mode").click()
            studio=page.locator('#open-component-studio')
            if width<640:page.locator('#mobile-library').click()
            studio.click()
        else:
            page.locator("#focus-mode").click()
        reset=page.locator("#component-studio-reset-rotation" if component else "#episode-reset-rotation")
        angle=page.locator("#component-studio-view-angle" if component else "#episode-view-angle")
        bounds(reset)
        expect(reset).to_be_disabled()
        now,after,zoom=page.evaluate("""async component=>{
          const board=document.querySelector(component?'#component-studio-canvas':'.artboard-wrap.active .artboard-canvas');
          const angle=()=>Number(document.querySelector(component?'#component-studio-view-angle':'#episode-view-angle').value.split('°')[0]);
          const zoom=()=>parseFloat(document.querySelector(component?'#component-studio-zoom-value':'#zoom-label').textContent);
          const r=board.getBoundingClientRect(), x=r.left+r.width/2,y=r.top+r.height/2;
          const frame=()=>new Promise(requestAnimationFrame);
          let t0=performance.now();
          function touches(turn, radius) {
            const rad=turn*Math.PI/180, dx=Math.cos(rad)*radius,dy=Math.sin(rad)*radius;
            return [{target:board,identifier:17,touchType:'direct',clientX:x-dx,clientY:y-dy},
                {target:board,identifier:18,touchType:'direct',clientX:x+dx,clientY:y+dy}];
          }
          function send(type,points,ms) {
            if(component) {
              for(const [index,p] of points.entries()){
                const ptr=new PointerEvent(type,{bubbles:true,cancelable:true,pointerId:p.identifier,
                  isPrimary:index===0,pointerType:'touch',button:type==='pointermove'?-1:0,clientX:p.clientX,clientY:p.clientY});
                Object.defineProperty(ptr,'timeStamp',{value:t0+ms+index});
                board.dispatchEvent(ptr);
              }
            }else{
              const ev=new Event(type,{bubbles:true,cancelable:true});
              Object.defineProperties(ev,{touches:{value:points},changedTouches:{value:points},timeStamp:{value:t0+ms}});
              board.dispatchEvent(ev);
            }
          }
          send(component?'pointerdown':'touchstart',touches(0,28),0);
          send(component?'pointermove':'touchmove',touches(20,33),20);
          await frame();
          send(component?'pointermove':'touchmove',touches(39,39),42);
          await frame();await frame();
          send(component?'pointerup':'touchend',component?touches(39,39):[],57);
          const now=angle(),startZoom=zoom();
          await new Promise(r=>setTimeout(r,345));
          return [now,angle(),startZoom];
        }""",component)
        assert abs(now-39)<=2,(component,now,after)
        if reduced:
            assert now==after,(component,now,after)
        else:
            assert 3<=after-now<=22,(component,now,after)
        expect(reset).to_be_enabled()
        reset.click()
        expect(angle).to_have_text("0°")
        expect(reset).to_be_disabled()
        assert float(page.locator("#component-studio-zoom-value" if component else "#zoom-label").inner_text().strip('%'))==zoom
    assert not errors,errors
    print(width,height,"reducción" if reduced else "inercia", "giro y botón visible en ambos lienzos: OK",flush=True)
    ctx.close()

if __name__=="__main__":
    with sync_playwright() as p:
        b=p.webkit.launch(executable_path=os.environ.get("WEBKIT_EXECUTABLE"))
        for size in [(320,780,False),(390,844,True),(820,1180,False),(1440,900,False)]:
            exercise(b,*size)
