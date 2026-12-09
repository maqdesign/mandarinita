"""WebKit smoke test for two-finger viewport gestures and subsequent ink."""
import mimetypes
import os
from pathlib import Path
from urllib.parse import urlparse

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]


def run(browser, width, height):
    ctx = browser.new_context(viewport={"width": width, "height": height},
                              has_touch=True, is_mobile=width < 600,
                              service_workers="block",
                              color_scheme="dark" if width < 600 else "light")
    page = ctx.new_page()
    errors, writes = [], []
    page.on("pageerror", lambda e: errors.append(str(e)))

    def serve(route):
        req = route.request
        url = urlparse(req.url)
        if url.scheme in ("blob", "data"):
            return route.continue_()
        if url.hostname != "taller.test":
            return route.abort()
        if req.method != "GET":
            writes.append(url.path)
            return route.abort()
        if url.path == "/api/auth/session":
            return route.fulfill(json={"configured": False, "user": None})
        if url.path.startswith("/api/"):
            return route.fulfill(status=503, json={"error": "fixture"})
        file = ROOT / url.path[1:]
        if not file.is_file():
            return route.fulfill(status=404)
        return route.fulfill(path=file, content_type=mimetypes.guess_type(file)[0] or "application/octet-stream")

    ctx.route("**/*", serve)
    page.goto("https://taller.test/editor.html", wait_until="domcontentloaded")
    page.locator("#new-project").click()
    page.locator('[data-content-type="episode"]').click()
    page.locator('[data-template="carousel"]').click()
    page.locator('#episode-template-form button[type="submit"]').click()

    # Browser touch samples, followed by Pen PointerEvents in artwork coordinates.
    page.evaluate("""() => {
      const stage=document.querySelector('#stage');
      const canvas=document.querySelector('#component-studio-canvas');
      const pose=board=>{
        const r=board.getBoundingClientRect();
        return [r.left+r.width/2,r.top+r.height/2];
      };
      const sample=e=>JSON.stringify([e?.style?.transform,e?.getAttribute?.('transform')]);
      const stageAngle=()=>Number(document.querySelector('#episode-view-angle').value.slice(0,-1));
      const stageScale=()=>Number(stage.style.getPropertyValue('--artboard-scale'));
      function pointer(target,type,x,y,id,kind='touch',primary=true) {
        target.dispatchEvent(new PointerEvent(type,{bubbles:true,cancelable:true,
          pointerId:id, pointerType:kind,isPrimary:primary,clientX:x,clientY:y,
          button:type==='pointermove'?-1:0,buttons:type==='pointerup'?0:1,pressure:.7}));
      }
      window.gestureFixture={
        async episode(yOffset){
          const board=document.querySelector('.artboard-wrap.active .artboard-canvas'), view=document.querySelector('#stage-wrap');
          const before=pose(board), zoom=stageScale(), angle=stageAngle();
          const at=(id,x,y)=>({target:board,identifier:id,touchType:'direct',clientX:x,clientY:y});
          const touch=(type,touches)=>{
            const event=new Event(type,{bubbles:true,cancelable:true});
            Object.defineProperty(event,'touches',{value:touches});
            board.dispatchEvent(event);
          };
          const x=before[0],y=before[1], a=at(1,x-35,y),b=at(2,x+35,y);
          const expected=[x+45,y+yOffset];
          const c=at(1,expected[0]-43,expected[1]-32),d=at(2,expected[0]+43,expected[1]+32);
          pointer(board,'pointerdown',a.clientX,a.clientY,1);
          pointer(board,'pointerdown',b.clientX,b.clientY,2,'touch',false);
          touch('touchstart',[a,b]);
          touch('touchmove',[d,c]); // browser ordering must not introduce an extra 180° turn
          await new Promise(requestAnimationFrame); await new Promise(requestAnimationFrame);
          pointer(view,'pointerup',c.clientX,c.clientY,1);
          pointer(view,'pointerup',d.clientX,d.clientY,2,'touch',false);
          touch('touchend',[]);
          return {zoomBefore:zoom,zoomAfter:stageScale(),angleBefore:angle,angleAfter:stageAngle(),
              expected, actual:pose(board),transform:sample(stage)};
        },
        episodeInk(){
          const board=document.querySelector('.artboard-wrap.active .artboard-canvas');
          const [x,y]=pose(board),scale=stageScale(),angle=stageAngle()*Math.PI/180;
          const screen=(a,b)=>[x+(Math.cos(angle)*a-Math.sin(angle)*b)*scale,y+(Math.sin(angle)*a+Math.cos(angle)*b)*scale];
          pointer(board,'pointerdown',...screen(-75,-45),51,'pen');
          pointer(window,'pointermove',...screen(0,0),51,'pen');
          pointer(window,'pointerup',...screen(90,58),51,'pen');
        },
        component(){
          const view=document.querySelector('#component-studio-view');
          const center=new DOMPoint(200,180).matrixTransform(view.getScreenCTM());
          const viewport=canvas.getBoundingClientRect();
          const x=center.x,y=center.y,expected=[x+24,y-18];
          pointer(canvas,'pointerdown',x-35,y,1);
          pointer(canvas,'pointerdown',x+35,y,2,'touch',false);
          pointer(canvas,'pointermove',expected[0]-43,expected[1]-32,1);
          pointer(canvas,'pointermove',expected[0]+43,expected[1]+32,2,'touch',false);
          pointer(canvas,'pointerup',expected[0]-43,expected[1]-32,1);
          pointer(canvas,'pointerup',expected[0]+43,expected[1]+32,2,'touch',false);
          const after=new DOMPoint(200,180).matrixTransform(view.getScreenCTM());
          return {expected,actual:[after.x,after.y],angle:Number(document.querySelector('#component-studio-view-angle').value.slice(0,-1)),zoom:parseInt(document.querySelector('#component-studio-zoom-value').value)};
        },
        componentInk(){
          const matrix=document.querySelector('#component-studio-view').getScreenCTM();
          const coords=(x,y)=>{const s=new DOMPoint(x,y).matrixTransform(matrix);return [s.x,s.y]};
          pointer(canvas,'pointerdown',...coords(140,133),51,'pen');
          pointer(canvas,'pointermove',...coords(180,154),51,'pen');
          pointer(canvas,'pointerup',...coords(211,184),51,'pen');
        }
      };
    }""")
    page.locator("#toggle-draw").click()
    for single in (False, True):
        if single:
            page.locator("#focus-mode").click()
        result = page.evaluate("() => gestureFixture.episode(28)")
        assert abs(result["angleAfter"] - result["angleBefore"] - 37) <= 1, result
        assert result["zoomAfter"] > result["zoomBefore"] * 1.35, result
        assert max(abs(a - b) for a, b in zip(result["expected"], result["actual"])) < 2, result
        page.evaluate("() => gestureFixture.episodeInk()")
        page.wait_for_function("""() => document.querySelector('.artboard-wrap.active .placed.drawing')""")
        item = page.evaluate("""() => {
          const projects=Object.keys(localStorage).filter(key=>key.startsWith('mandarinita-editor-project-v1:'));
          const p=JSON.parse(localStorage.getItem(projects[0]));
          return p.panels[p.active].items.filter(item=>item.type==='drawing').at(-1);
        }""")
        assert item["rotation"] == 0, item
        assert abs(item["strokes"][0]["points"][0]["x"] - 225) < 3 and abs(item["strokes"][0]["points"][0]["y"] - 330) < 3, item
        controls = page.locator("#view-settings")
        controls.locator("summary").click()
        page.locator("#episode-view-left").click()
        expect(page.locator("#episode-view-angle")).to_have_text("22°")
        page.locator("#fit").click()
        expect(page.locator("#episode-view-angle")).to_have_text("0°")
        controls.locator("summary").click()

    page.locator("#focus-mode").click()
    studio = page.locator("#open-component-studio")
    if not studio.is_visible():
        page.locator("#mobile-library").click()
    studio.click()
    result = page.evaluate("() => gestureFixture.component()")
    assert abs(result["angle"] - 37) <= 1 and result["zoom"] > 135, result
    assert max(abs(a - b) for a, b in zip(result["expected"], result["actual"])) < 2, result
    page.evaluate("() => gestureFixture.componentInk()")
    expect(page.locator("#component-studio-layer-stack [data-ink-trace]")).to_have_count(1)
    page.locator("#component-studio-name").fill("Prueba de giro")
    page.locator("#component-studio-save").click()
    project = page.evaluate("""() => {
      const key=Object.keys(localStorage).find(key=>key.startsWith('mandarinita-editor-project-v1:'));
      return JSON.parse(localStorage.getItem(key)).customComponents[0];
    }""")
    assert abs(project["layers"][0]["strokes"][0]["points"][0]["x"] - 140) < 3, project
    assert abs(project["layers"][0]["strokes"][0]["points"][0]["y"] - 133) < 3, project
    assert not any(k in project for k in ["angle", "viewport", "view"]), project
    if os.environ.get("MAND_VIEW_SHOTS"):
        page.screenshot(path=str(Path(os.environ["MAND_VIEW_SHOTS"]) / f"vista-girada-{width}.png"))
    page.locator("#component-studio-view-right").click()
    expect(page.locator("#component-studio-view-angle")).to_have_text("52°")
    page.locator("#component-studio-zoom-reset").click()
    expect(page.locator("#component-studio-view-angle")).to_have_text("0°")
    expect(page.locator("#component-studio-zoom-value")).to_have_text("100%")
    assert not errors and not writes, (errors, writes)
    print(f"{width}×{height}: zoom, pan y giro anclados; Pencil y guardado sin giro; restablecer en ambas vistas.", flush=True)
    ctx.close()


with sync_playwright() as pw:
    browser = pw.webkit.launch(executable_path=os.environ.get("WEBKIT_EXECUTABLE"))
    for dimensions in [(390, 844), (820, 1180), (1440, 900)]:
        run(browser, *dimensions)
    browser.close()
