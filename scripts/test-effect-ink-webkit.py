"""Test masked effect brushes through the real controls, with synthetic pen and a local draft."""
import base64
import io
import mimetypes
import os
from pathlib import Path
from urllib.parse import urlparse
from PIL import Image
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
host = 'https://mandarinita.art'
draw = """(el, [type, x, y, studio]) => {
  let px, py;
  if (studio) {
    const point=el.createSVGPoint(); point.x=x; point.y=y;
    ({x:px,y:py}=point.matrixTransform(el.getScreenCTM()));
  } else {
    const r=el.getBoundingClientRect(); px=r.left+x*r.width/600; py=r.top+y*r.width/600;
  }
  el.dispatchEvent(new PointerEvent(type,{bubbles:true,cancelable:true,pressure:.75,button:0,
    pointerId:7,pointerType:'pen',isPrimary:true,clientX:px,clientY:py}));
}"""
outline = [(80,70),(140,70),(200,70),(200,130),(200,200),(140,200),(80,200),(80,130),(80,70)]

def gesture(el, points, studio=False, release=True):
    for i,(x,y) in enumerate(points):
        event='pointerdown' if i==0 else 'pointerup' if release and i==len(points)-1 else 'pointermove'
        el.evaluate(draw,[event,x,y,studio])

def select_fx(page, toolbar, brush, mask):
    root = page.locator(toolbar)
    root.locator('.ink-effect-options summary').click()
    root.locator(f'[data-ink-tip="{brush}"]').click()
    root.locator('.ink-controls summary').click()
    root.locator('[data-effect-mask]').set_checked(mask)
    root.locator('[data-effect-strength]').evaluate("(el)=>{el.value=90;el.dispatchEvent(new Event('input',{bubbles:true}));}")
    root.locator('.ink-controls summary').click()

with sync_playwright() as pw:
    browser=pw.webkit.launch(executable_path=os.environ.get('WEBKIT_EXECUTABLE'))
    for viewport in [(390,844),(820,1180),(1440,900)]:
        ctx=browser.new_context(viewport=dict(zip(['width','height'],viewport)),is_mobile=viewport[0]<=820,
            has_touch=viewport[0]<=820,service_workers='block',color_scheme='dark' if viewport[0]==390 else 'light')
        page=ctx.new_page(); errors=[];writes=[]
        page.set_default_timeout(6500)
        page.on('pageerror',lambda e:errors.append(str(e)))

        def route(r):
            u=urlparse(r.request.url)
            if u.scheme in ('blob','data'):return r.continue_()
            if r.request.method!='GET':
                writes.append(u.path);return r.abort()
            if u.hostname!='mandarinita.art':return r.abort()
            if u.path=='/api/auth/session':return r.fulfill(json={'configured':False,'user':None})
            if u.path.startswith('/api/'):return r.fulfill(status=503,json={'error':'Local visual QA'})
            f=root/('editor.html' if u.path=='/editor' else u.path.lstrip('/'))
            if u.path=='/editor.js':
                source=f.read_text()
                start=source.rindex('})();')
                hook="""
                  window.toneTest={
                    items:()=>state.panels[0].items.filter(item=>item.type==='drawing'),
                    svg:()=>renderPanelSvg(state.panels[0]),
                    png:()=>renderPanelPng(state.panels[0])
                  };
                """
                return r.fulfill(body=source[:start]+hook+source[start:],content_type='text/javascript')
            return r.fulfill(path=f,content_type=mimetypes.guess_type(f)[0] or 'application/octet-stream') if f.is_file() else r.fulfill(status=404)

        ctx.route('**/*',route)
        page.goto(host+'/editor')
        page.locator('#new-project').click()
        if page.locator('[data-content-type="episode"]').is_visible():page.locator('[data-content-type="episode"]').click()
        page.locator('[data-template="carousel"]').click()
        page.get_by_role("button",name="Crear borrador").click()
        page.locator('#toggle-draw').evaluate('(el)=>el.click()')
        board=page.locator('.artboard-canvas[data-panel-index="0"]')
        gesture(board,outline)
        assert page.evaluate('toneTest.items().length')==1,errors
        page.locator('#draw-toolbar .ink-colors summary').click()
        page.locator('#color-palette').get_by_role('button',name='Color: Verde hoja',exact=True).click()
        select_fx(page,'#draw-toolbar','airbrush',True)
        gesture(board,[(170,132),(196,132),(240,132)],release=False)
        board.locator('.temporary-stroke [clip-path]').wait_for()
        board.evaluate(draw,['pointerup',240,132,False])
        assert page.evaluate("toneTest.items().length===1 && toneTest.items()[0].strokes[1]?.effectClip.length>=4")
        page.locator('#draw-undo').click()
        assert page.evaluate('toneTest.items()[0].strokes.length')==1
        page.locator('#draw-redo').click()
        assert page.evaluate('toneTest.items()[0].strokes.length')==2
        board.evaluate(draw,['pointerdown',263,130,False])
        board.evaluate(draw,['pointerup',265,130,False])
        assert page.evaluate('toneTest.items()[0].strokes.length')==2
        png=page.evaluate("""async()=>{const output=await toneTest.png();
          if(typeof output==='string')return output;
          return await new Promise((ok,fail)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=fail;r.readAsDataURL(output);});
        }""")
        image=Image.open(io.BytesIO(base64.b64decode(png.split(',')[1]))).convert('RGB')
        scale=image.width/600
        px=lambda x,y:image.getpixel((round(x*scale),round(y*scale)))
        assert px(191,132)!=px(220,132),(px(191,132),px(220,132))
        assert px(191,132)[0]<px(191,132)[1],px(191,132)
        assert px(220,132)==px(260,132),'Paint must not leak outside the silhouette'
        svg=page.evaluate('toneTest.svg()')
        assert '<clipPath id="ink-tone-' in svg

        select_fx(page,'#draw-toolbar','glaze',False)
        gesture(board,[(270,165),(310,165),(345,165)])
        assert page.evaluate("toneTest.items().some(i=>i.strokes.some(s=>s.brush==='glaze'&&!s.effectClip))")
        page.locator('#toggle-draw').evaluate('(el)=>el.click()')
        studio=page.locator('#open-component-studio')
        if not studio.is_visible():page.locator('#mobile-library').click()
        studio.click()
        canvas=page.locator('#component-studio-canvas')
        page.locator('#studio-ink-toolbar [data-ink-tip=pen]').click()
        gesture(canvas,outline,True)
        select_fx(page,'#studio-ink-toolbar','glaze',True)
        gesture(canvas,[(168,129),(193,129),(220,129)],True,False)
        canvas.locator('#component-studio-temp [clip-path]').wait_for()
        canvas.evaluate(draw,['pointerup',220,129,True])
        canvas.locator('#component-studio-layer-stack [clip-path]').wait_for()
        page.locator('#component-studio-undo-stroke').click()
        assert canvas.locator('#component-studio-layer-stack [clip-path]').count()==0
        page.locator('#component-studio-redo-stroke').click()
        canvas.locator('#component-studio-layer-stack [clip-path]').wait_for()
        page.locator('#component-studio-save-insert').click()
        page.locator('#component-studio-dialog').wait_for(state='hidden')
        assert page.evaluate("toneTest.items().some(i=>i.strokes.some(s=>s.brush==='glaze'&&s.effectClip?.length>=4))")
        assert not errors,errors
        assert not writes,writes
        print(f'{viewport}: live clip, history, PNG, SVG and component insertion passed',flush=True)
        ctx.close()
    browser.close()
