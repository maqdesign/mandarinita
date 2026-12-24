"""Graphic templates and print export, through the Taller UI with no network writes."""

import mimetypes
import os
import struct
import zlib
from pathlib import Path
from urllib.parse import urlparse
from xml.etree import ElementTree

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
SITE = "https://taller.test"


def exercise(browser, width, height):
    ctx = browser.new_context(
        viewport={"width": width, "height": height}, service_workers="block",
        accept_downloads=True, has_touch=width < 900,
    )
    writes = []

    def serve(route):
        parsed = urlparse(route.request.url)
        if parsed.scheme in ("data", "blob"):
            return route.continue_()
        if route.request.method != "GET":
            writes.append(parsed.path)
            return route.abort()
        if parsed.hostname != "taller.test":
            return route.abort()
        if parsed.path.startswith("/api/"):
            return route.fulfill(status=401, json={"error": "No session in the fixture"})
        path = ROOT / parsed.path.lstrip("/")
        if path.is_file():
            return route.fulfill(path=str(path), content_type=mimetypes.guess_type(path)[0] or "application/octet-stream")
        return route.fulfill(status=404, body="")

    ctx.route("**/*", serve)
    page = ctx.new_page()
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(SITE + "/editor.html", wait_until="domcontentloaded")

    def capture(name):
        directory = os.environ.get("PRINT_SCREENSHOTS")
        if directory:
            Path(directory).mkdir(parents=True, exist_ok=True)
            page.screenshot(path=str(Path(directory) / f"{name}-{width}.png"))

    def create(category, template):
        page.locator("#new-project").click()
        page.locator(f"[data-content-type={category}]").click()
        expect(page.locator("#design-template-dialog")).to_be_visible()
        capture(f"picker-{category}")
        page.locator(f"[data-design-template={template}]").click()
        expect(page.locator("#stage .artboard-canvas")).to_be_visible()

    create("design", "post")
    expect(page.locator("#stage img[src='/assets/mandarinita-logo.svg']")).to_have_count(1)
    expect(page.locator("#stage img[src='/assets/characters/mando-transparent.webp']")).to_be_visible()
    expect(page.locator("#stage textarea[aria-label='Texto: Titular']")).to_have_value("Llegó el\nremate.")
    title = page.locator("#stage textarea[aria-label='Texto: Titular']")
    title.fill("Texto editable")
    expect(title).to_have_value("Texto editable")
    capture("design-editor")
    page.locator("#back-home").click()
    create("mockup", "shirt")
    expect(page.locator("#stage .print-artboard")).to_be_visible()
    expect(page.locator("#stage .mockup-only")).to_have_count(0)
    page.locator("#mockup-preview").click()
    expect(page.locator("#print-product-dialog")).to_be_visible()
    expect(page.locator("#print-product-title")).to_have_text("Camiseta")
    expect(page.locator("#print-scene-art canvas")).to_be_visible()
    expect(page.locator("#print-png")).to_be_disabled()
    page.locator("#print-width").fill("20")
    page.locator("#print-height").fill("25")
    expect(page.locator("#print-resolution")).to_contain_text("2362 × 2953 px")
    capture("print-product")
    if width == 1440:
        with page.expect_download() as started:
            page.locator("#print-png").click()
        out = started.value.path().read_bytes()
        assert out.startswith(b"\x89PNG\r\n\x1a\n")
        assert struct.unpack("!IIBBBBB", out[16:29])[:4] == (2362, 2953, 8, 6)
        width_m, height_m, unit = struct.unpack("!IIB", out[41:50])
        assert (width_m, height_m, unit) == (11811, 11811, 1)
        assert struct.unpack("!I", out[50:54])[0] == zlib.crc32(out[37:50])
        # First filtered scanline of a transparent top margin: all four channels stay zero.
        images = []
        offset = 8
        while offset+12 < len(out):
            length = struct.unpack("!I",out[offset:offset+4])[0]
            if out[offset+4:offset+8] == b"IDAT":
                images.append(out[offset+8:offset+8+length])
            offset += length+12
        assert zlib.decompress(b"".join(images))[1:5] == b"\0\0\0\0"
        with page.expect_download() as started:
            page.locator("#print-svg").click()
        out = started.value.path().read_text()
        dom = ElementTree.fromstring(out)
        assert dom.attrib["width"] == "200mm" and dom.attrib["height"] == "250mm"
        assert "product-fronts" not in out and "background" not in out
        assert out.count("<image") == 2 and "print-artboard-clip" in out
    page.locator("#print-product-close").click()
    page.locator("#change-mockup").click()
    page.locator("[data-design-template=tote]").click()
    page.locator("#mockup-preview").click()
    expect(page.locator("#print-product-title")).to_have_text("Tote bag")
    expect(page.locator("#print-scene-art canvas")).to_be_visible()
    page.locator("#print-product-close").click()
    page.locator("#change-mockup").click()
    page.locator("[data-design-template=mug]").click()
    page.locator("#mockup-preview").click()
    expect(page.locator("#print-product-title")).to_have_text("Taza")
    expect(page.locator("#print-scene-art canvas")).to_be_visible()
    expect(page.locator("#print-width")).to_have_value("")
    expect(page.locator("#print-height")).to_have_value("")
    if width == 1440:
        page.locator("#print-width").fill("120")
        page.locator("#print-height").fill("120")
        expect(page.locator("#print-resolution")).to_contain_text("demasiado grande")
        expect(page.locator("#print-png")).to_be_disabled()
        page.locator("#print-product-close").click()
        page.locator("#change-mockup").click()
        page.locator("[data-design-template=shirt]").click()
        page.locator("#mockup-preview").click()
        expect(page.locator("#print-width")).to_have_value("20")
        expect(page.locator("#print-height")).to_have_value("25")
    assert page.locator("#print-product-dialog").evaluate("(node)=>node.scrollWidth <= node.clientWidth + 1")
    assert not errors, errors
    assert not writes, writes
    ctx.close()
    print(f"{width}px: editable design, three product previews, local print checks passed", flush=True)


with sync_playwright() as pw:
    browser = pw.webkit.launch(executable_path=os.environ.get("WEBKIT_EXECUTABLE"))
    for width, height in [(390, 844), (820, 1100), (1440,900)]:
        exercise(browser, width, height)
    browser.close()
