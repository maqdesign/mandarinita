"""Exercise genuine context-menu controls with synthetic art and no network writes."""
import mimetypes
import os
import sys
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import expect, sync_playwright

ROOT=Path(sys.argv[1]).resolve() if len(sys.argv)>1 else Path(__file__).resolve().parents[1]
BOARD='.artboard-canvas[data-panel-index="0"]'
ART=b'<svg xmlns="http://www.w3.org/2000/svg" height="100" width="100"><rect fill="#f87209" width="100" height="100" rx="12"/></svg>'

def exercise(browser,width,height):
 ctx=browser.new_context(viewport={'width':width,'height':height},has_touch=width<1000,is_mobile=width<1000,
                         color_scheme='dark' if width==390 else 'light',service_workers='block')
 writes,errors=[],[]
 def route(router):
  request=router.request;url=urlparse(request.url)
  if url.scheme in ('data','blob'):return router.continue_()
  if request.method!='GET':writes.append(url.path);return router.abort()
  if url.hostname!='mandarinita.art':return router.abort()
  if url.path=='/api/auth/session':return router.fulfill(json={'configured':False,'user':None})
  if url.path.startswith('/api/') or url.path=='/instagram-qa':return router.fulfill(status=503,json={'error':'Fixture'})
  path=ROOT/('editor.html' if url.path=='/editor' else url.path.lstrip('/'))
  return router.fulfill(path=path,content_type=mimetypes.guess_type(path)[0] or 'application/octet-stream') if path.is_file() else router.fulfill(status=404)
 ctx.route('**/*',route)
 page=ctx.new_page();page.set_default_timeout(7000)
 page.on('pageerror',lambda error:errors.append(str(error)))
 page.goto('https://mandarinita.art/editor')
 page.locator('#new-project').click()
 if page.locator('[data-content-type="episode"]').is_visible():page.locator('[data-content-type="episode"]').click()
 page.locator('[data-template=carousel]').click()
 page.locator('#episode-template-form button[type=submit]').click()
 board=page.locator(BOARD)
 for i,name in enumerate(['Atrás','Centro','Medio','Delante']):
  page.locator('#asset-file').set_input_files({'name':name+'.svg','mimeType':'image/svg+xml','buffer':ART})
  expect(board.locator(':scope > .placed')).to_have_count(i+1)
  inspector=page.locator('#mobile-properties')
  if not page.locator('#p-x').is_visible() and inspector.is_visible():inspector.click()
  for field,value in [('x',140),('y',110),('w',210),('h',210)]:
   page.locator('#p-'+field).evaluate('(el,value)=>{el.value=String(value);el.dispatchEvent(new Event("change"));}',value)
 close=page.locator('#close-inspector')
 if close.count():close.evaluate('el=>el.click()')
 close_lib=page.locator('#close-library')
 if close_lib.count():close_lib.evaluate('el=>el.click()')
 children=board.locator(':scope > .placed')
 ids=children.evaluate_all('items=>items.map(el=>el.dataset.id)')
 rear,center,mid,front=ids
 menu=page.locator('#canvas-context-menu')
 def stack():
  return children.evaluate_all('items=>items.map(el=>el.dataset.id)')
 def placement(ident):
  return board.locator('.placed[data-id="'+ident+'"]')
 def xy_at(ident):
  return placement(ident).evaluate('el=>{const r=el.getBoundingClientRect();return [r.left+r.width*.56,r.top+r.height*.48];}')
 def release(ident,pointer_id,xy):
  placement(ident).evaluate("""(el,[id,[x,y]])=>el.dispatchEvent(new PointerEvent('pointerup',{
   bubbles:true,cancelable:true,pointerId:id,pointerType:'touch',isPrimary:true,button:0,clientX:x,clientY:y}));""",[pointer_id,xy])
 def begin_touch(ident,pointer_id,xy):
  placement(ident).evaluate("""(el,[id,[x,y]])=>el.dispatchEvent(new PointerEvent('pointerdown',{
   bubbles:true,cancelable:true,pointerId:id,pointerType:'touch',isPrimary:true,button:0,clientX:x,clientY:y}));""",[pointer_id,xy])
 def order(action):
  menu.locator('[data-context-action="layer-'+action+'"]').click()
  expect(menu).to_be_hidden()
 def open_keyboard(ident):
  node=placement(ident)
  node.focus()
  page.keyboard.press('Shift+F10')
  expect(menu).to_be_visible()

 # A second finger aborts the first object hold. No menu should interrupt pan.
 xy=xy_at(front)
 begin_touch(front,7,xy)
 board.evaluate("""(el,[x,y])=>el.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,cancelable:true,pointerId:8,
     isPrimary:false,pointerType:'touch',button:0,clientX:x+25,clientY:y+30}));""",xy)
 page.wait_for_timeout(620)
 expect(menu).to_be_hidden()
 release(front,7,xy)
 release(front,8,xy)
 # A stationary touch opens the menu; its later click is not an action.
 begin_touch(front,11,xy)
 expect(menu).to_be_visible()
 release(front,11,xy)
 placement(front).evaluate("""el=>el.dispatchEvent(new MouseEvent('click',{bubbles:true,detail:1}));""")
 expect(menu).to_be_visible()
 expect(menu.locator('[data-context-action=layer-front]')).to_be_disabled()
 expect(menu.locator('[data-context-action=layer-back]')).to_be_enabled()
 def assert_fits():
  metrics=menu.evaluate("""el=>{
   const r=el.getBoundingClientRect(), v=window.visualViewport;
   const width=v?.width||innerWidth,height=v?.height||innerHeight,x=v?.offsetLeft||0,y=v?.offsetTop||0;
   const actions=[...el.querySelectorAll('button,select')].map(b=>{const q=b.getBoundingClientRect();return {
     action:b.dataset.contextAction||b.getAttribute('aria-label'),h:q.height,
     inView:q.left>=x&&q.right<=x+width&&q.top>=y&&q.bottom<=y+height
   };});
   return {menuHeight:r.height,viewHeight:height,scroll:el.scrollHeight-el.clientHeight,
     menuInside:r.left>=x&&r.right<=x+width&&r.top>=y&&r.bottom<=y+height,
     cols:getComputedStyle(el).getPropertyValue('--context-columns'),actions};
  }""")
  assert metrics['menuInside'] and metrics['scroll']<=1,metrics
  assert all(row['inView'] and row['h']>=44 for row in metrics['actions']),metrics
  assert int(metrics['cols'])>=2,metrics
  for action in ('copy','cut','paste','duplicate','delete','layer-back','layer-front','layer-forward','layer-backward'):
   expect(menu.locator('[data-context-action="'+action+'"]')).to_be_visible()
 assert_fits()
 expect(menu.locator('[data-context-action=layer-backward]')).to_have_text('Atrasar una capa')
 if width==390 and os.getenv('CONTEXT_SCREENSHOT'):page.screenshot(path=os.environ['CONTEXT_SCREENSHOT'])
 order('backward')
 assert stack()==[rear,center,front,mid],stack()
 open_keyboard(front)
 assert_fits()
 menu.locator('[data-context-action=layer-front]').focus()
 page.keyboard.press('ArrowRight')
 expect(menu.locator('[data-context-action=layer-forward]')).to_be_focused()
 expect(menu.locator('[data-context-action=layer-forward]')).to_have_text('Adelantar una capa')
 order('forward')
 assert stack()==ids,stack()
 open_keyboard(front)
 order('back')
 assert stack()==[front,rear,center,mid],stack()
 open_keyboard(mid)
 button=menu.locator('[data-context-action="choose:'+rear+'"]')
 expect(button).to_be_visible()
 button.click()
 expect(menu).to_be_hidden()
 expect(placement(rear)).to_have_class(__import__('re').compile(r'\bselected\b'))
 expect(placement(rear)).to_be_focused()
 # Overlap selection survives another hold on the foreground artwork.
 another_xy=xy_at(mid)
 if height>=500:
  begin_touch(mid,12,another_xy)
  expect(menu).to_have_attribute('aria-label',__import__('re').compile(r'Acciones de Atrás'))
  release(mid,12,another_xy)
  page.keyboard.press('Escape')
 open_keyboard(rear)
 order('front')
 assert stack()==[front,center,mid,rear],stack()
 expect(placement(rear)).to_have_class(__import__('re').compile(r'\bselected\b'))
 open_keyboard(rear)
 page.keyboard.press('End')
 expect(menu.get_by_role('menuitem',name='Borrar elemento')).to_be_focused()
 page.keyboard.press('Escape')
 expect(menu).to_be_hidden()
 expect(placement(rear)).to_be_focused()
 # Long stacks use a native picker for every covered layer, while all edit actions remain visible.
 if width==390:
  for i in range(4):
   page.locator('#asset-file').set_input_files({'name':f'Capa {i}.svg','mimeType':'image/svg+xml','buffer':ART})
   expect(children).to_have_count(5+i)
   for field,value in [('x',140),('y',110),('w',210),('h',210)]:
    page.locator('#p-'+field).evaluate('(el,value)=>{el.value=String(value);el.dispatchEvent(new Event("change"));}',value)
  top=stack()[-1]
  open_keyboard(top)
  assert_fits()
  layers=menu.locator('select.canvas-context-stack')
  expect(layers).to_be_visible()
  assert layers.locator('option').count()==8
  layers.select_option(rear)
  expect(menu).to_be_hidden()
  expect(placement(rear)).to_be_focused()
 assert not errors and not writes,(errors,writes)
 ctx.close()
 print(f'{width}×{height}: long-press and release, multitouch cancel, four real order actions, choosing rear, keyboard, alignment: OK',flush=True)

with sync_playwright() as pw:
 browser=getattr(pw,os.environ.get('TALLER_ENGINE','webkit')).launch(executable_path=os.environ.get('TALLER_BROWSER') or os.environ.get('MAND_WEBKIT'))
 for size in [(320,568),(390,844),(667,320),(820,1180),(1440,900)]:exercise(browser,*size)
 browser.close()
