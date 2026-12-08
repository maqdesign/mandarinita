"""Open original source, add an unapproved cutout layer, then reopen the draft."""
from pathlib import Path
from urllib.parse import unquote, urlparse
import mimetypes
import os
import re

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
ORIGIN = 'https://taller.test'
EXECUTABLE = os.environ.get('WEBKIT_EXECUTABLE')


def exercise(browser, width, height):
    context = browser.new_context(viewport={'width': width, 'height': height},
                                  has_touch=width < 900, service_workers='block')
    writes = []

    def serve(route):
        req = route.request
        url = urlparse(req.url)
        if url.scheme in ('data', 'blob'):
            return route.continue_()
        if req.method != 'GET':
            writes.append(req.url)
            return route.abort()
        if url.hostname != 'taller.test':
            return route.abort()
        if url.path.startswith('/api/'):
            return route.fulfill(status=401, json={'error':'QA local'})
        file = (ROOT / unquote(url.path).lstrip('/')).resolve()
        if not file.is_relative_to(ROOT) or not file.is_file():
            return route.fulfill(status=404, body='')
        return route.fulfill(path=str(file), content_type=mimetypes.guess_type(file)[0] or 'application/octet-stream')

    context.route('**/*', serve)
    page = context.new_page()
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(ORIGIN + '/editor.html', wait_until='domcontentloaded')
    page.locator('#new-project').click()
    page.locator('[data-content-type=episode]').click()
    page.locator('[data-template=blank]').click()
    page.locator('#episode-template-form button[type="submit"]').click()
    if not page.locator('#asset-search').is_visible():
        page.locator('#mobile-library').click()
    page.get_by_role('button', name='Personajes', exact=True).click()
    expect(page.get_by_role('button',name='Elegir pose de Aguacatelo')).to_be_visible()
    page.locator('#asset-search').fill('aguacate')
    expect(page.get_by_role('button',name='Elegir pose de Aguacatelo')).to_have_count(1)
    page.get_by_role('button',name='Elegir pose de Aguacatelo').click()
    rev = page.locator('#character-variants-dialog')
    expect(rev).to_be_visible()
    expect(rev.locator('h2')).to_contain_text('Aguacatelo')
    rev.get_by_role('button',name=re.compile('funda de pan',re.I)).click()
    expect(rev.locator('#character-variant-source')).to_have_attribute('href', re.compile(r'ep-080-.*80\.1\.png'))
    image = rev.locator('#character-variant-art')
    assert image.evaluate('(element) => element.decode().then(() => element.naturalWidth > 100)')
    rev.get_by_role('button', name='Añadir a la viñeta').click()
    board = page.locator('#stage .artboard-canvas').first
    art = board.locator('img[src*="aguacatelo-funda-pan-80-1.webp"]')
    expect(art).to_be_visible()
    assert art.evaluate('(element) => element.decode().then(() => element.naturalWidth > 100)')
    record = page.evaluate('''
        () => Object.keys(localStorage).filter(key => key.startsWith("mandarinita-editor-project-v1:"))
            .flatMap(key => JSON.parse(localStorage.getItem(key)).panels.flatMap(p => p.items))
            .find(item => item.src?.includes('aguacatelo-funda-pan'))
    ''')
    assert record['type'] == 'image' and not record['locked'] and record['assetSource']['kind'] == 'episode-crop', record
    assert record['assetSource']['episodeNumber'] == 80 and record['assetSource']['panelOrder'] == 1
    assert record['h'] and record['w'] and record['rotation'] == 0
    assert not writes and not errors, (writes, errors)
    print(width, 'searchable review family, correct source, editable layer and persisted status passed.', flush=True)
    context.close()


with sync_playwright() as engine:
    browser = engine.webkit.launch(executable_path=EXECUTABLE)
    for size in ((390, 844), (820, 1100), (1440, 900)):
        exercise(browser, *size)
    browser.close()
