"""Exercise on-canvas character and scene gyros in routed fixture projects."""
import json
import mimetypes
from zipfile import ZipFile
import os
import sys
from pathlib import Path
from urllib.parse import unquote, urlparse
from playwright.sync_api import sync_playwright

ROOT = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else Path(__file__).resolve().parents[1]
RESOLUTIONS = [(390, 844), (1440, 900)]
with sync_playwright() as playwright:
    browser = playwright.webkit.launch(executable_path=os.environ.get('MAND_WEBKIT'))
    for width, height in RESOLUTIONS:
        context = browser.new_context(viewport={'width':width, 'height':height}, is_mobile=width<1000, has_touch=width<1000, color_scheme='dark' if width==390 else 'light', service_workers='block')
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
            staged=ROOT/'cutout-build'/asset.relative_to(ROOT)
            if staged.is_file(): asset=staged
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

        if not page.locator('#asset-search').is_visible():
            page.locator('#mobile-library').click()
        search=page.locator('#asset-search')
        search.fill('suape')
        page.get_by_role('button',name='Elegir pose de Mandy',exact=False).click()
        source=page.locator('#character-variant-art')
        assert source.get_attribute('src').endswith('mandy-fregando-45-1.webp')
        page.wait_for_function("()=>document.querySelector('#character-variant-art').naturalWidth===478")
        page.locator('#character-variant-apply').click()
        page.locator('.placed img[src*="mandy-fregando-45-1.webp"]').first.wait_for(state='attached')
        search.fill('portarrollos vacío')
        portarrollos=page.get_by_role('button',name='Portarrollos vacío')
        portarrollos.click()
        page.locator('.placed img[src*="portarrollos-vacio-45-4.webp"]').first.wait_for(state='attached')
        assert not writes and not errors,(writes,errors)
        print(f'{width}px: find Mandy by suape, pick original variant, insert both cutouts PASS',flush=True)
        context.close()
    browser.close()
