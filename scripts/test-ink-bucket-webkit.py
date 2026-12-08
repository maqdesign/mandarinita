"""Synthetic WebKit tests for the vector bucket in the actual two Taller canvases."""
import mimetypes
import os
from pathlib import Path
from urllib.parse import unquote, urlparse
from playwright.sync_api import sync_playwright
ROOT = Path(__file__).resolve().parents[1]

def check(browser, width, height):
    ctx = browser.new_context(viewport={"width":width,"height":height}, has_touch=width<1000, service_workers="block")
    page = ctx.new_page()
    writes, errors = [], []
    page.on("pageerror",lambda e: errors.append(str(e)))
    def route(r):
        req = r.request
        u = urlparse(req.url)
        if u.scheme in ("blob","data"): return r.continue_()
        if req.method != "GET":
            writes.append(req.url)
            return r.abort()
        if u.hostname != "mandarinita.art": return r.abort()
        if u.path == "/api/auth/session": return r.fulfill(json={"configured":False,"user":None})
        if u.path == "/instagram-qa": return r.fulfill(json={"publishEnabled":False})
        if u.path.startswith("/api/"): return r.fulfill(status=503,json={"fixture":True})
        path = ROOT / ("editor.html" if u.path=="/editor" else unquote(u.path).lstrip("/"))
        if path.is_file(): return r.fulfill(path=str(path),content_type=mimetypes.guess_type(path)[0] or "application/octet-stream")
        return r.fulfill(status=404)
    ctx.route("**/*",route)
    def tap(selector):
        page.locator(selector).evaluate("(button)=>button.click()")
    def set_value(selector,value):
        page.locator(selector).evaluate("(input,value)=>{input.value=value;input.dispatchEvent(new Event('input',{bubbles:true}));}",value)
    def pointer(selector, coords, mode="pen", two_finger=False, cancel=False):
        page.locator(selector).evaluate("""(el,{coords,mode,twoFinger,cancel})=>{
          const box=el.getBoundingClientRect(), matrix=el.getScreenCTM?.();
          const transform=(x,y)=>matrix?new DOMPoint(x,y).matrixTransform(matrix):{x:box.left+x*box.width/600,y:box.top+y*box.width/600};
          function send(kind,xy,id=81){
            const p=transform(...xy);
            el.dispatchEvent(new PointerEvent(kind,{bubbles:true,cancelable:true,pointerId:id,pointerType:mode,isPrimary:id===81,
              button:kind==='pointermove'?-1:0,buttons:kind==='pointerup'?0:1,pressure:.4,clientX:p.x,clientY:p.y}));
          }
          coords.forEach((xy,index)=>{
            const kind=index===0?'pointerdown':index===coords.length-1?(cancel?'pointercancel':'pointerup'):'pointermove';
            send(kind,xy);
            if(twoFinger&&index===0){const finger=[xy[0]+14,xy[1]+8];send('pointerdown',finger,82);send('pointermove',[finger[0]+45,finger[1]],82);}
            if(twoFinger&&index===coords.length-1)send('pointerup',xy,82);
          });
        }""", {"coords":coords,"mode":mode,"twoFinger":two_finger,"cancel":cancel})
    page.goto("https://mandarinita.art/editor")
    tap("#new-project")
    if page.locator('[data-content-type="episode"]').is_visible():tap('[data-content-type="episode"]')
    tap('[data-template="carousel"]')
    tap('#episode-template-form button[type="submit"]')
    tap("#toggle-draw")
    board='.artboard-canvas[data-panel-index="0"]'
    # 20 logical units between ends, safe area entirely inside the loop.
    open_circle=[(170,110),(198,86),(238,87),(266,110),(271,145),(252,176),(215,184),(184,177),(160,152),(161,128)]
    spot=[(209,128),(209,128)]
    tap("#brush-pen")
    pointer(board,open_circle)
    tap("#bucket-tool")
    assert page.locator("#draw-toolbar .ink-controls").get_attribute("open") is not None
    set_value("#brush-size-fill-gap",8)
    pointer(board,spot)
    assert 'No hay un contorno cerrado' in page.locator("#toast").inner_text()
    assert page.locator(f'{board} path[fill="#F87209"]').count()==0
    set_value("#brush-size-fill-gap",24)
    assert page.locator("#component-studio-width-fill-gap").input_value()=="24"
    tap('#color-palette [data-color="#F87209"]')
    pointer(board,spot,mode="touch")
    assert page.locator(f'{board} path[fill="#F87209"]').count()==0 # finger remains a pan gesture
    pointer(board,spot,cancel=True)
    assert page.locator(f'{board} path[fill="#F87209"]').count()==0
    pointer(board,spot)
    fill=f'{board} .placed.drawing path[fill="#F87209"]:not([data-ink-trace])'
    assert page.locator(fill).count()==1
    assert page.locator(fill).get_attribute("d").endswith(" Z")
    assert page.locator(f'{board} .placed.drawing [data-ink-trace]').count()==1
    tap("#draw-undo")
    assert page.locator(fill).count()==0
    tap("#draw-redo")
    assert page.locator(fill).count()==1
    # An eraser cut removes the fill, rather than retaining impossible contours.
    tap("#eraser-tool")
    tap('#draw-toolbar [data-erase-as="segment"]')
    pointer(board,[(215,177),(215,177)])
    assert page.locator(fill).count()==0
    tap("#draw-undo")
    assert page.locator(fill).count()==1
    # Reload to exercise editable saved geometry.
    page.reload()
    tap('[data-open-project], button[aria-label="Abrir Episodio nuevo"]')
    assert page.locator(fill).count()==1
    studio="#component-studio-canvas"
    if not page.locator("#open-component-studio").is_visible():tap("#mobile-library")
    tap("#open-component-studio")
    tap("#component-brush-pen")
    too_open=[(254,214),(286,220),(319,242),(314,281),(286,308),(255,307)]
    pointer(studio,too_open)
    pointer(studio,open_circle)
    assert page.locator("#component-studio-layer-stack [data-ink-trace]").count()==2
    tap("#component-brush-bucket")
    assert page.locator("#component-studio-width-fill-gap").input_value()=="24"
    tap('#component-studio-palette [data-color="#607D3B"]')
    tap("#component-studio-touch-draw")
    # A second finger cancels the candidate before it can paint.
    pointer(studio,spot,mode="touch",two_finger=True)
    tap("#component-studio-zoom-reset")
    studio_fill='#component-studio-layer-stack path[fill="#607D3B"]:not([data-ink-trace])'
    assert page.locator(studio_fill).count()==0
    pointer(studio,spot,mode="mouse")
    assert page.locator(studio_fill).count()==1, page.locator("#component-studio-layer-stack").inner_html()[-1500:]+str(errors)+str(page.locator("#component-studio-view").get_attribute("transform"))+page.locator("#component-studio-gesture-feedback").inner_text()
    tap("#component-studio-undo-stroke")
    assert page.locator(studio_fill).count()==0
    tap("#component-studio-redo-stroke")
    assert page.locator(studio_fill).count()==1
    # Open curve is over the threshold, even though it has an implied interior.
    pointer(studio,[(280,250),(280,250)])
    assert page.locator(studio_fill).count()==1
    # Stage draft fill still persists and Studio writes nothing outside its sheet.
    assert page.locator(fill).count()==1
    assert not writes and not errors,(writes,errors)
    print(width,"bucket in both canvases, shared gap, open-path reject, drag/cancel, undo/redo, erase and reload; no network writes",flush=True)
    ctx.close()

with sync_playwright() as pw:
    b=pw.webkit.launch(executable_path=os.environ.get("MAND_WEBKIT"))
    for w,h in [(390,844),(820,1180),(1440,900)]:check(b,w,h)
