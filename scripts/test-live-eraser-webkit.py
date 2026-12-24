"""Live geometry and eraser regression. All requests intercepted; no network writes."""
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


    def traces(selector):
        return page.locator(selector).evaluate_all("(paths)=>paths.map(path=>path.getAttribute('d'))")

    def start_ink(selector):
        page.evaluate(BOOTSTRAP,selector)
        page.evaluate("""() => {
            paperInk.denyCapture();
            paperInk.pointer('pointerdown',.25,.4,{pressure:.22});
            for(let i=1;i<=15;i++) paperInk.pointer('pointermove',.25+i*.033,.4,{pressure:.24+i*.04,outside:true});
        }""")

    def erase_live(selector, art, cursor, eraser, undo, redo):
        page.locator(eraser).evaluate('(el)=>el.click()')
        page.evaluate(BOOTSTRAP,selector)
        before=traces(art)
        assert len(before)==1,before
        page.locator(selector).evaluate("(node)=>{window.capturedSurface=node;}")
        page.evaluate("""() => {
            paperInk.denyCapture();
            paperInk.pointer('pointerdown',.47,.4);
            paperInk.pointer('pointermove',.49,.4,{outside:true});
        }""")
        expect(page.locator(cursor)).to_have_count(1)
        expect(page.locator(art)).to_have_count(2)
        early=traces(art)
        assert early!=before
        assert page.locator(selector).evaluate("(node)=>node===window.capturedSurface")
        page.evaluate("""() => {
            paperInk.pointer('pointermove',.55,.4,{outside:true});
            paperInk.pointer('pointermove',.60,.4,{outside:true});
        }""")
        page.wait_for_function("(a)=>document.querySelectorAll(a.sel)[1]?.getAttribute('d')!==a.early",arg={"sel":art,"early":early[1]})
        live=traces(art)
        assert live!=early
        # A cancelled pencil ends its one undoable gesture without losing the active erase.
        page.evaluate("() => paperInk.pointer('pointercancel',.60,.4,{outside:true})")
        expect(page.locator(cursor)).to_have_count(0)
        assert traces(art)==live
        page.locator(undo).evaluate('(el)=>el.click()')
        assert traces(art)==before
        page.locator(redo).evaluate('(el)=>el.click()')
        assert traces(art)==live
        # Entire-stroke mode removes visible paths as soon as the erase reaches them.
        page.locator('[data-ink-erase-mode]:visible [data-erase-as="stroke"]').evaluate('(el)=>el.click()')
        page.evaluate("""() => {
            paperInk.pointer('pointerdown',.28,.4);
            paperInk.pointer('pointermove',.72,.4,{outside:true});
        }""")
        expect(page.locator(art)).to_have_count(0)
        page.evaluate("() => paperInk.pointer('pointerup',.72,.4,{outside:true,pressure:0})")
        assert not traces(art)
        page.locator(undo).evaluate('(el)=>el.click()')
        assert traces(art)==live
        page.locator('[data-ink-erase-mode]:visible [data-erase-as="segment"]').evaluate('(el)=>el.click()')

    context.route('**/*',route)
    page=context.new_page()
    page.on('pageerror',lambda error:errors.append(str(error)))
    page.goto(ORIGIN+'/editor')
    page.locator('#new-project').click()
    if page.locator('[data-content-type="episode"]').is_visible():
        page.locator('[data-content-type="episode"]').click()
    page.locator('[data-template="carousel"]').click()
    page.locator('#episode-template-form button[type="submit"]').click()
    page.locator('#toggle-draw').evaluate('(el)=>el.click()')
    page.locator('#brush-calligraphy').evaluate('(el)=>el.click()')
    start_ink(ARTBOARD)
    active=page.locator(ARTBOARD+' .temporary-stroke g path').first
    expect(active).to_be_visible()
    assert active.evaluate("path=>getComputedStyle(path).stroke")=='none'
    page.evaluate("() => paperInk.pointer('pointerup',.745,.4,{outside:true,pressure:0})")
    erase_live(ARTBOARD,ARTBOARD+' > .placed.drawing > svg > path[data-ink-trace]',ARTBOARD+' .ink-eraser-cursor','#eraser-tool','#undo','#redo')

    # A continuation belongs to its starting viñeta, but the adjacent viñeta
    # must erase that same item where its artwork is actually visible.
    mode=page.locator('#draw-seam-mode')
    if mode.count():
        mode.evaluate("(node)=>{if(node.getAttribute('aria-pressed')!=='true')node.click();}")
        page.locator('#brush-calligraphy').evaluate('(node)=>node.click()')
        page.evaluate(BOOTSTRAP,ARTBOARD)
        page.evaluate("""() => {
            paperInk.denyCapture();
            paperInk.pointer('pointerdown',.82,.67);
            paperInk.pointer('pointermove',.94,.67,{outside:true});
            paperInk.pointer('pointermove',1.07,.67,{outside:true});
            paperInk.pointer('pointermove',1.20,.67,{outside:true});
            paperInk.pointer('pointerup',1.20,.67,{outside:true,pressure:0});
        }""")
        adjacent='.artboard-canvas[data-panel-index="1"]'
        continued=adjacent+' .continuous-ink-copy path[data-ink-trace]'
        expect(page.locator(continued)).to_have_count(1)
        starting=traces(continued)
        page.locator('#eraser-tool').evaluate('(n)=>n.click()')
        page.evaluate(BOOTSTRAP,adjacent)
        page.evaluate("""() => {
            paperInk.denyCapture();
            paperInk.pointer('pointerdown',.095,.67);
            paperInk.pointer('pointermove',.105,.67,{outside:true});
        }""")
        expect(page.locator(continued)).to_have_count(2)
        cut=traces(continued)
        assert cut!=starting
        page.evaluate("() => paperInk.pointer('pointercancel',.105,.67,{outside:true})")
        assert traces(continued)==cut
        page.locator('#undo').evaluate('(node)=>node.click()')
        assert traces(continued)==starting
        page.locator('#redo').evaluate('(node)=>node.click()')
        assert traces(continued)==cut
        print(f'{name}: neighboring viñeta erases the same continuous item before lift.',flush=True)

        # Browser entry end-to-end: a single closed drawing straddles the seam.
        # Apply the bucket on the continuation, then erase the right hand edge.
        if page.locator('#bucket-tool').count():
            page.locator('#brush-pen').evaluate('(node)=>node.click()')
            page.evaluate(BOOTSTRAP,ARTBOARD)
            page.evaluate("""() => {
                paperInk.denyCapture();
                paperInk.pointer('pointerdown',.84,.78);
                paperInk.pointer('pointermove',1.23,.78,{outside:true});
                paperInk.pointer('pointermove',1.23,.93,{outside:true});
                paperInk.pointer('pointermove',.84,.93,{outside:true});
                paperInk.pointer('pointermove',.84,.78,{outside:true});
                paperInk.pointer('pointerup',.84,.78,{outside:true,pressure:0});
            }""")
            page.locator('#bucket-tool').evaluate('(node)=>node.click()')
            page.evaluate(BOOTSTRAP,adjacent)
            page.evaluate("""() => {
                paperInk.pointer('pointerdown',.13,.855);
                paperInk.pointer('pointerup',.13,.855);
            }""")
            stored_fill=page.evaluate("""() => {
                const key=Object.keys(localStorage).find(k=>k.startsWith('mandarinita-editor-project-v1:'));
                const data=JSON.parse(localStorage.getItem(key));
                return data.panels.map(p=>p.items.flatMap(i=>(i.strokes||[]).filter(s=>s.bucketFill).map(s=>s.bucketFill)));
            }""")
            assert len(stored_fill[0])==1 and all(not panel for panel in stored_fill[1:]),stored_fill
            neighbors=page.locator(adjacent+' .continuous-ink-copy')
            expect(neighbors).to_have_count(2)
            filled=neighbors.last.locator('path:not([data-ink-trace])')
            expect(filled).to_have_count(1)
            assert filled.get_attribute('fill')==stored_fill[0][0]
            page.locator('#eraser-tool').evaluate('(node)=>node.click()')
            page.evaluate(BOOTSTRAP,adjacent)
            page.evaluate("""() => {
                paperInk.denyCapture();
                paperInk.pointer('pointerdown',.23,.855);
                paperInk.pointer('pointermove',.23,.867,{outside:true});
            }""")
            expect(filled).to_have_count(0)
            page.evaluate("() => paperInk.pointer('pointerup',.23,.867,{outside:true,pressure:0})")
            expect(filled).to_have_count(0)
            page.locator('#undo').evaluate('(node)=>node.click()')
            expect(filled).to_have_count(1)
            print(f'{name}: adjacent bucket fills the shared contour and reopening it removes fill live.',flush=True)

    studio=page.locator('#open-component-studio')
    if not studio.is_visible():
        page.locator('#mobile-library').click()
    studio.click()
    expect(page.locator('#component-studio-dialog')).to_be_visible()
    page.locator('#component-brush-calligraphy').evaluate('(el)=>el.click()')
    start_ink(STUDIO)
    active=page.locator('#component-studio-temp g path').first
    expect(active).to_be_visible()
    assert active.evaluate("path=>getComputedStyle(path).stroke")=='none'
    before=active.get_attribute('d')
    live_bbox=active.bounding_box()
    opacity=page.locator('#component-studio-temp g').first.get_attribute('opacity')
    page.evaluate("() => paperInk.pointer('pointerup',.745,.4,{outside:true,pressure:0})")
    committed=page.locator('#component-studio-layer-stack path[data-ink-trace]').first
    assert committed.get_attribute('d')==before
    assert committed.get_attribute('opacity')==opacity
    assert committed.bounding_box()==live_bbox,(committed.bounding_box(),live_bbox)
    erase_live(STUDIO,'#component-studio-layer-stack path[data-ink-trace]','#component-studio-temp circle','#component-brush-eraser','#component-studio-undo-stroke','#component-studio-redo-stroke')
    assert not writes,writes
    assert not errors,errors
    print(f'{name}: live/commit vector parity, live segment and whole-stroke erasing, capture intact, interruption and one-step undo/redo passed.',flush=True)
    context.close()

with sync_playwright() as playwright:
    browser=playwright.webkit.launch(executable_path=os.environ.get('WEBKIT_EXECUTABLE'))
    for name,options in [
        ('iPhone',dict(playwright.devices['iPhone 13'])),
        ('iPad',dict(playwright.devices['iPad Pro 11'])),
        ('desktop',{'viewport':{'width':1440,'height':1050}}),
    ]:
        run(browser,name,options)
    browser.close()
