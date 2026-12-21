"""Public-reader swipe through the real dialog with isolated sample episodes."""
import mimetypes
import os
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
ORIGIN = 'https://mandarinita.art'
STAGE = '.reader-stage'
DEFAULT_EPISODE = 'ep-swipe-qa'
COLORS = ['#f8dba3', '#bdd495', '#a2d5da']

INPUT = """() => {
  window.swipeEvent=(type,dx,dy,time,id=21)=>{
    const stage=document.querySelector('.reader-stage');
    const rect=stage.querySelector('.reader-image-viewport').getBoundingClientRect();
    const event=new PointerEvent(type,{bubbles:true,cancelable:true,pointerType:'touch',
      pointerId:id,isPrimary:id===21,button:0,buttons:type==='pointerup'?0:1,
      clientX:rect.left+rect.width*.5+dx,clientY:rect.top+rect.height*.5+dy});
    Object.defineProperty(event,'timeStamp',{value:time});
    stage.dispatchEvent(event);
  };
}"""


def run(browser, viewport, reduced=False):
    ctx = browser.new_context(viewport=viewport, has_touch=True,
                              reduced_motion='reduce' if reduced else 'no-preference',
                              service_workers='block')
    errors, writes, pending = [], [], []
    hold = [True]

    def episode(id, number, length):
        return dict(id=id, episodeNumber=number, title={'es': id, 'en': id},
                    status='published', complete=True, type='comic',
                    panels=[dict(order=i,src=f'assets/swipe-qa/{number}/{i}.png',
                                 alt={'es': f'Viñeta {i}', 'en': f'Panel {i}'}) for i in range(1,length+1)])

    def svg(target, index):
        return target.fulfill(content_type='image/svg+xml',body=f'<svg xmlns="http://www.w3.org/2000/svg" width="640" height="640"><rect width="640" height="640" fill="{COLORS[index-1]}"/><text x="320" y="350" text-anchor="middle" font-size="72">{index}</text></svg>')

    def route_request(route):
        url=urlsplit(route.request.url)
        if url.scheme in ('data','blob'):
            return route.continue_()
        if route.request.method!='GET':
            writes.append(route.request.url)
            return route.abort()
        if url.netloc!='mandarinita.art':
            return route.abort()
        if url.path=='/episodes.json':
            return route.fulfill(json=dict(schemaVersion=1,editorialPolicy='manual-approval',
                                          episodes=[episode(DEFAULT_EPISODE,2,3),episode('ep-second-qa',1,2)]))
        if url.path=='/characters.json':
            return route.fulfill(json={'characters':[]})
        if url.path.startswith('/api/'):
            return route.fulfill(json={})
        if url.path.startswith('/assets/swipe-qa/'):
            name=Path(url.path).stem
            i=int(name.split('-')[-1])
            if url.path=='/assets/swipe-qa/2/2.png' and hold[0] and not reduced:
                pending.append(route)
                return
            return svg(route,i)
        file=ROOT/('episodios.html' if url.path=='/episodios' else url.path.lstrip('/'))
        if file.is_file():
            return route.fulfill(path=file,content_type=mimetypes.guess_type(file)[0] or 'application/octet-stream')
        return route.fulfill(status=404)

    ctx.route('**/*',route_request)
    p=ctx.new_page()
    p.on('pageerror',lambda error: errors.append(str(error)))
    p.goto(f'{ORIGIN}/episodios?episode={DEFAULT_EPISODE}')
    p.locator('#reader[open]').wait_for()
    p.wait_for_function("document.querySelector('#reader-image').naturalWidth>0")
    p.evaluate(INPUT)
    counter=p.locator('#reader-count')
    assert counter.inner_text()=='1 / 3'
    p.wait_for_function("!document.getAnimations().some(a=>a.effect.target.id==='reader' && a.playState==='running')")
    dialog = p.locator('#reader')
    origin=dialog.bounding_box()
    scroll_position=lambda:dialog.evaluate('el=>[el.scrollTop,window.scrollY]')
    start_scroll=scroll_position()
    fixed=lambda: scroll_position()==start_scroll and all(abs(dialog.bounding_box()[key]-origin[key])<1 for key in ('x','y','width','height'))
    assert 'pan-y' not in p.locator(STAGE).evaluate("el=>getComputedStyle(el).touchAction")
    event=lambda name,dx,dy,stamp,id=21: p.evaluate('args=>swipeEvent(...args)',[name,dx,dy,stamp,id])
    gesture=lambda moves:p.evaluate('moves=>moves.forEach(args=>swipeEvent(...args))',moves)
    css=lambda name:p.locator(STAGE).evaluate('(el,name)=>el.classList.contains(name)',name)
    # Mixed movement locks to one axis; it never bounces the dialog.
    gesture([['pointerdown',0,0,0],['pointermove',-8,21,45],['pointermove',-105,24,70],['pointerup',-105,24,80]])
    assert counter.inner_text()=='1 / 3' and not css('is-swiping')
    gesture([['pointerdown',0,0,100],['pointermove',-48,2,200],['pointerdown',3,0,215,22],['pointerup',-120,2,240]])
    assert counter.inner_text()=='1 / 3' and not css('is-swiping')
    # Small, slow pull follows exactly, then returns without changing pages.
    gesture([['pointerdown',0,0,300],['pointermove',-20,2,500]])
    if not reduced:
        p.wait_for_function("parseFloat(document.querySelector('.reader-stage').style.getPropertyValue('--sheet-angle'))<0")
        assert fixed()
        assert p.locator('#reader-swipe-preview').evaluate("el=>getComputedStyle(el).visibility")=='visible'
    else:
        assert not css('is-swiping')
    event('pointerup',-20,2,700)
    p.wait_for_function("!document.querySelector('.is-swipe-settling')")
    assert counter.inner_text()=='1 / 3'
    # Quick flick commits despite short distance. No jump back or second flip,
    # even while high-resolution art is deliberately held off the network.
    gesture([['pointerdown',0,0,800],['pointermove',-15,1,820],['pointermove',-36,3,835],['pointerup',-36,3,840]])
    p.wait_for_function("document.querySelector('#reader-count').textContent==='2 / 3'")
    assert p.locator('.reader-turn-sheet').count()==0
    if not reduced:
        p.wait_for_function("document.querySelector('.reader-stage').classList.contains('is-swipe-handoff')")
        assert p.locator('#reader-swipe-fallback').evaluate("el=>getComputedStyle(el).visibility")=='visible'
        assert pending, 'Full-resolution next panel should be held'
        gesture([['pointerdown',0,0,850],['pointermove',-18,0,945]])
        p.wait_for_function("document.querySelector('.reader-stage').classList.contains('is-swiping')")
        assert fixed() and counter.inner_text()=='2 / 3'
        event('pointercancel',-18,0,950)
        p.wait_for_function("!document.querySelector('.is-swipe-settling')")
        assert css('is-swipe-handoff'), 'Cancel restores the current placeholder during load'
        hold[0]=False
        for request in pending: svg(request,2)
        pending.clear()
        p.wait_for_function("!document.querySelector('.is-swipe-handoff')")
    p.wait_for_function("document.querySelector('#reader-image').complete && document.querySelector('#reader-image').naturalWidth")
    # Direction reversal within one drag uses the matching neighbor.
    gesture([['pointerdown',0,0,1000],['pointermove',-50,1,1070],['pointermove',110,2,1190],['pointerup',110,2,1210]])
    p.wait_for_function("document.querySelector('#reader-count').textContent==='1 / 3'")
    p.wait_for_function("document.querySelector('#reader-image').complete && document.querySelector('#reader-image').naturalWidth")
    gesture([['pointerdown',0,0,1300],['pointermove',-125,0,1500],['pointercancel',-125,0,1510]])
    p.wait_for_function("!document.querySelector('.is-swipe-settling')")
    assert counter.inner_text()=='1 / 3'
    p.keyboard.press('ArrowRight')
    assert counter.inner_text()=='2 / 3'
    p.wait_for_function("document.querySelector('#reader-image').complete && document.querySelector('#reader-image').naturalWidth")
    p.locator('.reader-next').click()
    assert counter.inner_text()=='3 / 3'
    p.wait_for_function("document.querySelector('#reader-image').complete && document.querySelector('#reader-image').naturalWidth")
    # Even a full horizontal drag at the last panel cannot change episode.
    gesture([['pointerdown',0,0,1700],['pointermove',-160,0,1790],['pointerup',-160,0,1800]])
    p.wait_for_function("!document.querySelector('.is-swipe-settling')")
    assert counter.inner_text()=='3 / 3'
    # Vertical preview shows the destination without budging the modal.
    gesture([['pointerdown',0,0,1870],['pointermove',0,-178,1970]])
    p.wait_for_function("document.querySelector('.is-next-episode-pull')")
    assert p.locator('[data-episode-pull-title]').inner_text()=='ep-second-qa'
    assert fixed()
    if os.getenv('PAPER_SHOTS') and viewport['width']==390 and not reduced:
        p.locator('#reader').screenshot(path=str(ROOT/'paper-next-episode.png'))
    event('pointerup',0,-178,2000)
    p.wait_for_function("document.querySelector('#reader-title').textContent==='ep-second-qa'")
    assert counter.inner_text()=='1 / 2' and fixed()
    p.keyboard.press('Escape')
    assert not p.locator('#reader[open]').count()
    assert not writes and not errors,(writes,errors)
    print(f'{viewport}, reduce={reduced}: drag, vertical, multitouch, slow cancel, flick, image handoff, keyboard, next episode PASS',flush=True)
    ctx.close()


with sync_playwright() as pw:
    b=pw.webkit.launch(executable_path=os.getenv('WEBKIT_EXECUTABLE'))
    for w,h,m in [(390,844,False),(844,390,False),(820,1180,False),(390,844,True)]:
        run(b,dict(width=w,height=h),m)
