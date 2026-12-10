"""Blank character draft starter actions through the actual Studio entry."""
import mimetypes, os, sys
from pathlib import Path
from urllib.parse import urlparse, unquote
from playwright.sync_api import sync_playwright
base=Path(sys.argv[1]).resolve() if len(sys.argv)>1 else Path(__file__).resolve().parents[1]
with sync_playwright() as pw:
 browser=pw.webkit.launch(executable_path=os.environ.get('MAND_WEBKIT'))
 for width,height in [(390,844),(820,1180),(1440,900)]:
  ctx=browser.new_context(viewport={'width':width,'height':height},is_mobile=width<=820,has_touch=width<=820,service_workers='block')
  page=ctx.new_page(); errors=[]; attempted=[]
  page.set_default_timeout(8500)
  page.on('pageerror',lambda e:errors.append(str(e)))
  def router(r):
   u=urlparse(r.request.url)
   if u.scheme in ('blob','data'): return r.continue_()
   if r.request.method!='GET' or u.hostname!='mandarinita.art':
    if r.request.method!='GET': attempted.append(u.path)
    return r.abort()
   if u.path=='/instagram-qa': return r.fulfill(json={'publishEnabled':False})
   if u.path=='/api/auth/session': return r.fulfill(json={'configured':False,'user':None})
   if u.path.startswith('/api/'): return r.fulfill(status=503,json={'error':'Fixture'})
   p=base/('editor.html' if u.path in ['/','/editor'] else unquote(u.path).strip('/'))
   fixtures=os.getenv('MAND_FIXTURES')
   if not p.is_file() and fixtures:p=Path(fixtures)/p.relative_to(base)
   if p.is_file(): return r.fulfill(path=str(p),content_type=mimetypes.guess_type(p)[0] or 'application/octet-stream')
   return r.fulfill(status=404)
  ctx.route('**/*',router)
  page.goto('https://mandarinita.art/editor')
  def new_project(title):
   page.locator('#new-project').click()
   if page.locator('[data-content-type="episode"]').is_visible():page.locator('[data-content-type="episode"]').click()
   page.locator('[data-template="carousel"]').click()
   page.locator('#episode-template-form button[type="submit"]').click()
   page.locator('#project-title').fill(title)
  studio=page.locator('#open-component-studio')
  def open_studio():
   if not studio.is_visible():page.locator('#mobile-library').click()
   studio.click()
  new_project('Original de Mando')
  open_studio()
  dialog=page.get_by_role('dialog',name='Taller de piezas')
  dialog.wait_for()
  actions=page.locator('#component-studio-start')
  assert actions.is_visible()
  page.locator('#component-studio-character').select_option('asset:Mando Mandarinita')
  page.locator('#component-start-library').click()
  assert page.locator('#component-studio-library').is_visible()
  assert page.locator('#component-library-character').input_value()=='asset:Mando Mandarinita'
  assert page.locator('#component-library-character').evaluate('(e)=>e===document.activeElement')
  page.locator('#component-studio-layers-tab').click()
  page.locator('#component-start-drawing').click()
  assert page.locator('#component-studio-new-part').get_attribute('open') is not None
  assert page.locator('#component-studio-part-type').evaluate('(e)=>e===document.activeElement')
  page.locator('#component-studio-part-type').select_option('arm')
  page.locator('#component-studio-part-type').dispatch_event('change')
  page.locator('#component-studio-add-layer').click()
  assert 'Brazo' in page.locator('#component-studio-context').inner_text()
  page.locator('#component-studio-canvas').evaluate("""el=>{
   const pt=el.createSVGPoint();
   for(const [type,x,y] of [['pointerdown',110,110],['pointermove',145,165],['pointerup',155,170]]){
    pt.x=x;pt.y=y;const p=pt.matrixTransform(el.getScreenCTM());
    el.dispatchEvent(new PointerEvent(type,{bubbles:true,pointerId:7,pointerType:'pen',button:0,pressure:.4,clientX:p.x,clientY:p.y}));
   }
  }""")
  assert not actions.is_visible()
  page.locator('#component-studio-name').fill('Mando toma impulso')
  page.locator('#component-studio-save').click()
  assert 'guardada' in page.locator('#component-studio-status').inner_text()
  assert not errors and not attempted,(errors,attempted)
  print(f'{width}: blank character routes to focused drawing fields or its own library; drawn piece saves',flush=True)
  ctx.close()
 browser.close()
