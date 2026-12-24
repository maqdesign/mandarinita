"""Verify default Pluma and explicit empty editable layers in both workspaces."""
import mimetypes
import os
from pathlib import Path
from urllib.parse import urlparse

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
STROKE = """(el, n) => {
 const svg=el.getScreenCTM?.(), box=el.getBoundingClientRect(), x=80+n*12, y=95+n*15;
 const point=(i)=>svg?new DOMPoint(x+i*35,y+i*20).matrixTransform(svg):
    {x:box.left+(x+i*35)*box.width/600,y:box.top+(y+i*20)*box.width/600};
 ['pointerdown','pointermove','pointerup'].forEach((type,i)=>{
    const p=point(i);
    el.dispatchEvent(new PointerEvent(type,{bubbles:true,cancelable:true,isPrimary:true,pointerType:'pen',
      pointerId:80+n,button:type==='pointermove'?-1:0,buttons:i===2?0:1,pressure:.2+i*.24,clientX:p.x,clientY:p.y}));
 });
}"""

with sync_playwright() as pw:
    browser=pw.webkit.launch(executable_path=os.environ.get('WEBKIT_EXECUTABLE'))
    for width,height in [(390,844),(820,1180),(1440,900)]:
        ctx=browser.new_context(viewport={'width':width,'height':height},is_mobile=width<900,has_touch=width<900,service_workers='block')
        errors=[];writes=[]
        def route(r):
            u=urlparse(r.request.url)
            if r.request.method!='GET':
                writes.append(u.path);return r.abort()
            if u.netloc!='taller.test':return r.abort()
            if u.path=='/api/auth/session':return r.fulfill(json={'configured':False,'user':None})
            if u.path.startswith('/api/'):return r.fulfill(status=503,json={})
            file=ROOT/('editor.html' if u.path=='/editor' else u.path.lstrip('/'))
            if not file.is_file():return r.fulfill(status=404)
            return r.fulfill(path=file,content_type=mimetypes.guess_type(file)[0] or 'application/octet-stream')
        ctx.route('**/*',route)
        page=ctx.new_page();page.on('pageerror',lambda e:errors.append(str(e)));page.set_default_timeout(12000)
        page.goto('https://taller.test/editor')
        page.locator('#new-project').click()
        page.locator('[data-content-type="episode"]').click()
        page.locator('[data-template="carousel"]').click()
        page.locator('#episode-template-form button[type="submit"]').click()
        page.locator('#toggle-draw').click()
        assert page.locator('#brush-calligraphy').get_attribute('aria-pressed')=='true'
        default=page.locator('#draw-toolbar .ink-color-trigger')
        assert default.evaluate("el=>getComputedStyle(el.firstElementChild).backgroundColor")=='rgb(85, 80, 77)'
        default.click()
        assert page.get_by_role('button',name='Color: Negro',exact=True).get_attribute('data-color')=='#000000'
        page.keyboard.press('Escape')
        layers=page.locator('.artboard-canvas[data-panel-index="0"] .placed.drawing')
        layer_button=page.locator('#draw-new-layer')
        layer_button.click()
        assert layers.count()==1 and layers.locator('[data-ink-trace]').count()==0
        selector=layers.first.get_attribute('data-id')
        page.locator('#draw-undo').click();assert layers.count()==0
        page.locator('#draw-redo').click();assert layers.count()==1 and layers.first.get_attribute('data-id')==selector
        page.locator('#group-drawing').click()
        board=page.locator('.artboard-canvas[data-panel-index="0"]')
        board.evaluate(STROKE,1);board.evaluate(STROKE,2)
        assert layers.count()==1 and layers.locator('[data-ink-trace]').count()==2
        assert layers.first.get_attribute('data-id')==selector
        assert layers.locator('[data-ink-trace]').first.get_attribute('fill')=='#55504D'
        page.locator('#end-drawing-object').click()
        board.evaluate(STROKE,3);assert layers.count()==2
        studio=page.locator('#open-component-studio')
        if not studio.is_visible():page.locator('#mobile-library').click()
        studio.click()
        assert page.locator('#component-brush-calligraphy').get_attribute('aria-pressed')=='true'
        dialog=page.get_by_role('dialog',name='Taller de piezas')
        assert dialog.locator('.ink-color-trigger').evaluate("el=>getComputedStyle(el.firstElementChild).backgroundColor")=='rgb(85, 80, 77)'
        studio_layers=dialog.locator('#component-studio-layer-stack > g[data-layer-id]')
        assert studio_layers.count()==1
        dialog.locator('#component-studio-new-layer').click()
        assert studio_layers.count()==2 and studio_layers.last.locator('[data-ink-trace]').count()==0
        dialog.locator('#component-studio-undo-stroke').click();assert studio_layers.count()==1
        dialog.locator('#component-studio-redo-stroke').click();assert studio_layers.count()==2
        dialog.locator('#component-studio-canvas').evaluate(STROKE,4)
        assert studio_layers.first.locator('[data-ink-trace]').count()==0
        assert studio_layers.last.locator('[data-ink-trace]').first.get_attribute('fill')=='#55504D'
        assert not errors and not writes,(errors,writes)
        print(f'{width}px: default nib and official contour, empty layers, undo/redo and grouped traces on both canvases.')
        ctx.close()
    browser.close()
