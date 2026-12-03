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
  page.locator('#new-project').click()
  if page.locator('[data-content-type="episode"]').is_visible():page.locator('[data-content-type="episode"]').click()
  page.locator('[data-template="carousel"]').click()
  studio=page.locator('#open-component-studio')
  if not studio.is_visible():page.locator('#mobile-library').click()
  studio.click()
  dialog=page.get_by_role('dialog',name='Taller de piezas')
  dialog.wait_for()
  assert page.locator('#component-studio-context').inner_text()=='Cuerpo / silueta · Principal'
  page.locator('#component-studio-save').click()
  assert 'Dibuja al menos' in page.locator('#component-studio-status').inner_text(),(page.locator('#component-studio-status').inner_text(),errors,page.locator('#component-studio-save').bounding_box())
  page.locator('#component-studio-name').fill('Brazo de práctica')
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
  page.locator('#component-studio-save').click()
  assert page.locator('#component-studio-status').inner_text()=='Pieza guardada en este proyecto.'
  page.locator('#component-studio-edit').click()
  assert page.locator('#component-studio-layer-stack [data-ink-trace]').count()==2
  page.locator('#component-studio-save-insert').click()
  dialog.wait_for(state='hidden')
  assert page.locator('.artboard-canvas .placed.drawing').count()==1
  assert page.evaluate("JSON.parse(localStorage.getItem('mandarinita-editor-projects-v1')).some(p=> JSON.parse(localStorage.getItem('mandarinita-editor-project-v1:'+p.id))?.customComponents?.some(c=>c.name==='Brazo de práctica'))")
  page.reload()
  page.get_by_role('button',name='Abrir Episodio nuevo').click()
  if not studio.is_visible():page.locator('#mobile-library').click()
  studio.click()
  assert page.locator('#component-studio-existing option').count()==2
  page.locator('#component-studio-existing').select_option(label='Brazo de práctica')
  page.locator('#component-studio-edit').click()
  assert page.locator('#component-studio-layer-stack [data-ink-trace]').count()==2
  assert not attempted,attempted
  assert not errors,errors
  print(width,'Studio synthetic: cancel and lost capture, dot, undo/redo, body-part layer, save, re-open, insert, reload. No network writes.',flush=True)
  ctx.close()
 browser.close()
