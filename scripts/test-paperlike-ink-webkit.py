"""Shared live ink QA. Uses only synthetic events and intercepted local requests."""
import mimetypes
import os
from pathlib import Path
from urllib.parse import urlparse

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
ORIGIN = 'https://mandarinita.art'
ARTBOARD = '.artboard-canvas[data-panel-index="0"]'
STUDIO = '#component-studio-canvas'

BOOTSTRAP = """(selector) => {
  const current = () => document.querySelector(selector);
  let time = 0;
  window.paperInk = {
    denyCapture() { current().setPointerCapture = () => { throw new DOMException('not captured','NotFoundError') }; },
    pointer(type, x,y, options={}) {
      const {id=8, pointerType='pen', pressure=.4, outside=false, tiltX=34, tiltY=18}=options;
      const target = current(), rect=target.getBoundingClientRect();
      const event = new PointerEvent(type, {
        bubbles:true,cancelable:true,pointerId:id,pointerType,isPrimary:true,button:0,
        clientX:rect.left+rect.width*x,clientY:rect.top+rect.height*y,pressure,tiltX,tiltY,
      });
      Object.defineProperty(event,'timeStamp',{value:++time*40});
      (outside?window:target).dispatchEvent(event);
    },
    touch(touchType) {
      const event = new Event('touchstart',{cancelable:true,bubbles:true});
      const touch={touchType,clientX:100,clientY:100};
      Object.defineProperties(event,{touches:{value:[touch]},changedTouches:{value:[touch]}});
      current().dispatchEvent(event);
      return event.defaultPrevented;
    },
    trace(start,end) {
      for(let i=start;i<=end;i++) {
        const x=.23+i*.004;
        this.pointer('pointermove',x,.32+Math.sin(i*.18)*.11,{outside:true,pressure:.16+i*.007});
      }
    }
  }
}"""

BRUSH = os.environ.get('INK_TEST_BRUSH', 'calligraphy')

def run(browser, name, options):
    context = browser.new_context(**options, service_workers='block')
    writes, errors = [], []
    def route(handler):
        request = handler.request
        url = urlparse(request.url)
        if url.scheme in ('data','blob'):
            return handler.continue_()
        if request.method != 'GET':
            writes.append(request.url)
            return handler.abort()
        if url.hostname != 'mandarinita.art':
            return handler.abort()
        if url.path == '/api/auth/session':
            return handler.fulfill(json={'configured':False,'user':None})
        if url.path.startswith('/api/') or url.path == '/instagram-qa':
            return handler.fulfill(status=503,json={'error':'Fixture only'})
        path = ROOT / ('editor.html' if url.path == '/editor' else url.path.lstrip('/'))
        if path.is_file():
            return handler.fulfill(path=str(path),content_type=mimetypes.guess_type(path)[0] or 'application/octet-stream')
        return handler.fulfill(status=404)

    def check_live(selector, preview):
        page.evaluate(BOOTSTRAP,selector)
        page.evaluate("""() => {
            if (!paperInk.touch('stylus') || paperInk.touch('direct')) throw Error('Stylus-only Safari guard failed');
            paperInk.denyCapture();
            paperInk.pointer('pointerdown',.14,.17,{id:6});
            paperInk.pointer('pointermove',.16,.21,{id:6,outside:true});
            // Another contact must recover the first ink, even if WebKit lost its pointerup.
            paperInk.pointer('pointerdown',.23,.32);
            paperInk.trace(1,45);
        }""")
        layer = page.locator(preview)
        expect(layer.locator('g path')).to_have_count(2)
        first = layer.locator('g path').first
        assert len(first.get_attribute('d')) > 100
        first.evaluate("node => { window.frozenInk=node; window.frozenD=node.getAttribute('d'); }")
        page.evaluate("() => paperInk.trace(46,85)")
        expect(layer.locator('g path')).to_have_count(3)
        assert first.evaluate("node => node===window.frozenInk && node.getAttribute('d')===window.frozenD")
        opacity = layer.locator('g').first.get_attribute('opacity')
        assert opacity == ('1' if BRUSH == 'liveink' else '0.94'), opacity
        if BRUSH == 'liveink':
            import re
            radii = [float(x) for x in re.findall(r'A([0-9.]+),', first.get_attribute('d'))]
            assert max(radii) - min(radii) > .3, radii
        page.evaluate("""() => paperInk.pointer('pointerup',.575,.35,{outside:true,pressure:0,tiltX:0,tiltY:0})""")
        expect(layer.locator('g path')).to_have_count(0)

    context.route('**/*',route)
    page=context.new_page()
    page.on('pageerror',lambda error: errors.append(str(error)))
    page.goto(ORIGIN+'/editor')
    page.locator('#new-project').click()
    if page.locator('[data-content-type="episode"]').is_visible():
        page.locator('[data-content-type="episode"]').click()
    page.locator('[data-template="carousel"]').click()
    page.locator('#episode-template-form button[type="submit"]').click()
    page.locator('#toggle-draw').evaluate('(el)=>el.click()')
    page.locator(f'[data-ink-tip={BRUSH}]').first.evaluate('(el)=>el.click()')
    check_live(ARTBOARD,ARTBOARD+' .temporary-stroke')
    project = page.evaluate("""() => {
      const key=Object.keys(localStorage).find(x=>x.startsWith('mandarinita-editor-project-v1:'));
      return JSON.parse(localStorage.getItem(key))
    }""")
    stroke=project['panels'][0]['items'][-1]['strokes'][0]
    assert stroke['brush']==BRUSH and len(stroke['points'])>=80
    assert stroke['points'][-1]['tilt']==stroke['points'][-2]['tilt']>0
    assert stroke['points'][-1]['azimuth']==stroke['points'][-2]['azimuth']
    assert stroke['points'][-1]['pressure']==stroke['points'][-2]['pressure']

    studio=page.locator('#open-component-studio')
    if not studio.is_visible():
        page.locator('#mobile-library').click()
    studio.click()
    expect(page.locator('#component-studio-dialog')).to_be_visible()
    # A finger that's already in contact cannot move the SVG after the Pencil starts.
    page.evaluate(BOOTSTRAP,STUDIO)
    page.evaluate("""() => {
        paperInk.pointer('pointerdown',.35,.40,{id:7,pointerType:'touch'});
        paperInk.pointer('pointerdown',.22,.31,{id:9});
        paperInk.pointer('pointermove',.65,.8,{id:7,pointerType:'touch'});
        paperInk.pointer('pointercancel',.22,.31,{id:9,outside:true});
    }""")
    assert page.locator('#component-studio-view').get_attribute('transform') == 'translate(0 0) scale(1)'
    expect(page.locator('#component-studio-layer-stack path[data-ink-trace]')).to_have_count(1)
    check_live(STUDIO,'#component-studio-temp')
    expect(page.locator('#component-studio-layer-stack path[data-ink-trace]')).to_have_count(3)
    page.locator('#component-studio-name').fill('Prueba de pluma')
    page.locator('#component-studio-save').evaluate('(el)=>el.click()')
    saved = page.evaluate("""() => {
      const key=Object.keys(localStorage).find(x=>x.startsWith('mandarinita-editor-project-v1:'));
      return JSON.parse(localStorage.getItem(key)).customComponents.at(-1)
    }""")
    stroke = saved['layers'][0]['strokes'][-1]
    assert stroke['brush']==BRUSH and len(stroke['points'])>=80
    assert stroke['points'][-1]['tilt']==stroke['points'][-2]['tilt']>0
    assert stroke['points'][-1]['pressure']==stroke['points'][-2]['pressure']
    assert not writes,writes
    assert not errors,errors
    context.close()
    print(f'{name}: intact live ink chunks in both canvases, retained nib dynamics, and Pencil priority. No network writes.',flush=True)

with sync_playwright() as playwright:
    browser=playwright.webkit.launch(executable_path=os.environ.get('WEBKIT_EXECUTABLE'))
    for name,options in [
        ('iPhone',dict(playwright.devices['iPhone 13'])),
        ('iPad',dict(playwright.devices['iPad Pro 11'])),
        ('desktop',{'viewport':{'width':1440,'height':1050}}),
    ]:
        run(browser,name,options)
    browser.close()
