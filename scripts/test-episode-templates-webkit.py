"""Exercise the episode chooser with synthetic local drafts and zero writes to a server."""
import mimetypes
import os
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
URL = 'https://mandarinita.art/editor'
SUBMIT = '#episode-template-form button[type="submit"]'
CASES = [('mobile', 390, 844, 'dark'), ('tablet', 820, 1180, 'light'),
         ('desktop', 1440, 900, 'dark')]
FORMATS = {'portrait': (1080, 1350), 'story': (1080, 1920), 'landscape': (1920, 1080)}

with sync_playwright() as pw:
    browser = (pw.chromium.launch(executable_path=os.environ['CHROMIUM_EXECUTABLE'])
               if os.environ.get('CHROMIUM_EXECUTABLE')
               else pw.webkit.launch(executable_path=os.environ.get('WEBKIT_EXECUTABLE')))
    for device, width, height, theme in CASES:
        context = browser.new_context(viewport={'width': width, 'height': height},
                                      color_scheme=theme, service_workers='block',
                                      has_touch=device != 'desktop')
        errors, writes = [], []

        def route(r):
            u = urlparse(r.request.url)
            if u.scheme in ('blob', 'data'):
                return r.continue_()
            if r.request.method != 'GET':
                writes.append(u.path)
                return r.fulfill(status=503, json={'error': 'No fixture writes'})
            if u.hostname != 'mandarinita.art':
                return r.abort()
            if u.path == '/api/auth/session':
                return r.fulfill(json={'configured': False, 'user': None})
            if u.path == '/api/editor/episodes':
                return r.fulfill(json={'episodes': []})
            if u.path.startswith('/api/'):
                return r.fulfill(status=503, json={'error': 'Fixture'})
            file = ROOT / ('editor.html' if u.path == '/editor' else u.path.lstrip('/'))
            if file.is_file():
                return r.fulfill(path=file, content_type=mimetypes.guess_type(file)[0]
                                 or 'application/octet-stream')
            return r.fulfill(status=404)

        context.route('**/*', route)
        page = context.new_page()
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.goto(URL)

        def chooser():
            page.locator('#new-project').click()
            page.locator('[data-content-type=episode]').click()
            assert page.get_by_role('radio', name='Carrusel de Instagram', exact=False).is_checked()
            assert page.locator('#episode-template-count').input_value() == '4'
            assert page.locator('#episode-template-format').input_value() == 'portrait'

        chooser()
        bounds = page.locator('#template-dialog').bounding_box()
        assert bounds['x'] >= 0 and bounds['y'] >= 0, bounds
        assert bounds['x'] + bounds['width'] <= width and bounds['y'] + bounds['height'] <= height, bounds
        page.locator('#template-dialog button[aria-label=Cerrar]').click()
        assert not page.locator('#template-dialog').is_visible()
        assert page.locator('.project-card-open').count() == 0
        for key, format, initial_count, count in [('carousel', 'portrait', '4', 4),
                                                  ('story', 'story', '1', 3),
                                                  ('youtube', 'landscape', '1', 1)]:
            chooser()
            page.locator(f'[data-template={key}]').check()
            assert page.locator('#episode-template-format').input_value() == format
            assert page.locator('#episode-template-count').input_value() == initial_count
            if key == 'story':
                page.locator('#episode-template-format').select_option('landscape')
                assert '1920 × 1080' in page.locator('#episode-template-size').inner_text()
                page.locator('#episode-template-format').select_option('story')
                page.locator('#episode-template-count').fill('0')
                page.locator(SUBMIT).click()
                assert page.locator('#template-dialog').is_visible(), 'invalid count created a draft'
            page.locator('#episode-template-count').fill(str(count))
            page.locator(SUBMIT).click()
            assert page.locator('#export-preset').input_value() == format
            assert page.locator('#stage .artboard-canvas').count() == count
            page.locator('#preview-export').evaluate('(el) => el.click()')
            imgs = page.locator('#export-preview-pages img')
            imgs.last.wait_for()
            page.wait_for_function("Array.from(document.querySelectorAll('#export-preview-pages img')).every(i=>i.complete&&i.naturalWidth)")
            assert imgs.count() == count
            assert tuple(imgs.first.evaluate('i => [i.naturalWidth,i.naturalHeight]')) == FORMATS[format]
            if key != 'carousel':
                assert not page.locator('#export-preview-meta').is_visible()
                assert not page.locator('#export-preview-instagram').is_visible()
            page.locator('#export-preview-close').click()
            page.locator('#back-home').evaluate('(el) => el.click()')
        assert page.locator('.project-card-open').count() == len(FORMATS)
        assert not errors, errors
        assert not writes, writes
        context.close()
        print(device, theme, 'passed', flush=True)
    browser.close()
