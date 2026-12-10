"""Exercise on-canvas character and scene gyros in routed fixture projects."""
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
        for n,(name,coords) in enumerate((
          ('front',[[90,173],[117,115],[189,85],[275,111],[313,167],[289,236],[187,260],[113,225],[90,173]]),
          ('right',[[140,175],[164,120],[206,107],[262,148],[270,201],[232,241],[177,243],[140,175]]),
          ('back',[[98,175],[119,122],[201,92],[280,126],[304,195],[265,235],[187,259],[114,216],[98,175]]),
          ('left',[[232,106],[275,149],[278,198],[236,233],[166,240],[129,205],[136,145],[182,112],[232,106]]),
          ('high',[[101,186],[135,145],[208,131],[275,152],[301,187],[267,218],[201,233],[137,215],[101,186]]),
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
        def items():
            return {x['id']:x for x in draft()['panels'][0]['items']}
        def named():
            return {item['name']:item for item in items().values()}
        def signature(ids):
            return {key:tuple(items()[key].get(prop) for prop in ('x','y','w','h','rotation','locked','name')) for key in ids}
        def drawn(name):
            return named()[name].get('characterTurn',{}).get('angle')
        def placed(name):
            return page.locator('.artboard-canvas').first.locator('.placed[data-id="'+named()[name]['id']+'"]')
        def select(name):
            placed(name).click()
            page.locator('.artboard-canvas .placed.selected[data-id="'+named()[name]['id']+'"]').wait_for()
        def settle(angle,name):
            page.wait_for_function("""([key,angle,name])=>JSON.parse(localStorage.getItem(key)).panels[0].items.find(x=>x.name===name)?.characterTurn?.angle===angle""" ,arg=[key,angle,name])
        installed=draft()
        first=installed['panels'][0]['items'][0]
        first.update(id='qa-front',name='Personaje de frente',x=130,y=115)
        other=dict(first,id='qa-right',name='Personaje de perfil',x=385,y=225)
        other['characterTurn']=dict(first['characterTurn'],angle='right')
        locked=dict(first,id='qa-locked',name='Capa bloqueada',x=350,y=25,locked=True)
        untagged=dict(first,id='qa-static',name='Pieza sin giros',x=134,y=482)
        untagged.pop('characterTurn',None)
        installed['panels'][0]['items']=[first,other,locked,untagged]
        installed['selected']=None
        page.evaluate("([key,draft])=>localStorage.setItem(key,JSON.stringify(draft))",[key,installed])
        page.reload(wait_until='domcontentloaded')
        page.locator('.project-card-open').first.click()
        final_signature=signature(['qa-front','qa-right','qa-locked','qa-static'])
        def in_view(selector):
            box=page.locator(selector).bounding_box()
            assert box and box['x']>=-1 and box['y']>=-1 and box['x']+box['width']<=width+1 and box['y']+box['height']<=height+1,(width,selector,box)
            return box
        object_toggle=page.locator('#character-gyro-toggle')
        object_pad=page.locator('#character-gyro-pad')
        scene_toggle=page.locator('#scene-turn-toggle')
        scene_pad=page.locator('#scene-turn-pad')
        def gesture(pad,dx,dy=0):
            bb=pad.bounding_box()
            sx=bb['x']+min(bb['width']*.32,42)
            sy=bb['y']+bb['height']*.54
            page.mouse.move(sx,sy)
            page.mouse.down()
            page.mouse.move(sx+dx,sy+dy,steps=6)
        def art(name):
            return placed(name).locator(':scope > img').get_attribute('src')
        select('Personaje de frente')
        object_toggle.wait_for()
        assert not object_pad.is_visible()
        in_view('#character-gyro-toggle')
        object_toggle.click()
        object_pad.wait_for()
        in_view('#character-gyro-pad')
        before=art('Personaje de frente')
        gesture(object_pad,68)
        page.wait_for_function("(before)=>document.querySelector('.placed[data-id=qa-front] > img')?.getAttribute('src')!==before",arg=before)
        assert drawn('Personaje de frente')=='front' and drawn('Personaje de perfil')=='right'
        page.mouse.up()
        settle('right','Personaje de frente')
        assert signature(final_signature)==final_signature
        if os.getenv('MAND_GYRO_SCREENSHOTS'): page.screenshot(path=f'/tmp/mand-gyro-character-{width}.png',animations='disabled')
        page.keyboard.press('Escape')
        page.locator('#undo').click()
        settle('front','Personaje de frente')
        assert drawn('Personaje de perfil')=='right'
        scene_toggle.click()
        scene_pad.wait_for()
        in_view('#scene-turn-pad')
        assert not object_pad.is_visible()
        shared=scene_pad.evaluate('(p)=>2*Math.max(15,Math.min(30,p.clientWidth/10))')
        startA=art('Personaje de frente')
        startB=art('Personaje de perfil')
        gesture(scene_pad,shared)
        page.wait_for_function("""([a,b])=>document.querySelector('.placed[data-id=qa-front] > img')?.getAttribute('src')!==a && document.querySelector('.placed[data-id=qa-right] > img')?.getAttribute('src')!==b""" ,arg=[startA,startB])
        assert drawn('Personaje de frente')=='front' and drawn('Personaje de perfil')=='right'
        if os.getenv('MAND_GYRO_SCREENSHOTS'): page.screenshot(path=f'/tmp/mand-gyro-scene-{width}.png',animations='disabled')
        page.mouse.up()
        settle('right','Personaje de frente')
        settle('back','Personaje de perfil')
        assert drawn('Capa bloqueada')=='front' and drawn('Pieza sin giros') is None
        assert signature(final_signature)==final_signature
        page.keyboard.press('Escape')
        page.locator('#undo').click()
        settle('front','Personaje de frente')
        settle('right','Personaje de perfil')
        scene_toggle.click()
        scene_pad.press('ArrowRight')
        assert scene_pad.get_attribute('aria-valuenow')=='45'
        assert art('Personaje de frente')==startA
        scene_pad.press('ArrowRight')
        page.wait_for_function("([a,b])=>document.querySelector('.placed[data-id=qa-front] > img')?.getAttribute('src')!==a && document.querySelector('.placed[data-id=qa-right] > img')?.getAttribute('src')!==b",arg=[startA,startB])
        page.keyboard.press('Escape')
        assert not scene_pad.is_visible()
        assert art('Personaje de frente')==startA and art('Personaje de perfil')==startB
        assert drawn('Personaje de frente')=='front' and drawn('Personaje de perfil')=='right'
        assert not errors and not writes,(errors,writes)
        print(width,'interactive character and scene, instant staged visual change, one undo, locked/static unchanged PASS',flush=True)
        context.close()
    browser.close()
