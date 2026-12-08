"""Local visual smoke test. All requests are intercepted; MAND_WEBKIT is optional."""
import mimetypes, os, sys
from pathlib import Path
from urllib.parse import urlparse, unquote
from playwright.sync_api import sync_playwright
base=Path(sys.argv[1]).resolve() if len(sys.argv)>1 else Path(__file__).resolve().parents[1]
with sync_playwright() as pw:
 browser=pw.webkit.launch(executable_path=os.environ.get('MAND_WEBKIT'))
 for width,height in [(390,844),(820,1180),(1440,900)]:
  ctx=browser.new_context(viewport={'width':width,'height':height},is_mobile=width<=820,has_touch=width<=820,color_scheme='dark' if width==390 else 'light',service_workers='block')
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
  new_project('Guías de personaje')
  open_studio()
  page.locator('#component-studio-name').fill('Sorpresa de perfil')
  menu=page.locator('#component-drawing-guide')
  trigger=menu.locator('summary')
  trigger.click()
  view=page.locator('#component-guide-view')
  part=page.locator('#component-guide-part')
  expression=page.locator('#component-guide-expression')
  prep=page.locator('#component-guide-prepare')
  overlay=page.locator('#component-guide-overlay')
  stack=page.locator('#component-studio-layer-stack')
  assert prep.is_disabled()
  view.select_option('front')
  part.select_option('arm')
  page.locator('#component-guide-side').select_option('left')
  assert overlay.locator('.guide-joint').count()==3
  view.select_option('back')
  part.select_option('expression')
  assert prep.is_disabled() and expression.is_hidden()
  assert 'De espalda' in page.locator('#component-guide-instruction').inner_text()
  for orientation in ['front','left','right','three-left','three-right']:
   view.select_option(orientation)
   assert overlay.locator('.guide-target').count()==(2 if orientation in ('left','right') else 3)
  view.select_option('right')
  expression.select_option('surprise')
  assert overlay.locator('.guide-target').first.get_attribute('d').startswith('M34')
  assert stack.locator('[data-ink-trace]').count()==0
  box=page.locator('.component-guide-panel').bounding_box()
  assert box and box['x']>=0 and box['y']>=0 and box['x']+box['width']<=width+1 and box['y']+box['height']<=height+1,box
  assert box['width']>=240,box
  if width==390: page.screenshot(path='/tmp/mandarinita-selector-guia.png',animations='disabled')
  prep.click()
  assert 'Perfil derecho · Sorpresa' in page.locator('#component-studio-context').inner_text()
  assert not menu.evaluate('el=>el.open')
  assert overlay.locator('.guide-target').count()==2
  ghost=overlay.inner_html()
  page.locator('#component-studio-focus').click()
  assert overlay.inner_html()==ghost
  if width==820: page.screenshot(path='/tmp/mandarinita-guia-perfil.png',animations='disabled')
  canvas=page.locator('#component-studio-canvas')
  canvas.evaluate("""el=>{
   const fire=(type,x,y)=>{const p=el.createSVGPoint();p.x=x;p.y=y;const a=p.matrixTransform(el.getScreenCTM());el.dispatchEvent(new PointerEvent(type,{bubbles:true,pointerId:11,pointerType:'pen',button:type==='pointermove'?-1:0,pressure:.4,clientX:a.x,clientY:a.y}))};
   fire('pointerdown',158,156);fire('pointermove',172,176);fire('pointerup',201,179);
  }""")
  assert stack.locator('[data-ink-trace]').count()==1
  canvas.focus();page.keyboard.press('Control+z')
  assert stack.locator('[data-ink-trace]').count()==0 and overlay.locator('.guide-target').count()==2
  page.keyboard.press('Control+Shift+z')
  assert stack.locator('[data-ink-trace]').count()==1
  page.locator('#component-studio-save-insert').click()
  assert page.locator('#component-studio-dialog').is_hidden()
  assert page.locator('.artboard-canvas .placed.drawing').count()==1
  copies=page.evaluate("""()=>Object.values(localStorage).join(' ')""")
  assert 'Sorpresa de perfil' in copies and 'Perfil derecho · Sorpresa' in copies
  assert 'guide-target' not in copies and 'component-guide-overlay' not in copies
  assert not attempted and not errors,(attempted,errors)
  page.close();ctx.close()
  print(width,height,'selector, vistas, solo lienzo, lápiz, historial y guardado sin guía: OK',flush=True)
 browser.close()
