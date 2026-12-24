"""Local visual smoke test. All requests are intercepted; MAND_WEBKIT is optional."""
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
  assert page.locator('#component-studio-context').inner_text()=='Cuerpo / silueta · Principal'
  page.locator('#component-studio-save').click()
  assert 'Dibuja al menos' in page.locator('#component-studio-status').inner_text(),(page.locator('#component-studio-status').inner_text(),errors,page.locator('#component-studio-save').bounding_box())
  page.locator('#component-studio-name').fill('Brazo de práctica')
  mando = page.locator('#component-studio-character option').evaluate_all("(opts) => opts.find(x=>x.value.startsWith('asset:Mando'))?.value")
  assert mando
  page.locator('#component-studio-character').select_option(mando)
  assert page.locator('#component-studio-character-reference').get_attribute('href')=='assets/characters/mando-transparent.webp'
  aguacatelo=page.locator('#component-studio-character option').evaluate_all("(opts) => opts.find(x=>x.value.startsWith('asset:Aguacatelo'))?.value")
  assert aguacatelo
  page.locator('#component-studio-character').select_option(aguacatelo)
  assert page.locator('#component-studio-character-reference').get_attribute('href')=='assets/characters/aguacatelo-transparent.png'
  page.locator('#component-studio-character').select_option(mando)
  page.locator('#component-studio-new-part summary').click()
  page.locator('#component-studio-part-type').select_option('arm')
  page.locator('#component-studio-part-side').select_option('right')
  page.locator('#component-studio-add-layer').click()
  assert page.locator('#component-studio-context').inner_text()=='Brazo / mano derecho · Principal'
  canvas=page.locator('#component-studio-canvas')
  canvas.evaluate("""el=>{
  const pt=el.createSVGPoint(); const transform=(x,y)=>{pt.x=x;pt.y=y;return pt.matrixTransform(el.getScreenCTM())};
  const fire=(type,pointerId,pointerType,x,y)=>{const p=transform(x,y);el.dispatchEvent(new PointerEvent(type,{bubbles:true,pointerId,pointerType,button:type==='pointermove'?-1:0,pressure:.4,clientX:p.x,clientY:p.y}))};
  fire('pointerdown',1,'pen',118,127);
  fire('pointerdown',2,'touch',90,80);
  fire('pointermove',1,'pen',148,177);
  fire('pointercancel',1,'pen',148,177);
  fire('pointerdown',3,'pen',178,167);
  fire('lostpointercapture',3,'pen',178,167);
  }""")
  assert page.locator('#component-studio-layer-stack [data-ink-trace]').count()==2, (errors,page.locator('#component-studio-status').inner_text())
  page.locator('#component-studio-undo-stroke').click()
  assert page.locator('#component-studio-layer-stack [data-ink-trace]').count()==1
  page.locator('#component-studio-redo-stroke').click()
  assert page.locator('#component-studio-layer-stack [data-ink-trace]').count()==2
  traces=page.locator('#component-studio-layer-stack [data-ink-trace]')
  canvas.focus()
  page.keyboard.press('Control+z')
  assert traces.count()==1 and page.locator('#component-studio-redo-stroke').is_enabled()
  page.keyboard.press('Control+Shift+z')
  assert traces.count()==2
  page.keyboard.press('Meta+z')
  assert traces.count()==1
  page.keyboard.press('Meta+Shift+z')
  assert traces.count()==2
  page.keyboard.press('Control+z')
  page.keyboard.press('Control+y')
  assert traces.count()==2
  name=page.locator('#component-studio-name')
  name.focus()
  page.keyboard.press('Control+z')
  assert traces.count()==2, 'Text inputs must retain native undo'
  name.fill('Brazo de práctica')
  canvas.focus()

  page.locator('#component-studio-save').click()
  assert page.locator('#component-studio-status').inner_text()=='Pieza guardada en este proyecto.'
  page.locator('#component-studio-library-tab').click()
  page.locator('.component-studio-reopen summary').click()
  page.locator('#component-studio-existing').select_option(label='Brazo de práctica')
  page.get_by_role('button',name='Abrir original').click()
  assert page.locator('#component-studio-layer-stack [data-ink-trace]').count()==2
  page.locator('#component-studio-save-insert').click()
  dialog.wait_for(state='hidden')
  assert page.locator('.artboard-canvas .placed.drawing').count()==1
  saved = page.evaluate("() => JSON.parse(localStorage.getItem('mandarinita-editor-projects-v1')).find(p=>p.title==='Original de Mando').id")
  read_saved = "() => JSON.parse(localStorage.getItem('mandarinita-editor-project-v1:' + localStorage.getItem('fixture-original-project'))).customComponents[0]"
  page.evaluate("(id) => localStorage.setItem('fixture-original-project',id)",saved)
  untouched=page.evaluate(read_saved)
  assert untouched['name']=='Brazo de práctica'
  page.reload()
  new_project('Nueva pose')
  open_studio()
  page.locator('#component-studio-library-tab').click()
  page.locator('#component-library-character').select_option(mando)
  page.locator('#component-library-part').select_option('arm')
  item=page.get_by_role('button',name='Usar copia de Brazo / mano derecho de Mando',exact=False)
  item.wait_for()
  if os.environ.get('REPORT_DIR'):
   report=Path(os.environ['REPORT_DIR']);report.mkdir(exist_ok=True,parents=True)
   page.screenshot(path=report/f'studio-{width}-biblioteca.png')
  item.click()
  assert page.locator('#component-studio-context').inner_text()=='Brazo / mano derecho · Principal'
  page.locator('.component-studio-position summary').click()
  page.get_by_role('button',name='Mover a la derecha').click()
  assert page.locator('#component-studio-layer-stack > g').last.get_attribute('transform')=='translate(2 0)'
  canvas.focus()
  page.keyboard.press('Control+z')
  assert page.locator('#component-studio-layer-stack > g').last.get_attribute('transform')=='translate(0 0)'
  page.keyboard.press('Control+Shift+z')
  assert page.locator('#component-studio-layer-stack > g').last.get_attribute('transform')=='translate(2 0)'

  page.locator('#component-studio-new-part summary').click()
  page.locator('#component-studio-part-type').select_option('body')
  page.get_by_role('button',name='Añadir parte',exact=True).click()
  canvas.evaluate('''el=>{
    const p=el.createSVGPoint();p.x=215;p.y=175;
    const point=p.matrixTransform(el.getScreenCTM());
    for(const type of ['pointerdown','pointerup']) el.dispatchEvent(new PointerEvent(type,{bubbles:true,pointerId:66,pointerType:'pen',button:0,pressure:.6,clientX:point.x,clientY:point.y}));
  }''')
  page.locator('#component-studio-name').fill('Mando saluda')
  assert page.get_by_role('button',name='Guardar pose',exact=True).is_visible()
  assert page.evaluate("() => document.querySelector('#component-studio-dialog').scrollWidth <= document.querySelector('#component-studio-dialog').clientWidth + 1")
  if os.environ.get('REPORT_DIR'):
   page.screenshot(path=report/f'studio-{width}-pose.png')
  page.get_by_role('button',name='Guardar e insertar').click()
  dialog.wait_for(state='hidden')
  assert page.locator('.artboard-canvas .placed.drawing').count()==2
  assert page.evaluate(read_saved)==untouched
  page.reload()
  page.get_by_role('button',name='Abrir Nueva pose').click()
  open_studio()
  page.locator('#component-studio-library-tab').click()
  page.locator('.component-studio-reopen summary').click()
  page.locator('#component-studio-existing').select_option(label='Mando saluda')
  page.locator('#component-studio-edit').click()
  assert page.locator('#component-studio-layer-stack [data-ink-trace]').count()==3
  page.reload()
  new_project('Tercer episodio')
  open_studio()
  page.locator('#component-studio-library-tab').click()
  page.locator('#component-library-character').select_option(mando)
  page.locator('#component-library-part').select_option('pose')
  page.get_by_role('button',name='Usar copia de Mando saluda de Mando',exact=False).click()
  assert page.locator('#component-studio-name').input_value()=='Mando saluda · copia'
  assert page.locator('#component-studio-layer-stack [data-ink-trace]').count()==3
  assert page.locator('#component-studio-layer-stack g[transform="translate(2 0)"]').count()==1
  assert not attempted,attempted
  assert not errors,errors
  print(width,'Studio: reopened saved art, imported a part across drafts, moved it, drew a body, saved and inserted two editable layers, and verified original unchanged. No network writes.',flush=True)
  ctx.close()
 browser.close()
