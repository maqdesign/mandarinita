"""All requests offline. CDP trusted touch and WebKit TouchEvent ordering fixtures."""
import mimetypes
import os
from pathlib import Path
from urllib.parse import urlparse

from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[1]


def run(browser,width,height,cdp=False):
    ctx=browser.new_context(viewport={'width':width,'height':height},has_touch=True,is_mobile=width<600,service_workers='block')
    page=ctx.new_page()
    writes,errors=[],[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    def serve(r):
        u=urlparse(r.request.url)
        if u.scheme in ('data','blob'):return r.continue_()
        if u.hostname!='taller.test':return r.abort()
        if r.request.method!='GET':
            writes.append(u.path)
            return r.abort()
        if u.path=='/api/auth/session':return r.fulfill(json={'configured':False,'user':None})
        if u.path.startswith('/api/'):return r.fulfill(status=503,json={})
        p=ROOT/('editor.html' if u.path=='/editor' else u.path.lstrip('/'))
        if not p.is_file():return r.fulfill(status=404)
        return r.fulfill(path=str(p),content_type=mimetypes.guess_type(p)[0] or 'application/octet-stream')
    ctx.route('**/*',serve)
    page.goto('https://taller.test/editor')
    page.locator('#new-project').click()
    page.locator('[data-content-type="episode"]').click()
    page.locator('[data-template="carousel"]').click()
    page.locator('#episode-template-form button[type="submit"]').click()

    def click(selector):page.locator(selector).evaluate('el=>el.click()')
    board=page.locator('.artboard-canvas[data-panel-index="0"]')
    stage=page.locator('#stage-wrap')
    stage_view=lambda:stage.bounding_box()
    main_view=lambda:board.bounding_box()

    page.evaluate("""() => {
      const view=document.querySelector('#stage-wrap');
      const board=()=>document.querySelector('.artboard-canvas[data-panel-index="0"]');
      const frame=()=>board().closest('.artboard-frame');
      const contacts=new Map();let stamp=100000;
      const touch=(kind,id,x,y,target='frame')=>{
        const hit=(target==='view'?view:frame());
        const record={identifier:id,clientX:x,clientY:y,touchType:'direct',target:hit,radiusX:7};
        if(kind==='touchend'||kind==='touchcancel')contacts.delete(id);
        else contacts.set(id,record);
        const ev=new Event(kind,{bubbles:true,cancelable:true});
        Object.defineProperties(ev,{touches:{value:[...contacts.values()]},changedTouches:{value:[record]},timeStamp:{value:stamp+=14}});
        hit.dispatchEvent(ev);
      };
      const pointer=(kind,id,x,y,{type='touch',target='frame'}={})=>{
        const hit=target==='view'?view:target==='board'?board():frame();
        const ev=new PointerEvent(kind,{bubbles:true,cancelable:true,button:0,pointerId:id,
          isPrimary:id!==82,pointerType:type,pressure:.5,clientX:x,clientY:y});
        Object.defineProperty(ev,'timeStamp',{value:stamp+=14});
        hit.dispatchEvent(ev);
      };
      window.fixture={touch,pointer,frame,board};
    }""")
    def sim_t(kind,id,x,y,target='frame'):
        page.evaluate('args=>fixture.touch(...args)',[kind,id,x,y,target])
    def sim_p(kind,id,x,y,target='frame',type='touch'):
        page.evaluate('([kind,id,x,y,target,type])=>fixture.pointer(kind,id,x,y,{target,type})',[kind,id,x,y,target,type])
    def center(box):return box['x']+box['width']/2,box['y']+box['height']/2

    # Native events alone pan continuously from the drawing's frame. Competing
    # pointer samples and lost capture must not move or stop that native pan.
    before=main_view()
    x,y=center(before)
    sim_t('touchstart',1,x,y)
    sim_p('pointerdown',81,x,y)
    sim_t('touchmove',1,x+12,y-9)
    sim_p('lostpointercapture',81,x+12,y-9)
    sim_p('pointermove',81,x+110,y+100)
    sim_t('touchmove',1,x+47,y-22)
    sim_t('touchmove',1,x+68,y-35)
    sim_t('touchend',1,x+68,y-35)
    sim_p('pointerup',81,x+68,y-35)
    after=main_view()
    assert abs(after['x']-before['x']-68)<3 and abs(after['y']-before['y']+35)<3,(before,after)
    click('#fit')

    # Pointer-only fallback must not stop when the implicit capture on the
    # original descendant is lost during a transfer to #stage-wrap.
    before=main_view()
    x,y=center(before)
    sim_p('pointerdown',81,x,y)
    sim_p('pointermove',81,x+12,y-7)
    sim_p('lostpointercapture',81,x+12,y-7,'board')
    sim_p('pointermove',81,x+67,y-33)
    sim_p('pointerup',81,x+67,y-33)
    after=main_view()
    assert abs(after['x']-before['x']-67)<4 and abs(after['y']-before['y']+33)<4,(before,after)
    click('#fit')

    # Native pasteboard + frame contacts form one group even with no exact
    # artwork target or late/cancelled pointer input.
    x,y=center(main_view())
    w=main_view()['width']
    sim_t('touchstart',1,x-30,y,'view')
    sim_t('touchstart',2,x+30,y,'frame')
    sim_p('pointerdown',81,x-30,y,'view')
    sim_p('pointercancel',81,x-30,y,'view')
    sim_t('touchmove',1,x-46,y-12,'view')
    sim_t('touchmove',2,x+61,y+17,'frame')
    sim_t('touchend',1,x-46,y-12,'view')
    freeze=main_view()
    sim_t('touchmove',2,x+86,y+26,'frame')
    sim_t('touchend',2,x+86,y+26,'frame')
    assert freeze['width']>w*1.4,(w,freeze)
    assert abs(main_view()['x']-freeze['x']-25)<3,(freeze,main_view())
    click('#fit')

    # Native taps have no dependence on PointerEvents from the artwork.
    click('#toggle-draw')
    x,y=center(main_view())
    for delta in (0,24):
        sim_p('pointerdown',90,x-50+delta,y-31,'board','pen')
        sim_p('pointermove',90,x-44+delta,y-12,'board','pen')
        sim_p('pointerup',90,x-40+delta,y-4,'board','pen')
    count=lambda:board.locator(':scope > .placed.drawing').count()
    assert count()==2
    click('#toggle-draw')
    sim_t('touchstart',1,x-28,y,'view')
    sim_t('touchstart',2,x+28,y,'frame')
    sim_t('touchend',1,x-28,y,'view')
    assert count()==2
    sim_t('touchend',2,x+28,y,'frame')
    assert count()==1
    sim_t('touchstart',1,x-34,y,'view')
    sim_t('touchstart',2,x,y,'frame')
    sim_t('touchstart',3,x+34,y,'frame')
    sim_t('touchend',3,x+34,y,'frame')
    sim_t('touchend',1,x-34,y,'view')
    assert count()==1
    sim_t('touchend',2,x,y,'frame')
    assert count()==2

    if cdp:
        client=ctx.new_cdp_session(page)
        def send(kind,*points):
            client.send('Input.dispatchTouchEvent',{'type':kind,'touchPoints':[
              {'id':i+1,'x':x,'y':y,'radiusX':5,'radiusY':5} for i,(x,y) in enumerate(points)]})
        def near_center(offsets=((0,0),)):
            x,y=center(main_view());r=stage_view()
            x=min(max(x,r['x']+75),r['x']+r['width']-90)
            y=min(max(y,r['y']+75),r['y']+r['height']-90)
            for dy in (0,-20,20,-55,55,-80,80):
                for dx in (0,18,-18,35,-35):
                    ok=page.evaluate("points=>points.every(([x,y])=>{const el=document.elementFromPoint(x,y);return !!(el?.closest('#stage-wrap')&&!el?.closest('.placed,button,input,textarea,select,a'));})",[[x+dx+ox,y+dy+oy] for ox,oy in offsets])
                    if ok:return x+dx,y+dy
            raise AssertionError(('No unobscured point in the work surface',x,y,r))
        before=main_view()
        x,y=near_center()
        send('touchStart',(x,y))
        for d in (12,20,29,48,63):send('touchMove',(x+d,y-4-d/3))
        send('touchEnd')
        assert abs(main_view()['x']-before['x']-63)<4,(before,main_view(),page.evaluate("([x,y])=>document.elementFromPoint(x,y)?.outerHTML.slice(0,300)",[x,y]))
        click('#fit')
        x,y=near_center()
        w=main_view()['width']
        send('touchStart',(x-23,y))
        send('touchStart',(x-23,y),(x+23,y))
        send('touchMove',(x-40,y-11),(x+46,y+20))
        send('touchMove',(x-45,y-16),(x+57,y+22))
        send('touchEnd')
        assert main_view()['width']>w*1.2
        click('#fit')
        page.evaluate("() => {\n          window.touchLog=[];\n          for(const type of ['touchstart','touchmove','touchend','touchcancel']){\n            window.addEventListener(type,e=>touchLog.push([e.type,Math.round(e.timeStamp),[...e.touches].map(t=>[t.identifier,t.target?.className,t.radiusX,t.touchType])]),{capture:true,passive:true});\n          }\n        }")
        for n,wanted in ((2,1),(3,2)):
            x,y=near_center([(-18+i*18,0) for i in range(n)])
            points=[(x-18+i*18,y) for i in range(n)]
            for k in range(1,n+1):send('touchStart',*points[:k])
            send('touchEnd')
            assert count()==wanted,(n,count(),page.evaluate('window.touchLog'))
    assert not errors and not writes,(errors,writes)
    print(f'{browser.browser_type.name} {width}×{height}: native-only pan, lost capture fallback, frame pinch and taps PASS',flush=True)
    ctx.close()


with sync_playwright() as p:
    browser=p.webkit.launch(executable_path=os.environ.get('WEBKIT_EXECUTABLE'))
    for viewport in ((390,844),(820,1180),(1440,900)):run(browser,*viewport)
    browser.close()
    if executable:=os.environ.get('CHROMIUM_EXECUTABLE'):
        browser=p.chromium.launch(executable_path=executable,args=['--no-sandbox'])
        for viewport in ((390,844),(820,1180)):run(browser,*viewport,cdp=True)
        browser.close()
