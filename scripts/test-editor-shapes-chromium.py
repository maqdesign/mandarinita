"""Browser regression for editable vector shapes; all requests intercepted."""
import io
import mimetypes
import os
from pathlib import Path
import xml.etree.ElementTree as ET
from urllib.parse import urlsplit

from PIL import Image
from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
ASSETS = Path(os.environ.get('MAND_ASSET_ROOT', ROOT))
ORIGIN = 'https://mandarinita.test'
errors = []
posts = []

def serve(route):
    request = route.request
    url = urlsplit(request.url)
    if url.netloc != 'mandarinita.test':
        return route.abort()
    if request.method != 'GET':
        posts.append(request.url)
        return route.abort()
    if url.path == '/api/auth/session':
        return route.fulfill(json={'configured':False,'user':None})
    if url.path.startswith('/api/'):
        return route.fulfill(json={})
    relative = 'editor.html' if url.path == '/editor' else url.path.lstrip('/')
    target = ROOT / relative
    if not target.is_file():
        target=ASSETS/relative
    if not target.is_file():
        return route.fulfill(status=404)
    return route.fulfill(path=target,content_type=mimetypes.guess_type(target)[0] or 'application/octet-stream')

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_EXECUTABLE','/tmp/chromium'),args=['--no-sandbox'])
    for width in (390,1280):
        ctx=browser.new_context(viewport={'width':width,'height':910},service_workers='block',accept_downloads=True,has_touch=(width==390))
        ctx.route('**/*',serve)
        page=ctx.new_page()
        page.on('pageerror',lambda error:errors.append(str(error)))
        page.goto(ORIGIN+'/editor')
        page.locator('#new-project').click()
        page.locator('[data-content-type="episode"]').click()
        page.locator('#episode-template-count').fill('1')
        page.locator('#episode-template-format').select_option('web')
        page.locator('#episode-template-form button[type=submit]').click()
        page.locator('#add-shape').click()
        page.locator('#shape-picker [data-shape-kind="rect"][data-shape-radius="20"]').click()
        shape=page.locator('.placed .shape-layer-art rect')
        expect(shape).to_have_attribute('rx','20')
        radius=page.locator('#p-corner-radius')
        radius.fill('27.5'); radius.press('Tab')
        expect(shape).to_have_attribute('rx','27.5')
        fill=page.locator('#p-shape-fill-color')
        fill.fill('#123456')
        expect(shape).to_have_attribute('fill','#123456')
        page.locator('#p-shape-fill').uncheck()
        expect(shape).to_have_attribute('fill','none')
        page.locator('#p-shape-fill').check()
        expect(shape).to_have_attribute('fill','#123456')
        if width==390:
            page.locator('#close-inspector').click()
        page.locator('#add-shape').click()
        page.locator('#shape-picker [data-shape-kind="line"]').click()
        line=page.locator('.placed .shape-layer-art line')
        expect(line).to_have_attribute('stroke-width','5')
        expect(page.locator('#p-corner-radius')).to_have_count(0)
        line_width=page.locator('#p-shape-stroke-width')
        line_width.fill('8.5'); line_width.press('Tab')
        expect(line).to_have_attribute('stroke-width','8.5')
        page.locator('#undo').evaluate('button=>button.click()')
        expect(line).to_have_attribute('stroke-width','5')
        page.locator('#redo').evaluate('button=>button.click()')
        expect(line).to_have_attribute('stroke-width','8.5')
        if width==390:
            page.locator('#close-inspector').click()
        page.locator('#add-shape').click()
        picker=page.locator('#shape-picker')
        assert picker.locator('button[data-shape-kind] svg').count()==6
        if os.environ.get('MAND_SHAPE_SCREENSHOTS'):
            picker.screenshot(path=str(Path(os.environ['MAND_SHAPE_SCREENSHOTS'])/f'formas-{width}.png'))
        assert picker.locator('button[data-shape-kind] svg').first.get_attribute('aria-hidden')=='true'
        expect(picker.get_by_role('button',name='Pentágono',exact=True)).to_be_visible()
        triangle=picker.get_by_role('button',name='Triángulo',exact=True)
        triangle.tap() if width==390 else triangle.click()
        polygon=page.locator('.placed .shape-layer-art polygon')
        expect(polygon).to_be_visible()
        count_points=lambda:len(polygon.get_attribute('points').split())
        assert count_points()==3
        expect(page.locator('#p-corner-radius')).to_have_count(0)
        sides=page.locator('#p-polygon-sides')
        sides.fill('6');sides.press('Tab')
        assert count_points()==6
        before=polygon.get_attribute('points')
        # Use the same resize handler that pointer/touch goes through.
        page.locator('.placed.selected .resize-handle').first.press('Shift+ArrowRight')
        assert polygon.get_attribute('points')!=before
        page.locator('#p-shape-fill-color').fill('#146A1C')
        expect(polygon).to_have_attribute('fill','#146a1c')
        if width==390:
            page.locator('#close-inspector').click()
        page.locator('#preview-export').evaluate('button=>button.click()')
        image=page.locator('#export-preview-pages img').first
        expect(image).to_be_visible(timeout=12000)
        raw=image.evaluate("async img=>Array.from(new Uint8Array(await (await fetch(img.src)).arrayBuffer()))")
        raster=Image.open(io.BytesIO(bytes(raw))).convert('RGB')
        assert raster.size==(1200,800),raster.size
        assert (0x12,0x34,0x56) in raster.getdata(), 'rectangle fill missing from export'
        assert (0x14,0x6A,0x1C) in raster.getdata(), 'polygon fill missing from export'
        assert (0x30,0x2D,0x2A) in raster.getdata(), 'vector outlines missing from export'
        page.locator('#export-preview-close').click()
        page.locator('#back-home').evaluate('button=>button.click()')
        page.reload()
        page.locator('#project-list button').filter(has_text='Episodio nuevo').first.click()
        expect(page.locator('.placed .shape-layer-art rect')).to_have_attribute('rx','27.5')
        expect(page.locator('.placed .shape-layer-art line')).to_have_attribute('stroke-width','8.5')
        assert count_points()==6
        if width==1280:
            page.locator('#back-home').evaluate('button=>button.click()')
            page.locator('#new-project').click()
            page.locator('[data-content-type="design"]').click()
            page.locator('[data-design-template="post"]').click()
            page.locator('#add-shape').click()
            page.locator('#shape-picker [data-shape-kind="rect"][data-shape-radius="20"]').click()
            page.locator('#add-shape').click()
            page.locator('#shape-picker [data-shape-kind="line"]').click()
            page.locator('#add-shape').click()
            picker.get_by_role('button',name='Pentágono',exact=True).click()
            with page.expect_download() as event:
                page.locator('#export-vector').evaluate('button=>button.click()')
            svg=ET.parse(event.value.path())
            ns={'svg':'http://www.w3.org/2000/svg'}
            assert any(r.attrib.get('rx')=='20' for r in svg.findall('.//svg:rect',ns))
            assert any(r.attrib.get('stroke-linecap')=='round' for r in svg.findall('.//svg:line',ns))
            assert any(len(r.attrib['points'].split())==5 and r.attrib.get('stroke-linejoin')=='round' for r in svg.findall('.//svg:polygon',ns))
        ctx.close()
    browser.close()
assert not errors,errors
assert not posts,posts
print('PASS: six icon choices, editable polygons, live resize, rectangle, corners, line, undo/redo, PNG, saved draft, and SVG; desktop and mobile widths.')
