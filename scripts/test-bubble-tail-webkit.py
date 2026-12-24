"""Exercise balloon tail geometry through the real editor and SVG/PNG exports.

No production requests. BUBBLE_FIXTURE_ROOT can point to an unchanged repo for
assets when validating only changed editor files in a small scratch checkout.
"""
import mimetypes
import os
import re
from pathlib import Path
from urllib.parse import unquote, urlparse
from xml.etree import ElementTree

from playwright.sync_api import expect, sync_playwright

ROOT=Path(__file__).resolve().parents[1]
FIXTURES=Path(os.environ.get('BUBBLE_FIXTURE_ROOT',ROOT)).resolve()
NS={'svg':'http://www.w3.org/2000/svg'}
FLOAT=r'(-?(?:\d+(?:\.\d+)?|\.\d+)(?:e[+-]?\d+)?)'
FIRST_CURVE=re.compile('^M'+FLOAT+' '+FLOAT+' C'+(' '.join([FLOAT]*6))+' ',re.I)


def first_curve(path):
    match=FIRST_CURVE.match(path)
    assert match, path[:120]
    return list(map(float,match.groups()))


def exercise(browser,width,height):
    context=browser.new_context(viewport={'width':width,'height':height},
                                is_mobile=width<1000,has_touch=width<1000,
                                service_workers='block',accept_downloads=True)
    writes,errors=[],[]
    def serve(route):
        request=route.request; url=urlparse(request.url)
        if url.scheme in ('data','blob'):return route.continue_()
        if request.method!='GET':writes.append(url.path);return route.abort()
        if url.hostname!='taller.test':return route.abort()
        if url.path=='/api/auth/session':return route.fulfill(json={'configured':False,'user':None})
        if url.path.startswith('/api/'):return route.fulfill(status=503,json={'error':'Fixture'})
        name='editor.html' if url.path=='/editor' else unquote(url.path).lstrip('/')
        path=ROOT/name
        if not path.is_file():path=FIXTURES/name
        if not path.is_file():return route.fulfill(status=404)
        return route.fulfill(path=path,content_type=mimetypes.guess_type(path)[0] or 'application/octet-stream')
    context.route('**/*',serve)
    page=context.new_page();page.set_default_timeout(9000)
    page.on('pageerror',lambda error:errors.append(str(error)))
    page.add_init_script("""(() => {
      window.tailPreviewPaths=[];
      const Original=window.Path2D;
      function Traced(input){
        if(typeof input==='string')window.tailPreviewPaths.push(input);
        return arguments.length?new Original(input):new Original();
      }
      Traced.prototype=Original.prototype;
      window.Path2D=Traced;
    })()""")
    page.goto('https://taller.test/editor')
    page.locator('#new-project').click()
    page.locator('[data-content-type=design]').click()
    page.locator('[data-design-template=post]').click()
    page.locator('#show-speech-library').click()
    page.locator('[data-speech-kind=dialogue]').click()
    balloon=page.locator('.artboard-canvas .bubble-dialogue').first
    shape=balloon.locator('.bubble-tail-svg path')
    style=page.locator('#p-tail-style')
    def open_inspector():
        if not style.is_visible():
            page.locator('#mobile-properties').click()
        expect(style).to_be_visible()
    def close_inspector():
        button=page.locator('#close-inspector')
        if width<=640 and button.count():button.evaluate('(el)=>el.click()')
    def edit_slider(control,value):
        page.locator(control).evaluate("""(el,value) => {
          el.value=String(value);el.dispatchEvent(new Event('input',{bubbles:true}));
          el.dispatchEvent(new Event('change',{bubbles:true}));
        }""",value)
    def draft():
        return page.evaluate("""() => {
          const key=Object.keys(localStorage).find(key=>key.startsWith('mandarinita-editor-project-v1:'));
          return JSON.parse(localStorage.getItem(key)).panels[0].items.find(item=>item.type==='bubble');
        }""")
    open_inspector()
    expect(style).to_have_value('classic')
    legacy=shape.get_attribute('d')
    assert 'tailStyle' not in draft()
    style.select_option('straight')
    straight=shape.get_attribute('d')
    assert re.match('^M'+FLOAT+' '+FLOAT+' L'+FLOAT+' '+FLOAT+' L',straight,re.I),straight[:100]
    style.select_option('classic')
    expect(shape).to_have_attribute('d',legacy)

    style.select_option('curved')
    curved=shape.get_attribute('d')
    assert curved!=legacy and draft()['tailLength']==52
    edit_slider('#p-tail-length',34)
    style.select_option('serpentine')
    expect(page.locator('#p-tail-curve-value')).to_have_text('+72')
    assert draft()['tailLength']==112 and draft()['tailStyle']=='serpentine'
    edit_slider('#p-tail-angle',90)
    edit_slider('#p-tail-length',176)
    edit_slider('#p-tail-curve',84)
    positive=shape.get_attribute('d')
    p=first_curve(positive)
    assert p[2]<p[6]<p[4],p
    edit_slider('#p-tail-curve',-84)
    negative=shape.get_attribute('d')
    n=first_curve(negative)
    assert positive!=negative and n[2]>n[6]>n[4] and p[6:]==n[6:],(p,n)
    assert 'NaN' not in negative and draft()['tailCurve']==-84
    close_inspector()
    page.locator('#undo').evaluate('(el)=>el.click()')
    expect(shape).to_have_attribute('d',positive)
    page.locator('#redo').evaluate('(el)=>el.click()')
    expect(shape).to_have_attribute('d',negative)

    # Width changes and a real textarea edit refit the bubble but retain its
    # authored tail, including orientation, signed curvature and length.
    if width<=640:close_inspector()
    balloon.locator('textarea').fill('¡Mando! Vengo de este lado. Este globo debe crecer sin cambiar el gesto de su cola.')
    balloon.locator('textarea').press('Tab')
    assert (draft()['tailStyle'],draft()['tailCurve'],draft()['tailAngle'],draft()['tailLength'])==('serpentine',-84,90,176)
    contour=shape.get_attribute('d')
    assert contour!=negative and 'NaN' not in contour
    first_curve(contour)

    page.evaluate('window.tailPreviewPaths.length=0')
    page.locator('#preview-export').evaluate('(el)=>el.click()')
    preview=page.locator('#export-preview-dialog[open] #export-preview-pages img').first
    expect(preview).to_be_visible()
    assert preview.evaluate('image=>image.decode().then(()=>image.naturalWidth)')>=1080
    assert contour in page.evaluate('window.tailPreviewPaths')
    if width==820:
        page.screenshot(path='/tmp/mand-serpentine-preview-820.png')
    page.locator('#export-preview-close').click()

    if width>=1000:
        with page.expect_download() as downloaded:page.locator('#export-vector').click()
        tree=ElementTree.fromstring(downloaded.value.path().read_text(encoding='utf-8'))
        assert any(p.get('d')==contour and p.get('stroke-width')=='3' for p in tree.findall('.//svg:path',NS))
    page.locator('#back-home').click()
    page.reload()
    page.locator('.project-card-open').first.click()
    expect(shape).to_have_attribute('d',contour)
    assert (draft()['tailStyle'],draft()['tailCurve'])==('serpentine',-84)
    assert not writes and not errors,(writes,errors)
    context.close()
    print(f'{width}×{height}: legacy same, curves mirror, undo/redo, text resize, SVG/PNG and reload: OK',flush=True)

with sync_playwright() as pw:
    browser=pw.webkit.launch(executable_path=os.environ.get('WEBKIT_EXECUTABLE'))
    for size in [(390,844),(820,1180),(1440,900)]:exercise(browser,*size)
    browser.close()
