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


with sync_playwright() as playwright:
    browser = playwright.webkit.launch(executable_path=os.environ.get('WEBKIT_EXECUTABLE'))
    for width, height in ((1440, 900), (820, 1050), (390, 844)):
        page = page_for(browser, width, height)
        page.goto(URL, wait_until='domcontentloaded')
        greeting = page.locator('.home-greeting')
        mark = greeting.locator('.home-greeting-mark')
        expect(page.locator('html')).to_have_attribute('data-home-greeting','filling')
        wave=greeting.locator('.home-greeting-wave')
        expect(wave).to_be_visible()
        assert page.locator('.hero').evaluate('el=>getComputedStyle(el).backgroundColor') != 'rgb(248, 114, 9)'
        cover=greeting.locator('.home-greeting-backdrop')
        cover.evaluate('el=>{const a=el.getAnimations()[0];a.pause();a.currentTime=175;}')
        assert 0 < cover.bounding_box()['y'] < height
        assert mark.evaluate('el=>getComputedStyle(el).visibility')=='hidden'
        if SHOTS:
            Path(SHOTS).mkdir(parents=True,exist_ok=True)
            page.screenshot(path=Path(SHOTS) / f'greeting-wave-{width}.png')
        cover.evaluate('el=>el.getAnimations()[0].finish()')
        expect(page.locator('html')).to_have_attribute('data-home-greeting','playing')
        assert '100%' in page.locator('.hero').evaluate('el=>getComputedStyle(el).clipPath')
        expect(mark.locator('svg > path[fill="#607D3B"]')).to_have_css('opacity','0')
        expect(greeting).to_be_visible()
        expect(greeting).to_have_css('pointer-events','none')
        expect(greeting).to_have_attribute('aria-hidden','true')
        expect(greeting.locator('.home-greeting-backdrop')).to_have_css('background-color','rgb(248, 114, 9)')
        assert mark.locator('svg').get_attribute('viewBox') == '0 0 120 151'
        if SHOTS:
            destination = Path(SHOTS)
            destination.mkdir(parents=True,exist_ok=True)
            greeting.locator('.home-greeting-eye').evaluate('el=>{const a=el.getAnimations()[0];a.pause();a.currentTime=440;}')
            page.screenshot(path=destination / f'greeting-wink-{width}.png')
            greeting.locator('.home-greeting-eye').evaluate('el=>el.getAnimations()[0].finish()')
            page.wait_for_function("document.querySelector('.home-greeting-backdrop').getAnimations().length>1")
            greeting.locator('.home-greeting-backdrop').evaluate('el=>{const a=el.getAnimations().at(-1);a.pause();a.currentTime=310;}')
            page.screenshot(path=destination / f'greeting-retract-{width}.png')
            greeting.locator('.home-greeting-backdrop').evaluate('el=>el.getAnimations().at(-1).finish()')
        page.wait_for_function("document.querySelector('.home-greeting-mark').getAnimations().length")
        # The arc midpoint is deliberately above the direct diagonal, and the
        # ending rectangle equals the real favicon portion of the header logo.
        docking = mark.evaluate('''el => {
          const logo=document.querySelector('.site-header .brand img').getBoundingClientRect();
          const keys=el.getAnimations()[0].effect.getKeyframes();
          const a=new DOMMatrix(keys[0].transform),b=new DOMMatrix(keys.at(-1).transform),m=new DOMMatrix(keys[10].transform);
          return { alignment:[b.e-logo.left,b.f-logo.top,b.a-logo.width/405],
            arc: (a.f+b.f)/2-m.f,
            opacityAnimated:keys.some(key=>key.opacity!=null) };
        }''')
        assert all(abs(position)<1 for position in docking['alignment']), docking
        assert docking['arc']>15 and not docking['opacityAnimated'], docking
        if SHOTS:
            mark.evaluate('el=>{const a=el.getAnimations()[0];a.pause();a.currentTime=285;}')
            page.screenshot(path=destination / f'greeting-dock-{width}.png')
        point = page.locator('#hero-title').bounding_box()
        page.mouse.click(point['x'] + 2, point['y'] + 2)
        expect(greeting).to_be_hidden()
        page.reload(wait_until='domcontentloaded')
        replay=page.get_by_role('button',name='Ver el guiño otra vez')
        expect(replay).to_be_visible()
        expect(page.locator('html')).to_have_attribute('data-home-greeting','filling')
        page.keyboard.press('Escape')
        expect(greeting).to_be_hidden()
        header=page.locator('.site-header')
        site_nav=header.locator('#main-nav')
        geometry=site_nav.bounding_box()
        replay.click()
        expect(page.locator('html')).to_have_attribute('data-home-greeting','filling')
        logo=header.locator('.brand img')
        page.wait_for_function("document.querySelector('.site-header .brand img').getAnimations().length>0")
        check=logo.evaluate('''el=>{
          const frames=el.getAnimations()[0].effect.getKeyframes().map(key=>new DOMMatrix(key.transform));
          return [frames[1].a,frames[1].d,frames[2].a,frames.at(-1).a];
        }''')
        assert check[0]<1 and check[1]<1 and check[2]>1 and check[-1]==1,check
        assert mark.evaluate("el=>getComputedStyle(el).visibility")== 'hidden'
        assert site_nav.bounding_box()==geometry
        expect(page.locator('html')).to_have_attribute('data-home-greeting','reveal')
        banner=page.locator('.hero')
        values=banner.evaluate('el=>el.getAnimations()[0].effect.getKeyframes().map(x=>x.clipPath)')
        assert '100%' in values[0] and '100%' not in values[-1], values
        expect(page.locator('html')).not_to_have_attribute('data-home-greeting','reveal')
        expect(greeting).to_be_hidden()
        assert page.evaluate('scrollY')==0
        expect(page.locator('#hero-title')).to_contain_text('Siete años')
        if SHOTS:
            page.screenshot(path=Path(SHOTS) / f'greeting-banner-{width}.png')
        header.locator('.brand').click()
        expect(page.locator('html')).to_have_attribute('data-home-greeting','filling')
        page.keyboard.press('Escape')
        assert logo.evaluate("el=>el.getAnimations().length")==0
        page.evaluate("document.documentElement.lang='en'")
        expect(page.get_by_role('button',name='Replay the wink')).to_be_visible()
        page.emulate_media(reduced_motion='reduce')
        expect(page.get_by_role('button',name='Replay the wink')).to_have_count(0)
        expect(page.get_by_text('Tu dispositivo tiene activado «Reducir movimiento».')).not_to_be_visible()
        expect(page.get_by_text('Your device requests reduced motion.')).to_be_visible()
        page.emulate_media(reduced_motion='no-preference')
        switch=page.get_by_role('switch',name='Turn off the wink')
        switch.focus()
        page.keyboard.press('Space')
        expect(switch).to_be_checked()
        expect(page.get_by_role('button',name='Replay the wink')).to_have_count(0)
        page.reload(wait_until='domcontentloaded')
        switch=page.get_by_role('switch',name='Desactivar el guiño')
        expect(switch).to_be_checked()
        assert page.locator('html').get_attribute('data-home-greeting') is None
        expect(page.locator('.hero')).to_be_visible()
        header.locator('.brand').click()
        assert page.locator('html').get_attribute('data-home-greeting') is None
        switch.uncheck()
        expect(page.get_by_role('button',name='Ver el guiño otra vez')).to_be_visible()
        page.context.close()
        print(f'PASS: {width}px · opaque cover, wink, curved dock, fill, reload, replay, home, banner, language')

    # The inline first frame does not wait on the animation engine or another SVG.
    fallback = page_for(browser,390,844,fail_engine=True)
    fallback.goto(URL,wait_until='domcontentloaded')
    expect(fallback.locator('html')).to_have_attribute('data-home-greeting','opening')
    expect(fallback.locator('#hero-title')).to_be_visible()
    expect(fallback.locator('.home-greeting')).to_be_hidden(timeout=2500)
    fallback.context.close()

    reduced = page_for(browser,390,844,reduced_motion='reduce')
    reduced.goto(URL,wait_until='domcontentloaded')
    expect(reduced.locator('.home-greeting')).to_be_hidden()
    reduced.context.close()

    no_js = page_for(browser,390,844,java_script_enabled=False)
    no_js.goto(URL)
    expect(no_js.locator('#hero-title')).to_be_visible()
    expect(no_js.locator('.site-header .brand img')).to_be_visible()
    expect(no_js.locator('.home-greeting')).to_be_hidden()
    no_js.context.close()
    print('PASS: first frame without animation engine; fallback; reduced motion; no JavaScript')
    deep=page_for(browser,390,844)
    deep.goto(URL+'#historietas',wait_until='domcontentloaded')
    expect(deep.locator('html')).not_to_have_attribute('data-home-greeting','filling')
    deep.context.close()
    browser.close()
