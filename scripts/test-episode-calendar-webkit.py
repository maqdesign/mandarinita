"""Exercise the archive calendar using the real catalog and public page."""
import mimetypes, os
from pathlib import Path
from urllib.parse import urlparse, unquote
from playwright.sync_api import sync_playwright, expect

BASE=Path(__file__).resolve().parents[1]
URL='https://mandarinita.test/episodios.html'
SHOTS=os.environ.get('CALENDAR_SCREENSHOTS')

def connect(browser,width,height,**kwargs):
    context=browser.new_context(viewport={'width':width,'height':height},**kwargs)
    def serve(route):
        url=urlparse(route.request.url)
        if url.hostname!='mandarinita.test': return route.abort()
        if url.path=='/api/published-episodes':return route.fulfill(json={'episodes':[],'overrides':[]})
        p=BASE/unquote(url.path).lstrip('/')
        if not p.is_file():return route.fulfill(status=404)
        return route.fulfill(path=p,content_type=mimetypes.guess_type(p)[0] or 'application/octet-stream')
    context.route('**/*',serve)
    return context.new_page()

with sync_playwright() as driver:
    browser=driver.webkit.launch(executable_path=os.environ.get('WEBKIT_EXECUTABLE'))
    for w,h in [(1440,900),(820,1024),(390,844),(320,680)]:
        page=connect(browser,w,h)
        page.goto(URL,wait_until='domcontentloaded')
        cal=page.locator('#episode-calendar')
        expect(page.locator('#episode-grid .catalog-card').first).to_be_visible()
        toggle=page.get_by_role('button',name='Calendario',exact=True)
        toggle.click()
        expect(toggle).to_have_attribute('aria-pressed','true')
        expect(page.locator('.episode-archive-layout')).to_be_hidden()
        assert cal.locator('.ma-calendar-year').count()==8
        assert cal.locator('.ma-calendar-year[data-year="2019"] .ma-calendar-cover').count()>=2
        expect(cal.locator('.ma-calendar-year[data-year="2026"]')).to_be_visible()
        year=cal.locator('.ma-calendar-year[data-year="2019"]')
        year.locator('summary').focus()
        page.keyboard.press('Enter')
        expect(year).to_have_attribute('open','')
        expect(year.locator('.ma-calendar-month')).to_have_count(2)
        expect(year.get_by_role('heading',name='noviembre')).to_be_visible()
        link=year.get_by_role('link',name='La mosca Episodio 1')
        link.click()
        expect(page.locator('#reader')).to_be_visible()
        expect(page.locator('#reader-title')).to_contain_text('La mosca')
        printed=page.get_by_role('link',name='Imprimir episodio')
        expect(printed).to_have_attribute('href','/imprimir-episodio.html?episode=ep-001-la-mosca&lang=es&view=calendario&year=2019')
        bounds=printed.bounding_box()
        assert bounds and bounds['x']+bounds['width']<=w
        page.keyboard.press('Escape')
        expect(page.locator('#reader')).to_be_hidden()
        expect(link).to_be_focused()
        assert 'view=calendario' in page.url and 'year=2019' in page.url
        page.get_by_role('button',name='2022',exact=True).click()
        y22=cal.locator('.ma-calendar-year[data-year="2022"]')
        expect(y22).to_have_attribute('open','')
        expect(year).not_to_have_attribute('open','')
        expect(y22.locator('.ma-calendar-month')).to_have_count(12)
        page.wait_for_function("!document.querySelector('#episode-calendar').classList.contains('is-moving-year')")
        offset=y22.locator('summary').evaluate(
            "el=>el.getBoundingClientRect().top-document.querySelector('.site-header').getBoundingClientRect().bottom")
        assert 7<=offset<=14, (w,offset)
        assert y22.locator('.ma-calendar-month').first.bounding_box()['y']>0
        assert y22.locator('.ma-calendar-joke').count()>0
        jokes=y22.locator('.ma-calendar-joke').all_text_contents()
        assert len(jokes)==len(set(jokes))
        if w==390:
            page.evaluate("const u=new URL(location.href);u.searchParams.delete('episode');history.replaceState(history.state,'',u)")
            page.reload(wait_until='domcontentloaded')
            expect(y22).to_have_attribute('open','')
            y22.locator('.ma-calendar-joke').first.wait_for()
            next_jokes=y22.locator('.ma-calendar-joke').all_text_contents()
            assert len(next_jokes)==len(jokes)
            assert len(next_jokes)==len(set(next_jokes))
            assert all(a!=b for a,b in zip(jokes,next_jokes)),(jokes,next_jokes)
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        if SHOTS:
            Path(SHOTS).mkdir(parents=True,exist_ok=True)
            y22.locator('summary').scroll_into_view_if_needed()
            page.screenshot(path=Path(SHOTS)/f'calendar-{w}.png')
        # Close a large year and open a later one before the close settles.
        # Both directions should pass through a genuine intermediate height.
        y22.locator('summary').evaluate('el=>el.click()')
        page.wait_for_function('''() => {
          const box=document.querySelector('[data-year="2022"] .ma-calendar-expand');
          return box.offsetHeight>4 && box.offsetHeight<box.scrollHeight-4;
        }''',timeout=2200)
        y26=cal.locator('.ma-calendar-year[data-year="2026"]')
        y26.locator('summary').evaluate('el=>el.click()')
        page.wait_for_function('''() => {
          const box=document.querySelector('[data-year="2026"] .ma-calendar-expand');
          return box.offsetHeight>4 && box.offsetHeight<box.scrollHeight-4;
        }''',timeout=2200)
        page.wait_for_function("!document.querySelector('#episode-calendar').classList.contains('is-moving-year')")
        expect(y22).not_to_have_attribute('open','')
        expect(y26).to_have_attribute('open','')
        offset26=y26.locator('summary').evaluate(
            "el=>el.getBoundingClientRect().top-document.querySelector('.site-header').getBoundingClientRect().bottom")
        assert 7<=offset26<=14,(w,offset26)
        page.get_by_role('button',name='Cuadrícula',exact=True).click()
        expect(page.locator('#episode-grid .catalog-card').first).to_be_visible()
        expect(cal).to_be_hidden()
        page.context.close()
        print(f'PASS: {w}px · vista, teclado, apertura, foco, chistes y cuadrícula')
    page=connect(browser,390,844,reduced_motion='reduce')
    page.goto(URL+'?view=calendario&year=2021&lang=en',wait_until='domcontentloaded')
    expect(page.get_by_role('button',name='Calendar',exact=True)).to_have_attribute('aria-pressed','true')
    active=page.locator('.ma-calendar-year[data-year="2021"]')
    expect(active.get_by_role('heading',name='January')).to_be_visible()
    assert active.locator('.ma-calendar-months').evaluate('e=>e.getAnimations().length')==0
    active.locator('summary').click()
    expect(active).not_to_have_attribute('open','')
    page.locator('[data-year="2022"] summary').click()
    assert not page.locator('#episode-calendar').evaluate("e=>e.classList.contains('is-moving-year')")
    print('PASS: enlace con año abierto, inglés y movimiento reducido')
    browser.close()
