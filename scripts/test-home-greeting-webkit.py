"""Test the Mandarinita greeting in real WebKit with only checked-in assets.
Set WEBKIT_EXECUTABLE for a local launcher, GREETING_SCREENSHOTS for PNGs.
"""
import mimetypes
import os
from pathlib import Path
from urllib.parse import unquote, urlparse

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
URL = 'https://mandarinita.test/'
KEY = 'mandarinita-home-greeting'
SHOTS = os.environ.get('GREETING_SCREENSHOTS')


def page_for(browser, width, height, **options):
    context = browser.new_context(viewport={'width': width, 'height': height}, service_workers='block', **options)

    def serve(route):
        url = urlparse(route.request.url)
        if url.hostname != 'mandarinita.test' or route.request.method != 'GET':
            return route.abort()
        file = ROOT / (unquote(url.path).lstrip('/') or 'index.html')
        if not file.is_file():
            return route.fulfill(status=404, body='')
        return route.fulfill(path=file, content_type=mimetypes.guess_type(file)[0] or 'application/octet-stream')

    context.route('**/*', serve)
    return context.new_page()


with sync_playwright() as playwright:
    browser = playwright.webkit.launch(executable_path=os.environ.get('WEBKIT_EXECUTABLE'))
    for width, height in ((1440, 900), (820, 1050), (390, 844)):
        page = page_for(browser, width, height)
        page.add_init_script("""window.greetingSeenCount=0;
          new MutationObserver(changes=>{
            for(const change of changes)
              for(const element of change.addedNodes)
                if(element.classList?.contains('home-greeting'))window.greetingSeenCount++;
          }).observe(document,{childList:true,subtree:true});
        """)
        page.goto(URL, wait_until='domcontentloaded')
        expect(page.locator('#hero-title')).to_be_visible()
        greeting = page.locator('.home-greeting')
        expect(greeting).to_have_count(1)
        expect(greeting).to_have_css('pointer-events', 'none')
        expect(greeting).to_have_attribute('aria-hidden','true')
        backdrop=page.locator('.home-greeting-backdrop')
        expect(backdrop).to_have_css('pointer-events','none')
        assert backdrop.evaluate('el => el.offsetWidth===innerWidth && el.offsetHeight===innerHeight')
        assert page.evaluate(f"localStorage.getItem('{KEY}')") == '1'
        assert greeting.locator('svg').get_attribute('viewBox') == '0 0 120 151'
        docking = greeting.evaluate('''el => {
          const logo=document.querySelector('.site-header .brand img').getBoundingClientRect();
          const end=el.getAnimations()[0].effect.getKeyframes().at(-1).transform;
          const matrix = new DOMMatrix(end);
          return [matrix.e - logo.left,matrix.f - logo.top,matrix.a - logo.width/405];
        }''')
        assert all(abs(position)<1 for position in docking), docking
        if SHOTS:
            destination = Path(SHOTS)
            destination.mkdir(parents=True,exist_ok=True)
            greeting.evaluate('el=>[...el.getAnimations({subtree:true}),...el.previousElementSibling.getAnimations()].forEach(a=>{a.pause();a.currentTime=225;})')
            page.screenshot(path=destination / f'greeting-wink-{width}.png')
            greeting.evaluate('el=>[...el.getAnimations({subtree:true}),...el.previousElementSibling.getAnimations()].forEach(a=>{a.pause();a.currentTime=620;})')
            page.screenshot(path=destination / f'greeting-dock-{width}.png')
        point = page.locator('#hero-title').bounding_box()
        page.mouse.click(point['x'] + 2, point['y'] + 2)
        expect(greeting).to_have_count(0)
        expect(backdrop).to_have_count(0)
        page.reload(wait_until='domcontentloaded')
        replay=page.get_by_role('button', name='Ver el guiño otra vez')
        expect(replay).to_have_count(1)
        assert page.evaluate('window.greetingSeenCount') == 0
        replay.click()
        expect(greeting).to_have_count(1)
        expect(greeting).to_have_count(0)
        page.evaluate("document.documentElement.lang='en'")
        expect(page.get_by_role('button',name='Replay the wink')).to_have_count(1)
        page.emulate_media(reduced_motion='reduce')
        expect(page.get_by_role('button',name='Replay the wink')).to_have_count(0)
        page.context.close()
        print(f'PASS: {width}px · greeting, dock, interruption, remember, replay, localization')

    reduced = page_for(browser,390,844,reduced_motion='reduce')
    reduced.goto(URL,wait_until='domcontentloaded')
    reduced.wait_for_function("document.querySelector('.home-greeting-replay')")
    expect(reduced.locator('.home-greeting')).to_have_count(0)
    assert reduced.evaluate(f"localStorage.getItem('{KEY}')") is None
    expect(reduced.locator('.home-greeting-replay')).to_be_hidden()
    reduced.context.close()

    no_js = page_for(browser,390,844,java_script_enabled=False)
    no_js.goto(URL)
    expect(no_js.locator('#hero-title')).to_be_visible()
    expect(no_js.locator('.site-header .brand img')).to_be_visible()
    expect(no_js.locator('.home-greeting')).to_have_count(0)
    no_js.context.close()
    print('PASS: reduced motion; usable branding and hero without JavaScript')
    browser.close()
