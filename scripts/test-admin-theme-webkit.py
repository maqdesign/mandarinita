"""Audit admin lettering and key surfaces in WebKit with a fake signed-in user."""
import json
import mimetypes
import os
import re
from pathlib import Path
from urllib.parse import urlparse, unquote

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
ORIGIN = 'https://mandarinita.art'
FIELD_KEYS = re.findall(r"\['(hero\.[^']+)'", (ROOT / 'admin.js').read_text().split('const siteContentFields = [', 1)[1].split('];', 1)[0])
EXAMPLE = {'hero.title.first':'Una mandarina','hero.title.second':'de prueba','hero.image':'/assets/mandarinita-logo.svg','hero.effect':'still','hero.mediaType':'image','hero.stickers':'[]'}
BANNER = {'id':'qa-banner','enabled':True,'ctaHref':'/episodios','position':1,
          'fields':{key:{'es':EXAMPLE.get(key,''),'en':EXAMPLE.get(key,'')} for key in FIELD_KEYS}}
REPORT = os.environ.get('ADMIN_THEME_REPORT')
if REPORT:
    Path(REPORT).mkdir(parents=True, exist_ok=True)

CHECK = r"""() => {
  const rgb = s => (s.match(/[\d.]+/g)||[]).slice(0,4).map(Number);
  const blend = (fg,bg) => fg.slice(0,3).map((v,i) => v*(fg[3]??1)+bg[i]*(1-(fg[3]??1)));
  const lum = a => a.reduce((s,v,i) => {v/=255; return s+[.2126,.7152,.0722][i]*(v<=.04045?v/12.92:((v+.055)/1.055)**2.4);},0);
  function background(element) {
    const layers=[];
    for(let node=element;node;node=node.parentElement){
      const style=getComputedStyle(node);
      const c=rgb(style.backgroundColor);
      if (c.length>=3) layers.push(c);
      // Use the declared flat surface. Artwork and image gradients aren't shell controls.
      if (c.length===3 || c[3]===1) break;
    }
    return layers.reverse().reduce((base,fg)=>blend(fg,base),[255,255,255]);
  }
  const issues=[];
  const collect=e=>{
    if (e.matches('script, style, svg *, :disabled') || e.closest('[hidden],[aria-hidden=true],.hero-preview-stage')) return;
    const text=e.matches('input:not([type=file]),textarea,select') ? (e.tagName==='SELECT'?e.selectedOptions[0]?.textContent:e.value) :
      [...e.childNodes].filter(n=>n.nodeType===3).map(n=>n.textContent).join(' ').trim();
    if(!text || !/[0-9a-zÀ-ž]/i.test(text))return;
    const r=e.getClientRects();
    if(!r.length || r[0].width<=2 || r[0].height<=2)return;
    const style=getComputedStyle(e);
    if(style.visibility!=='visible')return;
    const bg=background(e), fg=blend(rgb(style.color),bg);
    const a=lum(fg), b=lum(bg);
    const ratio=(Math.max(a,b)+.05)/(Math.min(a,b)+.05);
    const minimum=(parseFloat(style.fontSize)>=24||(Number(style.fontWeight)>=700&&parseFloat(style.fontSize)>=18.67))?3:4.5;
    if (ratio<minimum) issues.push({text:text.trim().slice(0,46),ratio:Math.round(ratio*100)/100,id:e.id,cls:e.className,color:style.color,bg:bg.map(Math.round)});
  };
  document.querySelectorAll('body *').forEach(collect);
  return issues;
}"""

def exercise(browser, w, h, theme):
    ctx = browser.new_context(viewport={'width': w, 'height': h}, has_touch=w<1000,
                              color_scheme=theme, service_workers='block', is_mobile=w<640)
    errors, writes, findings = [], [], {}
    summary_requests=[]
    summary_fails=False
    def episode(n,date,status='published'):
        return {'id':f'ep-{n}', 'episodeNumber':n, 'title':{'es':f'🍊 Ep. {n} – Episodio {n} de prueba'},
                'publishedAt':date,'status':status,'type':'comic','complete':True,'panels':[{'order':1}]}
    def route(r):
        u=urlparse(r.request.url)
        if u.hostname!='mandarinita.art': return r.abort()
        if r.request.method!='GET':
            writes.append(r.request.method+' '+u.path)
            return r.abort()
        if u.path=='/api/auth/session': return r.fulfill(json={'configured': True,'user': {'login':'cuenta-de-prueba'}})
        if u.path=='/api/admin/summary':
            summary_requests.append(u.path)
            if summary_fails: return r.fulfill(status=503,json={'error':'No disponible'})
            return r.fulfill(json={'banners':{'active':2,'scheduled':1},'inbox':{'new':3}})
        if u.path=='/episodes.json':
            return r.fulfill(json={'episodes':[episode(10,'2025-01-01'),episode(11,'2025-01-02'),episode(12,'2025-01-03')]})
        if u.path=='/api/published-episodes':
            return r.fulfill(json={'episodes':[episode(13,'2025-01-04'),episode(10,'2025-01-01')],'overrides':[
                {'id':'ep-12','status':'unpublished'}, {'id':'ep-11','status':'scheduled','publishedAt':'2099-04-01'}
            ]})
        if u.path=='/api/admin/inquiries':
            return r.fulfill(json={'inquiries':[{'id':'mock','name':'Consulta de prueba','email':'visitante@example.com','status':'new','created_at':'2026-12-03T12:00:00Z','message':'Texto ficticio para revisar el contraste.','project':'Un cartel'}]})
        if u.path=='/api/admin/analytics':
            return r.fulfill(json={'days':[{'date':'2026-12-03','visits':42}], 'visits':42,'inquiries':1,'period':{'start':'2026-12-03'}})
        if u.path=='/api/admin/banners':
            return r.fulfill(json={'banners':[BANNER]})
        if u.path.startswith('/api/'): return r.fulfill(json={})
        path=ROOT/('admin.html' if u.path=='/admin' else ('editor.html' if u.path=='/editor' else unquote(u.path).lstrip('/')))
        if path.is_file():return r.fulfill(path=path,content_type=mimetypes.guess_type(path)[0] or 'application/octet-stream')
        return r.fulfill(status=404)
    ctx.route('**/*',route)
    p=ctx.new_page()
    p.on('pageerror', lambda e:errors.append(str(e)))
    def scan(name):
        issues=p.evaluate(CHECK)
        if issues: findings[name]=issues
        if REPORT: p.screenshot(path=Path(REPORT)/f'{w}-{theme}-{name}.png')
    p.goto(ORIGIN+'/admin')
    expect(p.locator('.admin-quick-link')).to_have_count(4)
    expect(p.locator('.admin-quick-link').first).to_be_visible()
    expect(p.get_by_text('2 banners visibles',exact=True)).to_be_visible()
    expect(p.get_by_text('3 consultas nuevas',exact=True)).to_be_visible()
    expect(p.get_by_text('42 vistas de página',exact=True)).to_be_visible()
    expect(p.get_by_text('Último: #13 · Episodio 13 de prueba',exact=True)).to_be_visible()
    expect(p.get_by_text('2 episodios visibles en la web',exact=True)).to_be_visible()
    assert len(summary_requests)==1
    edit_link=p.get_by_role('link',name='Editar textos del sitio',exact=True)
    expect(edit_link).to_have_attribute('href','/admin-secciones.html')
    expect(edit_link.locator('svg[aria-hidden=true]')).to_be_visible()
    expect(edit_link).to_have_text('Editar textos del sitio')
    assert p.locator('#resumen').evaluate('el => getComputedStyle(el).backgroundImage') == 'none'
    assert p.locator('#resumen .admin-quick-link').first.evaluate('el => getComputedStyle(el).backgroundImage') == 'none'
    scan('resumen')
    p.keyboard.press('Tab')
    expect(p.locator('.skip')).to_be_focused()
    assert p.locator('.skip').bounding_box()['y'] >= 0
    p.locator('.admin-quick-link').first.focus()
    assert p.locator('.admin-quick-link').first.evaluate("e=>getComputedStyle(e).outlineStyle") == 'solid'
    if w==390:
        p.evaluate("dispatchEvent(new ErrorEvent('error',{message:'Script error.'}))")
        expect(p.locator('#admin-alert')).to_be_hidden()
        p.evaluate("dispatchEvent(new ErrorEvent('error',{message:'Error de prueba',filename:location.origin+'/admin.js'}))")
        expect(p.locator('#admin-alert')).to_be_visible()
        expect(p.locator('#admin-alert-message')).to_contain_text('Error de prueba')
        p.locator('#admin-alert-dismiss').click()
        expect(p.locator('#admin-alert')).to_be_hidden()
        p.locator('[data-workspace-install]').click()
        expect(p.get_by_role('dialog',name='Instalar Mandarinita')).to_be_visible()
        p.get_by_role('button',name='Listo').click()
        expect(p.locator('#admin-alert')).to_be_hidden()
    if w<=760:
        p.locator('#admin-more-toggle').click()
        expect(p.locator('#admin-more-options a').first).to_be_in_viewport()
        scan('más')
        p.locator('#admin-more-toggle').click()
    if w==390:
        summary_fails=True
        p.locator('#reload-admin-summary').click()
        expect(p.get_by_text('No disponible',exact=True)).to_have_count(2)
        expect(p.get_by_text('42 vistas de página',exact=True)).to_be_visible()
        summary_fails=False
        p.locator('#reload-admin-summary').click()
        expect(p.get_by_text('3 consultas nuevas',exact=True)).to_be_visible()
        assert len(summary_requests)==3
    p.goto(ORIGIN+'/admin#sitio')
    expect(p.locator('#site-admin-title')).to_be_visible()
    expect(p.get_by_role('link', name='Editar otras secciones')).to_have_attribute('href','/admin-secciones.html')
    expect(p.locator('#create-banner')).to_be_enabled(timeout=10000)
    scan('portada')
    p.goto(ORIGIN+'/admin-buzon.html')
    expect(p.get_by_text('Texto ficticio para revisar el contraste.')).to_be_visible()
    scan('buzón')
    p.goto(ORIGIN+'/admin-rendimiento.html')
    expect(p.locator('#analytics-visits')).to_have_text('42')
    scan('rendimiento')
    assert not writes and not errors,(w,h,theme,writes,errors)
    ctx.close()
    return findings

with sync_playwright() as pw:
    browser=pw.webkit.launch(executable_path=os.environ.get('WEBKIT_EXECUTABLE'))
    bad=False
    for w,h in [(320,568),(390,844),(820,1180),(1440,900)]:
        for theme in ('light','dark'):
            result=exercise(browser,w,h,theme)
            bad=bad or bool(result)
            print(json.dumps([w,h,theme,result],ensure_ascii=False),flush=True)
    browser.close()
    assert not bad,'One or more Admin texts have low contrast.'
