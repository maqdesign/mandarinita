"""Run the real Workshop/Canvas locally with the shipped cutout and AI catalogs."""
import json
import mimetypes
import os
from pathlib import Path
from urllib.parse import urlparse, unquote

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
assets = json.loads((ROOT / "editor-art-review-assets.json").read_text())["assets"]
part = next(row for row in assets if row.get("partKey") == "arm")
candidate = next(row for row in assets if row.get("generated") and "bicicleta" in row["aliases"])
token = part["characterId"].split("-")[0].capitalize()


def exercise(browser, w, h):
    ctx = browser.new_context(viewport={"width": w, "height":h}, is_mobile=w <= 820, has_touch=w <= 820, service_workers="block")
    writes, errors = [], []
    def handler(route):
        req = route.request
        url = urlparse(req.url)
        if url.scheme in ("data", "blob"): return route.continue_()
        if req.method != "GET":
            writes.append(req.url)
            return route.abort()
        if url.hostname != "mandarinita.art": return route.abort()
        if url.path.startswith("/api/"): return route.fulfill(json={"configured":False, "user":None})
        file = ROOT / ("editor.html" if url.path == "/editor" else unquote(url.path).lstrip("/"))
        if file.is_file(): return route.fulfill(path=str(file),content_type=mimetypes.guess_type(file)[0] or "application/octet-stream")
        return route.fulfill(status=404)

    ctx.route("**/*", handler)
    p = ctx.new_page()
    p.on("pageerror",lambda e: errors.append(str(e)))
    p.goto("https://mandarinita.art/editor")
    p.locator("#new-project").click()
    p.locator('[data-content-type="episode"]').click()
    p.locator('[data-template="blank"]').click()
    p.locator("#project-title").fill("Fixture de composición")
    find = p.locator("#asset-search")
    if not find.is_visible(): p.locator("#mobile-library").click()
    find.fill("bici")
    p.locator("#asset-grid").get_by_role("button",name="Revisar Bicicleta",exact=False).click()
    expect(p.locator("#reference-preview-kicker")).to_contain_text("PROPUESTA IA")
    assert "No se extrajo" in p.locator("#reference-preview-pose").inner_text()
    assert p.locator("#reference-preview-image").evaluate("(im)=>im.decode().then(()=>im.naturalWidth)")==candidate["width"]
    p.locator("#reference-preview-use-draft").click()
    studio = p.locator("#open-component-studio")
    if not studio.is_visible(): p.locator("#mobile-library").click()
    studio.click()
    p.locator("#component-studio-name").fill("Pose original con dibujo")
    p.locator("#component-studio-library-tab").click()
    filter = p.locator("#component-library-character")
    key = filter.locator("option").evaluate_all("(els, name)=>els.find(e=>e.text.startsWith(name))?.value",token)
    assert key, (token,filter.locator("option").all_text_contents())
    filter.select_option(key)
    p.locator("#component-library-part").select_option("arm")
    p.locator("#component-library-results button").first.click()
    handle = p.locator("[data-move-cutout]")
    expect(handle).to_be_visible()
    sheet = p.locator("#component-studio-canvas")
    sprite = p.locator("#component-studio-layer-stack image[data-component-raster]")
    expect(sprite).to_have_count(1)
    actual_id = sprite.get_attribute("data-component-raster")
    expect(sprite.locator("..")).to_have_attribute("transform","translate(0 0)")
    handle.evaluate("""g=>{
      const svg=g.ownerSVGElement,base=g.getScreenCTM();
      for(const [type,dx,dy] of [['pointerdown',0,0],['pointermove',20,15],['pointerup',20,15]])
          g.dispatchEvent(new PointerEvent(type,{bubbles:true,cancelable:true,pointerType:'pen',pointerId:42,button:0,clientX:base.e+dx,clientY:base.f+dy}));
    }""")
    offset = sprite.locator("..").get_attribute("transform")
    assert offset != "translate(0 0)", offset
    p.locator("#component-studio-new-part summary").click()
    p.locator("#component-studio-part-type").select_option("expression")
    p.locator("#component-studio-add-layer").click()
    sheet.evaluate("""el=>{
        const pt=el.createSVGPoint();pt.x=195;pt.y=170;
        const q=pt.matrixTransform(el.getScreenCTM());
        for(const type of ['pointerdown','pointermove','pointerup']) el.dispatchEvent(new PointerEvent(type,{bubbles:true,button:0,pointerId:92,pointerType:'pen',pressure:.57,clientX:q.x+(type==='pointerdown'?0:12),clientY:q.y}));
    }""")
    expect(p.get_by_role("button",name="Guardar pose",exact=True)).to_be_visible()
    p.locator("#component-studio-save-insert").click()
    expect(p.locator("#component-studio-dialog")).not_to_be_visible()
    project = p.evaluate("""()=>{const k=Object.keys(localStorage).find(k=>k.startsWith('mandarinita-editor-project-v1:'));return JSON.parse(localStorage.getItem(k))}""")
    images = [it for it in project["panels"][0]["items"] if it["type"]=="image"]
    drawing = [it for it in project["panels"][0]["items"] if it["type"]=="drawing"]
    assert len(images)==2 and len(drawing)==1,project["panels"][0]["items"]
    assert images[0]["reviewSource"]=={"status":"review","kind":"ai-proposal","assetId":candidate["id"]}
    assert images[1]["componentPartKey"]=="arm" and images[1]["resourceId"]==actual_id
    assert images[1]["reviewSource"]["panel"].startswith("assets/episodes/")
    assert any(l.get("assetId")==actual_id for l in project["customComponents"][0]["layers"])
    if os.environ.get("REPORT_DIR"):
        out=Path(os.environ["REPORT_DIR"]);out.mkdir(parents=True,exist_ok=True)
        p.screenshot(path=out / f"composicion-{w}.png")
    p.reload()
    p.get_by_role("button",name="Abrir Fixture de composición").click()
    expect(p.locator(f'#stage img[src*="{Path(images[1]["src"]).name}"]')).to_be_visible()
    assert not errors and not writes,(errors,writes)
    print(w,"AI explicitly provisional; cropped arm moved in Studio and inserted with a separate drawing; persistence passed.",flush=True)
    ctx.close()


with sync_playwright() as pw:
    browser=pw.webkit.launch(executable_path=os.environ.get("MAND_WEBKIT") or os.environ.get("WEBKIT_EXECUTABLE"))
    for dims in ((390,844),(820,1100),(1440,900)): exercise(browser,*dims)
    browser.close()
