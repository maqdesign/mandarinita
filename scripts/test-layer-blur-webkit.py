"""Render boundary checks for editable blur; all HTTP is mocked, no publish."""
import base64, io, mimetypes, os, urllib.parse
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[1]
BASE=Path(os.environ.get('MAND_BASE') or ROOT)
image_svg='<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><rect x="55" y="40" width="20" height="20" fill="#b12c16"/></svg>'
image_source='data:image/svg+xml,'+urllib.parse.quote(image_svg)
fixture={
    "id":"character-test", "type":"image", "category":"character", "name":"Personaje de prueba",
    "src":image_source,"w":100,"h":100,"x":75,"y":70,"rotation":0,"locked":False
}
drawing={
    "id":"drawing-test","type":"drawing","name":"Trazo de prueba","x":270,"y":70,"w":100,"h":100,
    "path":"M20 30L80 30","color":"#302D2A","strokeWidth":4,"rotation":0,"locked":False
}

def exercise(browser,width,height):
    ctx=browser.new_context(viewport={'width':width,'height':height},is_mobile=width<500,has_touch=width<500,service_workers='block',accept_downloads=True)
    writes,errors=[],[]
    def serve(r):
        req=r.request;u=urllib.parse.urlparse(req.url)
        if u.scheme in ('data','blob'):return r.continue_()
        if req.method!='GET':writes.append(u.path);return r.abort()
        if u.hostname!='mandarinita.art':return r.abort()
        if u.path=='/api/auth/session':return r.fulfill(json={'configured':False,'user':None})
        if u.path=='/instagram-qa':return r.fulfill(json={'publishEnabled':False})
        if u.path.startswith('/api/'):return r.fulfill(status=503,json={'error':'QA'})
        name='editor.html' if u.path=='/editor' else urllib.parse.unquote(u.path.lstrip('/'))
        f=ROOT/name
        if not f.is_file():f=BASE/name
        if f.is_file():return r.fulfill(path=str(f),content_type=mimetypes.guess_type(f)[0] or 'application/octet-stream')
        return r.fulfill(status=404)
    ctx.route('**/*',serve)
    p=ctx.new_page();p.set_default_timeout(8500);p.on('pageerror',lambda e:errors.append(str(e)))
    p.goto('https://mandarinita.art/editor')
    p.locator('#new-project').click();p.locator('[data-content-type="episode"]').click();p.locator('[data-template="blank"]').click()
    p.locator('#episode-template-form button[type="submit"]').click()
    p.locator('#project-title').fill('Desenfoque QA')
    imported_zoom={**fixture,'id':'preview-zoom','name':'Capa de vista previa','x':440,'blurEffect':{'mode':'zoom','amount':36,'angle':0}}
    p.evaluate("""items=>{
      const index=JSON.parse(localStorage.getItem('mandarinita-editor-projects-v1')),rec=index[0],k='mandarinita-editor-project-v1:'+rec.id;
      const project=JSON.parse(localStorage.getItem(k));
      project.title=rec.title='Desenfoque QA';project.panels[0].items=items;project.selected=items[0].id;project.exportStyle='bleed';
      project.contentType='design';project.format='web';project.pageHeight=400;
      localStorage.setItem(k,JSON.stringify(project));localStorage.setItem('mandarinita-editor-projects-v1',JSON.stringify(index));
    }""",[fixture,drawing,imported_zoom])
    p.reload();p.get_by_role('button',name='Abrir Desenfoque QA').click()
    # Select artwork through left Capas so inspector state is grounded across breakpoints.
    tab=p.locator('#tab-layers')
    if not tab.is_visible():p.locator('#mobile-library').click()
    tab.click()
    p.locator('[data-layer-id="character-test"] .layer-name').click()
    if width<500 and p.locator("#close-library").is_visible():p.locator("#close-library").click()
    if width<500 or (p.locator('#mobile-properties').is_visible() and not p.locator('.layer-blur-inspector').is_visible()):p.locator('#mobile-properties').click()
    inspector=p.locator('.layer-blur-inspector')
    inspector.locator('summary').click()
    mode=p.locator('#p-blur-mode'); strength=p.locator('#p-blur');angle=p.locator('#p-blur-angle')
    assert mode.input_value()=='none' and not strength.is_visible()
    assert mode.locator('option').evaluate_all('options=>options.map(item=>item.value)')==['none','gaussian','motion','zoom']
    mode.select_option('motion')
    strength.evaluate("""el=>{el.value='36';el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));}""")
    effect=p.locator('[data-id="character-test"] > .placed-layer-blur')
    p.wait_for_function("""()=>{const c=document.querySelector('[data-id="character-test"] > .placed-layer-blur');return c&&c.getContext('2d').getImageData(c.width/2,c.height/2,1,1).data.length===4}""")
    def bounds():
        return effect.evaluate("""c=>{
          const {width:w,height:h}=c,r=c.getContext('2d').getImageData(0,0,w,h).data;let l=w,ri=0,t=h,b=0;
          for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(r[(y*w+x)*4+3]>14){l=Math.min(l,x);ri=Math.max(ri,x);t=Math.min(t,y);b=Math.max(b,y);}
          return [ri-l,b-t];
        }""")
    horizontal=bounds()
    assert horizontal[0]>horizontal[1]*2,horizontal
    angle.evaluate("""el=>{el.value=90;el.dispatchEvent(new Event('change',{bubbles:true}));}""")
    vertical=bounds()
    assert vertical[1]>vertical[0]*2,vertical
    mode.select_option('gaussian');strength.evaluate("""el=>{el.value=8;el.dispatchEvent(new Event('change',{bubbles:true}));}""")
    gaussian=bounds()
    assert abs(gaussian[0]-gaussian[1])<3 and gaussian[0]>vertical[0]*1.3,gaussian
    def preview_png():
        if width<500 and p.locator("#close-inspector").is_visible():p.locator("#close-inspector").click()
        p.locator('#preview-export').click()
        preview=p.locator('#export-preview-pages img').first
        preview.wait_for()
        export=preview.evaluate("""async img=>{await img.decode();const c=document.createElement('canvas');c.width=600;c.height=400;const x=c.getContext('2d');x.drawImage(img,0,0,600,400);return c.toDataURL().split(',')[1];}""")
        p.locator('#export-preview-close').click()
        return Image.open(io.BytesIO(base64.b64decode(export))).convert('RGBA')
    # The exported square spreads on both axes and does not modify the original.
    png=preview_png()
    assert all(png.getpixel(point)[1]<230 for point in [(155,120),(140,105)]), [png.getpixel(point) for point in [(155,120),(140,105)]]
    # The imported Zoom effect still exports on the other character.
    assert png.getpixel((520,120))[1]<230,png.getpixel((520,120))
    vector=p.locator('#export-vector')
    if vector.is_visible():
        with p.expect_download() as downloaded: vector.click()
        svg=Path(downloaded.value.path()).read_text()
        assert svg.count('data-raster-effect="blur"')==2 and '<path ' in svg
        assert 'data:image/png;base64,' in svg
    if width<500 or (p.locator('#mobile-properties').is_visible() and not inspector.is_visible()):p.locator("#mobile-properties").click()
    mode.select_option('motion')
    strength.evaluate("""el=>{el.value=36;el.dispatchEvent(new Event('change',{bubbles:true}));}""")
    angle.evaluate("""el=>{el.value=90;el.dispatchEvent(new Event('change',{bubbles:true}));}""")
    png=preview_png()
    # At 90° the effect spills vertically (y=100), not horizontally (x=155).
    assert png.getpixel((140,100))[1]<230 and png.getpixel((155,120))[1]>=245,(png.getpixel((140,100)),png.getpixel((155,120)))
    if width<500:p.locator('#mobile-properties').click()
    mode.select_option('none')
    assert effect.count()==0
    if width<500:
        p.locator('#close-inspector').click();p.locator('#mobile-library').click();p.locator('#tab-layers').click()
    p.locator('[data-layer-id="preview-zoom"] .layer-name').click()
    if width<500:
        p.locator('#close-library').click();p.locator('#mobile-properties').click()
    assert mode.input_value()=='zoom' and mode.locator('option[value="zoom"]').is_enabled()
    assert strength.is_visible() and not angle.is_visible()
    assert p.locator('#blur-value').inner_text()=='36%'
    assert p.locator('[data-id="preview-zoom"] > .placed-layer-blur').count()==1
    mode.select_option('none')
    assert p.locator('[data-id="preview-zoom"] > .placed-layer-blur').count()==0
    mode.select_option('zoom')
    strength.evaluate("""el=>{el.value=36;el.dispatchEvent(new Event('change',{bubbles:true}));}""")
    zoom=preview_png()
    assert zoom.getpixel((520,120))[1]<230,zoom.getpixel((520,120))
    assert not errors and not writes,(errors,writes)
    print(width,height,'movimiento y Gaussiano en PNG/SVG; Zoom editable y verificado por píxeles: OK',flush=True)
    ctx.close()

with sync_playwright() as pw:
    browser=pw.webkit.launch(executable_path=os.environ.get('MAND_WEBKIT'))
    for d in [(390,844),(1440,900)]:exercise(browser,*d)
    browser.close()
