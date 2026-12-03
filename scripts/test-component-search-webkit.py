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
        shelf = page.locator('#components-panel')
        search = shelf.locator('#asset-search')
        if not search.is_visible():
            page.locator('#mobile-library').click()
        search.fill('82 entrecerrados MANDO')
        cards = shelf.locator('.asset-card')
        expect(cards).to_have_count(1)
        expect(cards.first).to_contain_text('Ojos entrecerrados')
        expect(cards.first.locator('img')).to_have_attribute('src','assets/characters/mando-episodio-82-3.png')
        expect(shelf.locator('#asset-results-status')).to_have_text('1 coincidencia')
        cards.first.press('Enter')
        selector = page.get_by_role('dialog',name='Mando Mandarinita')
        expect(selector.locator('#character-variant-name')).to_contain_text('Ojos entrecerrados')
        selector.get_by_role('button',name='Añadir a la viñeta').click()
        expect(page.locator('.placed img[src$="mando-episodio-82-3.png"]').first).to_be_attached()
        if not search.is_visible():
            page.locator('#mobile-library').click()
        search.fill('agrio limon')
        expect(cards).to_have_count(1)
        expect(cards.first).to_contain_text('Limón Agrio')
        if width == 1440:
            thumb = cards.first.bounding_box()
            canvas = page.locator('.artboard-canvas[data-panel-index="0"]').bounding_box()
            start = (thumb['x'] + thumb['width']/2, thumb['y'] + thumb['height']/2)
            end = (canvas['x'] + canvas['width']*.58, canvas['y'] + canvas['height']*.42)
            page.mouse.move(*start)
            page.mouse.down()
            page.mouse.move(*end, steps=12)
            page.mouse.up()
            expect(page.locator('.artboard-canvas[data-panel-index="0"] .placed img[src$="limon-agrio-transparent.webp"]')).to_be_attached()
            if not search.is_visible():
                page.locator('#mobile-library').click()
        search.fill('vehículo')
        car = cards.filter(has_text='Auto con Mando')
        expect(cards.filter(has_text='Auto sin ocupantes')).to_have_count(1)
        expect(car).to_have_count(1)
        if width == 1440:
            thumb = car.bounding_box()
            canvas = page.locator('.artboard-canvas[data-panel-index="0"]').bounding_box()
            page.mouse.move(thumb['x']+thumb['width']/2,thumb['y']+thumb['height']/2)
            page.mouse.down()
            page.mouse.move(canvas['x']+canvas['width']*.66, canvas['y']+canvas['height']*.54,steps=12)
            page.mouse.up()
            expect(page.locator('.artboard-canvas[data-panel-index="0"] img[src*="auto-mando-100-3"]')).to_be_attached()
            record=page.evaluate('''()=>Object.keys(localStorage).filter(k=>k.startsWith("mandarinita-editor-project-v1:"))
                .flatMap(k=>JSON.parse(localStorage.getItem(k)).panels.flatMap(p=>p.items))
                .find(i=>i.src?.includes("auto-mando-100-3"))''')
            assert record["reviewSource"]["episodeNumber"]==100 and record["reviewSource"]["status"]=="review",record
            if not search.is_visible(): page.locator('#mobile-library').click()
        search.fill('')
        shelf.get_by_role('button',name='Objetos',exact=True).click()
        expect(cards.filter(has_text='Ventilador de pedestal')).to_have_count(1)
        expect(cards.filter(has_text='Bocina azul')).to_have_count(1)
        search.fill('agua dispensador')
        expect(cards.filter(has_text='Dispensador')).to_have_count(1)
        shelf.get_by_role('button',name='Todo',exact=True).click()
        search.fill('vestido mandy')
        expect(cards).to_have_count(1)
        cards.first.click()
        variant = page.get_by_role('dialog',name='Mandy Mandarinita')
        expect(variant.locator('#character-variant-source')).to_have_attribute('href','assets/episodes/ep-033-repetir-ropa/33.1.png')
        assert variant.locator('#character-variant-art').evaluate('(img)=>img.decode().then(()=>img.naturalWidth>100)')
        variant.get_by_role('button',name='Cerrar').click()
        search.fill('')
        shelf.get_by_role('button',name='Fondos',exact=True).click()
        expect(cards.filter(has_text='Cielo con dos nubes')).to_have_count(1)
        cards.filter(has_text='Franja de agua de lluvia').click()
        review=page.locator('#reference-preview-dialog')
        expect(review.locator('#reference-preview-source')).to_have_attribute('href','assets/episodes/ep-100-cada-vez-que-lavo-el-auto-seguro-que-tambien-te-pasa-cue/100.4.png')
        review.get_by_role('button',name='Añadir al borrador').click()
        record=page.evaluate('''()=>{const id=Object.keys(localStorage).find(k=>k.startsWith('mandarinita-editor-project-v1:'));const p=JSON.parse(localStorage.getItem(id));return [p.pageHeight,p.panels[0].items.find(x=>x.src?.includes('franja-agua-100-4'))]}''')
        assert record[1]['reviewSource']['panelOrder']==4 and record[1]['y']+record[1]['h']==record[0],record
        if not search.is_visible(): page.locator('#mobile-library').click()
        search.fill('xxxxx')
        expect(cards).to_have_count(0)
        expect(shelf.locator('#asset-results-status')).to_have_text('0 coincidencias')
        search.fill('')
        shelf.locator('[data-filter="review"]').click()
        expect(shelf.get_by_role('button',name='Por revisar')).to_have_attribute('aria-pressed','true')
        assert cards.count() > 0
        assert shelf.evaluate('(el)=>el.scrollWidth <= el.clientWidth + 1')
        assert not errors, errors
        print(f'{width}px: search by accent, reversed terms, episode and exact pose insertion passed.',flush=True)
        ctx.close()
    browser.close()
