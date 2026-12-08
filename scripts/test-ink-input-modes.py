"""Playwright regression for the two drawing surfaces; requests are intercepted.

Set MAND_WEBKIT and optionally MAND_CHROMIUM to local browser executables.
Run: python scripts/test-ink-input-modes.py
"""
import mimetypes
import os
from pathlib import Path
from urllib.parse import unquote, urlparse

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
ORIGIN = "https://mandarinita.art"
FINGER_PREF = "mandarinita-editor-touch-draw"
EPISODE_FINGER = "#draw-touch-draw"
STUDIO_FINGER = "#component-studio-touch-draw"
DRAWINGS = ".artboard-canvas .placed.drawing"
STUDIO_PATHS = "#component-studio-layer-stack [data-ink-trace]"

STROKE = """([selector, pointerType, pointerId, x, y]) => {
  for (const [type, dx, dy] of [['pointerdown',0,0],['pointermove',18,18],['pointerup',24,23]]) {
    const canvas = document.querySelector(selector);
    const rect = canvas.getBoundingClientRect();
    const event = new PointerEvent(type, {
      bubbles:true, cancelable:true, pointerType, pointerId, isPrimary:true,
      button:type==='pointermove'?-1:0, buttons:type==='pointerup'?0:1,
      pressure:type==='pointerup'?0:.4, clientX:rect.left+x+dx,clientY:rect.top+y+dy
    });
    canvas.dispatchEvent(event);
  }
}"""

def check(browser, options, label):
    context = browser.new_context(**options, service_workers="block")
    writes, errors = [], []

    def route_handler(route):
        request = route.request
        url = urlparse(request.url)
        if url.scheme in ("blob", "data"):
            return route.continue_()
        if request.method != "GET":
            writes.append(request.url)
            return route.abort()
        if url.hostname != "mandarinita.art":
            return route.abort()
        if url.path == "/instagram-qa":
            return route.fulfill(json={"publishEnabled": False})
        if url.path == "/api/auth/session":
            return route.fulfill(json={"configured": False, "user": None})
        if url.path.startswith("/api/"):
            return route.fulfill(status=503, json={"error": "Fixture only"})
        path = ROOT / ("editor.html" if url.path in ("/", "/editor") else unquote(url.path).lstrip("/"))
        if path.is_file():
            return route.fulfill(path=str(path), content_type=mimetypes.guess_type(path)[0] or "application/octet-stream")
        return route.fulfill(status=404)

    def tap(selector):
        page.locator(selector).evaluate("(button) => button.click()")

    def mode(expected):
        for selector in (EPISODE_FINGER, STUDIO_FINGER):
            assert page.locator(selector).get_attribute("aria-pressed") == str(expected).lower()

    def open_studio():
        studio = page.locator("#open-component-studio")
        if not studio.is_visible():
            tap("#mobile-library")
        studio.click()
        page.locator("#component-studio-dialog").wait_for(state="visible")

    context.route("**/*", route_handler)
    page = context.new_page()
    page.set_default_timeout(8000)
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(ORIGIN + "/editor")
    page.locator("#new-project").click()
    if page.locator('[data-content-type="episode"]').is_visible():
        page.locator('[data-content-type="episode"]').click()
    page.locator('[data-template="carousel"]').click()
    page.locator('#episode-template-form button[type="submit"]').click()

    tap("#toggle-draw")
    mode(False)
    assert page.evaluate("(key) => localStorage.getItem(key)", FINGER_PREF) is None
    assert page.locator(EPISODE_FINGER).is_visible()
    tap("#brush-pencil")
    assert page.locator("#brush-pencil").get_attribute("aria-pressed") == "true"
    ep = '.artboard-canvas[data-panel-index="0"]'
    # Explicitly make room to scroll and ensure a finger really pans, not merely abstains from ink.
    page.locator("#stage-wrap").evaluate("""viewport => {
      const spacer = document.createElement('div');
      spacer.style.height = '1800px'; viewport.appendChild(spacer); viewport.scrollTop = 200;
    }""")
    before = page.locator("#stage-wrap").evaluate("(el) => el.scrollTop")
    page.evaluate(STROKE, [ep, "touch", 11, 35, 45])
    assert page.locator("#stage-wrap").evaluate("(el) => el.scrollTop") < before
    assert page.locator(DRAWINGS).count() == 0

    page.evaluate(STROKE, [ep, "pen", 12, 48, 56])
    page.evaluate(STROKE, [ep, "mouse", 13, 100, 86])
    assert page.locator(DRAWINGS).count() == 2
    open_studio()
    assert page.locator("#component-brush-pencil").get_attribute("aria-pressed") == "true"
    assert page.locator(STUDIO_FINGER).is_visible()
    studio = "#component-studio-canvas"
    page.evaluate(STROKE, [studio, "touch", 21, 65, 75])
    assert page.locator(STUDIO_PATHS).count() == 0
    assert page.locator("#component-studio-view").get_attribute("transform") != "translate(0 0) scale(1)"
    tap("#component-studio-zoom-reset")
    page.evaluate(STROKE, [studio, "pen", 22, 74, 85])
    page.evaluate(STROKE, [studio, "mouse", 23, 110, 129])
    assert page.locator(STUDIO_PATHS).count() == 2

    tap(STUDIO_FINGER)
    mode(True)
    assert page.evaluate("(key) => localStorage.getItem(key)", FINGER_PREF) == "1"
    page.evaluate(STROKE, [studio, "touch", 24, 140, 145])
    assert page.locator(STUDIO_PATHS).count() == 3
    tap("#component-brush-marker")
    tap("#component-brush-eraser")
    assert page.locator("#component-brush-eraser").get_attribute("aria-pressed") == "true"
    tap("#component-brush-eraser")
    assert page.locator("#component-brush-marker").get_attribute("aria-pressed") == "true"
    tap("#component-studio-close")
    assert page.locator("#brush-marker").get_attribute("aria-pressed") == "true"
    page.evaluate(STROKE, [ep, "touch", 31, 125, 100])
    assert page.locator(DRAWINGS).count() == 3, page.locator(DRAWINGS).count()
    page.locator("#stage-wrap").focus()
    page.keyboard.press("Control+z")
    assert page.locator(DRAWINGS).count() == 2
    page.keyboard.press("Control+Shift+z")
    assert page.locator(DRAWINGS).count() == 3
    open_studio()
    assert page.locator("#component-studio-undo-stroke").is_disabled()
    page.locator(studio).focus()
    page.keyboard.press("Control+z")
    assert page.locator(DRAWINGS).count() == 3, "Studio keyboard input must never change the episode behind it"
    tap("#component-studio-close")

    # Same named palette, nib widths and eraser mode on both surfaces.
    tap("#brush-felt")
    tap("#draw-toolbar .ink-settings-label")
    tap('#draw-toolbar [data-ink-width="18"]')
    tap("#draw-toolbar .ink-color-trigger")
    tap('#color-palette [data-color="#F87209"]')
    assert page.locator("#brush-size").input_value() == "18"
    assert page.locator("#component-studio-width").input_value() == "18"
    assert page.locator('#component-studio-palette [data-color="#F87209"]').get_attribute("aria-pressed") == "true"
    tap("#brush-pen")
    tap("#brush-felt")
    assert page.locator("#brush-size").input_value() == "18"
    open_studio()
    assert page.locator("#component-brush-felt").get_attribute("aria-pressed") == "true"

    def ink_motion(selector, as_component, coords):
        page.locator(selector).evaluate("""(el,{asComponent,coords}) => {
          const box=el.getBoundingClientRect(), map=el.getScreenCTM?.();
          const transform=(x,y)=>asComponent ? new DOMPoint(x,y).matrixTransform(map) :
            {x:box.left+x*box.width/600,y:box.top+y*box.width/600};
          coords.forEach(([x,y,p],i)=>{
            const pt=transform(x,y),kind=i===0?'pointerdown':i===coords.length-1?'pointerup':'pointermove';
            el.dispatchEvent(new PointerEvent(kind,{bubbles:true,cancelable:true,pointerType:'pen',pointerId:79,isPrimary:true,
              button:kind==='pointermove'?-1:0,buttons:kind==='pointerup'?0:1,pressure:p,clientX:pt.x,clientY:pt.y}));
          });
        }""", {"asComponent":as_component,"coords":coords})

    # Cut across a sparse, single line: no sampled point at the crossing.
    ink_motion(studio,True,[(38,150,.25),(290,150,.9)])
    assert page.locator(STUDIO_PATHS).count() == 1
    assert page.locator(STUDIO_PATHS).get_attribute("fill") == "#F87209"
    tap("#component-brush-eraser")
    assert page.locator('#draw-toolbar [data-erase-as="segment"]').get_attribute("aria-pressed") == "true"
    ink_motion(studio,True,[(160,100,.5),(160,190,.5)])
    assert page.locator(STUDIO_PATHS).count() == 2
    tap("#component-studio-undo-stroke")
    assert page.locator(STUDIO_PATHS).count() == 1
    tap("#studio-ink-toolbar .ink-settings-label")
    tap('#component-studio-dialog [data-erase-as="stroke"]')
    assert page.locator('#draw-toolbar [data-erase-as="stroke"]').get_attribute("aria-pressed") == "true"
    ink_motion(studio,True,[(160,100,.5),(160,190,.5)])
    assert page.locator(STUDIO_PATHS).count() == 0
    tap("#component-studio-close")

    tap("#brush-calligraphy")
    ink_motion(ep,False,[(73,220,.2),(219,220,.95),(420,220,.7)])
    assert page.locator(DRAWINGS).count() == 4
    trace=page.locator(DRAWINGS).last.locator('[data-ink-trace]')
    assert trace.get_attribute("stroke") == "none"
    assert trace.get_attribute("opacity") == "0.94"
    tap("#eraser-tool")
    tap('#draw-toolbar [data-erase-as="segment"]')
    ink_motion(ep,False,[(140,198,.5),(140,242,.5)])
    assert page.locator(DRAWINGS).last.locator('[data-ink-trace]').count() == 2
    tap("#undo")
    assert page.locator(DRAWINGS).last.locator('[data-ink-trace]').count() == 1
    tap("#undo")

    page.reload()
    page.get_by_role("button", name="Abrir Episodio nuevo").click()
    tap("#toggle-draw")
    mode(True)
    tap(EPISODE_FINGER)
    mode(False)
    assert page.evaluate("(key) => localStorage.getItem(key)", FINGER_PREF) == "0"
    assert page.locator(DRAWINGS).count() == 3
    page.evaluate(STROKE, [ep, "touch", 32, 150, 140])
    assert page.locator(DRAWINGS).count() == 3
    assert not writes, writes
    assert not errors, errors
    context.close()
    print(f"{label}: Pencil, finger pan/ink, mouse, shared tips/width/color, both eraser modes, geometry and reload passed. No network writes.", flush=True)

with sync_playwright() as pw:
    browser = pw.webkit.launch(executable_path=os.environ.get("MAND_WEBKIT"))
    check(browser, dict(pw.devices["iPad Pro 11"]), "WebKit iPad")
    check(browser, {"viewport": {"width": 1440, "height": 900}}, "WebKit desktop")
    browser.close()
    if executable := os.environ.get("MAND_CHROMIUM"):
        browser = pw.chromium.launch(executable_path=executable)
        check(browser, {"viewport": {"width": 1440, "height": 900}}, "Chromium desktop")
        browser.close()
