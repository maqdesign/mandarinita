"""Playwright WebKit regression for the real episode canvas; nothing is published.

Run with `python scripts/test-ink-webkit.py` after setting up Playwright WebKit.
Optional WEBKIT_EXECUTABLE points at a locally provisioned WebKit launcher.
"""
import mimetypes
import os
from pathlib import Path
from urllib.parse import urlparse

from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parent.parent
site = 'https://mandarinita.art'
bootstrap = """() => {
  let sampleClock = 0;
  window.inkTest = {
    board: (n = 0) => document.querySelector('.artboard-canvas[data-panel-index="' + n + '"]'),
    send(type, { x=65, y=70, id=7, pointerType='pen', primary=true, pressure=.42, target='canvas', panel=0, coalesced=[], stamp }={}) {
      const canvas = this.board(panel), rect = canvas.getBoundingClientRect();
      const scale = rect.width / 600;
      const init = { bubbles:true, cancelable:true, button:0, buttons:type === 'pointerup' ? 0 : 1, pointerId:id,
        pointerType, isPrimary:primary, pressure, clientX:rect.left+x*scale, clientY:rect.top+y*scale };
      const event = new PointerEvent(type, init);
      // Real coalesced samples are older than their parent event. Synthetic events
      // constructed lazily in getCoalescedEvents otherwise have newer WebKit timestamps.
      const eventTime = stamp ?? (sampleClock += 100);
      Object.defineProperty(event, 'timeStamp', { value:eventTime });
      if (coalesced.length) Object.defineProperty(event, 'getCoalescedEvents', {
        value: () => coalesced.map(({x,y,pressure}, index) => {
          const sample = new PointerEvent('pointermove', {
            ...init, clientX:rect.left+x*scale, clientY:rect.top+y*scale, pressure
          });
          Object.defineProperty(sample, 'timeStamp', {value:eventTime - coalesced.length + index});
          return sample;
        })
      });
      (target === 'window' ? window : canvas).dispatchEvent(event);
    },
    current: () => {
      const key = Object.keys(localStorage).find(k => k.startsWith('mandarinita-editor-project-v1:'));
      return JSON.parse(localStorage.getItem(key));
    }
  };
}"""

with sync_playwright() as pw:
    browser = pw.webkit.launch(executable_path=os.environ.get('WEBKIT_EXECUTABLE'))
    for name, options in [('desktop', {'viewport': {'width': 1440, 'height': 1050}}),
                          ('iPad', dict(pw.devices['iPad Pro 11']))]:
        context = browser.new_context(**options, service_workers='block')
        writes = []
        errors = []

        def route_handler(route):
            request = route.request
            url = urlparse(request.url)
            if url.scheme in ('data', 'blob'):
                return route.continue_()
            if request.method != 'GET':
                writes.append(request.url)
                return route.abort()
            if url.hostname != 'mandarinita.art':
                return route.abort()
            if url.path == '/api/auth/session':
                return route.fulfill(json={'configured': False, 'user': None})
            if url.path.startswith('/api/') or url.path == '/instagram-qa':
                return route.fulfill(status=503, json={'error': 'Local QA only'})
            file = root / ('editor.html' if url.path in ('/', '/editor') else url.path[1:])
            if file.is_file():
                return route.fulfill(path=file, content_type=mimetypes.guess_type(file)[0] or 'application/octet-stream')
            return route.fulfill(status=404)

        context.route('**/*', route_handler)
        page = context.new_page()
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.goto(site + '/editor')
        page.locator('#new-project').click()
        if page.locator('[data-content-type="episode"]').is_visible():
            page.locator('[data-content-type="episode"]').click()
        page.locator('[data-template="carousel"]').click()
        page.locator('#episode-template-form button[type="submit"]').click()
        page.locator('#toggle-draw').evaluate('(el) => el.click()')
        page.evaluate(bootstrap)
        page.evaluate("""() => {
          const t = window.inkTest;
          t.board().setPointerCapture = () => { throw new DOMException('mock failed capture', 'NotFoundError'); };
          t.send('pointerdown');
          t.send('pointermove',{x:125,y:100,pressure:.9,target:'window',
            coalesced:[{x:87,y:75,pressure:.21},{x:106,y:85,pressure:.6}]});
          t.send('pointerdown',{id:88,pointerType:'touch',x:165});
          t.send('pointercancel',{id:88,pointerType:'touch',x:165,target:'window'});
          t.send('pointerup',{stamp:0,x:270,target:'window'});
          t.send('pointercancel',{x:250,y:180, target:'window'});
        }""")
        records = lambda panel: page.evaluate(
            "(p) => inkTest.current().panels[p].items.filter(i=>i.type==='drawing')", panel)
        drawing = records(0)
        assert len(drawing) == 1, drawing
        samples = drawing[0]['strokes'][0]['points']
        assert all(abs(a['x']-x) < 2 for a,x in zip(samples,[65,87,106,125],strict=True)), samples
        assert all(abs(a['pressure']-v) < .05 for a,v in zip(samples,[.42,.21,.6,.9],strict=True)), samples

        page.evaluate("""() => {
            const t=inkTest;
            t.send('pointerdown',{x:155,y:135});
            t.send('pointermove',{x:168,y:146,target:'window'});
            t.send('lostpointercapture',{x:0,y:0});
            t.send('pointerup',{x:900,y:900,target:'window'});
            for (let index=0; index<20; index++) {
              t.send('pointerdown',{x:40+index*24,y:190});
              t.send('pointerup',{x:40+index*24,y:190,target:'window',pressure:0});
            }
        }""")
        drawing = records(0)
        assert len(drawing)==22, drawing
        assert len(drawing[1]['strokes'][0]['points'])==2
        assert all(len(x['strokes'][0]['points'])==1 and ' L' in x['path'] for x in drawing[2:])
        assert page.locator('.artboard-canvas[data-panel-index="0"] .placed.drawing > svg > path').count() == 22
        first_id = drawing[0]['id']
        page.locator('#tab-layers').evaluate('(el)=>el.click()')
        page.locator('.layer-row .lock').last.evaluate('(el)=>el.click()')
        assert next(i for i in records(0) if i['id']==first_id)['locked']

        page.locator('#eraser-tool').evaluate('(el)=>el.click()')
        page.evaluate("""() => {
          inkTest.send('pointerdown'); inkTest.send('pointermove',{x:125,y:100,target:'window'});
          inkTest.send('pointercancel',{target:'window'});
          inkTest.send('pointerdown',{x:40,y:190}); inkTest.send('pointerup',{x:40,y:190,target:'window'});
        }""")
        drawing = records(0)
        assert len(drawing)==21
        assert len(next(i for i in drawing if i['id']==first_id)['strokes'][0]['points'])==4
        page.locator('#brush-pen').evaluate('(el)=>el.click()')
        page.evaluate("""() => {
          const t=inkTest;
          t.send('pointerdown',{x:560,y:220});
          t.send('pointermove',{x:55,y:255,panel:1,target:'window'});
          t.send('pointerup',{x:55,y:255,panel:1,target:'window'});
        }""")
        assert len(records(0))==22 and len(records(1))==1
        page.locator('#undo').evaluate('(el)=>el.click()')
        assert len(records(0))==21 and len(records(1))==0
        page.locator('#redo').evaluate('(el)=>el.click()')
        assert len(records(0))==22 and len(records(1))==1
        assert not writes, writes
        assert not errors, errors
        print(f'{name}: passed capture fallback, Pencil-only ownership, coalesced pressure, cancellation, point taps, lock, seam and grouped undo/redo')
        context.close()
    browser.close()
