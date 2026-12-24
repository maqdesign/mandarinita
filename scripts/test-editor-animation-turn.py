"""Draw three angles in the real Taller and export one animated vignette."""
import mimetypes
from PIL import Image, ImageChops, ImageSequence
from playwright.sync_api import expect
import os
import sys
from pathlib import Path
from urllib.parse import unquote, urlparse
from playwright.sync_api import sync_playwright

ROOT = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else Path(__file__).resolve().parents[1]
RESOLUTIONS = [(390, 844), (1180, 820)]
with sync_playwright() as playwright:
    browser = playwright.webkit.launch(executable_path=os.environ.get('MAND_WEBKIT'))
    for width, height in RESOLUTIONS:
        context = browser.new_context(viewport={'width':width, 'height':height}, is_mobile=width<1000, has_touch=width<1000, color_scheme='dark' if width==390 else 'light', service_workers='block', accept_downloads=True)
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
        page.locator('#episode-template-count').fill('1')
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
        for n,(name,coords) in enumerate((
          ('front',[[90,173],[117,115],[189,85],[275,111],[313,167],[289,236],[187,260],[113,225],[90,173]]),
          ('three-right',[[111,171],[136,108],[206,93],[283,120],[303,173],[265,236],[191,260],[129,224],[111,171]]),
          ('right',[[140,175],[164,120],[206,107],[262,148],[270,201],[232,241],[177,243],[140,175]]),
        )): stroke(name,101+n,coords)
        rect('front').locator('[data-sheet-pick]').click()
        page.locator('#component-studio-save-turn').click()
        page.locator('#component-studio-dialog').wait_for(state='hidden')
        if page.locator('#inspector-panel.open #close-inspector').is_visible():
            page.locator('#inspector-panel.open #close-inspector').click()
        key=page.evaluate("""()=>Object.keys(localStorage).filter(k=>k.startsWith('mandarinita-editor-project-v1:')).find(k=>JSON.parse(localStorage.getItem(k)).customComponents?.length)""")
        assert key
        def draft():
            return page.evaluate("(key)=>JSON.parse(localStorage.getItem(key))",key)
        before=draft()
        assert len(before['panels'])==1
        assert before['panels'][0]['items'][0]['characterTurn']['angle']=='front'
        page.locator('#open-animation').click()
        a=lambda k:page.locator(f'[data-a="{k}"]')
        expect(a('board-cels')).to_be_enabled()
        turn=a('turn')
        expect(turn).to_be_visible()
        turn.locator('summary').click()
        expect(a('turn-item')).to_have_value(before['panels'][0]['items'][0]['id'])
        a('turn-end').select_option('right')
        assert a('turn-route').inner_text().count('→')==2
        expect(page.locator('[data-lane=panel] .anim-turn-mark')).to_have_count(2)
        a('board-undo').click()
        expect(a('turn-end')).to_have_value('')
        a('board-redo').click()
        expect(a('turn-end')).to_have_value('right')
        expect(a('shot')).to_have_text('Viñeta 1')
        assert page.locator('.anim-dialog').evaluate('d=>d.scrollWidth<=d.clientWidth+1')
        a('close').click()
        page.locator('#open-animation').click()
        turn.locator('summary').click()
        expect(a('turn-end')).to_have_value('right')
        page.get_by_role('tab',name='Salida',exact=True).click()
        page.get_by_role('button',name='GIF animado',exact=True).click()
        a('video').click()
        expect(a('video-status')).to_contain_text('GIF listo',timeout=21000)
        with page.expect_download() as output:
            a('download-video').click()
        with Image.open(output.value.path()) as gif:
            frames=[f.convert('RGB') for f in ImageSequence.Iterator(gif)]
        assert len(frames)>=36,len(frames)
        first,second,third=frames[4],frames[17],frames[30]
        assert all(ImageChops.difference(x,y).getbbox() for x,y in ((first,second),(second,third),(first,third)))
        assert first.getpixel((15,370))==second.getpixel((15,370))==third.getpixel((15,370))
        assert before==draft(),'The montage rewrote the original vignette'
        assert not errors and not writes,(errors,writes)
        print(f'PASS {width}x{height}: authored sheet → one vignette → undo/persist → three distinct GIF poses',flush=True)
        context.close()
