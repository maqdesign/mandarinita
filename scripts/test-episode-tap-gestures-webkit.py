"""Exercise episode undo/redo via touch events at mobile/tablet/desktop sizes, without live requests."""
import mimetypes
import os
from pathlib import Path
from urllib.parse import urlparse

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
ORIGIN = 'https://mandarinita.art'
BOARD = '.artboard-canvas[data-panel-index="0"]'
BOOTSTRAP = """selector => {
  let stamp=1000;
  const board=()=>document.querySelector(selector);
  const position=(x,y)=>{const b=board().getBoundingClientRect();return {x:b.left+b.width*x,y:b.top+b.height*y}};
  const active = new Map(), actions = [];
  ['undo','redo'].forEach(id=>document.getElementById(id).addEventListener('click',()=>actions.push(id)));
  function send(type,id,p,t='touch',primary=false){
    const event=new PointerEvent(type,{pointerId:id,pointerType:t,button:0,isPrimary:primary,
      bubbles:true,cancelable:true,pressure:type==='pointerup'?0:.5,clientX:p.x,clientY:p.y});
    Object.defineProperty(event,'timeStamp',{value:++stamp*10});
    board().dispatchEvent(event);
  }
  function native(type,id,changed){
    const sample=(identifier,{x,y,radius=8})=>({identifier,clientX:x,clientY:y,touchType:'direct',radiusX:radius});
    const touches=[...active].map(([identifier,p])=>sample(identifier,p));
    const event=new Event(type,{bubbles:true,cancelable:true});
    Object.defineProperties(event,{touches:{value:touches},changedTouches:{value:[sample(id,changed)]},timeStamp:{value:stamp*10}});
    board().dispatchEvent(event);
  }
  window.st = {
    actions,
    begin(id,x,y,radius=8) {
      const p={...position(x,y),radius},primary=!active.size;
      active.set(id,p);send('pointerdown',id,p,'touch',primary);native('touchstart',id,p);
    },
    move(id,dx,dy) {
      const point=active.get(id),p={x:point.x+dx,y:point.y+dy};
      active.set(id,p);send('pointermove',id,p);native('touchmove',id,p);
    },
    end(id,cancelled=false){
      const p=active.get(id);send(cancelled?'pointercancel':'pointerup',id,p);active.delete(id);native(cancelled?'touchcancel':'touchend',id,p);
    },
    dropPointer(id){send('pointercancel',id,active.get(id));},
    tap(n,mode) {
      for(let i=1;i<=n;i++)this.begin(i,.17+.14*i,.48);
      if(mode==='jitter')this.move(2,2,1);
      if(mode==='long')stamp+=60;
      if(mode==='cancel'){this.end(n,true);n--;}
      for(let i=n;i>=1;i--)this.end(i);
    },
    pen(type,x,y,id=90){send(type,id,position(x,y),'pen',true);},
    ink:(x,y)=>{const a=position(x,y),b=position(x+.09,y+.1);send('pointerdown',90,a,'pen',true);send('pointermove',90,b,'pen',true);send('pointerup',90,b,'pen',true);},
    count:()=>document.querySelectorAll(selector+' > .placed.drawing').length,
    zoom:()=>document.getElementById('zoom-label').textContent,
    saved:()=>localStorage.getItem(Object.keys(localStorage).find(key=>key.startsWith('mandarinita-editor-project-v1:')))
  };
}"""

def check(browser, label, options):
    context=browser.new_context(**options,service_workers='block')
    writes, errors = [], []
    def route(handler):
        request=handler.request
        url=urlparse(request.url)
        if url.scheme in ('data','blob'):
            return handler.continue_()
        if request.method!='GET':
            writes.append(request.url)
            return handler.abort()
        if url.hostname!='mandarinita.art':
            return handler.abort()
        if url.path=='/api/auth/session':
            return handler.fulfill(json={'configured':False,'user':None})
        if url.path.startswith('/api/') or url.path=='/instagram-qa':
            return handler.fulfill(status=503,json={'error':'Fixture only'})
        file=ROOT/('editor.html' if url.path=='/editor' else url.path.lstrip('/'))
        if file.is_file():
            return handler.fulfill(path=str(file),content_type=mimetypes.guess_type(file)[0] or 'application/octet-stream')
        return handler.fulfill(status=404)
    context.route('**/*',route)
    page=context.new_page()
    page.on('pageerror',lambda error:errors.append(str(error)))
    page.goto(ORIGIN+'/editor')
    page.locator('#new-project').click()
    if page.locator('[data-content-type="episode"]').is_visible():
        page.locator('[data-content-type="episode"]').click()
    page.locator('[data-template="carousel"]').click()
    page.locator('#episode-template-form button[type="submit"]').click()
    def click(selector):
        page.locator(selector).evaluate('(el)=>el.click()')
    click('#toggle-draw')
    click('#brush-pen')
    page.evaluate(BOOTSTRAP,BOARD)
    page.evaluate("() => {st.ink(.32,.49);st.ink(.62,.58);}")
    assert page.evaluate("st.count()")==2
    original_zoom=page.evaluate("st.zoom()")
    page.evaluate("st.tap(2,'jitter')")
    assert page.evaluate('[st.count(),st.actions,st.zoom()]')==[1,['undo'],original_zoom]
    page.evaluate("st.tap(3)")
    assert page.evaluate('[st.count(),st.actions,st.zoom()]')==[2,['undo','redo'],original_zoom]
    page.evaluate("""() => {
      st.tap(2,'long');st.tap(3,'cancel');st.tap(4);
      st.begin(20,.3,.5);st.end(20);st.begin(21,.5,.5);st.end(21);
    }""")
    assert page.evaluate('[st.count(),st.actions]')==[2,['undo','redo']]
    # Asymmetric pinch: the touch midpoint moves right while the artwork grows.
    # The same logical point must follow it without rebuilding any artboard.
    metrics = page.evaluate("""async selector => {
      const board=document.querySelector(selector);
      const anchor=()=>{const r=board.getBoundingClientRect();return r.left+r.width*.45;};
      const before=anchor(), widthBefore=board.getBoundingClientRect().width;
      st.begin(1,.3,.5);st.begin(2,.6,.5);st.move(1,-25,0);st.move(2,41,0);
      const immediate=board.getBoundingClientRect().width;
      await new Promise(requestAnimationFrame);
      const after=anchor(), widthAfter=board.getBoundingClientRect().width;
      st.move(1,5,0);st.move(2,5,0);
      await new Promise(requestAnimationFrame);
      const translated=anchor();
      st.move(2,4,0);
      st.end(2);st.end(1);
      return {before,after,translated,widthBefore,widthAfter,immediate,
        endWidth:board.getBoundingClientRect().width,sameBoard:board===document.querySelector(selector)};
    }""",BOARD)
    assert metrics['sameBoard'] and metrics['immediate']==metrics['widthBefore'],metrics
    assert metrics['endWidth']>metrics['widthAfter']>metrics['widthBefore'],metrics
    assert abs(metrics['after']-metrics['before']-8)<=2,metrics
    assert abs(metrics['translated']-metrics['after']-5)<=2,metrics
    assert page.evaluate('st.zoom()')!=original_zoom
    assert page.evaluate('[st.count(),st.actions]')==[2,['undo','redo']]
    click('#fit')
    click('#draw-touch-draw')
    page.evaluate("st.tap(2)")
    assert page.evaluate('[st.count(),st.actions]')==[1,['undo','redo','undo']]
    page.evaluate("st.tap(3)")
    assert page.evaluate('[st.count(),st.actions]')==[2,['undo','redo','undo','redo']]
    click('#eraser-tool')
    # The first finger lands over ink; it must not erase it before the second arrives
    # or change what the subsequent redo restores.
    page.evaluate("""() => {st.begin(1,.32,.49);st.move(1,2,1);st.begin(2,.48,.49);st.end(2);st.end(1);}""")
    assert page.evaluate('st.count()')==1
    page.evaluate("st.tap(3)")
    assert page.evaluate('[st.count(),st.actions]')==[2,['undo','redo','undo','redo','undo','redo']]
    before_eraser=page.evaluate("st.saved()")
    page.evaluate("""() => {st.begin(1,.32,.49);st.end(1,true)}""")
    assert page.evaluate('st.saved()')==before_eraser
    page.evaluate("""() => {st.begin(1,.32,.49);st.end(1)}""")
    assert page.evaluate('st.saved()')!=before_eraser # single finger still erases on confirmed release
    click('#brush-pen')
    n=page.evaluate('st.count()')
    page.evaluate("""() => {
      st.pen('pointerdown',.25,.15);
      st.begin(1,.4,.4);st.begin(2,.55,.4);st.begin(3,.7,.4);
      st.pen('pointermove',.32,.22);
      st.end(3);st.end(2);st.end(1);
      st.pen('pointerup',.35,.23);
    }""")
    assert page.evaluate('st.count()')==n+1
    assert page.evaluate('st.actions')==['undo','redo','undo','redo','undo','redo']
    click('#toggle-draw')
    before=page.evaluate('st.count()')
    page.evaluate("() => {st.begin(1,.35,.40);st.begin(2,.47,.40);st.end(1)}")
    assert page.evaluate('st.count()')==before
    page.evaluate("() => {st.move(2,18,0);st.end(2)}")
    assert page.evaluate('st.count()')==before, 'moving the last finger vetoes undo'
    page.evaluate("() => {st.begin(1,.35,.42);st.begin(2,.47,.42,36);st.end(1);st.end(2)}")
    assert page.evaluate('st.count()')==before, 'broad hand contact is not an undo tap'
    page.evaluate("() => {st.begin(1,.35,.40);st.move(1,11,1);st.begin(2,.47,.40);st.end(1);st.end(2)}")
    assert page.evaluate('st.count()')==before, 'an established pan is not undo'
    click('#fit')
    page.evaluate("() => {st.begin(1,.35,.40);st.begin(2,.47,.40);st.dropPointer(1);st.end(1);st.move(2,10,0);st.end(2)}")
    assert page.evaluate('[st.count(),st.actions.at(-1)]')==[before-1,'undo'], 'native release survives PointerEvent cancellation'
    page.evaluate("() => {st.begin(1,.30,.40);st.begin(2,.43,.40);st.begin(3,.57,.40);st.end(2);st.end(1)}")
    assert page.evaluate('st.count()')==before-1
    page.evaluate("st.end(3)")
    assert page.evaluate('[st.count(),st.actions.at(-1)]')==[before,'redo']

    if browser.browser_type.name=='chromium':
        # Browser-generated touch events confirm real PointerEvent/TouchEvent order.
        client=context.new_cdp_session(page)
        page.locator(BOARD).scroll_into_view_if_needed()
        box=page.locator(BOARD).bounding_box()
        y=box['y']+min(95,box['height']*.3)
        x=box['x']+min(45,box['width']*.2)
        n=page.evaluate('st.count()')
        def native_tap(count):
            points=[{'id':i,'x':x+20*i,'y':y} for i in range(count)]
            for active in range(1,count+1):
                client.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':points[:active]})
            client.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
        for mode in ['select','draw']:
            if mode=='draw':
                click('#toggle-draw')
            native_tap(2)
            assert page.evaluate('[st.count(),st.actions.at(-1)]')==[n-1,'undo'], mode
            native_tap(3)
            assert page.evaluate('[st.count(),st.actions.at(-1)]')==[n,'redo'], mode
    assert not errors and not writes,(errors,writes)
    print(label+': stationary 2/3 finger undo/redo, cancel/long/pinch/Pencil isolation, finger ink and eraser passed.',flush=True)
    context.close()

with sync_playwright() as playwright:
    browser=playwright.webkit.launch(executable_path=os.environ.get('WEBKIT_EXECUTABLE'))
    for label,options in [('iPhone',dict(playwright.devices['iPhone 13'])),
                          ('iPad',dict(playwright.devices['iPad Pro 11'])),
                          ('desktop',{'viewport':{'width':1440,'height':1050},'has_touch':True})]:
        check(browser,label,options)
    browser.close()
    if executable:=os.environ.get('CHROMIUM_EXECUTABLE'):
        browser=playwright.chromium.launch(executable_path=executable,args=["--no-sandbox"])
        check(browser,'Chromium native touch emulation',dict(playwright.devices['Pixel 7']))
        browser.close()
