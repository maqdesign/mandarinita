"""Exercise the public wink switch in WebKit with a local site fixture."""
import mimetypes
import os
from pathlib import Path
from urllib.parse import unquote, urlparse

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
URL = 'https://mandarinita.test/'
SHOTS = os.environ.get('GREETING_SCREENSHOTS')


def page_for(browser, width, height, *, fail_engine=False, **options):
    context = browser.new_context(viewport={'width': width, 'height': height}, service_workers='block', **options)

    def serve(route):
        url = urlparse(route.request.url)
        if url.hostname != 'mandarinita.test' or route.request.method != 'GET':
            return route.abort()
        if fail_engine and url.path == '/home-greeting.js':
            return route.abort()
        file = ROOT / (unquote(url.path).lstrip('/') or 'index.html')
        if not file.is_file():
            return route.fulfill(status=404, body='')
        return route.fulfill(path=file, content_type=mimetypes.guess_type(file)[0] or 'application/octet-stream')

    context.route('**/*', serve)
    return context.new_page()


with sync_playwright() as pw:
    browser=pw.webkit.launch()
    page=page_for(browser,390,844)
    page.route('**/episodes.json',lambda r:r.fulfill(json={'episodes':[]}))
    page.goto(URL+'#pie',wait_until='domcontentloaded')
    toggle=page.get_by_role('switch',name='Desactivar el guiño')
    expect(toggle).not_to_be_checked()
    toggle.focus();page.keyboard.press('Space')
    expect(toggle).to_be_checked()
    page.goto(URL,wait_until='domcontentloaded')
    expect(toggle).to_be_checked()
    assert page.locator('html').get_attribute('data-home-greeting') is None
    expect(page.get_by_role('button',name='Ver el guiño otra vez')).to_have_count(0)
    toggle.uncheck()
    expect(page.get_by_role('button',name='Ver el guiño otra vez')).to_be_visible()
    page.emulate_media(reduced_motion='reduce')
    expect(page.get_by_text('Tu dispositivo tiene activado «Reducir movimiento».')).to_be_visible()
    expect(page.get_by_role('button',name='Ver el guiño otra vez')).to_have_count(0)
    page.goto(URL,wait_until='domcontentloaded')
    assert page.locator('html').get_attribute('data-home-greeting') is None
    print('PASS: mobile keyboard switch, persistence, re-enable, device reduces motion',flush=True)
    page.context.close()
    browser.close()
