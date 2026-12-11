"""Exercise actual Taller controls in WebKit with local, disposable projects."""
import mimetypes
import os
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
ORIGIN = "https://mandarinita.art"
BOARD = '.artboard-canvas[data-panel-index="0"]'
STUDIO = '#component-studio-canvas'
TEST_JS = """() => {
  window.coords = (selector,x,y) => {
    const el=document.querySelector(selector), box=el.getBoundingClientRect();
    if(selector.startsWith('#'))return new DOMPoint(x,y).matrixTransform(el.getScreenCTM());
    return {x:box.left+x*box.width/600,y:box.top+y*box.width/600};
  };
  window.sendInk = (selector,type,clientX,clientY,pointerId=11,pointerType='pen',stamp=null) => {
    const e=new PointerEvent(type,{clientX,clientY,pointerId,pointerType,
      isPrimary:pointerId!==13&&pointerId!==14&&pointerId!==15,
      bubbles:true,cancelable:true,pressure:.65,button:0,buttons:type==='pointerup'?0:1});
    if(stamp!==null)Object.defineProperty(e,'timeStamp',{value:stamp});
    document.querySelector(selector).dispatchEvent(e);
  };
  window.line = (selector,points,hold=false) => {
    const loc=points.map(([x,y])=>coords(selector,x,y));
    loc.forEach(({x,y},i)=>sendInk(selector,i===0?'pointerdown':'pointermove',x,y));
    if(!hold)sendInk(selector,'pointerup',loc.at(-1).x,loc.at(-1).y);
  };
  window.gesture = (selector,sequence) => {
    const clock=performance.now(), {x,y}=coords(selector,120,120);
    for(const [verb,id,t,dx=0,dy=0] of sequence)sendInk(selector,'pointer'+verb,x+id*18+dx,y+dy,id,'touch',clock+t);
  };
}"""


def run(browser, viewport):
    context = browser.new_context(viewport=viewport, has_touch=True, service_workers='block')
    writes, errors = [], []

    def route_request(route):
        url = urlsplit(route.request.url)
        if url.scheme in ('data', 'blob'):
            return route.continue_()
        if route.request.method != 'GET':
            writes.append(route.request.url)
            return route.abort()
        if url.netloc != 'mandarinita.art':
            return route.abort()
        if url.path == '/api/auth/session':
            return route.fulfill(json={'configured': False, 'user': None})
        if url.path.startswith('/api/'):
            return route.fulfill(status=503, json={'error': 'Local test'})
        file = ROOT / ('editor.html' if url.path == '/editor' else url.path.lstrip('/'))
        if os.getenv('PENCIL_BASELINE') and file.name == 'editor.js':
            file = ROOT / 'editor.baseline.js'
        if file.is_file():
            return route.fulfill(path=file,content_type=mimetypes.guess_type(file)[0] or 'application/octet-stream')
        return route.fulfill(status=404)

    context.route('**/*',route_request)
    page=context.new_page()
    page.on('pageerror',lambda error:errors.append(str(error)))
    page.goto(ORIGIN+'/editor')
    tap=lambda selector:page.locator(selector).evaluate('el=>el.click()')
    tap('#new-project')
    tap('[data-content-type="episode"]')
    page.locator('#episode-template-count').fill('1')
    page.locator('#episode-template-form button[type=submit]').click()
    page.locator(BOARD).wait_for()
    tap('#toggle-draw')
    page.evaluate(TEST_JS)
    tap('#brush-pen')
    # Short overlap at the join, as when tracing past the start by hand.
    page.evaluate("""board=>line(board,Array.from({length:73},(_,i)=>{
        const angle=i/70*Math.PI*2;return [270+54*Math.cos(angle),230+54*Math.sin(angle)];
    }))""",BOARD)
    assert page.locator(BOARD+' .placed.drawing').count()==1,errors
    button=page.locator('#draw-toolbar .ink-color-trigger')
    button.evaluate("el=>el.click()")
    swatch=page.locator('#color-palette [data-color="#607D3B"]')
    swatch.wait_for()
    page.wait_for_timeout(100)
    # Start on the visible palette; drop on the contour. No brush change.
    start=swatch.bounding_box()
    xy=page.evaluate("board=>coords(board,270,230)",BOARD)
    page.mouse.move(start['x']+start['width']/2,start['y']+start['height']/2)
    page.mouse.down()
    page.mouse.move(xy['x'],xy['y'],steps=12)
    page.mouse.up()
    records=lambda:page.evaluate("""() => {const key=Object.keys(localStorage).find(k=>k.startsWith('mandarinita-editor-project-v1:'));
      return JSON.parse(localStorage.getItem(key)).panels[0].items.filter(item=>item.type==='drawing');}""")
    stroke=records()[0]['strokes'][0]
    assert stroke.get('bucketFill')=='#607D3B',stroke.get('bucketFill')
    assert stroke.get('bucketRange'), 'An overlapping outline should use only the closed loop'
    assert page.locator('#brush-pen').get_attribute('aria-pressed')=='true'
    assert page.locator(BOARD+' path[fill="#607D3B"]').count(), 'Visible fill'
    tap('#undo')
    assert not records()[0]['strokes'][0].get('bucketFill')

    if not page.locator('#open-component-studio').is_visible():
        tap('#mobile-library')
    tap('#open-component-studio')
    page.locator(STUDIO).wait_for()
    trace=page.locator('#component-studio-layer-stack [data-ink-trace]')
    tap('#component-brush-pen')
    page.evaluate("s=>line(s,[[60,150],[220,150],[290,150]])",STUDIO)
    assert trace.count()==1,errors
    undo_seq=[['down',12,0],['down',13,52],['move',13,85,10],['up',12,110],['up',13,145,10]]
    page.evaluate("([s,q])=>gesture(s,q)",[STUDIO,undo_seq])
    assert trace.count()==0, 'A small finger drift must not eat undo'
    redo_seq=[['down',12,0],['down',13,40],['down',14,80],['up',12,110],['up',13,125],['up',14,140]]
    page.evaluate("([s,q])=>gesture(s,q)",[STUDIO,redo_seq])
    assert trace.count()==1, 'A three-finger tap must redo once'
    # Four fingers with staggered release/reentry cannot be mistaken for undo.
    invalid=[['down',12,0],['down',13,30],['down',14,60],['down',15,90],
             ['up',12,125],['up',13,135],['up',14,145],['down',12,155],['up',12,165],['up',15,175]]
    page.evaluate("([s,q])=>gesture(s,q)",[STUDIO,invalid])
    assert trace.count()==1, 'Four contacts are neither undo nor redo'
    tap('#component-brush-eraser')
    tap('#component-studio-dialog [data-erase-as="stroke"]')
    page.evaluate("s=>line(s,[[150,104],[150,190]],true)",STUDIO)
    page.wait_for_function("!document.querySelector('#component-studio-layer-stack [data-ink-trace]')")
    page.evaluate("s=>{const {x,y}=coords(s,150,190);sendInk(s,'pointerup',x,y)}",STUDIO)
    tap('#component-studio-undo-stroke')
    assert trace.count()==1, 'Live erasing should commit one undo'
    assert not writes and not errors,(writes,errors)
    print(f'{viewport}: drag fill / loop overlap / undo; Studio two/three fingers and live eraser PASS',flush=True)
    context.close()


with sync_playwright() as p:
    browser=p.webkit.launch(executable_path=os.getenv('WEBKIT_EXECUTABLE'))
    for width,height in [(1440,900),(1180,820),(390,844)]:
        run(browser,{'width':width,'height':height})
