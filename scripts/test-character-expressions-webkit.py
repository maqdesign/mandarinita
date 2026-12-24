"""Exercise on-canvas character and scene gyros in routed fixture projects."""
import json
import mimetypes
from zipfile import ZipFile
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

        body=[[95,170],[124,100],[200,82],[276,106],[307,170],[278,240],[200,263],[122,235],[95,170]]
        for ident,a in enumerate(('front','right','back'),101):stroke(a,ident,body)
        page.locator('#component-sheet-part').select_option('expression')
        select_expr=page.locator('#component-sheet-expression')
        select_expr.select_option('happy')
        stroke('front',111,[[155,162],[175,142],[185,163],[200,193],[220,174],[245,146],[257,161]])
        select_expr.select_option('surprise')
        stroke('front',112,[[181,181],[188,166],[208,165],[222,179],[215,203],[194,196],[181,181]])
        rect('front').locator('[data-sheet-pick]').click()
        page.locator('#component-studio-save-turn').click()
        page.locator('#component-studio-dialog').wait_for(state='hidden')
        expr=page.locator('#character-turn-expression')
        angle=page.locator('#character-turn-angle')
        key=page.evaluate("""()=>Object.keys(localStorage).filter(k=>k.startsWith('mandarinita-editor-project-v1:')).find(k=>JSON.parse(localStorage.getItem(k)).customComponents?.length)""")
        def project():
            return page.evaluate("(key)=>JSON.parse(localStorage.getItem(key))",key)
        def item(id='first'):
            return next(x for x in project()['panels'][0]['items'] if x['id']==id)
        def settle(a,e):
            page.wait_for_function("""([key,a,e])=>{const c=JSON.parse(localStorage.getItem(key)).panels[0].items.find(x=>x.id==='first').characterTurn;return c.angle===a&&c.expression===e;}""",arg=[key,a,e])
        fixture=project(); actual=fixture['panels'][0]['items'][0]
        first=dict(actual,id='first',x=105,y=95)
        second=dict(actual,id='second',x=382,y=265)
        fixture['panels'][0]['items']=[first,second]
        fixture['selected']=None
        page.evaluate("([key,p])=>localStorage.setItem(key,JSON.stringify(p))",[key,fixture])
        page.reload(wait_until='domcontentloaded')
        page.locator('.project-card-open').first.click()
        def show_first():
            if not expr.is_visible():
                page.locator('.artboard-canvas .placed[data-id=first]').click()
                if not expr.is_visible():page.locator('#mobile-properties').click()
            expr.wait_for()
        show_first()
        initial_src=item()['src']
        assert expr.input_value()=='surprise' and angle.input_value()=='front'
        assert expr.bounding_box()['height']>=44
        expr.select_option('happy')
        settle('front','happy')
        smile_src=item()['src']
        assert smile_src!=initial_src and item('second')['src']==initial_src
        assert {k:item()[k] for k in ('x','y','w','h')}=={k:first[k] for k in ('x','y','w','h')}
        # Reopening a project must keep the face on the same instance.
        page.reload(wait_until='domcontentloaded')
        page.locator('.project-card-open').first.click()
        show_first()
        assert expr.input_value()=='happy' and item()['src']==smile_src
        angle.select_option('right')
        settle('right','happy')
        assert 'Falta dibujar' in page.locator('#character-expression-help').inner_text()
        assert item()['src'] not in (smile_src,initial_src)
        angle.select_option('back')
        settle('back','happy')
        assert expr.is_disabled() and 'No se ve la cara' in page.locator('#character-expression-help').inner_text()
        angle.select_option('front')
        settle('front','happy')
        assert item()['src']==smile_src and item('second')['characterTurn']['expression']=='surprise'
        # This is a content edit and should be undoable in one step.
        expr.select_option('surprise')
        settle('front','surprise')
        page.locator('#undo').evaluate('el=>el.click()')
        settle('front','happy')
        assert item()['src']==smile_src
        if width==820 and os.getenv('EXPRESSION_CAPTURE'):
            page.screenshot(path=os.environ['EXPRESSION_CAPTURE'])
        with page.expect_download() as download:
            page.locator('#download-source').evaluate('el=>el.click()')
        with ZipFile(download.value.path()) as pack:
            exported=json.loads(pack.read('proyecto.json'))
            assert exported['panels'][0]['items'][0]['src']==smile_src
            assert exported['panels'][0]['items'][0]['characterTurn']['expression']=='happy'
        assert not writes and not errors, (writes,errors)
        print(f'{width}px: same-angle expression, no fake profile face, rear view, separate instances, undo, saved and exported PASS',flush=True)
        context.close()
    browser.close()
