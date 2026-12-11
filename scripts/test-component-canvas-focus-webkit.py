"""Exercise on-canvas character and scene gyros in routed fixture projects."""
import mimetypes
import os
import sys
from pathlib import Path
from urllib.parse import unquote, urlparse
from playwright.sync_api import sync_playwright

ROOT = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else Path(__file__).resolve().parents[1]
RESOLUTIONS = [(390, 844), (1180, 820), (1024, 768), (1440, 900), (844, 390)]
with sync_playwright() as playwright:
    browser = playwright.webkit.launch(executable_path=os.environ.get('MAND_WEBKIT'))
    for width, height in RESOLUTIONS:
        context = browser.new_context(viewport={'width':width, 'height':height}, is_mobile=width<1000, has_touch=width<1300, color_scheme='dark' if width==390 else 'light', service_workers='block')
        errors, writes = [], []
        page = context.new_page()
        page.set_default_timeout(9000)
        page.on('pageerror', lambda error: errors.append(str(error)))
        def router(route):
            url = urlparse(route.request.url)
            if url.scheme in ('blob', 'data'):
                return route.continue_()
            if route.request.method != 'GET' or url.hostname != 'mandarinita.art':
                if route.request.method != 'GET':
                    writes.append(url.path)
                return route.abort()
            if url.path == '/api/auth/session':
                return route.fulfill(json={'configured':False,'user':None})
            if url.path.startswith('/api/'):
                return route.fulfill(status=503,json={'error':'Fixture'})
            asset = ROOT / ('editor.html' if url.path == '/editor' else unquote(url.path).strip('/'))
            if asset.is_file():
                return route.fulfill(path=str(asset), content_type=mimetypes.guess_type(asset)[0] or 'application/octet-stream')
            return route.fulfill(status=404)
        context.route('**/*', router)
        page.goto('https://mandarinita.art/editor')
        page.locator('#new-project').click()
        if page.locator('[data-content-type=episode]').is_visible():
            page.locator('[data-content-type=episode]').click()
        page.locator('[data-template=carousel]').click()
        page.locator('#episode-template-form button[type=submit]').click()
        if not page.locator('#open-component-studio').is_visible():
            page.locator('#mobile-library').click()
        page.locator('#open-component-studio').click()
        page.locator('#component-studio-name').fill('Personaje QA')
        page.locator('#component-drawing-guide summary').click()
        page.locator('#component-sheet-open').click()
        canvas=page.locator('#component-studio-canvas')
        assert canvas.get_attribute('aria-label')=='Hoja de giros del personaje'
        angles=page.locator('#component-draw-sheet [data-sheet-angle]')
        assert angles.count()==10
        assert page.locator('#component-sheet-status').inner_text()=='0 de 10 vistas dibujadas'
        studio=page.locator('#component-studio-dialog')
        toggle=page.locator('#component-studio-focus')
        guide=page.locator('#component-sheet-instruction')
        front=page.locator('[data-sheet-angle="front"]')
        assert 'solo la silueta' in guide.inner_text()
        normal=canvas.bounding_box()
        toggle.click()
        assert studio.evaluate("(el)=>el.classList.contains('focus-drawing')")
        assert page.locator('.component-studio-header #component-sheet-tools').is_visible()
        assert guide.is_visible()
        assert page.locator('#component-studio-title').bounding_box()['width'] == 1
        focus=canvas.bounding_box()
        assert focus['width']*focus['height'] > normal['width']*normal['height'], (width,normal,focus)
        assert focus["height"]>=150,(width,height,focus)
        if width>=700 and height>=350:
            left=page.locator('#studio-ink-toolbar').bounding_box()
            right=page.locator('.component-studio-tools').bounding_box()
            assert left['x']+left['width']<=focus['x'] and right['x']>=focus['x']+focus['width']-1,(left,focus,right)
            assert page.locator('#component-brush-pen').bounding_box()['height']>=43
            assert page.locator('#component-studio-zoom-in').bounding_box()['height']>=43
            page.get_by_role('button',name='Acercar',exact=True).click()
            page.locator('#component-studio-zoom-reset').click()
        part=page.locator('#component-sheet-part')
        part.select_option('leaf')
        assert 'hoja y su tallo' in guide.inner_text()
        assert front.locator('.guide-target').count()==1 and front.locator('.guide-reference').count()>0
        part.select_option('body')
        assert 'solo la silueta' in guide.inner_text()
        assert page.locator('#component-studio-save').is_visible()
        save=page.locator('#component-studio-save').bounding_box()
        assert 34 <= save['height'] < 44,(width,save)
        toggle.click()
        assert page.locator('.component-studio-drawing #component-sheet-tools').is_visible()
        toggle.click()
        assert page.locator('.component-studio-header #component-sheet-tools').is_visible()
        assert guide.is_visible()
        assert not errors and not writes,(errors,writes)
        if width==1180 and os.environ.get('MAND_STUDIO_CAPTURE'):
            page.screenshot(path=os.environ['MAND_STUDIO_CAPTURE'])
        print(f"{width}×{height}: {int(normal['height'])}→{int(focus['height'])} px; roles, body/leaf guides, save controls OK",flush=True)
        context.close()
    browser.close()
