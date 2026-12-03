"""Verify native balloon input, independent dimensions and SVG/PNG preview without live data.

Run with Playwright WebKit installed. WEBKIT_EXECUTABLE and WORKBENCH_SCREENSHOTS
are optional paths to a browser launcher and a screenshot directory, respectively.
"""
import mimetypes
import os
from pathlib import Path
from urllib.parse import unquote, urlparse

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
ORIGIN = 'https://taller.test'
MESSAGE = ('¡Dale, Mando! Este globo debe crecer cuando no cabe el texto.\n'
           'Una línea aparte. Electrodomésticosextraordinariamentecompactos')
OUT = os.environ.get('WORKBENCH_SCREENSHOTS')
if OUT:
    Path(OUT).mkdir(parents=True, exist_ok=True)


def exercise(browser, width, height):
    context = browser.new_context(viewport={'width': width, 'height': height},
                                  has_touch=width == 390, service_workers='block', color_scheme='light')
    private_writes = []

    def serve(route):
        request = route.request
        url = urlparse(request.url)
        if request.method != 'GET':
            private_writes.append(url.path)
            return route.abort()
        if url.scheme in ('data', 'blob'):
            return route.continue_()
        if url.hostname != 'taller.test':
            return route.abort()
        if url.path.startswith('/api/'):
            return route.fulfill(status=401, content_type='application/json', body='{"error":"QA solo local"}')
        file = (ROOT / unquote(url.path).lstrip('/')).resolve()
        if not file.is_relative_to(ROOT) or not file.is_file():
            return route.fulfill(status=404, body='')
        content_type = mimetypes.guess_type(file)[0] or 'application/octet-stream'
        return route.fulfill(path=str(file), content_type=content_type)

    context.route('**/*', serve)
    page = context.new_page()
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(ORIGIN + '/editor.html', wait_until='domcontentloaded')
    page.locator('#new-project').click()
    page.locator('[data-content-type=design]').click()
    page.locator('[data-design-template=post]').click()
    page.locator('#show-speech-library').click()
    choose = page.locator('[data-speech-kind=dialogue]')
    if width <= 640:
        choose.tap()
        page.locator('#mobile-properties').click()
    else:
        choose.click()

    balloon = page.locator('.artboard-canvas .bubble-dialogue').first
    label = balloon.locator('textarea')
    shape = balloon.locator('.bubble-tail-svg path')
    width_input, height_input = page.locator('#p-w'), page.locator('#p-h')

    def set_value(control, value):
        control.fill(str(value))
        control.press('Tab')

    def position():
        return balloon.evaluate('el=>({width:parseFloat(el.style.width),height:parseFloat(el.style.height)})')

    def draft():
        return page.evaluate("""() => {
          const key = Object.keys(localStorage).find(key=>key.startsWith('mandarinita-editor-project-v1:'));
          return JSON.parse(localStorage.getItem(key)).panels[0].items.find(item=>item.type==='bubble');
        }""")

    page.locator('#p-tail-angle').evaluate("el=>{el.value=56;el.dispatchEvent(new Event('input',{bubbles:true}));}")
    page.locator('#p-tail-length').evaluate("el=>{el.value=48;el.dispatchEvent(new Event('input',{bubbles:true}));}")
    set_value(height_input, 90)
    set_value(width_input, 310)
    assert position() == {'width': 310, 'height': 90}
    expect(shape).to_have_attribute('stroke-width', '3')
    if width <= 640:
        page.locator('#close-inspector').click()
    label.fill(MESSAGE)
    label.press('Tab')
    if width <= 640:
        page.locator('#mobile-properties').click()
    set_value(width_input, 104)
    narrow = position()
    assert narrow['height'] > 150
    assert label.evaluate('el=>el.scrollHeight<=el.clientHeight+1'), 'native input clips wrapping text'
    fitted = draft()
    assert fitted['tailAngle'] == 56 and fitted['tailLength'] == 48 and fitted['bubbleHeightFloor'] == 90
    expect(shape).to_have_attribute('stroke-width', '3')
    set_value(width_input, 350)
    assert position()['height'] < narrow['height']
    assert draft()['bubbleHeightFloor'] == 90
    set_value(height_input, 215)
    assert position() == {'width': 350, 'height': 215}
    set_value(width_input, 220)
    assert position() == {'width': 220, 'height': 215}, position()
    assert draft()['bubbleHeightFloor'] == 215
    if width <= 640:
        page.locator('#close-inspector').click()
    page.locator('#preview-export').click()
    preview = page.locator('#export-preview-dialog[open] #export-preview-pages img').first
    expect(preview).to_be_visible()
    assert preview.evaluate("img=>img.decode().then(()=>img.naturalWidth)") > 100
    page.locator('#export-preview-close').click()

    if width == 1440:
        with page.expect_download() as downloaded:
            page.locator('#export-vector').click()
        svg = downloaded.value.path().read_text(encoding='utf-8')
        assert 'stroke-width="3"' in svg and 'dominant-baseline="central"' in svg
        assert 'línea aparte.' in svg
    page.locator('#back-home').click()
    page.reload()
    page.locator('.project-card-open').first.click()
    expect(label).to_have_value(MESSAGE)
    assert position() == {'width': 220, 'height': 215}, position()
    assert not private_writes and not errors, (private_writes, errors)
    print(f'PASS: {width}px · alto/ancho, texto no recortado, cola, preview y recarga')
    context.close()


with sync_playwright() as playwright:
    browser = playwright.webkit.launch(executable_path=os.environ.get('WEBKIT_EXECUTABLE'))
    for viewport in ((1440, 900), (390, 844)):
        exercise(browser, *viewport)
    browser.close()
