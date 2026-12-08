"""Check dry, pressure-sensitive graphite in both real editor entry points."""
import mimetypes
import os
from pathlib import Path
from urllib.parse import urlparse

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
ORIGIN = 'https://mandarinita.art'

def run(browser, name, options):
    context = browser.new_context(**options, service_workers='block')
    writes, errors = [], []

    def route(handler):
        request = handler.request
        url = urlparse(request.url)
        if url.scheme in ('data', 'blob'):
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
        file = ROOT / ('editor.html' if url.path == '/editor' else url.path.lstrip('/'))
        if file.is_file():
            return handler.fulfill(path=file,content_type=mimetypes.guess_type(file)[0] or 'application/octet-stream')
        return handler.fulfill(status=404)

    context.route('**/*', route)
    page = context.new_page()
    page.on('pageerror',lambda error: errors.append(str(error)))
    page.goto(ORIGIN+'/editor')
    page.locator('#new-project').click()
    if page.locator('[data-content-type="episode"]').is_visible():
        page.locator('[data-content-type="episode"]').click()
    page.locator('[data-template="carousel"]').click()
    page.locator('#episode-template-form button[type="submit"]').click()
    page.locator('#toggle-draw').evaluate('(el)=>el.click()')
    page.evaluate(r"""() => {
      let stamp=0;
      window.graphiteDraw=([selector, y, pressure, tilt, end=false])=>{
        const svg=document.querySelector(selector), box=svg.getBoundingClientRect();
        svg.setPointerCapture=()=>{throw new DOMException('mock capture','NotFoundError')};
        const emit=(type,x,z=y)=>{
          const event=new PointerEvent(type,{bubbles:true,cancelable:true,button:0,pointerId:7,pointerType:'pen',isPrimary:true,
            pressure,tiltX:tilt,clientX:box.left+x*box.width,clientY:box.top+z*box.height});
          Object.defineProperty(event,"altitudeAngle",{value:Math.PI/2 - tilt*Math.PI/180});
          Object.defineProperty(event,'timeStamp',{value:stamp+=40});
          (type==='pointerdown'?svg:window).dispatchEvent(event);
        };
        if(end){emit('pointerup',.65,y);return;}
        emit('pointerdown',.15,y);
        for(let i=1;i<=50;i++)emit('pointermove',.15+i*.01,y);
      };
      window.graphiteDensity=async ([outline,grain,w,h])=>{
        const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
        const ctx=canvas.getContext('2d');
        // Same two passes as the real SVG and PNG art: count tooth gaps and pressure spread.
        ctx.globalAlpha=.53;ctx.fill(new Path2D(outline));
        ctx.globalAlpha=.30;ctx.fill(new Path2D(grain));
        const data=ctx.getImageData(0,0,w,h).data;
        const bounds=new Path2D(outline);
        let n=0,filled=0;
        for(let i=3;i<data.length;i+=4)if(data[i]>12)n++;
        const ys=outline.match(/,-?\d+(?:\.\d+)?/g).map(n=>+n.slice(1));
        const xs=outline.match(/-?\d+(?:\.\d+)?,/g).map(n=>+n.slice(0,-1));
        const box={x0:Math.floor(Math.min(...xs)),x1:Math.ceil(Math.max(...xs)),y0:Math.floor(Math.min(...ys)),y1:Math.ceil(Math.max(...ys))};
        for(let y=box.y0;y<box.y1;y++)for(let x=box.x0;x<box.x1;x++)if(ctx.isPointInPath(bounds,x+.5,y+.5))filled++;
        return {n,height:box.y1-box.y0,coverage:filled/((box.x1-box.x0)*(box.y1-box.y0))};
      };
    }""")
    area='.artboard-canvas[data-panel-index="0"]'
    studio='#component-studio-canvas'
    for surface,chart,button,preview in [
        ('viñeta',area,'#brush-pencil',area+' .temporary-stroke'),
        ('piezas',studio,'#component-brush-pencil','#component-studio-temp'),
    ]:
        if chart==studio:
            toggle=page.locator('#open-component-studio')
            if not toggle.is_visible():
                page.locator('#mobile-library').click()
            toggle.click()
            expect(page.locator('#component-studio-dialog')).to_be_visible()
        page.locator(button).evaluate('(el)=>el.click()')
        stats=[]
        for y,p,tilt in [(.32,.18,0),(.43,.86,0),(.54,.86,42)]:
            page.evaluate('data=>graphiteDraw(data)',[chart,y,p,tilt])
            outline=page.locator(preview+' g').nth(0)
            grain=page.locator(preview+' g').nth(1)
            expect(outline.locator('path')).to_have_count(2)
            for group in (outline,grain):
                assert group.locator('path').first.get_attribute('d').count('Z')>40
            paths=lambda group: ''.join(group.locator('path').evaluate_all("nodes=>nodes.map(n=>n.getAttribute('d'))"))
            svg=page.locator(chart if chart==studio else preview)
            width,height=svg.evaluate('el=>[Math.ceil(el.viewBox.baseVal.width),Math.ceil(el.viewBox.baseVal.height)]')
            stats.append(page.evaluate('data=>graphiteDensity(data)',[paths(outline),paths(grain),width,height]))
            page.evaluate('data=>graphiteDraw(data)',[chart,y,p,tilt,True])
            expect(outline).to_have_count(0)
        light,strong,tilted=stats
        assert strong['n'] > 1.35*light['n'] > 20 and strong['height']>light['height'] and tilted['height']>light['height'], stats
        assert strong['coverage']<.77 and light['coverage']<.77, stats
        if os.environ.get('GRAPHITE_SCREENSHOTS'):
            page.locator(chart).screenshot(path=Path(os.environ['GRAPHITE_SCREENSHOTS'])/f'{name}-{surface}.png')
        saved=page.locator('#component-studio-layer-stack path[data-ink-trace]' if chart==studio else area+' path[data-ink-trace]')
        expect(saved).to_have_count(3)
        assert all(saved.nth(i).get_attribute('d').count('Z')>40 for i in range(3))
        print(name,surface,stats,flush=True)
    assert not writes,writes
    assert not errors,errors
    context.close()

with sync_playwright() as pw:
    browser = pw.webkit.launch(executable_path=os.environ.get('WEBKIT_EXECUTABLE'))
    run(browser,'desktop',{'viewport':{'width':1440,'height':1050}})
    run(browser,'iPad',dict(pw.devices['iPad Pro 11']))
    browser.close()
