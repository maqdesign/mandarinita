"""Exercise object shadows through real Taller controls without any writes."""
import base64
import io
import mimetypes
import os
from pathlib import Path
from urllib.parse import urlparse
from xml.etree import ElementTree

from PIL import Image
from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
ORIGIN = 'https://mandarinita.art'
TARGET = '#stage .artboard-canvas[data-panel-index="0"]'
ART = b'<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"><path fill="#f66d01" d="M49 35h102v85H49z M77 120h12v30H77z M111 120h12v30h-12z"/></svg>'


def exercise(browser, width, height):
    ctx = browser.new_context(viewport={'width':width,'height':height},has_touch=width<1000,
                              accept_downloads=True,service_workers='block')
    errors, writes = [], []

    def route(handler):
        request=handler.request
        url=urlparse(request.url)
        if url.scheme in ('data','blob'):
            return handler.continue_()
        if request.method != 'GET':
            writes.append(url.path)
            return handler.abort()
        if url.hostname != 'mandarinita.art':
            return handler.abort()
        if url.path == '/api/auth/session':
            return handler.fulfill(json={'configured':False,'user':None})
        if url.path.startswith('/api/') or url.path=='/instagram-qa':
            return handler.fulfill(status=401,json={'error':'Fixture only'})
        file=ROOT/('editor.html' if url.path=='/editor' else url.path.lstrip('/'))
        if file.is_file():
            return handler.fulfill(path=file,content_type=mimetypes.guess_type(file)[0] or 'application/octet-stream')
        return handler.fulfill(status=404)

    ctx.route('**/*',route)
    page=ctx.new_page()
    page.on('pageerror',lambda error: errors.append(str(error)))
    page.goto(ORIGIN+'/editor')
    page.locator('#new-project').click()
    page.locator('[data-content-type="design"]').click()
    page.locator('[data-design-template="post"]').click()
    page.locator('#asset-file').set_input_files({'name':'sombra-sintetica.svg','mimeType':'image/svg+xml','buffer':ART})
    art=page.locator(TARGET+' .placed.selected')
    expect(art).to_have_count(1)
    inspector=page.locator('#p-object-shadow')
    props=page.locator('#mobile-properties')
    if (width<=1100 and props.get_attribute('aria-expanded')=='false') or not inspector.is_visible():
        props.click()
    expect(inspector).to_have_value('none')
    expect(art.locator('.object-shadow')).to_have_count(0)
    project_item=lambda: page.evaluate("""() => {
      const key=Object.keys(localStorage).find(x=>x.startsWith('mandarinita-editor-project-v1:'));
      return JSON.parse(localStorage.getItem(key)).panels[0].items.at(-1);
    }""")
    # Make this small synthetic object sit alone over the blank center-right area.
    for ident, value in [('x',390),('y',345),('w',160),('h',160)]:
        page.locator('#p-'+ident).evaluate("""(e,v)=>{e.value=v;e.dispatchEvent(new Event('change'));}""",value)
    thumb_src=lambda: art.locator('.object-shadow').evaluate("""async node => {
      const url=getComputedStyle(node).backgroundImage.slice(5,-2);
      const image=new Image();image.src=url;await image.decode();
      const canvas=document.createElement('canvas');canvas.width=image.width;canvas.height=image.height;
      const context=canvas.getContext('2d');context.drawImage(image,0,0);
      const data=context.getImageData(0,0,canvas.width,canvas.height).data;
      let l=canvas.width,r=0,t=canvas.height,b=0,count=0;
      for(let y=0;y<canvas.height;y++)for(let x=0;x<canvas.width;x++)if(data[(y*canvas.width+x)*4+3]>15){l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);count++;}
      return {l,r,t,b,count,url};
    }""")
    stats={}
    for mode in ['ground','floating','wall']:
        inspector.select_option(mode)
        page.wait_for_function("(s)=>document.querySelector(s)?.style.backgroundImage.includes('data:image/png')",arg=TARGET+' .placed.selected .object-shadow')
        stats[mode]=thumb_src()
        assert stats[mode]['count']>50, (width,mode,stats[mode]['count'])
        assert art.locator('.object-shadow').evaluate("(e)=>getComputedStyle(e).pointerEvents")=='none'
    assert stats['floating']['t']>stats['ground']['b'], {m:(r['t'],r['b']) for m,r in stats.items()}
    assert stats['wall']['b']-stats['wall']['t']>2*(stats['ground']['b']-stats['ground']['t'])
    # Measure logical extents, not raw bitmap coordinates: long ranges use a roomier mask.
    def reach_at(value, persist=True):
        old=art.locator('.object-shadow').evaluate('(el)=>el.style.backgroundImage')
        page.locator('#p-object-shadow-reach').evaluate("""(el,[value,persist])=>{
          el.value=value;el.dispatchEvent(new Event('input'));
          if(persist)el.dispatchEvent(new Event('change'));
        }""",[value,persist])
        page.wait_for_function("""([selector,previous])=>{
          const img=document.querySelector(selector)?.style.backgroundImage;
          return img?.includes('data:image/png')&&img!==previous;
        }""",arg=[TARGET+' .placed.selected .object-shadow',old])
        stats=thumb_src()
        size=art.locator('.object-shadow').evaluate("el=>parseFloat(el.style.width)/100*el.parentElement.offsetWidth")
        return {k:(stats[k]/576-.5)*size for k in ['l','r','t','b']}
    inspector.select_option('floating')
    expect(page.get_by_text('Separación ·',exact=False)).to_be_visible()
    near=reach_at(25)
    far=reach_at(200)
    assert far['t']>near['t']+12, (width,near,far)
    reach_at(100)
    inspector.select_option('ground')
    expect(page.locator('#p-object-shadow-reach')).to_have_value('100')
    short=reach_at(25)
    long=reach_at(200,persist=False)
    assert long['r']>short['r']+20 and abs(long['b']-short['b'])<7, (width,short,long)
    assert project_item()['objectShadow']['reach']==25, 'Live adjustment must not write draft history'
    page.locator('#p-object-shadow-reach').evaluate("el=>el.dispatchEvent(new Event('change'))")
    assert project_item()['objectShadow']['reach']==200
    reach_at(100)
    page.locator('#p-object-shadow-direction').select_option('left')
    page.locator('#p-object-shadow-strength').evaluate("""e=>{e.value=80;e.dispatchEvent(new Event('input'));e.dispatchEvent(new Event('change'));}""")
    page.wait_for_function("(s)=>document.querySelector(s)?.style.backgroundImage.includes('data:image/png')",arg=TARGET+' .placed.selected .object-shadow')
    left=thumb_src()
    assert left['l']<stats['ground']['l']
    assert project_item()['objectShadow']=={'mode':'ground','direction':'left','strength':80,'reach':100}
    reach_at(175)
    assert project_item()['objectShadow']['reach']==175
    page.locator('#p-rot').evaluate("""e=>{e.value=28;e.dispatchEvent(new Event('change'));}""")
    page.wait_for_function("(s)=>document.querySelector(s)?.style.backgroundImage.includes('data:image/png')",arg=TARGET+' .placed.selected .object-shadow')
    rotated=thumb_src()
    assert rotated['url']!=left['url']
    assert 'rotate(-28deg)' in art.locator('.object-shadow').get_attribute('style')
    report=os.environ.get('SHADOW_REPORT')
    if report:
        Path(report).mkdir(exist_ok=True,parents=True)
        page.screenshot(path=Path(report)/f'taller-{width}.png')
    # Compare real PNG previews pixel for pixel, not just the shared mask.
    def png_preview():
        page.locator('#preview-export').evaluate('(e)=>e.click()')
        img=page.locator('#export-preview-pages img').first
        img.wait_for()
        encoded=img.evaluate("""async img=>{await img.decode();const b=await fetch(img.src).then(r=>r.blob());return new Promise(res=>{const f=new FileReader();f.onload=()=>res(f.result.split(',')[1]);f.readAsDataURL(b);});}""")
        page.locator('#export-preview-close').click()
        png=base64.b64decode(encoded)
        assert png.startswith(b'\x89PNG')
        return Image.open(io.BytesIO(png)).convert('RGBA')
    with_shadow=png_preview()
    with page.expect_download() as capture:
        page.locator('#export-vector').evaluate('(e)=>e.click()')
    xml=ElementTree.fromstring(capture.value.path().read_text())
    images=xml.findall('{http://www.w3.org/2000/svg}image')
    matching=[el for el in images if el.attrib.get('href')==rotated['url']]
    assert len(matching)==1 and matching[0].attrib['opacity']=='0.8'
    inspector.select_option('none')
    expect(art.locator('.object-shadow')).to_have_count(0)
    without_shadow=png_preview()
    assert with_shadow.size==without_shadow.size
    a,b=with_shadow.tobytes(),without_shadow.tobytes()
    changed=[i for i in range(0,len(a),4) if a[i:i+4]!=b[i:i+4]]
    assert len(changed)>350
    assert not any(b[i:i+3]==bytes((246,109,1)) for i in changed), 'Shadow must stay behind fully opaque artwork'
    if report:
        with_shadow.save(Path(report)/f'preview-{width}.png')
    if width==1440:
        page.locator('#back-home').click()
        page.locator('#new-project').click()
        page.locator('[data-content-type="episode"]').click()
        page.locator('[data-template="carousel"]').click()
        page.locator('#episode-template-form button[type="submit"]').click()
        page.locator('#toggle-draw').evaluate('(e)=>e.click()')
        page.evaluate('''selector=>{
          const layer=document.querySelector(selector), box=layer.getBoundingClientRect();
          let stamp=0;
          layer.setPointerCapture=()=>{throw new DOMException('fixture')};
          for(const [type,x,y] of [['pointerdown',.25,.30],['pointermove',.37,.27],['pointermove',.46,.40],['pointerup',.50,.43]]){
            const event=new PointerEvent(type,{bubbles:true,cancelable:true,pointerType:'pen',pointerId:7,isPrimary:true,button:0,pressure:.7,clientX:box.x+x*box.width,clientY:box.y+y*box.height});
            Object.defineProperty(event,'timeStamp',{value:stamp+=40});
            (type==='pointerdown'?layer:window).dispatchEvent(event);
          }
        }''',TARGET)
        page.locator('#toggle-draw').evaluate('(e)=>e.click()')
        art=page.locator(TARGET+' .placed.drawing').last
        art.evaluate('(e)=>e.click()')
        inspector.select_option('floating')
        page.wait_for_function("(s)=>document.querySelector(s)?.style.backgroundImage.includes('data:image/png')",arg=TARGET+' .placed.drawing .object-shadow')
        assert thumb_src()['count']>50
    assert not writes,writes
    assert not errors,errors
    print(width,'contact stays anchored while reach changes; float gap, rotation, PNG and SVG passed',flush=True)
    ctx.close()

with sync_playwright() as pw:
    browser=pw.webkit.launch(executable_path=os.environ.get('WEBKIT_EXECUTABLE'))
    for width,height in [(390,844),(820,1100),(1440,1050)]:
        exercise(browser,width,height)
    browser.close()
