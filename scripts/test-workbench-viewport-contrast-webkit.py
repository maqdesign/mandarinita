"""Measure and optionally capture private Taller controls using synthetic, read-only browser fixtures."""
import json,mimetypes,os
from pathlib import Path
from urllib.parse import urlparse,unquote
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
out=Path(os.environ['VIEWPORT_REPORT']) if os.environ.get('VIEWPORT_REPORT') else None
if out: out.mkdir(exist_ok=True,parents=True)
POST={'id':'12345','type':'IMAGE','caption':'Una historieta importada de prueba','permalink':'https://www.instagram.com/p/fixture123/','publishedAt':'2026-07-03T12:00:00.000Z','ticket':'fixture'}
PHOTO='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAOb+D/UAAAAASUVORK5CYII='

def exercise(b,w,h,theme):
 ctx=b.new_context(viewport={'width':w,'height':h},has_touch=w<1000,color_scheme=theme,service_workers='block',is_mobile=w<650)
 errors=[];writes=[]; issues=[]
 def serve(r):
  u=urlparse(r.request.url); method=r.request.method
  if u.scheme in ('blob','data'):return r.continue_()
  if u.hostname!='mandarinita.art':return r.abort()
  if method!='GET': writes.append((method,u.path))
  if u.path=='/api/auth/session':return r.fulfill(json={'configured':False,'user':None})
  if u.path=='/api/editor/instagram-links':return r.fulfill(json={'links':[]})
  if u.path=='/api/editor/projects' or u.path=='/api/projects':return r.fulfill(json={'projects':[]})
  if u.path=='/api/editor/instagram-import':
   if method=='POST':return r.fulfill(json={'post':POST,'images':[{'mime':'image/png','body':PHOTO}]})
   return r.fulfill(json={'posts':[POST],'nextCursor':None})
  if u.path=='/api/editor/instagram-schedule':return r.fulfill(json={'enabled':True,'jobs':[]})
  if u.path=='/instagram-qa':return r.fulfill(json={'publishEnabled':True})
  if method!='GET' or u.path.startswith('/api/'):return r.fulfill(status=503,json={'error':'Fixture'})
  path=root/('editor.html' if u.path=='/editor' else ('admin.html' if u.path=='/admin' else unquote(u.path).lstrip('/')))
  if path.is_file():return r.fulfill(path=path,content_type=mimetypes.guess_type(path)[0] or 'application/octet-stream')
  return r.fulfill(status=404)
 ctx.route('**/*',serve)
 p=ctx.new_page();p.set_default_timeout(3500)
 p.on('pageerror',lambda e:errors.append(str(e)))
 def click(s):
  l=p.locator(s).first
  l.click()
 def inspect(label,sel,geom=True,shot=False):
  l=p.locator(sel).first
  if not l.is_visible():
   issues.append([label,'NOT VISIBLE',sel]);return
  if out and shot:
   p.screenshot(path=out / f'{w}x{h}-{theme}-{label}.png',animations='disabled')
  p.evaluate('() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))')
  stats=l.evaluate(r'''(root)=>{
    const rect=root.getBoundingClientRect(), W=document.documentElement.clientWidth,H=window.innerHeight;
    const gap=2, geom=[rect.left,rect.top,rect.right-W,rect.bottom-H].map(v=>Math.round(v));
    const visible=e=>!!e.getClientRects().length && getComputedStyle(e).visibility==='visible' && !e.closest('[hidden]');
    const parse=c=>(c.match(/[\d.]+/g)||[]).slice(0,4).map(Number);
    const mix=(a,b)=>a.slice(0,3).map((v,i)=>v*(a[3]??1)+b[i]*(1-(a[3]??1)));
    const lum=c=>c.slice(0,3).map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((s,v,i)=>s+[.2126,.7152,.0722][i]*v,0);
    const background=e=>{const arr=[];for(let node=e;node;node=node.parentElement){const sty=getComputedStyle(node);if(sty.backgroundImage!=='none')return null;const c=parse(sty.backgroundColor);arr.push(c);if(c.length===3||c[3]===1)break;}return arr.reverse().reduce((b,c)=>mix(c,b),[255,255,255]);};
    const controls=[...root.querySelectorAll('button,input,select,textarea,summary,a,[role=tab],label,output')].filter(visible);
    const overflow=controls.flatMap(el=>{const r=el.getBoundingClientRect();if(r.width<2||r.height<2)return [];
      let xc=false,yc=false;for(let n=el.parentElement;n;n=n.parentElement){const s=getComputedStyle(n),nr=n.getBoundingClientRect();if(['auto','scroll'].includes(s.overflowX) && nr.left>=-gap && nr.right<=W+gap)xc=true;if(['auto','scroll'].includes(s.overflowY)&&nr.top>=-gap&&nr.bottom<=H+gap)yc=true;}
      if((!xc&&(r.left < -gap || r.right>W+gap))||(!yc&&(r.top < -gap || r.bottom>H+gap)))return [el.id||el.getAttribute('aria-label')||el.textContent.trim().slice(0,30)];
      return [];});
    const contrast=controls.flatMap(el=>{
      if(el.disabled||el.type==='hidden'||el.type==='range'||el.type==='color'||el.type==='checkbox'||el.type==='radio'||el.type==='file'||el.closest('[aria-hidden=true]'))return [];
      const caption=el.tagName==='SELECT'?el.selectedOptions[0]?.textContent:(el.value || [...el.childNodes].filter(n=>n.nodeType===3).map(n=>n.textContent).join('')||el.textContent).trim();
      if(!caption||!/[A-Za-zÀ-ž]/.test(caption))return [];
      const s=getComputedStyle(el),bg=background(el);if(!bg)return [];
      const fg=mix(parse(s.color),bg),x=lum(fg),y=lum(bg),ratio=(Math.max(x,y)+.05)/(Math.min(x,y)+.05);
      const limit=(parseFloat(s.fontSize)>=24||(s.fontWeight>=700&&parseFloat(s.fontSize)>=18.66))?3:4.5;
      return ratio<limit?[{name:el.id||caption.slice(0,36),ratio:Math.round(ratio*100)/100,fg:s.color,bg:bg.map(Math.round)}]:[];
    });
    return {geom, overflow:[...new Set(overflow)].slice(0,12), contrast};
  }''')
  if geom and (min(stats['geom'][:2])<-2 or max(stats['geom'][2:])>2):issues.append([label,'panel fuera',stats['geom']])
  if stats['overflow']:issues.append([label,'controles fuera',stats['overflow']])
  if stats['contrast']:issues.append([label,'contraste',stats['contrast'][:20]])
 def dismiss():
  p.keyboard.press('Escape')
 def open_dialog(s,label,selector=None):
  if selector: click(selector)
  else:p.locator(s).evaluate('e=>e.showModal()')
  inspect(label,s,shot=True)
 p.goto('https://mandarinita.art/editor',wait_until='domcontentloaded')
 try:
  inspect('inicio','.home-header',shot=True)
  open_dialog('#ig-import-dialog','importar-instagram','#open-ig-import-home');dismiss()
  click('#new-project')
  inspect('tipo','#new-content-dialog',shot=True)
  click('[data-content-type="episode"]')
  inspect('plantillas','#template-dialog',shot=True)
  click('[data-template="carousel"]')
  click('#episode-template-form button[type="submit"]')
  inspect('cabecera','.topbar',shot=True)
  inspect('controles','.workspace-bar')
  click('#view-settings summary')
  inspect('formato','.view-settings-panel',shot=True)
  click('#view-settings summary')
  click('#toggle-draw'); inspect('dibujo','#draw-toolbar',shot=True)
  click('#draw-toolbar .ink-controls summary');inspect('grosor','#draw-toolbar .ink-settings-panel',shot=True)
  click('#draw-toolbar .ink-colors summary');inspect('color','#draw-toolbar .ink-swatches',shot=True)
  click('#toggle-draw')
  click('.taller-shell-trigger');inspect('menu','#taller-shell-menu');dismiss()
  if not p.locator('#open-component-studio').is_visible():click('#mobile-library')
  inspect('componentes','#library-panel',shot=True)
  open_dialog('#component-studio-dialog','piezas','#open-component-studio')
  click('#studio-ink-toolbar .ink-colors summary');inspect('piezas-color','#studio-ink-toolbar .ink-swatches',shot=True)
  dismiss();dismiss()
  if p.locator('#component-studio-dialog').is_visible():p.locator('#component-studio-dialog').evaluate('e=>e.close()')
  if w<=1100 and p.locator('#close-library').is_visible():click('#close-library')
  open_dialog('#text-style-dialog','tipografias','#text-style');dismiss()
  episode_art=b'<svg xmlns="http://www.w3.org/2000/svg" width="30" height="30"><circle cx="15" cy="15" r="13" fill="#f87209"/></svg>'
  p.locator('#asset-file').set_input_files({'name':'sombra.svg','mimeType':'image/svg+xml','buffer':episode_art})
  if not p.locator('#p-object-shadow').is_visible() or (w<=1100 and p.locator('#mobile-properties').get_attribute('aria-expanded')=='false'):
   click('#mobile-properties')
  p.locator('#p-object-shadow').select_option('ground')
  inspect('propiedades','#inspector-panel',shot=True)
  inspect('sombra','.object-shadow-controls',geom=False)
  reach=p.locator('#p-object-shadow-reach'); reach.scroll_into_view_if_needed()
  bounds=reach.bounding_box()
  if not bounds or bounds['y'] < 0 or bounds['y']+bounds['height'] > h:
   issues.append(['sombra','Alcance no se alcanza al desplazar',bounds])
  if w<=1100 and p.locator('#close-inspector').is_visible():click('#close-inspector')
  click('#preview-export')
  p.locator('#export-preview-pages img').first.wait_for(timeout=10000)
  inspect('vista-final','#export-preview-dialog',shot=True)
  click('#export-preview-meta');inspect('publicar','#publish-channels',shot=True)
  click('[data-publish-channel="instagram"]');inspect('instagram','#instagram-publisher',shot=True)
  click('#ig-open-schedule');inspect('programar','#ig-schedule-dialog',shot=True)
 except Exception as e:
  issues.append(['browser',' '.join(str(e).splitlines()[:4])])
 assert not errors and not writes,(w,h,theme,errors,writes)
 ctx.close()
 return [w,h,theme,issues]
with sync_playwright() as pw:
 b=pw.webkit.launch(executable_path=os.environ.get('WEBKIT_EXECUTABLE'))
 cases = [(320,568),(390,844),(667,375),(820,1180),(1024,768),(1440,900)]
 selected = os.environ.get('VIEWPORT_WIDTHS')
 if selected: cases = [(w,h) for w,h in cases if str(w) in selected.split(',')]
 passed = True
 for w,h in cases:
  for theme in ('light','dark'):
   result=exercise(b,w,h,theme)
   passed = passed and not result[3]
   print(json.dumps(result,ensure_ascii=False),flush=True)
 b.close()
 assert passed, 'One or more controls overflow, have low text contrast, or were not reached.'
