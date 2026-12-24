"""Exercise update discovery, explicit reload, editor draft restore and guard."""
import mimetypes
import os
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import expect, sync_playwright

ROOT=Path(__file__).resolve().parents[1]
OLD,NEW='a'*40,'b'*40

def exercise(browser, width, height, editor):
    context=browser.new_context(viewport={"width":width,"height":height},
                                has_touch=width<1000,is_mobile=width<600,
                                color_scheme="dark" if width<600 else "light",service_workers="block")
    page=context.new_page()
    active=OLD
    reads=[]
    latest=OLD
    def route(handler):
        request=handler.request
        path=urlparse(request.url).path
        if request.method!="GET" or urlparse(request.url).hostname!="mandarinita.test":
            return handler.abort()
        if path=="/workspace-release.json":
            reads.append(path)
            return handler.fulfill(json={"version":latest})
        if path=="/api/auth/session":
            return handler.fulfill(json={"configured":not editor,"user":None if editor else {"login":"fixture","email":"fixture@example.test"}})
        if path.startswith("/api/"):
            return handler.fulfill(status=503,json={"error":"Local fixture"})
        file=ROOT/({"editor":"editor.html","admin-buzon":"admin-buzon.html"}.get(path.lstrip('/'),path.lstrip('/')))
        if file.suffix==".html" and file.is_file():
            return handler.fulfill(body=file.read_text().replace('content="development"',f'content="{active}"'),
                                   content_type="text/html")
        if file.is_file():
            return handler.fulfill(path=file,content_type=mimetypes.guess_type(file)[0] or "application/octet-stream")
        return handler.fulfill(status=404)
    context.route("**/*",route)
    page.clock.install()
    page.goto("https://mandarinita.test/"+("editor" if editor else "admin-buzon"))
    banner=page.get_by_role("complementary",name="Actualización de Mandarinita")
    expect(banner).to_be_hidden()
    if editor:
        page.locator("#new-project").click()
        page.locator('[data-content-type="episode"]').click()
        page.locator('[data-template="carousel"]').click()
        page.locator('#episode-template-form button[type="submit"]').click()
        page.locator("#project-title").fill("Borrador que debe seguir abierto")
    assert reads,"initial probe required"
    latest=NEW
    page.clock.fast_forward(46000)
    expect(banner).to_be_visible(timeout=8000)
    box=banner.bounding_box()
    assert box["x"]>=0 and box["x"]+box["width"]<=width and box["y"]+box["height"]<=height
    assert page.evaluate("document.querySelector('meta[name=mandarinita-release]').content")==OLD,"must not reload automatically"
    refresh=banner.get_by_role("button",name="Recargar")
    if editor:
        page.locator("#component-studio-dialog").evaluate("el=>el.showModal()")
        refresh.evaluate("el=>el.click()")
        expect(banner).to_contain_text("Termina o cierra la ventana actual")
        page.locator("#component-studio-dialog").evaluate("el=>el.close()")
    active=NEW
    with page.expect_navigation():
        refresh.click()
    assert page.evaluate("document.querySelector('meta[name=mandarinita-release]').content")==NEW
    expect(banner).to_be_hidden()
    if editor:
        expect(page.locator("#project-title")).to_have_text("Borrador que debe seguir abierto")
    context.close()
    print(width,height,"Taller" if editor else "Administrador","versión detectada, recarga explícita y guardado: OK",flush=True)

if __name__=="__main__":
    with sync_playwright() as pw:
        browser=pw.webkit.launch(executable_path=os.environ.get("MAND_WEBKIT"))
        for width,height in [(390,844),(820,1180),(1440,900)]:
            for editor in (True,False): exercise(browser,width,height,editor)
