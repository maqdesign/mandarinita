"""Exercise the ten-view drawing sheet without touching the user's data."""
import mimetypes
import os
import sys
from pathlib import Path
from urllib.parse import unquote, urlparse
from playwright.sync_api import sync_playwright

ROOT = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else Path(__file__).resolve().parents[1]
RESOLUTIONS = [(390, 844), (820, 1180), (1440, 900)]
with sync_playwright() as playwright:
    browser = playwright.webkit.launch(executable_path=os.environ.get('MAND_WEBKIT'))
    for width, height in RESOLUTIONS:
        context = browser.new_context(viewport={'width':width, 'height':height}, is_mobile=width<1000, has_touch=width<1000, color_scheme='dark' if width==390 else 'light', service_workers='block')
        errors, writes = [], []
        page = context.new_page()
        page.set_default_timeout(9000)
        page.on('pageerror', lambda error: errors.append(str(error)))
        def router(route):
            url = urlparse(route.request.url)
            if url.scheme in ('blob', 'data'):
                return route.continue_()
            if route.request.method != 'GET' or url.hostname != 'mandarinita.art':
                if route.request.method != 'GET':
                    writes.append(url.path)
                return route.abort()
            if url.path == '/api/auth/session':
                return route.fulfill(json={'configured':False,'user':None})
            if url.path.startswith('/api/'):
                return route.fulfill(status=503,json={'error':'Fixture'})
            asset = ROOT / ('editor.html' if url.path == '/editor' else unquote(url.path).strip('/'))
            if asset.is_file():
                return route.fulfill(path=str(asset), content_type=mimetypes.guess_type(asset)[0] or 'application/octet-stream')
            return route.fulfill(status=404)
        context.route('**/*', router)
        page.goto('https://mandarinita.art/editor')
        page.locator('#new-project').click()
        if page.locator('[data-content-type=episode]').is_visible():
            page.locator('[data-content-type=episode]').click()
        page.locator('[data-template=carousel]').click()
        page.locator('#episode-template-form button[type=submit]').click()
        if not page.locator('#open-component-studio').is_visible():
            page.locator('#mobile-library').click()
        page.locator('#open-component-studio').click()
        page.locator('#component-studio-name').fill('Personaje QA')
        page.locator('#component-drawing-guide summary').click()
        page.locator('#component-sheet-open').click()
        canvas=page.locator('#component-studio-canvas')
        assert canvas.get_attribute('aria-label')=='Hoja de giros del personaje'
        angles=page.locator('#component-draw-sheet [data-sheet-angle]')
        assert angles.count()==10
        assert page.locator('#component-sheet-status').inner_text()=='0 de 10 vistas dibujadas'
        def rect(angle): return page.locator('[data-sheet-angle="'+angle+'"]')
        def stroke(angle, pointer_id, points):
            canvas.evaluate("""(svg, [angle,id,coords]) => {
              const model=svg.querySelector('[data-sheet-angle="'+angle+'"] [data-sheet-model]');
              const matrix=model.getScreenCTM();
              coords.forEach(([x,y],i)=>{
                const point=new DOMPoint(x,y).matrixTransform(matrix);
                svg.dispatchEvent(new PointerEvent(i===0?'pointerdown':i===coords.length-1?'pointerup':'pointermove',{
                  bubbles:true,isPrimary:true,pointerType:'pen',pointerId:id,button:i>0&&i<coords.length-1?-1:0,pressure:.6,clientX:point.x,clientY:point.y}));
              });
            }""",[angle,pointer_id,points])
        stroke('front',101,[[110,125],[155,165],[180,175]])
        stroke('right',102,[[120,150],[155,195],[183,225]])
        assert page.locator('#component-sheet-status').inner_text()=='2 de 10 vistas dibujadas'
        assert rect('front').locator('[data-component-ink] path').count()>0
        assert rect('right').locator('[data-component-ink] path').count()>0
        assert rect('right').get_attribute('data-active')=='true'
        rect('front').locator('[data-sheet-pick]').focus()
        page.keyboard.press('Space')
        assert rect('front').get_attribute('data-active')=='true'
        rect('right').locator('[data-sheet-pick]').click()
        assert rect('right').get_attribute('data-active')=='true'
        page.locator('#component-studio-undo-stroke').click()
        assert rect('right').locator('[data-component-ink] path').count()==0
        assert rect('front').locator('[data-component-ink] path').count()>0
        page.locator('#component-studio-redo-stroke').click()
        assert rect('right').locator('[data-component-ink] path').count()>0
        rect('front').locator('[data-sheet-pick]').click()
        page.locator('#component-layer-angle').evaluate("element => {element.value='30';element.dispatchEvent(new Event('change'));}")
        assert 'rotate(30' in rect('front').locator('[data-layer-id]').get_attribute('transform')
        assert 'rotate' not in rect('right').locator('[data-layer-id]').get_attribute('transform')
        page.locator('#component-studio-view-right').click()
        assert 'rotate(15)' in page.locator('#component-studio-view').get_attribute('transform')
        stroke('right',110,[[130,135],[163,155],[190,174]])
        assert rect('right').locator('[data-component-ink] path').count()>1
        page.locator('#component-studio-zoom-reset').click()
        page.locator('#component-sheet-part').select_option('eyes')
        assert rect('back').get_attribute('data-disabled')=='true'
        stroke('back',103,[[100,100],[150,145],[160,148]])
        assert rect('back').locator('[data-component-ink] path').count()==0
        stroke('right',104,[[125,145],[128,155],[132,158]])
        assert rect('right').locator('[data-layer-id]').count()==2
        assert page.locator('#component-sheet-status').inner_text()=='1 de 7 vistas dibujadas'
        page.locator('#component-sheet-part').select_option('body')
        page.locator('#component-studio-focus').click()
        boxes=[page.locator(selector).bounding_box() for selector in ['#component-sheet-tools','#component-studio-canvas','#component-studio-save','#component-studio-dialog']]
        assert all(boxes)
        assert boxes[0]['y']+boxes[0]['height']<=boxes[1]['y']+1,boxes
        assert boxes[1]['y']+boxes[1]['height']<=boxes[2]['y']+1,boxes
        assert boxes[2]['y']+boxes[2]['height']<=boxes[3]['y']+boxes[3]['height'],boxes
        page.screenshot(path=f'/tmp/mandarinita-hoja-giros-{width}.png',animations='disabled')
        page.locator('#component-studio-save-insert').click()
        assert page.locator('#component-studio-dialog').is_hidden()
        placed=page.locator('.artboard-canvas .placed.drawing')
        assert placed.count()==2,(width,placed.count())
        records=page.evaluate("""() => Object.keys(localStorage).filter(key=>key.startsWith('mandarinita-editor-project-v1:')).map(key=> JSON.parse(localStorage.getItem(key)))""")
        saved=next(project for project in records if project.get('customComponents'))
        layers=saved['customComponents'][0]['layers']
        assert sorted((layer['partType'],layer['guideAngle']['id']) for layer in layers)==[('body','front'),('body','right'),('eyes','right')]
        assert not any(guide in str(saved) for guide in ('component-sheet-card','guide-target','data-sheet-model'))
        assert not errors and not writes, (errors,writes)
        context.close()
        print(f'{width}×{height}: ten views, separate strokes, undo/redo, guides never saved, isolated insert: OK',flush=True)
    browser.close()
