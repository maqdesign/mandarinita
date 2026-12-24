"""Verify the real component shelf through WebKit; no production reads/writes."""
import mimetypes
import os
from pathlib import Path
from urllib.parse import urlparse, unquote
from playwright.sync_api import expect, sync_playwright

root = Path(__file__).resolve().parents[1]
mounted_assets = Path(os.environ.get('MAND_ASSET_ROOT', str(root)))
site = 'https://mandarinita.art'

with sync_playwright() as pw:
    browser = pw.webkit.launch(executable_path=os.environ.get('WEBKIT_EXECUTABLE'))
    for width, height in [(390, 844), (820, 1180), (1440, 900)]:
        ctx = browser.new_context(viewport={'width': width, 'height': height},
                                  is_mobile=width < 1000, has_touch=width < 1000, service_workers='block')
        def route(r):
            u = urlparse(r.request.url)
            if u.scheme in ('data','blob'):
                return r.continue_()
            if u.hostname != 'mandarinita.art':
                return r.abort()
            assert r.request.method == 'GET', r.request.url
            if u.path == '/api/auth/session':
                return r.fulfill(json={'configured': False, 'user': None})
            if u.path.startswith('/api/'):
                return r.fulfill(status=503, json={'error': 'Local test'})
            relative = 'editor.html' if u.path in ('/', '/editor') else unquote(u.path).lstrip('/')
            f = next((prefix/relative for prefix in (root, mounted_assets) if (prefix/relative).is_file()), None)
            return r.fulfill(path=f, content_type=mimetypes.guess_type(f)[0] or 'application/octet-stream') if f else r.fulfill(status=404)
        ctx.route('**/*', route)
        page = ctx.new_page()
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto(site + '/editor')
        page.locator('#new-project').click()
        if page.locator('[data-content-type="episode"]').is_visible():
            page.locator('[data-content-type="episode"]').click()
        page.locator('[data-template="carousel"]').click()
        page.locator('#episode-template-form button[type="submit"]').click()
        shelf = page.locator('#components-panel')
        search = shelf.locator('#asset-search')
        if not search.is_visible():
            page.locator('#mobile-library').click()
        for query, asset in [('Mandy confundida','mandy-confundida-18-3'),('Mando respirador','mando-mascara-respirador-18-3'),('fogata','fogata-15-3')]:
            shelf.locator('[data-filter="all"]').evaluate('b=>b.click()')
            search.fill(query)
            path='assets/taller-revision/'+asset+'.webp'
            thumb=shelf.locator('.asset-card img[src="'+path+'"]')
            expect(thumb).to_have_count(1)
            assert page.evaluate('async path=>{const i=new Image();i.src=path;await i.decode();return i.naturalWidth>0;}',path)
            thumb.locator('..').evaluate('e=>e.click()')
            if query!='fogata':
                expect(page.locator('#character-variant-name')).to_contain_text('Confundida' if 'Mandy' in query else 'Con respirador y gafas')
                page.locator('#character-variant-apply').evaluate('b=>b.click()')
            expect(page.locator('#stage .placed img[src="'+path+'"]')).to_have_count(1)
            page.keyboard.press('Escape')
        assert not errors,errors
        print(width,'original cutouts found and decoded')
        ctx.close()
