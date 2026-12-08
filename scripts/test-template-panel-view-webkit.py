"""Integrated chooser/focused-panel regression; all requests mocked and no sync/publishing."""
import mimetypes
import os
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
SHOTS = os.environ.get("MAND_FOCUS_SHOTS")
if SHOTS:
    Path(SHOTS).mkdir(parents=True, exist_ok=True)

with sync_playwright() as pw:
    browser = pw.webkit.launch(executable_path=os.environ.get("WEBKIT_EXECUTABLE"))
    for width, height in [(390, 844), (1180, 820), (1440, 900)]:
        ctx = browser.new_context(viewport={"width": width, "height": height}, has_touch=width < 1200,
                                  service_workers="block", is_mobile=width < 600)
        writes, errors = [], []
        def serve(route):
            u = urlparse(route.request.url)
            if u.scheme in ("blob", "data"):
                return route.continue_()
            if u.hostname != "taller.test":
                return route.abort()
            if route.request.method != "GET":
                writes.append(u.path)
                return route.abort()
            if u.path == "/api/auth/session":
                return route.fulfill(json={"configured": False, "user": None})
            if u.path.startswith("/api/"):
                return route.fulfill(status=503, json={"error": "fixture"})
            target = ROOT / u.path[1:]
            if not target.is_file():
                return route.fulfill(status=404)
            return route.fulfill(path=target, content_type=mimetypes.guess_type(target)[0] or "application/octet-stream")
        ctx.route("**/*", serve)
        page = ctx.new_page()
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.goto("https://taller.test/editor.html", wait_until="domcontentloaded")
        page.locator("#new-project").click()
        page.locator('[data-content-type="episode"]').click()
        page.locator('[data-template="carousel"]').click()
        if page.locator("#template-dialog").is_visible():
            page.locator("#template-dialog").get_by_role("button", name="Crear borrador", exact=False).click()
        page.locator(".artboard-wrap[data-panel-index='1'] .artboard-title").evaluate("e => e.click()")
        page.locator("#toggle-draw").click()
        page.locator("#draw-seam-mode").click()
        page.locator("#focus-mode").click()
        view = page.locator("#editor-view.panel-fullscreen")
        expect(view).to_be_visible()
        expect(page.locator("#focus-mode")).to_have_attribute("aria-pressed", "true")
        expect(page.locator("#stage .artboard-wrap:visible")).to_have_count(1)
        expect(page.locator("#draw-seam-mode")).to_be_hidden()
        rect = view.bounding_box()
        assert rect and abs(rect["width"] - width) <= 3 and abs(rect["height"] - height) <= 4, rect
        page.evaluate(r"""() => {
          const board=document.querySelector('.artboard-canvas[data-panel-index="1"]'),
                viewport=document.querySelector('#stage-wrap'), box=board.getBoundingClientRect(),
                scale=box.width/600, y=box.top+box.height*.51;
          let stamp=0;
          // Begin in the pasteboard on the left, then enter the focused panel.
          for(const [type,x,target] of [['pointerdown',-48,viewport],['pointermove',-8,window],['pointermove',100,window],['pointerup',100,window]]) {
            const e=new PointerEvent(type,{bubbles:true,cancelable:true,pointerType:'pen',pointerId:13,isPrimary:true,
              button:0,buttons:type==='pointerup'?0:1,pressure:.8,clientX:box.left+x*scale,clientY:y});
            Object.defineProperty(e,'timeStamp',{value:stamp+=100});target.dispatchEvent(e);
          }
        }""")
        page.wait_for_function("""() => Object.keys(localStorage).filter(k=>k.startsWith('mandarinita-editor-project-v1:'))
          .some(k=>JSON.parse(localStorage.getItem(k)).panels[1].items.some(i=>i.type==='drawing'&&i.isolatedInk))""")
        project = page.evaluate("""() => Object.keys(localStorage).filter(k=>k.startsWith('mandarinita-editor-project-v1:'))
              .map(k=>JSON.parse(localStorage.getItem(k))).find(p=>p.panels[1].items.some(i=>i.isolatedInk))""")
        assert project["format"] == "portrait" and len(project["panels"]) == 4
        assert [len(p["items"]) for p in project["panels"]] == [0, 1, 0, 0]
        ink=project["panels"][1]["items"][0]
        assert ink["inkFrame"]["x"] < -30 and ink["inkFrame"]["x"]+ink["inkFrame"]["w"] > 80, ink
        if SHOTS:
            page.screenshot(path=Path(SHOTS)/f"mandarinita-{width}-pantalla-completa.png")
        page.locator("#focus-mode").click()
        expect(view).to_have_count(0)
        expect(page.locator("#stage .artboard-wrap:visible")).to_have_count(4)
        expect(page.locator(".artboard-canvas[data-panel-index='0'] [data-source-id]")).to_have_count(0)
        page.locator("#preview-export").click()
        images=page.locator("#export-preview-pages img")
        expect(images).to_have_count(4, timeout=16000)
        proof=images.evaluate_all("""imgs => Promise.all(imgs.slice(0,2).map(async (img,i)=>{
          await img.decode(); const c=document.createElement('canvas');c.width=img.naturalWidth;c.height=img.naturalHeight;
          const ctx=c.getContext('2d');ctx.drawImage(img,0,0);
          const x=Math.round(c.width*(i?.045:.965)), y=Math.round(c.height*.51);
          const a=ctx.getImageData(x,y-12,1,24).data;
          return {w:c.width,h:c.height,min:Math.min(...Array.from(a).filter((_,i)=>i%4===0))};
        }))""")
        assert [(p["w"],p["h"]) for p in proof] == [(1080,1350),(1080,1350)], proof
        assert proof[0]["min"]>200 and proof[1]["min"]<165, proof
        if SHOTS and width==1180:
            page.screenshot(path=Path(SHOTS)/"mandarinita-exportacion-recortada.png")
        assert not errors and not writes,(errors,writes)
        print(f"PASS {width}×{height}: el papel admite margen y la exportación no lo lleva a otra viñeta",flush=True)
        ctx.close()
    browser.close()
