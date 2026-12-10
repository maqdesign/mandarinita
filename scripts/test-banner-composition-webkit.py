"""Exercise the public banner and the real admin form without touching production."""
import mimetypes
import os
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
ASSETS = Path(os.environ.get('MAND_ASSET_ROOT', ROOT))
EPISODE_ID = 'ep-b55551b8-ced1-4e8c-a6e7-a26e5755a2a2'
ART = f'/api/published-episodes/{EPISODE_ID}/1.png?v=bdc458b5-a0ab-415d-8779-1215fb68d6ac'
ANNIVERSARY_ART = 'assets/hero-mandy-mando-morita.png'
FALLBACK = 'assets/episodes/ep-010-fabrica-de-recuerdos/10.1.png'
def pair(es, en=None):
    return {'es': es, 'en': es if en is None else en}

def banner(record_id, style, media_type, image):
    comic = media_type == 'episode'
    eyebrow = ('Nuevo episodio', 'New comic') if record_id == 'pizza' else ('Episodio destacado', 'Featured comic')
    return {'id': record_id, 'enabled': True, 'position': 0, 'ctaHref': '/?episode='+EPISODE_ID if comic else '/episodios?view=calendario', 'fields': {
        'hero.eyebrow': pair(*eyebrow) if comic else pair('¡Estamos de aniversario!', 'It’s our anniversary!'),
        'hero.title.first': pair('Episodio 106', 'Episode 106') if comic else pair('Siete años', 'Seven years'),
        'hero.title.second': pair('La pizza va así', 'This side up') if comic else pair('con mucha pulpa.', 'with extra pulp.'),
        'hero.description': pair('Mando se ríe de las instrucciones de la pizza. Aguacatelo no.', 'Mando laughs at the pizza instructions. Aguacatelo doesn’t.'),
        'hero.cta': pair('Leer episodio', 'Read the comic') if comic else pair('Recorrer los siete años', 'Explore all seven years'),
        'hero.image': pair(image),
        'hero.effect': pair('still' if comic else 'orbit'),
        'hero.image.alt': pair('Primera viñeta', 'First panel'),
        'hero.mediaType': pair(media_type),
        'hero.episode': pair(EPISODE_ID if comic else ''),
        'hero.mediaStyle': pair(style),
        'hero.mediaShadow': pair('lifted'),
        'hero.isNew': pair('true' if record_id == 'pizza' else 'false'),
        'hero.stickers': pair('[]'),
        'hero.startAt': pair(''),
        'hero.endAt': pair(''),
    }}

def install_routes(context, admin, write_log, all_banners=None):
    all_banners = all_banners or [banner('pizza', 'straight', 'episode', ART),
                                  banner('complete', 'tilt-left', 'episode', ART),
                                  banner('anniversary', 'straight', 'image', ANNIVERSARY_ART)]
    def route(req):
        url = urlparse(req.request.url)
        if url.hostname != 'mandarinita.art':
            return req.abort()
        if url.path == '/api/site-content':
            return req.fulfill(json={'banners': all_banners})
        if url.path == '/api/auth/session':
            return req.fulfill(json={'configured': True, 'user': {'login': 'mock-owner'} if admin else None})
        if url.path == '/api/admin/banners':
            if req.request.method == 'PUT':
                write_log.append(req.request.post_data_json)
                all_banners[:] = write_log[-1]['banners']
            return req.fulfill(json={'banners': all_banners})
        if url.path.startswith('/api/published-episodes/'):
            art_fixture = os.getenv('PIZZA_ART_FIXTURE')
            return req.fulfill(path=art_fixture or str(ASSETS / FALLBACK), content_type='image/png')
        if url.path == '/api/published-episodes':
            return req.fulfill(json={'episodes': [{'id': EPISODE_ID, 'type': 'comic', 'status': 'published', 'complete': True,
                'title': pair('La pizza va así','This side up'), 'episodeNumber': 106,
                'panels': [{'order': 1, 'src': ART, 'alt': pair('Primera viñeta','First panel')}]}], 'overrides': []})
        if url.path.startswith('/api/'):
            return req.fulfill(status=404)
        rel = {'/': 'index.html', '/admin': 'admin.html', '/episodios': 'episodios.html', '/colorea': 'colorea.html'}.get(url.path, url.path.lstrip('/'))
        path = ROOT / rel
        if not path.is_file() and rel.startswith('assets/'): path = ASSETS / rel
        if path.is_file():
            return req.fulfill(path=str(path), content_type=mimetypes.guess_type(path)[0] or 'application/octet-stream')
        return req.fulfill(status=404)
    context.route('**/*',route)

def rects(page):
    return page.evaluate("""() => {
      const rect = q => {const r = document.querySelector(q).getBoundingClientRect(); return {top:r.top,bottom:r.bottom,width:r.width}};
      return {hero:rect('.hero'), sheet:rect('.hero-comic-sheet'), art:rect('.hero-family-image'), headline:rect('#hero-title'), cta:rect('.hero-copy .button-dark'), viewport:document.documentElement.clientWidth, content:document.documentElement.scrollWidth};
    }""")

def snapshot(page, file, selector='.hero'):
    folder = os.getenv('BANNER_SCREENSHOTS')
    if folder:
        page.locator(selector).screenshot(path=str(Path(folder)/file))

with sync_playwright() as pw:
    browser = pw.webkit.launch(executable_path=os.environ['WEBKIT_EXECUTABLE'])
    for name, options in [
        ('320', {'viewport':{'width':320,'height':680},'is_mobile':True,'has_touch':True}),
        ('390', pw.devices['iPhone 13']),
        ('820', {'viewport':{'width':820,'height':1180},'is_mobile':True,'has_touch':True}),
        ('1440', {'viewport':{'width':1440,'height':900}}),
        ('1758', {'viewport':{'width':1758,'height':930}}),
    ]:
        context = browser.new_context(**options, service_workers='block', reduced_motion='reduce')
        install_routes(context, False, [])
        page = context.new_page()
        page.goto('https://mandarinita.art/')
        art = page.locator('.hero-art-family')
        page.wait_for_function("document.querySelector('.hero-family-image').naturalWidth === 1080")
        expect(art).to_have_attribute('data-composition', 'paper')
        expect(page.locator('.hero-description')).to_have_text('Mando se ríe de las instrucciones de la pizza. Aguacatelo no.')
        expect(page.locator('.hero-copy .button-dark')).to_have_attribute('href', '/?episode='+EPISODE_ID)
        expect(page.locator('.hero-art-link')).to_have_attribute('href', '/?episode='+EPISODE_ID)
        expect(page.locator('.hero .eyebrow')).to_have_text('Nuevo episodio')
        page.wait_for_function("""() => document.querySelector('.hero-comic-sheet').getBoundingClientRect().bottom > document.querySelector('.hero').getBoundingClientRect().bottom""")
        paper = rects(page)
        assert paper['sheet']['top'] < paper['hero']['bottom'] < paper['sheet']['bottom'], paper
        assert paper['art']['width'] >= min(515, paper['viewport'] * (.62 if int(name) < 680 else .36)), paper
        assert paper['content'] == paper['viewport'], paper
        if int(name) < 680:
            assert paper['headline']['bottom'] < paper['cta']['bottom'] < paper['sheet']['top'], paper
        # The same extended paper surface clips the ink behind the folded flap.
        assert page.locator('.hero-comic-sheet-face').evaluate('''face => {
          const cut = getComputedStyle(face).clipPath;
          const flap = getComputedStyle(face, '::after');
          return cut.startsWith('polygon(') && cut.includes('calc(100% - ')
            && flap.clipPath.startsWith('polygon(') && parseFloat(flap.width) >= 24;
        }''')
        snapshot(page,'paper-'+name+'.png')
        page.locator('#hero-carousel-next').evaluate('b=>b.click()')
        expect(art).to_have_attribute('data-composition', 'full')
        expect(art).to_have_attribute('data-angle', 'left')
        page.wait_for_function("""() => {const hero=document.querySelector('.hero').getBoundingClientRect(), art=document.querySelector('.hero-family-image').getBoundingClientRect(); return art.top > hero.top && hero.bottom > art.bottom;}""")
        complete = rects(page)
        assert complete['art']['top'] > complete['hero']['top'] and complete['hero']['bottom'] > complete['art']['bottom'], complete
        expect(page.locator('.hero .eyebrow')).to_have_text('Episodio destacado')
        snapshot(page,'complete-'+name+'.png')
        page.locator('#hero-carousel-next').evaluate('b=>b.click()')
        expect(art).to_have_attribute('data-featured', 'image')
        expect(page.locator('.hero .eyebrow')).to_have_text('¡Estamos de aniversario!')
        expect(page.locator('.hero-copy .button-dark')).to_have_attribute('href', '/episodios?view=calendario')
        expect(page.get_by_role('link', name='Recorrer los siete años Siete años con mucha pulpa.')).to_have_attribute('href', '/episodios?view=calendario')
        page.wait_for_function('''() => {
          const heading = document.getElementById('hero-title');
          const lines = [...heading.querySelectorAll('span')];
          const boxes = lines.map(line => line.getBoundingClientRect());
          return lines.every(line => getComputedStyle(line).display === 'block')
            && boxes[1].top >= boxes[0].bottom - 1 && boxes[1].top - boxes[0].bottom <= 4;
        }''')
        snapshot(page,'anniversary-'+name+'.png')
        expect(page.locator('.hero-episode-orbit')).to_be_visible()
        assert page.locator('.hero-comic-sheet').evaluate("el => getComputedStyle(el).display") == 'contents'
        print('Public edge crop/full/anniversary:', name, 'OK', flush=True)
        context.close()

    for mode, options in [('touch', pw.devices['iPhone 13']), ('keyboard', {'viewport': {'width':1440,'height':900}})]:
        context = browser.new_context(**options, service_workers='block', reduced_motion='reduce')
        records = [banner('pizza', 'straight', 'episode', ART), banner('anniversary', 'straight', 'image', ANNIVERSARY_ART),
                   banner('custom', 'straight', 'image', ANNIVERSARY_ART), banner('unsafe', 'straight', 'image', ANNIVERSARY_ART)]
        records[2]['ctaHref'] = '/colorea?from=banner#actividades'
        records[3]['ctaHref'] = 'javascript:alert(1)'
        install_routes(context, False, [], records)
        page = context.new_page()
        page.goto('https://mandarinita.art/?lang=en')
        art_link = page.locator('.hero-art-link')
        cta = page.locator('.hero-copy .button-dark')
        episode_destination = '/?episode=' + EPISODE_ID + '&lang=en'
        expect(art_link).to_have_attribute('href', episode_destination)
        expect(cta).to_have_attribute('href', episode_destination)
        if mode == 'touch':
            art_link.locator('img').tap()
        else:
            art_link.focus()
            expect(art_link).to_be_focused()
            art_link.press('Enter')
        expect(page.locator('#reader')).to_be_visible()
        expect(page.locator('#reader-title')).to_have_text('This side up')
        page.goto('https://mandarinita.art/')
        expect(art_link).to_have_attribute('href', episode_destination)
        nxt = page.locator('#hero-carousel-next')
        nxt.evaluate('b=>b.click()')
        expect(art_link).to_have_attribute('href','/episodios?view=calendario&lang=en')
        nxt.evaluate('b=>b.click()')
        expect(art_link).to_have_attribute('href','/colorea?from=banner&lang=en#actividades')
        expect(cta).to_have_attribute('href','/colorea?from=banner&lang=en#actividades')
        nxt.evaluate('b=>b.click()')
        expect(art_link).to_have_attribute('href','/episodios?view=calendario&lang=en')
        expect(cta).to_have_attribute('href','/episodios?view=calendario&lang=en')
        print('Hero art mirrors CTA, opens reader, and changes destination:', mode, 'OK', flush=True)
        context.close()

    for scheme, width in [('light',1440), ('dark',390)]:
        context = browser.new_context(viewport={'width':width,'height':880}, color_scheme=scheme, service_workers='block', reduced_motion='reduce')
        writes = []
        install_routes(context, True, writes)
        page = context.new_page()
        page.goto('https://mandarinita.art/admin#sitio')
        group = page.locator('#hero-media-style-label')
        paper = group.get_by_role('button', name='Hoja al borde')
        full = group.get_by_role('button', name='Viñeta completa')
        expect(paper).to_have_attribute('aria-pressed','true')
        expect(paper.locator('img')).to_have_attribute('src','https://mandarinita.art'+ART)
        page.locator('#hero-banner-preview').evaluate("e=>e.scrollIntoView({block:'center',behavior:'instant'})")
        preview = page.frame_locator('#hero-banner-preview').locator('.hero-art-family')
        expect(preview).to_have_attribute('data-composition','paper')
        expect(preview.locator('.hero-art-link')).not_to_have_attribute('href', __import__('re').compile('.+'))
        group.evaluate("e=>e.scrollIntoView({block:'center',behavior:'instant'})")
        snapshot(page,'admin-'+scheme+'.png','#hero-media-style-label')
        full.focus()
        full.press('Enter')
        expect(full).to_have_attribute('aria-pressed','true')
        expect(paper).to_have_attribute('aria-pressed','false')
        expect(preview).to_have_attribute('data-composition','full')
        expect(page.locator('#hero-episode-search')).to_have_value('Ep. 106 · La pizza va así')
        page.get_by_role('button',name='Guardar y publicar cambios').click()
        expect(page.locator('#site-content-save-state')).to_have_attribute('data-state','saved')
        assert writes[0]['banners'][0]['fields']['hero.mediaStyle'] == pair('tilt-right'), writes
        page.reload()
        expect(full).to_have_attribute('aria-pressed','true')
        assert page.evaluate("document.documentElement.scrollWidth===document.documentElement.clientWidth")
        print('Admin frame, keyboard, save and reopen:', scheme, 'OK', flush=True)
        context.close()
    browser.close()
