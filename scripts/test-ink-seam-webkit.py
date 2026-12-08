"""Regression for opt-in one-layer Pencil strokes across viñetas on Taller.

The browser is fully intercepted. Preview only; no account, upload, or publication.
"""
import mimetypes
import os
from pathlib import Path
from urllib.parse import urlparse

from playwright.sync_api import expect, sync_playwright

BASE = Path(__file__).resolve().parents[1]

with sync_playwright() as playwright:
    browser = playwright.webkit.launch(executable_path=os.environ.get('WEBKIT_EXECUTABLE'))
    for width, height in [(1440, 1000), (820, 1100)]:
        context = browser.new_context(viewport={'width': width, 'height': height}, has_touch=width < 1024,
                                      service_workers='block')
        writes, errors = [], []

        def serve(route):
            url = urlparse(route.request.url)
            if route.request.method != 'GET':
                writes.append(url.path)
                return route.abort()
            if url.scheme in ('blob', 'data'):
                return route.continue_()
            if url.hostname != 'taller.test':
                return route.abort()
            if url.path == '/api/auth/session':
                return route.fulfill(json={'configured': False, 'user': None})
            if url.path.startswith('/api/'):
                return route.fulfill(status=503, json={'error': 'Sin acceso externo'})
            file = BASE / url.path[1:]
            if not file.is_file():
                return route.fulfill(status=404)
            return route.fulfill(path=file, content_type=mimetypes.guess_type(file)[0] or 'application/octet-stream')

        context.route('**/*', serve)
        page = context.new_page()
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.goto('https://taller.test/editor.html')
        page.locator('#new-project').click()
        page.locator('[data-content-type=episode]').click()
        page.locator('[data-template=blank]').click()
        page.locator('#episode-template-form button[type="submit"]').click()
        page.locator('#toggle-draw').click()
        button = page.locator('#draw-seam-mode')
        expect(button).to_have_attribute('aria-pressed', 'false')
        page.evaluate('''() => {
            let stamp = 0;
            const board = n => document.querySelector('.artboard-canvas[data-panel-index="' + n + '"]');
            window.stroke = (from,to,y,reverse=false,path=null) => {
              const send = (type, n, x, yy) => {
                const canvas=board(n),box=canvas.getBoundingClientRect(),scale=box.width/600;
                const event=new PointerEvent(type,{ bubbles:true,cancelable:true,pointerType:'pen',pointerId:7,isPrimary:true,
                  button:0,buttons:type==='pointerup'?0:1,pressure:.6,clientX:box.left+x*scale,clientY:box.top+yy*scale });
                Object.defineProperty(event,'timeStamp',{value:stamp+=100});
                (type==='pointerdown'?canvas:window).dispatchEvent(event);
              };
              const fromPanel=reverse?1:0,toPanel=reverse?0:1;
              send('pointerdown',fromPanel,from,y);
              if(path)path.forEach(([panel,x,dy])=>send('pointermove',panel,x,y+dy));
              send('pointermove',toPanel,to,y);
              send('pointerup',toPanel,to,y);
            };
            window.project = () => {
              const key=Object.keys(localStorage).find(k=>k.startsWith('mandarinita-editor-project-v1:'));
              return JSON.parse(localStorage.getItem(key));
            };
        }''')
        page.evaluate('stroke(555, 55, 115)')
        split = page.evaluate('project().panels.map(p=>p.items)')
        assert [len(panel) for panel in split] == [1, 1]
        assert split[0][0]['id'] != split[1][0]['id']
        page.locator('#draw-undo').click()

        button.click()
        expect(button).to_have_attribute('aria-pressed', 'true')
        page.evaluate('stroke(510, 90, 190, false, [[0,570,0],[1,35,0]])')
        project = page.evaluate('project()')
        assert [len(panel['items']) for panel in project['panels']] == [1, 0]
        item = project['panels'][0]['items'][0]
        assert item['continuousInk'] and item['inkFrame']['x'] + item['inkFrame']['w'] > 650
        assert len(item['strokes']) == 1
        assert item['strokes'][0]['points'][-1]['x'] >= 685
        layer_id = item['id']
        page.locator('#toggle-draw').click()
        copy = page.locator('.artboard-canvas[data-panel-index="1"] .continuous-ink-copy')
        expect(copy).to_be_visible()

        # A movement from the inspector survives rerender and leaves both panels inked.
        x_control = page.locator('#p-x')
        if width < 1024:
            page.locator('#mobile-properties').click()
        x_control.fill(str(round(item['x']) + 20))
        x_control.press('Tab')
        y_control = page.locator('#p-y')
        y_control.fill(str(round(item['y']) + 18))
        y_control.press('Tab')
        moved = page.evaluate('project().panels[0].items[0]')
        assert moved['y'] > item['y'] + 15 and moved['inkFrame'] == item['inkFrame']
        if width < 1024:
            page.locator('#close-inspector').click()
        page.locator('#preview-export').click()
        previews = page.locator('#export-preview-pages img')
        expect(previews).to_have_count(2)
        pixels = previews.evaluate_all('''imgs => Promise.all(imgs.map(async (img,i) => {
            await img.decode();
            const canvas=document.createElement('canvas'); canvas.width=img.naturalWidth; canvas.height=img.naturalHeight;
            const ctx=canvas.getContext('2d'); ctx.drawImage(img,0,0);
            const x=i?9:canvas.width-9,y=Math.round(canvas.height*208/400);
            return Math.min(...[y-2,y,y+2].map(yy=>ctx.getImageData(x,yy,1,1).data[0]));
        }))''')
        assert all(pixel < 125 for pixel in pixels), pixels
        page.locator('#export-preview-close').click()
        if width == 1440:
            # Move the stroke by grabbing its visible continuation on the neighbouring panel.
            neighbor = page.locator('.artboard-canvas[data-panel-index="1"]')
            bounds = neighbor.bounding_box()
            scale = bounds['width'] / 600
            px, py = bounds['x'] + 30 * scale, bounds['y'] + 208 * scale
            page.mouse.move(px, py)
            page.mouse.down()
            page.mouse.move(px, py + 26, steps=8)
            page.mouse.up()
            flattened = page.evaluate('project().panels.flatMap((p,n)=>p.items.map(i=>({...i,n})))')
            assert len(flattened) == 1 and flattened[0]['id'] == layer_id, flattened
            assert flattened[0]['y'] > moved['y'] + 22, flattened[0]
            assert abs(flattened[0]['x'] + flattened[0]['n'] * 600 - moved['x']) < 1, flattened[0]
        page.locator('#back-home').click()
        page.reload()
        page.locator('.project-card-open').first.click()
        expect(page.locator('.continuous-ink-copy').first).to_be_visible()
        page.locator('#toggle-draw').click()
        expect(button).to_have_attribute('aria-pressed', 'true')
        assert page.locator(f'[data-id="{layer_id}"]').count() == 1
        assert not writes and not errors, (writes, errors)
        print(f'PASS: {width}px · separar, conservar, mover, exportar ambas viñetas y recargar')
        context.close()
    browser.close()
