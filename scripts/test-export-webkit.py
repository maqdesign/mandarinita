"""Visual/export smoke test with synthetic drafts and all writes intercepted.

Run after installing Playwright WebKit: python scripts/test-export-webkit.py
Optional WEBKIT_EXECUTABLE and REPORT_DIR select launcher and screenshot folder.
"""
import mimetypes
import os
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
base=Path(__file__).resolve().parent.parent
out=Path(os.environ['REPORT_DIR']) if os.environ.get('REPORT_DIR') else None
if out:
 out.mkdir(parents=True,exist_ok=True)
with sync_playwright() as pw:
 browser=pw.webkit.launch(executable_path=os.environ.get('WEBKIT_EXECUTABLE'))
 for label,width,height in [('movil',390,844),('tableta',820,1180),('escritorio',1440,1000)]:
  ctx=browser.new_context(viewport={'width':width,'height':height},service_workers='block',has_touch=label!='escritorio')
  errors=[]
  writes=[]
  def route(r):
   u=urlparse(r.request.url)
   if u.scheme in ('blob','data'): return r.continue_()
   if r.request.method!='GET':
    writes.append(u.path)
    return r.fulfill(status=503,json={'error':'No writes in visual test'})
   if u.hostname!='mandarinita.art': return r.abort()
   if u.path=='/instagram-qa': return r.fulfill(status=200,json={'publishEnabled':True})
   if u.path=='/api/auth/session': return r.fulfill(status=200,json={'configured':False,'user':None})
   if u.path=='/api/editor/episodes': return r.fulfill(status=200,json={'episodes':[]})
   if u.path.startswith('/api/'): return r.fulfill(status=503,json={'error':'Fixture'})
   p=base/('editor.html' if u.path in ['/','/editor'] else u.path.strip('/'))
   if p.is_file(): return r.fulfill(path=str(p),content_type=mimetypes.guess_type(p)[0] or 'application/octet-stream')
   return r.fulfill(status=404,body='Missing fixture')
  ctx.route('**/*',route)
  page=ctx.new_page();page.on('pageerror',lambda e:errors.append(str(e)))
  page.add_init_script("""(() => {
    window.exportsSeen = [];
    const proto = CanvasRenderingContext2D.prototype;
    const records = new WeakMap();
    const rec = canvas => { if (!records.has(canvas)) records.set(canvas,{logos:0,attribution:[]});return records.get(canvas) };
    const draw = proto.drawImage;
    proto.drawImage = function(img, ...args) {
      if (img?.src?.endsWith('/assets/mandarinita-logo.svg')) rec(this.canvas).logos++;
      return draw.call(this,img,...args);
    };
    const fill = proto.fillText;
    proto.fillText = function(txt,...args) {
      if (String(txt).startsWith('© ')) rec(this.canvas).attribution.push(txt);
      return fill.call(this,txt,...args);
    };
    const blob = HTMLCanvasElement.prototype.toBlob;
    HTMLCanvasElement.prototype.toBlob = function(...args) {
      if (this.width >= 1080) window.exportsSeen.push(rec(this));
      return blob.apply(this,args);
    };
  })()""")
  page.goto('https://mandarinita.art/editor')
  page.locator('#new-project').click()
  if page.locator('[data-content-type="episode"]').is_visible():page.locator('[data-content-type="episode"]').click()
  page.locator('[data-template="carousel"]').click()
  page.locator('#episode-template-form button[type="submit"]').click()
  assert page.locator('#export-style').input_value()=='bleed'
  page.locator('#text-style').evaluate('(e)=>e.click()')
  page.locator('[data-text-style="arc"]').click()

  loops=[(fmt,style) for fmt in ('portrait','square','web') for style in ('bleed','classic','cream','footer')] if label=='escritorio' else [('portrait','bleed')]
  for fmt,style in loops:
   for selector,v in [('#export-preset',fmt),('#export-style',style)]:
    page.locator(selector).evaluate('(e,v)=>{e.value=v;e.dispatchEvent(new Event("change"))}',v)
   page.evaluate('window.exportsSeen.length=0')
   page.locator('#preview-export').evaluate('(e)=>e.click()')
   cards=page.locator('#export-preview-pages img')
   cards.last.wait_for()
   page.wait_for_function("Array.from(document.querySelectorAll('#export-preview-pages img')).every(i=>i.complete&&i.naturalWidth)")
   size=cards.first.evaluate('(i)=>[i.naturalWidth,i.naturalHeight]')
   assert size=={'portrait':[1080,1350],'square':[1080,1080],'web':[1200,800]}[fmt], (fmt,size)
   assert page.evaluate('window.exportsSeen.length') == cards.count()
   for item in page.evaluate('window.exportsSeen'):
    assert item['logos']==1 and len(item['attribution'])==1,(fmt,style,item)
   for index,im in enumerate(cards.all()):
    if style=='bleed':
     pixels=im.evaluate("""i=>{
      const c=document.createElement('canvas'); c.width=i.naturalWidth; c.height=i.naturalHeight;
      const ctx=c.getContext('2d'); ctx.drawImage(i,0,0);
      const data=ctx.getImageData(Math.floor(c.width*.66),Math.floor(c.height*.92),Math.floor(c.width*.33),Math.floor(c.height*.07)).data;
      let n=0; for(let j=0;j<data.length;j+=4) if(data[j]>244&&data[j+1]>232&&data[j+1]<254&&data[j+2]>190&&data[j+2]<229)n++;
      return n;
     }""")
     assert pixels>100,(fmt,index,pixels)
   if out and style=='bleed' and fmt=='portrait':
    page.screenshot(path=str(out/(label+'-editor.png')))
   if fmt=='portrait' and style=='bleed':
    page.locator('#export-preview-meta').click()
    choices=page.locator('.channel-options button')
    assert choices.count()==4
    assert all(btn.locator('svg').count()==1 and btn.is_visible() for btn in choices.all())
    assert 'No cambia la web' in choices.nth(2).inner_text()
    page.locator('#publish-channels-close').click()
   page.locator('#export-preview-close').click()
  assert not errors,errors
  assert not any(w in ['/api/published-episodes','/instagram-qa','/api/admin/banners'] for w in writes),writes
  print(label,'passed',loops,flush=True)
  ctx.close()
 browser.close()
