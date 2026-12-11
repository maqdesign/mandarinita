"""Real editor, simulated local data only; checks layer reordering and reduced motion."""
import mimetypes, os, re
from pathlib import Path
from urllib.parse import urlparse, unquote
from playwright.sync_api import sync_playwright

base=Path(os.environ.get('MAND_BASE') or Path(__file__).resolve().parents[1])
overrides=Path(__file__).resolve().parents[1]
def exercise(browser,width,height,reduced='no-preference',touch=False):
    ctx=browser.new_context(viewport={'width':width,'height':height},is_mobile=touch,has_touch=touch,
                            service_workers='block',reduced_motion=reduced,color_scheme='dark' if touch else 'light')
    writes,errors=[],[]
    def route(r):
        u=urlparse(r.request.url)
        if u.scheme in ('data','blob'): return r.continue_()
        if r.request.method!='GET': writes.append(u.path);return r.abort()
        if u.hostname!='mandarinita.art':return r.abort()
        if u.path=='/api/auth/session':return r.fulfill(json={'configured':False,'user':None})
        if u.path=='/instagram-qa':return r.fulfill(json={'publishEnabled':False})
        if u.path.startswith('/api/'):return r.fulfill(json={'error':'QA'},status=503)
        rel='editor.html' if u.path=='/editor' else unquote(u.path).lstrip('/')
        f=overrides/rel
        if not f.is_file():f=base/rel
        if f.is_file():return r.fulfill(path=str(f),content_type=mimetypes.guess_type(f)[0] or 'application/octet-stream')
        return r.fulfill(status=404)
    ctx.route('**/*',route)
    p=ctx.new_page()
    p.set_default_timeout(8500)
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.goto('https://mandarinita.art/editor')
    p.locator('#new-project').click()
    p.locator('[data-content-type="episode"]').click()
    p.locator('[data-template="blank"]').click()
    p.locator('#episode-template-form button[type="submit"]').click()
    title='Capas QA'
    p.locator('#project-title').fill(title)
    p.evaluate("""name=>{
      const index=JSON.parse(localStorage.getItem('mandarinita-editor-projects-v1'));
      const p=index[0], k='mandarinita-editor-project-v1:'+p.id, draft=JSON.parse(localStorage.getItem(k));
      draft.title=p.title=name;
      draft.panels[0].items=['A','B','C','D'].map((title,i)=>({id:title,type:'text',name:title,text:title,x:80+i*20,y:60,w:100,h:44,fontSize:18,rotation:0}));
      draft.selected=null;localStorage.setItem(k,JSON.stringify(draft));localStorage.setItem('mandarinita-editor-projects-v1',JSON.stringify(index));
    }""",title)
    p.reload()
    p.get_by_role('button',name='Abrir '+title).click()
    tab=p.locator('#tab-layers')
    if not tab.is_visible():p.locator('#mobile-library').click()
    tab.click()
    rows=p.locator('#layer-list .layer-row')
    def order():return rows.locator('.layer-label').all_text_contents()
    def item(name):return rows.filter(has=p.locator('.layer-label',has_text=re.compile('^'+re.escape(name)+'$')))
    def store_order():
        return p.evaluate("""name=>{let p=JSON.parse(localStorage.getItem('mandarinita-editor-projects-v1')).find(x=>x.title===name);return JSON.parse(localStorage.getItem('mandarinita-editor-project-v1:'+p.id)).panels[0].items.map(x=>x.name).reverse();}""",title)
    assert order()==['D','C','B','A']
    assert rows.locator('button').count()==12
    assert p.locator('#layer-command-up').is_disabled()
    item('B').locator('.layer-name').click()
    p.evaluate("""()=>{const real=Element.prototype.animate;window.__rowMoves=0;Element.prototype.animate=function(...args){if(this.classList.contains('layer-row'))window.__rowMoves++;return real.apply(this,args);}}""")
    p.locator('#layer-command-up').click()
    assert order()==store_order()==['D','B','C','A']
    assert (p.evaluate('window.__rowMoves')>0)==(reduced=='no-preference')
    item('B').locator('.layer-name').press('Alt+ArrowUp')
    assert order()==store_order()==['B','D','C','A']
    assert p.locator('#layer-command-up').is_disabled()
    assert p.locator('#layer-order-message').inner_text()=='B, posición 1 de 4.'
    item('B').locator('.layer-name').press('F2')
    renamed=p.locator('.layer-name-input');renamed.fill('B nueva');renamed.press('Enter')
    assert order()==['B nueva','D','C','A']
    item('C').locator('.layer-name').dblclick()
    renamed.fill('C nueva');renamed.press('Enter')
    assert order()==['B nueva','D','C nueva','A']
    grip=item('B nueva').locator('.layer-grip')
    p.wait_for_function("!document.getAnimations().some(animation => animation.playState==='running' && animation.effect.target.classList?.contains('layer-row'))")
    target=item('A').bounding_box()
    if touch:
        # Synthetic touch exercises PointerEvent handlers without requiring trusted pointer capture.
        grip.evaluate("""(g,{x,y})=>{
          const l=g.closest('#layer-list'),b=g.getBoundingClientRect(),opts={bubbles:true,button:0,pointerId:3,pointerType:'touch',isPrimary:true};
          l.setPointerCapture=()=>{};
          g.dispatchEvent(new PointerEvent('pointerdown',{...opts,clientX:b.x+b.width/2,clientY:b.y+b.height/2}));
          l.dispatchEvent(new PointerEvent('pointermove',{...opts,clientX:x,clientY:y}));
        }""",{'x':target['x']+20,'y':target['y']+target['height']*.9})
    else:
        b=grip.bounding_box();p.mouse.move(b['x']+b['width']/2,b['y']+b['height']/2);p.mouse.down()
        p.mouse.move(b['x']+b['width']/2,target['y']+target['height']*.9,steps=9)
    assert order()==['D','C nueva','A','B nueva'],order()
    assert store_order()==['B nueva','D','C nueva','A'],'Drag must not persist during pointer move'
    assert p.locator('.layer-drag-ghost').is_visible()
    if touch:p.locator('#layer-list').dispatch_event('pointerup',{'pointerId':3,'pointerType':'touch','isPrimary':True})
    else:p.mouse.up()
    assert not p.locator('.layer-drag-ghost').count()
    assert order()==store_order()==['D','C nueva','A','B nueva']
    item('A').locator('.lock').click()
    assert item('A').get_by_role('button',name='Desbloquear capa A').is_visible()
    assert not writes and not errors,(writes,errors)
    if os.environ.get('MAND_SHOTS'):p.screenshot(path=f"/tmp/mandarinita-layers-{width}.png", animations='disabled')
    print(width,height,reduced,'touch' if touch else 'mouse','orden, reflujo, teclado, bloqueo: OK',flush=True)
    ctx.close()

with sync_playwright() as pw:
    browser=pw.webkit.launch(executable_path=os.environ.get('MAND_WEBKIT'))
    for w,h,r,t in [(390,844,'reduce',True),(820,1180,'no-preference',True),(1440,900,'no-preference',False)]:
        exercise(browser,w,h,r,t)
    browser.close()
