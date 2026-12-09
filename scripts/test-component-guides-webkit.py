"""Local visual smoke test. All requests are intercepted; MAND_WEBKIT is optional."""
import mimetypes, os, sys
from pathlib import Path
from urllib.parse import urlparse, unquote
from playwright.sync_api import sync_playwright
base=Path(sys.argv[1]).resolve() if len(sys.argv)>1 else Path(__file__).resolve().parents[1]
with sync_playwright() as pw:
 browser=pw.webkit.launch(executable_path=os.environ.get('MAND_WEBKIT'))
 for width,height in [(320,640),(390,844),(820,1180),(1180,820),(1440,900)]:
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
  title_context=page.locator('.component-studio-header')
  assert title_context.get_by_text('Dibujar con guía',exact=True).is_visible()
  assert page.locator('#studio-ink-toolbar #component-drawing-guide').count()==0
  assert page.locator('#component-studio-new-part').evaluate('el=>el.nextElementSibling.id')=='component-studio-layer-list'
  if width==1180: page.screenshot(path='/tmp/mandarinita-guia-encabezado-ipad.png',animations='disabled')
  trigger.click()
  trigger.focus();page.keyboard.press('Escape')
  assert not menu.evaluate('el=>el.open') and page.locator('#component-studio-dialog').is_visible()
  trigger.click()
  sheet=page.locator('#component-guide-sheet')
  fruit=page.locator('#component-guide-fruit')
  def view(v): return sheet.locator(f'[data-view="{v}"]')
  assert sheet.locator('button:visible').count()==6
  assert [btn.get_attribute('data-view') for btn in sheet.locator('button:visible').all()]==['three-left','three-right','left','front','right','back']
  def slot(v):
   return view(v).evaluate('el=>[getComputedStyle(el).gridColumnStart,getComputedStyle(el).gridRowStart]')
  assert slot('left')==['1','2'] and slot('front')==['2','2'] and slot('right')==['3','2']
  assert slot('back')==['2','3']
  view('front').focus()
  page.keyboard.press('Enter')
  assert view('front').get_attribute('aria-pressed')=='true'
  view('back').click()
  angles=page.locator('#component-guide-count')
  angles.select_option('8')
  assert sheet.locator('button:visible').count()==8
  assert view('high').is_visible() and view('low').is_visible()
  assert slot('high')==['2','1'] and slot('low')==['2','3'] and slot('back')==['2','4']
  angles.select_option('10')
  assert sheet.locator('button:visible').count()==10
  assert view('rear-left').is_visible() and view('rear-right').is_visible()
  assert view('high').locator('svg g g').first.get_attribute('transform') != view('low').locator('svg g g').first.get_attribute('transform')
  view('low').click();angles.select_option('6')
  assert not view('low').is_visible() and page.locator('#component-guide-prepare').is_disabled()
  assert page.locator('#component-guide-progress').inner_text()=='0 de 6 dibujadas'
  shapes=set()
  for shape in ['mandarin','avocado','berry','watermelon']:
   fruit.select_option(shape)
   for v in ['front','left','right','back','three-left','three-right']:
    assert view(v).locator('svg g .guide-target').count()==1
   shapes.add(view('front').locator('svg .guide-target').first.get_attribute('d'))
  assert len(shapes)==4
  fruit.select_option('free')
  assert view('front').locator('svg .guide-target').count()==0
  fruit.select_option('avocado')
  if width==1180:
   angles.select_option('10')
   page.screenshot(path='/tmp/mandarinita-ficha-aguacate-10.png',animations='disabled')
   angles.select_option('6')
  part=page.locator('#component-guide-part')
  expression=page.locator('#component-guide-expression')
  prep=page.locator('#component-guide-prepare')
  overlay=page.locator('#component-guide-overlay')
  stack=page.locator('#component-studio-layer-stack')
  assert prep.is_disabled()
  view('front').click()
  part.select_option('arm')
  page.locator('#component-guide-side').select_option('left')
  assert overlay.locator('.guide-joint').count()==3
  view('back').click()
  part.select_option('expression')
  assert prep.is_disabled() and expression.is_visible() and view('back').is_disabled()
  for orientation in ['front','left','right','three-left','three-right']:
   view(orientation).click()
   assert overlay.locator('.guide-target').count()==(2 if orientation in ('left','right') else 3)
  view('right').click()
  expression.select_option('surprise')
  assert overlay.locator('.guide-target').first.get_attribute('d').startswith('M34')
  assert stack.locator('[data-ink-trace]').count()==0
  page.wait_for_function("document.querySelector('.component-guide-panel').style.getPropertyValue('--control-panel-room')")
  box=page.locator('.component-guide-panel').bounding_box()
  assert box and box['x']>=0 and box['y']>=0 and box['x']+box['width']<=width+1 and box['y']+box['height']<=height+1,box
  assert box['width']>=240,box
  if width in (390,820,1440):
   view('front').scroll_into_view_if_needed()
   page.screenshot(path=f'/tmp/mandarinita-mapa-vistas-{width}.png',animations='disabled')
  prep.click()
  assert 'Perfil derecho · Sorpresa' in page.locator('#component-studio-context').inner_text()
  assert not menu.evaluate('el=>el.open')
  assert trigger.inner_text()=='Editar guía'
  trigger.click()
  page.locator('#component-guide-hide').click()
  assert trigger.inner_text()=='Dibujar con guía' and overlay.locator('.guide-target').count()==0
  trigger.click();view('right').click();prep.click()
  assert overlay.locator('.guide-target').count()==2
  ghost=overlay.inner_html()
  page.locator('#component-studio-focus').click()
  assert overlay.inner_html()==ghost
  style=page.locator('#component-studio-ink-style')
  assert style.input_value()=='manual'
  style.select_option('line')
  assert page.locator('#component-brush-bucket').is_disabled()
  assert 'no se aplican rellenos' in page.locator('#component-studio-status').inner_text()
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
  trigger.click()
  assert view('right').get_attribute('data-drawn')=='true'
  assert page.locator('#component-guide-progress').inner_text()=='1 de 5 dibujadas'
  view('front').click();prep.click()
  assert stack.locator('[data-layer-id]:visible [data-ink-trace]').count()==0
  canvas.evaluate('''el=>{
   const fire=(type,x,y)=>{const p=el.createSVGPoint();p.x=x;p.y=y;const a=p.matrixTransform(el.getScreenCTM());el.dispatchEvent(new PointerEvent(type,{bubbles:true,pointerId:12,pointerType:'pen',button:type==='pointermove'?-1:0,pressure:.4,clientX:a.x,clientY:a.y}))};
   fire('pointerdown',115,122);fire('pointermove',172,135);fire('pointerup',201,143);
  }''')
  trigger.click()
  assert view('front').get_attribute('data-drawn')=='true' and view('right').get_attribute('data-drawn')=='true'
  assert page.locator('#component-guide-progress').inner_text()=='2 de 5 dibujadas'
  view('right').click();prep.click()
  assert stack.locator('[data-layer-id]:visible [data-ink-trace]').count()==1
  page.locator('#component-studio-save-insert').click()
  assert page.locator('#component-studio-dialog').is_hidden()
  assert page.locator('.artboard-canvas .placed.drawing').count()==1
  copies=page.evaluate("""()=>Object.values(localStorage).join(' ')""")
  assert all(fragment in copies for fragment in ['Sorpresa de perfil','Perfil derecho · Sorpresa','De frente · Sorpresa','avocado'])
  assert all(fragment in copies for fragment in ['"guideAngle":{"id":"right","yaw":90,"pitch":0,"expression":"surprise"}','"guideAngle":{"id":"front","yaw":0,"pitch":0,"expression":"surprise"}'])
  assert 'guide-target' not in copies and 'component-guide-overlay' not in copies
  assert not attempted and not errors,(attempted,errors)
  page.close();ctx.close()
  print(width,height,'selector, vistas, solo lienzo, lápiz, historial y guardado sin guía: OK',flush=True)
 browser.close()
