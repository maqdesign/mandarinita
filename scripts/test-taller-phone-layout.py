"""Exercise the real Editor and Papel cebolla UI with a local-only draft."""
import mimetypes
import os
from pathlib import Path
from urllib.parse import unquote, urlparse
from playwright.sync_api import expect, sync_playwright

root = Path(__file__).resolve().parents[1]
shots = Path(os.environ["TALLER_SCREENSHOTS"]) if os.getenv("TALLER_SCREENSHOTS") else None
if shots:
    shots.mkdir(parents=True, exist_ok=True)
origin = "https://mandarinita.art"

def exercise(browser, width, height, theme):
    ctx = browser.new_context(viewport={"width":width,"height":height},
        has_touch=width < 900, is_mobile=width < 550, color_scheme=theme, service_workers="block")
    faults, writes = [], []
    def serve(route):
        url = urlparse(route.request.url)
        if url.scheme in ("blob", "data"):
            return route.continue_()
        if url.netloc != "mandarinita.art":
            return route.abort()
        if route.request.method != "GET":
            writes.append(url.path)
            return route.fulfill(status=405)
        if url.path == "/api/auth/session":
            return route.fulfill(json={"configured":False,"user":None})
        if url.path.startswith("/api/"):
            return route.fulfill(status=401, json={})
        path = (root / ("editor.html" if url.path == "/editor" else unquote(url.path).lstrip("/"))).resolve()
        assert path.is_relative_to(root)
        return route.fulfill(path=path, content_type=mimetypes.guess_type(path)[0] or "application/octet-stream") if path.is_file() else route.fulfill(status=404)
    ctx.route("**/*", serve)
    p = ctx.new_page()
    p.set_default_timeout(5500)
    p.on("pageerror", lambda e:faults.append(str(e)))
    p.goto(origin + "/editor", wait_until="domcontentloaded")
    p.locator("#new-project").click()
    p.locator("#new-content-dialog [data-content-type=episode]").click()
    p.locator("#episode-template-count").fill("1")
    p.get_by_role("button", name="Crear borrador", exact=True).click()
    p.locator("#project-title").fill("Muestra de diseño")
    p.locator("#project-title").press("Tab")
    p.locator("#view-settings summary").click()
    p.locator("#export-preset").select_option("web")
    p.locator("#view-settings summary").click()
    p.locator("#show-speech-library").click()
    p.locator('#speech-library [data-speech-kind=dialogue]').click()
    bubble = p.locator("#stage .bubble-dialogue textarea")
    bubble.fill("¿Y si dejamos más espacio para dibujar?")
    bubble.press("Tab")
    if width > 720 and p.locator("#close-library").is_visible():
        p.locator("#close-library").click()
    def visible_controls(container):
        return p.locator(container).evaluate("""el => {
          const w = document.documentElement.clientWidth, h = window.innerHeight;
          const items = [...el.querySelectorAll('button,summary,select')].filter(b=>b.getClientRects().length && getComputedStyle(b).visibility==='visible'
            && (!b.closest('details:not([open])') || b.tagName==='SUMMARY'));
          const rects=items.map(e=>({e,r:e.getBoundingClientRect()}));
          const name=e=>e.id||e.dataset.frame||e.getAttribute('aria-label')||e.textContent.trim();
          return rects.flatMap(({e,r},i)=>[
            ...(r.left < -1 || r.right > w+1 || r.top < -1 || r.bottom > h+1 ? [name(e)+' outside '+JSON.stringify(r)]:[]),
            ...rects.slice(i+1).filter(({r:s})=>Math.min(r.right,s.right)-Math.max(r.left,s.left)>1 && Math.min(r.bottom,s.bottom)-Math.max(r.top,s.top)>1).map(({e:f})=>name(e)+' overlaps '+name(f))
          ]);
        }""")
    expect(p.locator("#open-animation")).to_be_visible()
    if width <= 720:
        boxes = [p.locator(s).bounding_box() for s in ["#undo", "#redo", "#open-animation", "#preview-export", "#taller-downloads-trigger"]]
        assert {round(b["height"]) for b in boxes} == {44}, boxes
        assert not visible_controls(".top-actions"), visible_controls(".top-actions")
    assert not visible_controls(".workspace-actions"), visible_controls(".workspace-actions")
    expect(p.locator(".top-actions #preview-export")).to_have_class("primary has-icon")
    expect(p.locator("#export-project")).to_be_hidden()
    expect(p.locator("#theme-toggle")).to_be_hidden()
    p.locator("#taller-downloads-trigger").click()
    expect(p.locator("#taller-downloads:popover-open")).to_be_visible()
    expect(p.locator("#download-source")).to_be_visible()
    expect(p.locator("#export-project")).to_be_visible()
    p.keyboard.press("Escape")
    expect(p.locator("#export-project")).to_be_hidden()
    p.locator(".taller-shell-trigger").click()
    expect(p.locator("#theme-toggle")).to_be_visible()
    p.keyboard.press("Escape")
    if width <= 520:
        canvas_rect = p.locator("#stage .artboard-canvas").first.bounding_box()
        assert canvas_rect["x"] >= 23 and canvas_rect["x"] + canvas_rect["width"] <= width-22, canvas_rect
    if shots:
        p.screenshot(path=shots/f"{width}x{height}-{theme}-taller.png")
    p.locator("#view-settings summary").click()
    p.locator("#episode-view-left").click()
    reset = p.locator("#episode-reset-rotation-phone" if width <= 720 else "#episode-reset-rotation")
    expect(reset).to_be_enabled()
    reset.click()
    expect(p.locator("#episode-view-angle")).to_have_text("0°")
    p.locator("#view-settings summary").click()
    p.locator("#preview-export").click()
    expect(p.locator("#export-preview-dialog")).to_be_visible()
    p.locator("#export-preview-close").click()
    p.locator("#open-animation").click()
    # Some Linux WebKit builds lack the audio backend for the silent WAV.
    # The layout test needs the clock to expose the frame editor, not playback.
    if os.getenv("TALLER_LAYOUT_MOCK_AUDIO"):
        p.locator('audio[data-a="audio"]').evaluate("""audio=>{
          if(audio.readyState>=1)return;
          Object.defineProperty(audio,'readyState',{get:()=>1});
          audio.dispatchEvent(new Event('loadedmetadata'));
        }""")
    p.locator('[data-a="board-cels"]').click()
    expect(p.locator(".cel-studio-mode[open]")).to_be_visible()
    paper = p.locator(".cel-studio-mode #component-studio-canvas")
    expect(paper).to_be_visible()
    assert not visible_controls(".cel-studio-framebar"), visible_controls(".cel-studio-framebar")
    if width <= 550:
        assert not visible_controls(".cel-studio-mode .component-studio-header"), visible_controls(".cel-studio-mode .component-studio-header")
        assert not visible_controls(".cel-studio-mode #studio-ink-toolbar"), visible_controls(".cel-studio-mode #studio-ink-toolbar")
        assert paper.bounding_box()["height"] > height * .40, paper.bounding_box()
    if shots:
        p.screenshot(path=shots/f"{width}x{height}-{theme}-papel.png")
    frame = lambda action:p.locator(f'[data-frame="{action}"]')
    frame("add").click()
    expect(frame("count")).to_have_text("2 / 2")
    frame("previous").click()
    expect(frame("count")).to_have_text("1 / 2")
    frame("duplicate").click()
    expect(frame("count")).to_have_text("2 / 3")
    frame("guides").uncheck()
    assert not frame("guides").is_checked()
    p.locator("#component-studio-close").click()
    expect(p.locator(".anim-dialog")).to_be_visible()
    assert not faults, faults
    assert not writes, writes
    print(f"PASS {width}x{height} {theme}")
    ctx.close()

with sync_playwright() as pw:
    engine = os.getenv("TALLER_ENGINE", "chromium")
    executable = os.getenv("TALLER_BROWSER")
    browser = getattr(pw,engine).launch(executable_path=executable) if executable else getattr(pw,engine).launch()
    cases = [(320,650,"light"),(375,760,"dark"),(393,790,"light"),(430,860,"light"),(768,1024,"light"),(1440,900,"light")]
    for case in cases:
        exercise(browser, *case)
    browser.close()
