"""Exercise selected layer handles through Taller in WebKit. No live requests."""
import mimetypes
import os
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
ORIGIN = 'https://mandarinita.art'
DRAG = """(handle, {x,y,kind='pointerup'}) => {
  const rect=handle.getBoundingClientRect();
  const clientX=rect.left+rect.width*.5,clientY=rect.top+rect.height*.5;
  if(Math.abs(rect.width-44)>1||Math.abs(rect.height-44)>1)throw Error('touch hitbox '+rect.width+'x'+rect.height);
  const hit=document.elementFromPoint(clientX,clientY);
  if(!hit||!handle.contains(hit))throw Error('handle not hit: '+hit?.outerHTML.slice(0,110));
  const send=(target,type,dx,dy)=>target.dispatchEvent(new PointerEvent(type,{pointerId:11,
    pointerType:'touch',isPrimary:true,button:0,bubbles:true,cancelable:true,clientX:clientX+dx,clientY:clientY+dy}));
  send(hit,'pointerdown',0,0);send(window,'pointermove',x,y);send(window,kind,x,y);
}"""

def exercise(browser,label,options):
    context=browser.new_context(**options,service_workers='block')
    writes,errors=[],[]
    def route(handler):
        request=handler.request
        url=urlparse(request.url)
        if url.scheme in ('blob','data'):return handler.continue_()
        if request.method!='GET':
            writes.append(request.url)
            return handler.abort()
        if url.hostname!= 'mandarinita.art':return handler.abort()
        if url.path=='/api/auth/session':return handler.fulfill(json={'configured':False,'user':None})
        if url.path.startswith('/api/') or url.path=='/instagram-qa':return handler.fulfill(status=503,json={'error':'Fixture'})
        file=ROOT/('editor.html' if url.path=='/editor' else url.path.lstrip('/'))
        return handler.fulfill(path=str(file),content_type=mimetypes.guess_type(file)[0] or 'application/octet-stream') if file.is_file() else handler.fulfill(status=404)
    context.route('**/*',route)
    page=context.new_page()
    page.on('pageerror',lambda error:errors.append(str(error)))
    page.goto(ORIGIN+'/editor')
    page.locator('#new-project').click()
    if page.locator('[data-content-type="episode"]').is_visible():
        page.locator('[data-content-type="episode"]').click()
    page.locator('[data-template="carousel"]').click()
    page.locator('#episode-template-form button[type="submit"]').click()
    board=page.locator('.artboard-canvas[data-panel-index="0"]')
    def selected():
        return board.locator(':scope > .placed.selected')
    def properties():
        return page.evaluate("""() => {
          const key=Object.keys(localStorage).find(k=>k.startsWith('mandarinita-editor-project-v1:'));
          const s=JSON.parse(localStorage.getItem(key));
          return s.panels[0].items.find(i=>i.id===s.selected);
        }""")
    def drag(axis,x,y,kind='pointerup'):
        handle=selected().locator('[data-resize-axis='+axis+']')
        handle.scroll_into_view_if_needed()
        handle.evaluate(DRAG,{'x':x,'y':y,'kind':kind})
    page.locator('#show-speech-library').tap()
    page.locator('[data-speech-kind="dialogue"]').tap()
    expect(selected()).to_have_class(__import__('re').compile(r'bubble-dialogue'))
    close=page.locator('#close-library')
    if close.is_visible():close.tap()
    page.locator('#toggle-draw').tap()
    expect(page.locator('#toggle-draw')).to_have_attribute('aria-pressed','true')
    initial=properties()
    drag('width',20,9)
    wider=properties()
    assert wider['w']>initial['w'] and wider['h']==initial['h'],(initial,wider)
    drag('height',11,26)
    taller=properties()
    assert taller['w']==wider['w'] and taller['h']>wider['h'],(wider,taller)
    drag('corner',10,14)
    diagonal=properties()
    assert diagonal['w']>taller['w'] and diagonal['h']>taller['h']
    drag('height',0,-13,'pointercancel')
    assert properties()==diagonal
    assert abs(float(selected().evaluate('el=>parseFloat(el.style.height)'))-diagonal['h'])<.05
    assert board.locator('.placed.drawing').count()==0
    page.locator('#show-speech-library').tap()
    page.locator('[data-speech-kind="thought"]').tap()
    if close.is_visible():close.tap()
    expect(selected()).to_have_class(__import__('re').compile(r'bubble-thought'))
    expect(board.locator('.bubble-dialogue [data-resize-axis]:visible')).to_have_count(0)
    # Image sizing remains proportional along a side grip, rather than stretching artwork.
    if not page.locator('#asset-grid').is_visible():page.locator('#mobile-library').tap()
    page.locator('#asset-grid .asset-card:has-text("Mando")').first.tap()
    page.locator('#character-variant-apply').tap()
    if close.is_visible():close.tap()
    image=properties()
    assert image['type']=='image'
    drag('width',17,9)
    larger=properties()
    assert larger['w']>image['w'] and abs(larger['w']/larger['h']-image['w']/image['h'])<.001
    assert not writes and not errors,(writes,errors)
    context.close()
    print(label+': selected-only 44px targets, independent width and height, diagonal sizing, cancellation, and proportional character sizing passed.',flush=True)

with sync_playwright() as playwright:
    browser=playwright.webkit.launch(executable_path=os.environ.get('WEBKIT_EXECUTABLE'))
    for label,device in [('iPhone','iPhone 13'),('iPad','iPad Pro 11')]:
        exercise(browser,label,dict(playwright.devices[device]))
    browser.close()
