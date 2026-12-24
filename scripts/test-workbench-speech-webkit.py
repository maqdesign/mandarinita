"""Exercise the workbench through its browser entry point, without Internet or publication.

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
MESSAGE = '¡Dale, Mando!\nEsta prueba no se publica.'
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
    page.locator('[data-content-type=episode]').click()
    page.locator('[data-template=blank]').click()
    page.locator('#episode-template-form button[type="submit"]').click()

    stage = page.locator('#stage-wrap').bounding_box()
    rail = page.locator('.workbench-rail').bounding_box()
    preview = page.locator('#preview-export').bounding_box()
    draw = page.locator('#toggle-draw')
    assert stage['height'] > 250 and preview['x'] + preview['width'] <= width
    assert (rail['x'] + rail['width'] <= stage['x'] if width > 720
            else rail['y'] + rail['height'] <= stage['y'])

    page.locator('#view-settings summary').press('Enter')
    page.locator('#export-preset').select_option('portrait')
    page.locator('#view-settings summary').press('Escape')
    assert not page.locator('#view-settings').evaluate('(settings) => settings.open')
    draw.click()
    toolbar = page.locator('#draw-toolbar').bounding_box()
    assert toolbar['y'] >= rail['y']
    assert (toolbar['x'] >= rail['x'] + rail['width'] if width > 720
            else toolbar['y'] >= rail['y'] + rail['height'])
    drawing_stage = page.locator('#stage-wrap').bounding_box()
    assert toolbar['y'] + toolbar['height'] <= drawing_stage['y'] + 1
    assert drawing_stage['height'] > 160

    draw.click()

    page.locator('#show-speech-library').click()
    expect(page.locator('#speech-library summary')).to_be_focused()
    icons = page.locator('#library-panel .side-head').evaluate('''head => {
      const bounds = head.getBoundingClientRect();
      return [...head.querySelectorAll('button')].map(button => ({
        clear: getComputedStyle(button).backgroundColor === 'rgba(0, 0, 0, 0)',
        inside: button.getBoundingClientRect().right <= bounds.right + 1,
        path: button.querySelector('path').getAttribute('d')
      }));
    }''')
    assert all(icon['clear'] and icon['inside'] for icon in icons), icons
    assert '5 5 5-5' in icons[0]['path'], 'Expected a downward import icon'

    board = page.locator('#stage .artboard-canvas').first
    palette = page.locator('#speech-library')
    choice = palette.locator('[data-speech-kind=dialogue]')
    if width > 720:
        rect = board.bounding_box()
        choice.drag_to(board, target_position={'x': rect['width'] * .65, 'y': rect['height'] * .44})
        dialogue = board.locator('.bubble-dialogue')
        x, y = dialogue.evaluate('el => [parseFloat(el.style.left), parseFloat(el.style.top)]')
        assert abs(x - 285) < 20 and abs(y - 277.5) < 24, (x, y)
    else:
        choice.tap()
        expect(page.locator('#library-panel')).to_be_hidden()
    editor = board.locator('.bubble-dialogue textarea')
    editor.fill(MESSAGE)
    editor.press('Tab')

    page.locator('#show-speech-library').click()
    palette.locator('[data-speech-kind=thought]').press('Enter')
    expect(board.locator('.bubble-thought')).to_be_visible()
    if OUT:
        page.locator('#show-speech-library').click()
        page.screenshot(path=Path(OUT) / f'Taller-globos-{width}.png')
        if width <= 640:
            page.locator('#close-library').click()

    for kind in ('narration', 'shout', 'sfx'):
        page.locator('#show-speech-library').click()
        palette.locator(f'[data-speech-kind={kind}]').press('Enter')
        expect(board.locator(f'.bubble-{kind}')).to_be_visible()
    page.locator('#preview-export').click()
    expect(page.locator('#export-preview-dialog[open] #export-preview-pages img').first).to_be_visible()
    page.locator('#export-preview-close').click()
    page.locator('#back-home').click()
    page.reload()
    page.locator('.project-card-open').first.click()
    expect(editor).to_have_value(MESSAGE)
    expect(board.locator('.bubble')).to_have_count(5)
    assert not errors and not private_writes, (errors, private_writes)
    print(f'PASS: {width}px, tools, drop/tap, keyboard, preview and persistence')
    context.close()


with sync_playwright() as playwright:
    browser = playwright.webkit.launch(executable_path=os.environ.get('WEBKIT_EXECUTABLE'))
    for viewport in ((1440, 900), (820, 1080), (390, 844)):
        exercise(browser, *viewport)
    browser.close()
