"""Finger taps use browser touch; drag simulates touch events through the real editor."""
import mimetypes
import os
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import expect,sync_playwright

ROOT=Path(__file__).resolve().parents[1]
SITE='https://mandarinita.art'

def run(browser, label, options):
    context=browser.new_context(**options,service_workers='block')
    writes,errors=[],[]
    def route(handler):
        request=handler.request
        url=urlparse(request.url)
        if url.scheme in ('blob','data'): return handler.continue_()
        if request.method!='GET':
            writes.append(request.url)
            return handler.abort()
        if url.hostname!='mandarinita.art':return handler.abort()
        if url.path=='/api/auth/session':return handler.fulfill(json={'configured':False,'user':None})
        if url.path.startswith('/api/') or url.path=='/instagram-qa':return handler.fulfill(status=503,json={'error':'Fixture'})
        f=ROOT/('editor.html' if url.path=='/editor' else url.path.lstrip('/'))
        return handler.fulfill(path=str(f),content_type=mimetypes.guess_type(f)[0] or 'application/octet-stream') if f.is_file() else handler.fulfill(status=404)
    context.route('**/*',route)
    page=context.new_page()
    page.on('pageerror',lambda error:errors.append(str(error)))
    page.goto(SITE+'/editor')
    page.locator('#new-project').click()
    if page.locator('[data-content-type="episode"]').is_visible():
        page.locator('[data-content-type="episode"]').click()
    page.locator('[data-template="carousel"]').click()
    page.locator('#episode-template-form button[type="submit"]').click()
    page.locator('#toggle-draw').tap()
    expect(page.locator('#toggle-draw')).to_have_attribute('aria-pressed','true')
    expect(page.locator('#draw-touch-draw')).to_have_attribute('aria-pressed','false')
    page.locator('#brush-pencil').tap()
    expect(page.locator('#brush-pencil')).to_have_attribute('aria-pressed','true')

    def reopen_library():
        if not page.locator('#asset-grid').is_visible():page.locator('#mobile-library').tap()
    reopen_library()
    card=page.locator('#asset-grid .asset-card:has-text("Mando")').first
    card.tap()
    poses=page.locator('#character-variants-dialog')
    expect(poses).to_be_visible()
    page.evaluate("document.querySelector('#character-variants-dialog').close()")
    expect(poses).to_be_hidden()
    board=page.locator('.artboard-canvas[data-panel-index="0"]')
    assert board.locator(':scope > .placed').count()==0
    assert card.locator('.asset-drag-grip').evaluate("(el)=>getComputedStyle(el).touchAction")== 'none'

    # A real vertically directed gesture on the card should still scroll/cancel,
    # rather than creating a ghost, changing selection or inserting anything.
    card.evaluate("""card=>{
      const r=card.getBoundingClientRect(),x=r.left+12,y=r.top+10;
      const move=(type,clientY)=>card.dispatchEvent(new PointerEvent(type,{pointerId:11,
        pointerType:'touch',isPrimary:true,cancelable:true,bubbles:true,button:0,clientX:x,clientY}));
      move('pointerdown',y);move('pointermove',y+45);move('pointercancel',y+45);
    }""")
    expect(page.locator('.asset-drag-ghost')).to_have_count(0)

    # Move sideways without waiting 450 ms; then model WebKit cancelling
    # pointer capture while the native touch remains live during drawer reflow.
    card.evaluate("""card=>{
      const rect=card.getBoundingClientRect(),id=12;
      const grip=card.querySelector('.asset-drag-grip');
      grip.getBoundingClientRect();
      const start={clientX:rect.left+20,clientY:rect.top+25};
      const send=(target,type,point)=>target.dispatchEvent(new PointerEvent(type,{...point,pointerId:id,
        pointerType:'touch',isPrimary:true,cancelable:true,bubbles:true,button:0}));
      const touch=(type,point,touches)=>{const ev=new Event(type,{cancelable:true,bubbles:true});
        const item={...point,identifier:25,touchType:'direct'};
        Object.defineProperties(ev,{touches:{value:touches?[item]:[]},changedTouches:{value:[item]}});
        window.dispatchEvent(ev);
      };
      send(card,'pointerdown',start);touch('touchstart',start,true);
      send(window,'pointermove',{clientX:start.clientX+25,clientY:start.clientY+1});
      if(!document.querySelector('.asset-drag-ghost'))throw Error('quick sideways drag did not start');
      const box=document.querySelector('.artboard-canvas[data-panel-index="0"]').getBoundingClientRect();
      const view=document.querySelector('#stage-wrap').getBoundingClientRect();
      const point={clientX:Math.min(box.right-8,view.right-8,Math.max(box.left+16,view.left+16)),
        clientY:Math.min(box.bottom-8,view.bottom-8,Math.max(box.top+20,view.top+20))};
      send(window,'pointercancel',point);touch('touchmove',point,true);touch('touchend',point,false);
      send(window,'pointerup',point); // no duplicate insertion regardless of terminal event order
    }""")
    expect(board.locator(':scope > .placed')).to_have_count(1)
    expect(board.locator(':scope > .placed.drawing')).to_have_count(0)
    expect(page.locator('.asset-drag-ghost')).to_have_count(0)
    expect(page.locator('#toggle-draw')).to_have_attribute('aria-pressed','true')
    move=board.locator(':scope > .placed.selected .move-handle')
    expect(move).to_be_visible()
    assert move.evaluate("(el)=>getComputedStyle(el).pointerEvents")=='auto'
    assert not errors and not writes,(errors,writes)
    print(label+': WebKit emulated touch buttons/pose picker, quick component drag and capture fallback passed.',flush=True)
    context.close()

with sync_playwright() as playwright:
    browser=playwright.webkit.launch(executable_path=os.environ.get('WEBKIT_EXECUTABLE'))
    for label,name in [('iPhone','iPhone 13'),('iPad','iPad Pro 11')]:
        run(browser,label,dict(playwright.devices[name]))
    browser.close()
