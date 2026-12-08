"""Unsaved piece safety through the actual Studio; all network writes blocked."""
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
  new_project('Prueba de salida')
  guard=page.locator('#component-exit-dialog')
  dialog=page.locator('#component-studio-dialog')
  name=page.locator('#component-studio-name')
  traces=page.locator('#component-studio-layer-stack [data-ink-trace]')
  def draw():
   page.locator('#component-studio-canvas').evaluate("""el=>{
    const pt=el.createSVGPoint();
    for(const [type,x,y] of [['pointerdown',118,127],['pointermove',148,177],['pointerup',165,185]]){
      pt.x=x;pt.y=y;const p=pt.matrixTransform(el.getScreenCTM());
      el.dispatchEvent(new PointerEvent(type,{bubbles:true,pointerId:1,pointerType:'pen',button:0,pressure:.4,clientX:p.x,clientY:p.y}));
    }
   }""")
  def unload_prevented():
   return page.evaluate("""()=>{const ev=new Event('beforeunload',{cancelable:true});window.dispatchEvent(ev);return ev.defaultPrevented}""")
  def reopen(piece):
   page.locator('#component-studio-library-tab').click()
   page.locator('.component-studio-reopen summary').evaluate('(el)=>{if(!el.parentElement.open)el.click()}')
   page.locator('#component-studio-existing').select_option(label=piece)
   page.locator('#component-studio-edit').click()
  open_studio()
  assert not unload_prevented()
  page.locator('#component-studio-close').click()
  assert not guard.is_visible() and not dialog.is_visible()
  open_studio()
  draw();name.fill('Brazo A')
  assert traces.count()==1 and unload_prevented()
  page.locator('#component-studio-close').click()
  assert guard.is_visible() and page.evaluate('document.activeElement.id')=='component-exit-stay'
  page.locator('#component-exit-stay').click()
  assert not guard.is_visible() and traces.count()==1
  # Send the browser-native cancel path, not a click on the close button.
  page.keyboard.press('Escape')
  assert guard.is_visible()
  page.keyboard.press('Escape')
  assert not guard.is_visible() and dialog.is_visible() and traces.count()==1
  page.locator('#component-studio-close').click()
  page.evaluate("""()=>{const real=Storage.prototype.setItem;window.originalSetItem=real;Storage.prototype.setItem=function(key,value){if(key.startsWith('mandarinita-editor-project-v1:'))throw new Error('Fixture quota');return real.call(this,key,value);};}""")
  page.locator('#component-exit-save').click()
  assert guard.is_visible() and dialog.is_visible() and traces.count()==1
  assert 'No se guardó' in page.locator('#component-exit-error').inner_text()
  assert unload_prevented()
  page.evaluate('()=>Storage.prototype.setItem=window.originalSetItem')
  page.locator('#component-exit-save').click()
  dialog.wait_for(state='hidden')
  assert not guard.is_visible() and not unload_prevented()
  open_studio()
  reopen('Brazo A')
  assert name.input_value()=='Brazo A' and traces.count()==1 and not unload_prevented()
  page.locator('#component-studio-close').click()
  assert not guard.is_visible()
  open_studio()
  draw();name.fill('Brazo B')
  page.locator('#component-studio-save').click()
  assert not unload_prevented()
  name.fill('Brazo B editado')
  reopen('Brazo A')
  assert guard.is_visible() and page.locator('#component-exit-save').inner_text()=='Guardar y abrir'
  page.locator('#component-exit-discard').click()
  assert name.input_value()=='Brazo A' and not unload_prevented()
  reopen('Brazo B')
  assert name.input_value()=='Brazo B' and not unload_prevented()
  name.fill('Brazo B nuevo')
  reopen('Brazo A')
  page.locator('#component-exit-save').click()
  assert name.input_value()=='Brazo A'
  reopen('Brazo B nuevo')
  assert name.input_value()=='Brazo B nuevo' and traces.count()==1
  assert not errors and not attempted,(errors,attempted)
  print(f'{width}: clean close; dirty X/Escape/unload; failure retained; discard/save-to-reopen',flush=True)
  ctx.close()
 browser.close()
