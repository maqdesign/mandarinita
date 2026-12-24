"""Exercise selected Taller resize handles and local publication preview in WebKit."""
import io
import mimetypes
import os
from pathlib import Path
from urllib.parse import urlsplit

from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
SITE = "https://mandarinita.art"
TARGET = '#stage .artboard-canvas[data-panel-index="0"] .placed[data-id="resize-fixture"]'
SEED = """rotation => {
  const ids=JSON.parse(localStorage.getItem('mandarinita-editor-projects-v1'));
  const row=ids[0], key='mandarinita-editor-project-v1:'+row.id;
  const project=JSON.parse(localStorage.getItem(key));
  const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path fill="#ff00cc" d="M0 0h100v100H0z"/></svg>';
  const label='Cambio de tamaño QA';
  row.title=project.title=label;project.active=0;project.selected='resize-fixture';
  project.exportStyle='bleed';project.panels[0].backgroundColor='#123456';
  project.panels[0].items=[{id:'resize-fixture',type:'image',name:'Objeto de prueba',
    src:'data:image/svg+xml;base64,'+btoa(svg),x:465,y:172,w:110,h:110,rotation}];
  localStorage.setItem(key,JSON.stringify(project));
  localStorage.setItem('mandarinita-editor-projects-v1',JSON.stringify(ids));
}"""
GESTURE = """(handle,{dx,dy,rotation,stop}) => {
  const box=handle.getBoundingClientRect(),sx=box.x+box.width/2,sy=box.y+box.height/2;
  const scale=parseFloat(document.querySelector('#stage').style.getPropertyValue('--artboard-scale'));
  const rad=rotation*Math.PI/180, c=Math.cos(rad),s=Math.sin(rad);
  const x=sx+(dx*c-dy*s)*scale,y=sy+(dx*s+dy*c)*scale;
  const e=(type,clientX,clientY)=>new PointerEvent(type,{bubbles:true,cancelable:true,button:0,
    pointerType:'touch',pointerId:52,isPrimary:true,clientX,clientY});
  handle.dispatchEvent(e('pointerdown',sx,sy));
  window.dispatchEvent(e('pointermove',x,y));
  window.dispatchEvent(e(stop,x,y));
}"""
READ = """() => {const id=JSON.parse(localStorage.getItem('mandarinita-editor-projects-v1'))[0].id;
  return JSON.parse(localStorage.getItem('mandarinita-editor-project-v1:'+id)).panels[0].items[0]}"""


def check(browser, width, height, rotation):
    context=browser.new_context(viewport={"width":width,"height":height},has_touch=width<1200,
                                reduced_motion="reduce",service_workers="block")
    errors=[];writes=[]
    fallbacks=Path(os.environ.get("MAND_BASE",ROOT))

    def route_request(route):
        url=urlsplit(route.request.url)
        if url.scheme in ('data','blob'): return route.continue_()
        if route.request.method!='GET':
            writes.append(route.request.url)
            return route.abort()
        if url.netloc!='mandarinita.art': return route.abort()
        if url.path=='/api/auth/session':return route.fulfill(json={'configured':False,'user':None})
        if url.path.startswith('/api/'):return route.fulfill(status=503,json={'error':'Isolated test'})
        rel='editor.html' if url.path=='/editor' else url.path.lstrip('/')
        file=ROOT/rel
        if os.environ.get('MAND_RESIZE_BASELINE') and rel=='editor.js':
            file=Path(os.environ['MAND_RESIZE_BASELINE'])
        if not file.is_file(): file=fallbacks/rel
        if file.is_file(): return route.fulfill(path=str(file),content_type=mimetypes.guess_type(file)[0] or 'application/octet-stream')
        return route.fulfill(status=404)

    context.route('**/*',route_request)
    page=context.new_page()
    page.on('pageerror',lambda error:errors.append(str(error)))
    page.goto(SITE+'/editor')
    tap=lambda selector:page.locator(selector).evaluate('el=>el.click()')
    tap('#new-project')
    tap('[data-content-type="episode"]')
    page.locator('#episode-template-count').fill('1')
    tap('#episode-template-form button[type=submit]')
    page.locator('.artboard-canvas').wait_for()
    page.evaluate(SEED,rotation)
    page.reload()
    page.get_by_role('button',name='Abrir Cambio de tamaño QA').click()
    layer=page.locator(TARGET)
    layer.wait_for()
    tap(TARGET)
    handle=layer.locator('[data-resize-axis="corner"]')
    handle.wait_for()
    initial=page.evaluate(READ)
    assert initial['w']==110 and initial['rotation']==rotation

    # Start at the actual control; project a finger beyond the panel/viewport.
    handle.evaluate(GESTURE,{'dx':720,'dy':720,'rotation':rotation,'stop':'pointerup'})
    grown=page.evaluate(READ)
    assert grown['w']>600 and grown['h']>600,(grown['w'],grown['h'])
    assert grown['w']==grown['h'] and grown['rotation']==rotation
    # Same world location of the opposite (top left) corner.
    def fixed_corner(item):
        from math import cos,sin,radians
        a=radians(item['rotation']);w=item['w']/2;h=item['h']/2
        return item['x']+w-w*cos(a)+h*sin(a),item['y']+h-w*sin(a)-h*cos(a)
    assert all(abs(a-b)<.004 for a,b in zip(fixed_corner(initial),fixed_corner(grown)))

    # Cancellation after a resize restores exact geometry (including the moved anchor).
    handle.evaluate(GESTURE,{'dx':-90,'dy':-90,'rotation':rotation,'stop':'pointercancel'})
    assert page.evaluate(READ)==grown
    for name in ('left','top','width','height'):
        key={'left':'x','top':'y','width':'w','height':'h'}[name]
        actual=layer.evaluate('(el,key)=>parseFloat(el.style[key])',name)
        assert abs(actual-grown[key])<.004,(name,actual,grown[key])

    tap('#undo')
    assert page.evaluate(READ)==initial
    tap('#redo')
    assert page.evaluate(READ)==grown
    if not rotation:
        tap('#preview-export')
        preview=page.locator('#export-preview-pages img').first
        preview.wait_for()
        payload=preview.evaluate("""async img=>Array.from(new Uint8Array(await (await fetch(img.src)).arrayBuffer()))""")
        raster=Image.open(io.BytesIO(bytes(payload))).convert('RGB')
        w,h=raster.size
        assert (w,h)==(1080,1350),(w,h)
        edge=raster.getpixel((w-5,round(h*.56)))
        opposite=raster.getpixel((4,round(h*.56)))
        assert all(abs(a-b)<=2 for a,b in zip(edge,(255,0,204))) and all(abs(a-b)<=2 for a,b in zip(opposite,(18,52,86))),(edge,opposite)
    if not rotation and width>=1000:
        # Size entries are decimal and have no canvas or 4800-unit ceiling.
        if page.locator('#export-preview-dialog').is_visible(): tap('#export-preview-close')
        tap(TARGET)
        def number(selector,value):
            page.locator(selector).evaluate("(el,value)=>{el.value=value;el.dispatchEvent(new Event('change'));}",str(value))
        number('#p-w',12000.125)
        number('#p-h',.25)
        assert page.evaluate(READ)['w']==12000.125
        assert page.evaluate(READ)['h']==.25
        number('#p-w',0)
        assert page.evaluate(READ)['w']==12000.125
    assert not writes and not errors,(writes,errors)
    print(f'{width}×{height}, giro {rotation}°: rebasa el marco, conserva proporción/ancla, cancelación y deshacer/rehacer OK',flush=True)
    context.close()


with sync_playwright() as playwright:
    engine=os.environ.get('TALLER_ENGINE','webkit')
    browser=getattr(playwright,engine).launch(executable_path=os.environ.get('TALLER_BROWSER') or os.environ.get('WEBKIT_EXECUTABLE'))
    for args in [(1440,900,0),(1180,820,32),(390,844,0)]:
        check(browser,*args)
    browser.close()
