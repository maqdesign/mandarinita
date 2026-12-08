"""Bilingual public navigation + coloring downloads; never connects to production."""
import mimetypes, os
from pathlib import Path
from urllib.parse import unquote, urlparse
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
SITE = "https://mandarinita.art"
OUT = os.environ.get("EXPLORE_SHOTS")
with sync_playwright() as p:
    browser = p.webkit.launch(executable_path=os.environ.get("WEBKIT_EXECUTABLE"))
    for width, height, dark, mobile in [(390,844,True,True),(820,1180,False,True),(1440,920,False,False)]:
        ctx=browser.new_context(viewport={"width":width,"height":height},color_scheme="dark" if dark else "light",service_workers="block",has_touch=mobile)
        errors=[]
        requested=[]
        def route(r):
            u=urlparse(r.request.url)
            if u.scheme in ("data","blob"): return r.continue_()
            assert r.request.method=="GET",r.request.method
            if u.hostname!="mandarinita.art": return r.abort()
            requested.append(u.path)
            if u.path.startswith("/api/"): return r.fulfill(json={})
            key=unquote(u.path).strip("/") or "index.html"
            f=ROOT/key
            if not f.is_file() and "." not in key: f=ROOT/(key+".html")
            if f.is_file(): return r.fulfill(path=str(f),content_type=mimetypes.guess_type(f.name)[0] or "application/octet-stream")
            return r.fulfill(status=404,body="Fixture missing")
        ctx.route("**/*",route)
        page=ctx.new_page()
        page.on("pageerror",lambda error:errors.append(str(error)))
        page.goto(SITE+"/",wait_until="domcontentloaded")
        nav=page.locator("#main-nav")
        menu=page.locator(".menu-button")
        if mobile: menu.click()
        expect(nav.get_by_role("link",name="Episodios",exact=True)).to_be_visible()
        expect(nav.get_by_role("link",name="Personajes",exact=True)).to_be_visible()
        explore=nav.locator("details.public-explore")
        summary=explore.locator("summary")
        summary.click()
        expect(explore.get_by_role("link",name="Colorea con Mando")).to_be_visible()
        expect(explore.get_by_role("link",name="Stickers")).to_be_visible()
        box=explore.locator(".public-explore-links").bounding_box()
        assert box and box["x"]>=0 and box["y"]>=0 and box["x"]+box["width"]<=width+1 and box["y"]+box["height"]<=height+1,box
        page.keyboard.press("Escape")
        assert explore.get_attribute("open") is None
        if mobile: assert menu.get_attribute("aria-expanded")=="true"
        if OUT and width==1440:
            summary.click();page.screenshot(path=str(Path(OUT)/"explora-mandarinita.png"),animations="disabled");summary.click()
        nav.get_by_role("button",name="Switch language to English").click()
        summary.click()
        expect(explore.get_by_role("link",name="Color with Mando")).to_have_attribute("href","/colorea.html?lang=en")
        explore.get_by_role("link",name="Color with Mando").click()
        expect(page.get_by_role("heading",name="Color with Mando",level=1)).to_be_visible()
        expect(page).to_have_title("Color with Mando — Mandarinita®")
        assert page.locator('link[rel="canonical"]').get_attribute("href")==SITE+"/colorea"
        assert page.locator("html").get_attribute("lang")=="en"
        sheets=page.locator(".coloring-sheet")
        assert sheets.count()==2
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth+1")
        for heading,stem in [("Our mandarin mascot","mandarina"),("Give the mandarin a face","carita")]:
            sheet=sheets.filter(has=page.get_by_role("heading",name=heading))
            expect(sheet).to_have_count(1)
            cover=sheet.locator(".coloring-sheet-preview img")
            cover.scroll_into_view_if_needed()
            expect(cover).to_be_visible()
            assert cover.evaluate("img => img.complete && img.naturalWidth>0")
            for label,size in [("Download Letter","carta"),("Download A4","a4")]:
                link=sheet.get_by_role("link",name=label)
                url=link.get_attribute("href")
                assert "lang=" not in url and (ROOT/url).read_bytes().startswith(b"%PDF-"),url
                with page.expect_download() as acquired: link.click()
                assert acquired.value.suggested_filename==f"{stem}-{size}.pdf",(acquired.value.suggested_filename,url)
        if width==1440:
            for selector in ['.coloring-intro h1 span','.coloring-intro p:last-child span','.coloring-sheet-copy h2 span','.coloring-sheet-copy > p:not(.eyebrow) span','.coloring-note p span']:
                for element in page.locator(selector).all():
                    assert element.evaluate("""el => {const range=document.createRange();range.selectNodeContents(el);return range.getClientRects().length===1}"""),(selector,element.inner_text())
        assert not errors,errors
        if OUT:
            page.evaluate("() => { document.activeElement.blur(); window.scrollTo({top:0,behavior:'instant'}); }")
            page.wait_for_function("window.scrollY===0")
            page.screenshot(path=str(Path(OUT)/f"colorea-{width}.png"),animations="disabled",full_page=True)
        ctx.close()
        print(width, height, "navigation, keyboard, link, English, PDF downloads: OK",flush=True)
    ctx=browser.new_context(java_script_enabled=False)
    page=ctx.new_page()
    ctx.route("**/*",route)
    page.goto(SITE+"/colorea",wait_until="domcontentloaded")
    expect(page.get_by_role("heading",name="Colorea con Mando",level=1)).to_be_visible()
    expect(page.get_by_role("link",name="Descargar Carta").first).to_be_visible()
    print("No JavaScript: public coloring and PDF links available",flush=True)
    browser.close()
