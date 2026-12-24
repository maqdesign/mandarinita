"""Exercise real canvas controls with isolated requests and a disposable draft."""
import mimetypes
import os
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
SITE = "https://mandarinita.art"
ENGINE = os.getenv("TALLER_ENGINE", "chromium")
BROWSER = os.getenv("TALLER_BROWSER")

def run(browser, command):
    c = browser.new_context(viewport={"width":1440,"height":900},service_workers="block")
    errors, writes = [], []
    def serve(route):
        req = route.request
        u = urlparse(req.url)
        if u.scheme in ("blob","data"): return route.continue_()
        if u.netloc != "mandarinita.art": return route.abort()
        if req.method != "GET":
            writes.append((req.method,u.path))
            return route.fulfill(status=405)
        if u.path == "/api/auth/session":
            return route.fulfill(json={"configured":False,"user":None})
        if u.path.startswith("/api/"): return route.fulfill(status=403)
        f = (ROOT / ("editor.html" if u.path == "/editor" else u.path.lstrip("/"))).resolve()
        assert f.is_relative_to(ROOT)
        if f.is_file(): return route.fulfill(path=f,content_type=mimetypes.guess_type(f)[0] or 'application/octet-stream')
        return route.fulfill(status=404)
    c.route("**/*",serve)
    p = c.new_page()
    p.on("pageerror",lambda err:errors.append(str(err)))
    p.set_default_timeout(6500)
    p.goto(SITE+"/editor",wait_until="domcontentloaded")
    use = lambda selector: p.locator(selector).evaluate("el=>el.click()")
    use("#new-project")
    use('[data-content-type="episode"]')
    p.locator("#episode-template-count").fill("2")
    use("#episode-template-form button[type=submit]")
    stage = p.locator("#stage")
    panel = lambda i: stage.locator(f'.artboard-canvas[data-panel-index="{i}"]')
    latest = lambda: p.evaluate("""()=>{const row=JSON.parse(localStorage.getItem('mandarinita-editor-projects-v1'))[0];return JSON.parse(localStorage.getItem('mandarinita-editor-project-v1:'+row.id));}""")
    p.locator("#asset-file").set_input_files({"name":"prueba.svg","mimeType":"image/svg+xml",
        "buffer":b'<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><rect width="80" height="80" fill="#bb4477"/></svg>'})
    image = panel(0).locator(".placed").first
    expect(image).to_be_visible()
    image.click()
    image_id=latest()["panels"][0]["items"][0]["id"]
    p.keyboard.press(f"{command}+c")
    expect(p.locator("#toast")).to_contain_text("copiado")
    panel(1).click(position={"x":24,"y":28})
    p.keyboard.press(f"{command}+v")
    expect(panel(1).locator(".placed")).to_have_count(1)
    image_copy=latest()["panels"][1]["items"][0]
    assert image_copy["id"] != image_id
    assert image_copy["src"] == latest()["panels"][0]["items"][0]["src"]
    p.keyboard.press(f"{command}+z")
    expect(panel(1).locator(".placed")).to_have_count(0)
    p.keyboard.press(f"{command}+Shift+z")
    expect(panel(1).locator(".placed")).to_have_count(1)
    panel(1).locator(".placed").first.click(button="right")
    menu=p.locator("#canvas-context-menu")
    expect(menu.get_by_role("menuitem",name="Copiar elemento")).to_be_visible()
    menu.get_by_role("menuitem",name="Copiar elemento").click()
    panel(1).click(position={"x":45,"y":50},button="right")
    paste_icon=menu.get_by_role("menuitem",name="Pegar elemento").locator("svg").inner_html()
    assert '<rect x="9" y="3"' in paste_icon
    menu.get_by_role("menuitem",name="Pegar elemento").click()
    expect(panel(1).locator(".placed")).to_have_count(2)
    p.keyboard.press(f"{command}+x")
    expect(panel(1).locator(".placed")).to_have_count(1)
    p.keyboard.press(f"{command}+v")
    expect(panel(1).locator(".placed")).to_have_count(2)
    p.keyboard.press(f"{command}+s")
    expect(p.locator("#toast")).to_contain_text("Borrador guardado")
    use("#add-text")
    text=panel(1).locator(".text-layer textarea")
    text.fill("Texto editable")
    text.press("Control+a")
    assert text.evaluate("e=>e.selectionStart===0&&e.selectionEnd===e.value.length")
    text.press(f"{command}+v")
    expect(panel(1).locator(".placed")).to_have_count(3)
    text.blur()
    def size(selector,value):
        p.locator(selector).evaluate("(el,v)=>{el.value=v;el.dispatchEvent(new Event('change'));}",str(value))
    size("#p-w",9899.125)
    size("#p-h",.375)
    state=latest()["panels"][1]["items"][-1]
    assert state["w"]==9899.125 and state["h"]==.375
    assert panel(1).locator(".text-layer").evaluate("e=>Math.abs(e.getBoundingClientRect().height / e.closest('.artboard-canvas').getBoundingClientRect().width * 600 - .375)<.1")
    use("#show-speech-library")
    use('#speech-library [data-speech-kind="dialogue"]')
    size("#p-w",.375)
    size("#p-h",.75)
    balloon=panel(1).locator(".placed.bubble")
    expect(balloon).to_have_css("min-width","0px")
    assert latest()["panels"][1]["items"][-1]["h"]==.75
    assert balloon.evaluate("e=>parseFloat(e.style.width)===.375&&parseFloat(e.style.height)===.75")
    p.reload(wait_until="domcontentloaded")
    p.locator(".project-card-main").first.click()
    rest=latest()["panels"][1]["items"]
    assert len(rest)==4 and rest[-1]["h"]==.75 and rest[-2]["w"]==9899.125
    assert not errors and not writes,(errors,writes)
    print(f"PASS {command}: clipboard actions, text remains native, tiny and huge sizes persist",flush=True)
    c.close()

with sync_playwright() as pw:
    launch=getattr(pw,ENGINE).launch
    browser=launch(executable_path=BROWSER) if BROWSER else launch()
    for command in ("Control","Meta"):
        run(browser,command)
    browser.close()
