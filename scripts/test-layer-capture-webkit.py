"""Real Taller layer commands in WebKit, using local projects only."""
import mimetypes
import os
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
SITE = "https://mandarinita.art"
LAYER = "#layer-list .layer-row"


def check(browser, width, height, dark):
    ctx = browser.new_context(viewport={"width": width, "height": height},
                              has_touch=width < 800,
                              color_scheme="dark" if dark else "light",
                              service_workers="block", reduced_motion="reduce")
    writes, errors = [], []

    def route_request(route):
        url = urlsplit(route.request.url)
        if url.scheme in ("data", "blob"):
            return route.continue_()
        if route.request.method != "GET":
            writes.append(route.request.url)
            return route.abort()
        if url.netloc != "mandarinita.art":
            return route.abort()
        if url.path == "/api/auth/session":
            return route.fulfill(json={"configured": False, "user": None})
        if url.path.startswith("/api/"):
            return route.fulfill(status=503, json={"error": "Isolated test"})
        file = ROOT / ("editor.html" if url.path == "/editor" else url.path.lstrip("/"))
        if os.getenv("LAYER_BASELINE") and file.name == "editor.js":
            file = ROOT / "editor.baseline.js"
        if file.is_file():
            return route.fulfill(path=file,content_type=mimetypes.guess_type(file)[0] or "application/octet-stream")
        return route.fulfill(status=404)

    ctx.route("**/*", route_request)
    page = ctx.new_page()
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(SITE+"/editor")
    tap=lambda s:page.locator(s).evaluate("el=>el.click()")
    tap("#new-project")
    tap('[data-content-type="episode"]')
    page.locator("#episode-template-count").fill("1")
    page.locator("#episode-template-form button[type=submit]").click()
    page.locator(".artboard-canvas").wait_for()
    if not page.locator("#tab-layers").is_visible():
        tap("#mobile-library")
    tap("#tab-layers")
    assert page.locator("#layer-empty").is_visible()
    assert not page.locator("#layer-commands").is_visible()
    for _ in range(4):
        tap("#add-text")
    if not page.locator("#tab-layers").is_visible():
        tap("#mobile-library")
    tap("#tab-layers")
    page.locator(LAYER).first.wait_for()
    order=lambda: page.locator(LAYER).evaluate_all("els=>els.map(el=>el.dataset.layerId)")
    start_order=order()
    assert len(start_order)==4
    assert not page.locator("#layer-empty").is_visible()
    assert page.locator("#layer-position").inner_text()=="Al frente"
    assert page.locator("#layer-command-up").is_disabled()

    # A regression on iPad Safari: capture can fail, or movement can leave the
    # grip. The same drag must continue outside the element and commit once.
    page.locator("#layer-list").evaluate("el=>{el.setPointerCapture=()=>{throw new DOMException('fixture','NotFoundError')}}")
    first=page.locator(LAYER).first.locator(".layer-grip").bounding_box()
    last=page.locator(LAYER).last.bounding_box()
    x=first["x"]+first["width"]/2
    y=first["y"]+first["height"]/2
    page.mouse.move(x,y)
    page.mouse.down()
    page.mouse.move(x+4,last["y"]+last["height"]-5,steps=9)
    assert page.locator(".layer-drag-ghost").is_visible(), "Move even without pointer capture"
    assert order()[-1]==start_order[0], "Show the landing position before release"
    page.mouse.up()
    assert order()==start_order[1:]+start_order[:1]
    assert page.locator("#layer-position").inner_text()=="Al fondo"
    assert page.locator("#layer-command-down").is_disabled()
    assert not page.locator(".layer-drag-ghost").count()
    assert page.locator(LAYER).last.locator(".layer-grip").evaluate("el=>document.activeElement===el")

    # Keyboard path retains focus and reuses the same undoable ordering.
    page.keyboard.press("Alt+ArrowUp")
    assert order()[2]==start_order[0]
    assert page.locator("#layer-position").inner_text()=="Capa 3 de 4"
    assert page.locator(LAYER).nth(2).locator(".layer-grip").evaluate("el=>document.activeElement===el")
    assert page.locator("#layer-order-message").inner_text().endswith("posición 3 de 4.")
    tap("#undo")
    assert order()[-1]==start_order[0]
    # The position text and the existing action hitboxes all fit the toolbar.
    toolbar=page.locator("#layer-commands").bounding_box()
    last_button=page.locator("#layer-command-rename").bounding_box()
    assert last_button["x"]+last_button["width"] <= toolbar["x"]+toolbar["width"]+.5
    if width < 800:
        assert last_button["width"]>=44 and last_button["height"]>=44
    if os.getenv("LAYER_SCREENSHOTS"):
        path=Path(os.environ["LAYER_SCREENSHOTS"])
        path.mkdir(parents=True,exist_ok=True)
        page.locator("#layers-panel").screenshot(path=path/f"capas-{width}.png")
    assert not writes and not errors,(writes,errors)
    print(f"{width}×{height}: posición, orden con ratón y teclado, deshacer y foco PASS",flush=True)
    ctx.close()


with sync_playwright() as pw:
    b = pw.webkit.launch(executable_path=os.getenv("WEBKIT_EXECUTABLE"))
    for dims in [(1440,900,False),(1180,820,True),(390,844,False)]:
        check(b,*dims)
