"""Studio and episode part rotation regression. All requests are intercepted; MAND_WEBKIT is optional."""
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
  new_project('Prueba local de giro')
  open_studio()
  page.locator('#component-studio-name').fill('Componente de prueba')
  canvas=page.locator('#component-studio-canvas')
  stack=page.locator('#component-studio-layer-stack')
  position=page.locator('.component-studio-position')
  position.locator('summary').click()
  angle=page.locator('#component-layer-angle')
  assert angle.is_disabled()
  def ink(points, layer_space=False):
   canvas.evaluate("""(el,{points,layer_space})=>{
     const frame=layer_space?el.querySelector('[data-layer-id]'):el;
     const matrix=frame.getScreenCTM();
     for(const [i,[x,y]] of points.entries()){
      const p=new DOMPoint(x,y).matrixTransform(matrix);
      const type=i===0?'pointerdown':i===points.length-1?'pointerup':'pointermove';
      el.dispatchEvent(new PointerEvent(type,{bubbles:true,pointerId:11,pointerType:'pen',button:type==='pointermove'?-1:0,pressure:.5,clientX:p.x,clientY:p.y}));
     }
   }""", {'points':points,'layer_space':layer_space})
  ink([[100,170],[150,170],[200,170],[230,170]])
  assert angle.is_enabled()
  before_canvas=page.locator('#component-studio-view').get_attribute('transform')
  angle.fill('90');angle.press('Tab')
  assert angle.input_value()=='90'
  part=stack.locator('[data-layer-id]').first
  assert part.get_attribute('transform').startswith('translate(0 0) rotate(90 '),part.get_attribute('transform')
  assert page.locator('#component-studio-view').get_attribute('transform')==before_canvas
  page.get_by_role('button',name='Girar la parte 15 grados a la izquierda').click()
  assert angle.input_value()=='75'
  page.locator('#component-studio-undo-stroke').click()
  assert angle.input_value()=='90'
  page.get_by_role('button',name='Restablecer giro de la parte').click()
  assert angle.input_value()=='0'
  page.locator('#component-studio-undo-stroke').click()
  assert angle.input_value()=='90'
  ink([[135,145],[152,158],[175,175]], True)
  assert part.locator('[data-ink-trace]').count()==2
  page.locator('#component-studio-new-part summary').click()
  page.locator('#component-studio-part-type').select_option('arm')
  page.locator('#component-studio-part-side').select_option('left')
  page.locator('#component-studio-add-layer').click()
  ink([[240,150],[258,160],[274,168],[290,180]])
  assert angle.input_value()=='0'
  assert part.get_attribute('transform').startswith('translate(0 0) rotate(90 '),part.get_attribute('transform')
  assert stack.locator('[data-layer-id]').count()==2
  assert stack.locator('[data-layer-id]').last.get_attribute('transform')=='translate(0 0)'
  page.locator('#component-studio-save-insert').click()
  page.locator('#component-studio-dialog').wait_for(state='hidden')
  stored=page.evaluate("""()=>{
    const projects=JSON.parse(localStorage.getItem('mandarinita-editor-projects-v1'));
    const p=projects.find(x=>x.title==='Prueba local de giro');
    return JSON.parse(localStorage.getItem('mandarinita-editor-project-v1:'+p.id));
  }""")
  original=stored['customComponents'][0]['layers']
  assert original[0]['rotation']==90 and original[1].get('rotation',0)==0
  assert abs(original[0]['strokes'][1]['points'][0]['x']-135)<.5
  assert abs(original[0]['strokes'][1]['points'][0]['y']-145)<.5
  artwork=stored['panels'][0]['items']
  assert len(artwork)==2 and all(x['type']=='drawing' for x in artwork)
  for item in artwork: assert item['rotation']==0 and len(item['strokes'])>=1
  original_first=artwork[0]['strokes'][0]['points']
  assert abs(original_first[-1]['x']-original_first[0]['x'])<.5
  assert original_first[-1]['y']>original_first[0]['y']+90
  props=page.locator('#p-rot')
  if not props.is_visible() and page.locator('#mobile-properties').is_visible(): page.locator('#mobile-properties').click()
  if not props.is_visible():
   panel=page.get_by_role('button',name='Propiedades')
   if panel.count(): panel.first.click()
  if props.is_visible():
   props.focus(); props.press('ArrowRight')
   assert props.evaluate('el=>document.activeElement===el')
   assert props.input_value()=='1'
  else:
   assert props.count() and props.get_attribute('type')=='range', 'Missing episode rotation control'
  assert not attempted and not errors,(attempted,errors)
  page.close();ctx.close()
  print(width,height,'giro por capa, deshacer, Pencil en capa girada, inserción editable: OK',flush=True)
 browser.close()
