"""Render a real inspector using an isolated local draft; never publishes."""
import mimetypes, os
from pathlib import Path
from urllib.parse import urlparse, unquote
from playwright.sync_api import sync_playwright

BASE=Path(os.environ.get('MAND_BASE') or Path(__file__).resolve().parents[1])
ROOT=Path(__file__).resolve().parents[1]
FALLBACK=Path(os.environ.get('MAND_ASSETS') or BASE)
POSE='Pose completa aislada · Giro en diagonal con dos brazos extendidos y una antorcha extremadamenteLargaSinSeparacionesQueTambiénDebeVerse'
ITEM={'id':'qa-character','type':'image','name':'Mandy Mandarinita','resourceId':'Mandy Mandarinita','category':'character',
      'src':'assets/characters/mandy-transparent.webp','variantName':POSE,'x':80,'y':60,'w':160,'h':150}

def exercise(browser,width,height,touch):
    ctx=browser.new_context(viewport={'width':width,'height':height},is_mobile=touch,has_touch=touch,service_workers='block')
    errors=[]; writes=[]
    def serve(r):
        req=r.request;u=urlparse(req.url)
        if u.scheme in ('data','blob'):return r.continue_()
        if req.method!='GET':writes.append(u.path);return r.abort()
        if u.hostname!='mandarinita.art':return r.abort()
        if u.path=='/api/auth/session':return r.fulfill(json={'configured':False,'user':None})
        if u.path=='/instagram-qa':return r.fulfill(json={'publishEnabled':False})
        if u.path.startswith('/api/'):return r.fulfill(status=503,json={'error':'QA'})
        name='editor.html' if u.path=='/editor' else unquote(u.path.lstrip('/'))
        for folder in (ROOT,BASE,FALLBACK):
            f=folder/name
            if f.is_file():return r.fulfill(path=str(f),content_type=mimetypes.guess_type(f)[0] or 'application/octet-stream')
        return r.fulfill(status=404)
    ctx.route('**/*',serve)
    p=ctx.new_page();p.set_default_timeout(8500);p.on('pageerror',lambda e:errors.append(str(e)))
    p.goto('https://mandarinita.art/editor')
    p.locator('#new-project').click();p.locator('[data-content-type="episode"]').click();p.locator('[data-template="blank"]').click()
    p.locator('#episode-template-form button[type="submit"]').click()
    title='Inspector QA'
    p.locator('#project-title').fill(title)
    p.evaluate("""({item,name})=>{
      const index=JSON.parse(localStorage.getItem('mandarinita-editor-projects-v1')),rec=index[0],key='mandarinita-editor-project-v1:'+rec.id;
      const draft=JSON.parse(localStorage.getItem(key));
      draft.title=rec.title=name;draft.panels[0].items=[item];draft.selected=item.id;
      localStorage.setItem(key,JSON.stringify(draft));localStorage.setItem('mandarinita-editor-projects-v1',JSON.stringify(index));
    }""",{'item':ITEM,'name':title})
    p.reload();p.get_by_role('button',name='Abrir '+title).click()
    tab=p.locator('#tab-layers')
    if not tab.is_visible():p.locator('#mobile-library').click()
    tab.click()
    p.locator('[data-layer-id="qa-character"] .layer-name').click()
    if width<700 and p.locator('#close-library').is_visible():p.locator('#close-library').click()
    mobile=p.locator('#mobile-properties')
    if mobile.is_visible() and (width<=1100 and mobile.get_attribute('aria-expanded')=='false' or width>1100 and not p.locator('.inspector-character').is_visible()):mobile.click()
    if width in (1024,1180):
        # Explicit worst-case narrow properties content at an iPad viewport.
        p.locator('#inspector-content').evaluate("el=>{el.style.width='232px';el.style.maxWidth='100%';}")
    character=p.get_by_role('region',name='Personaje');character.wait_for()
    assert character.locator('dd').text_content()==POSE
    curve=character.evaluate("""el=>{
      const b=x=>{const r=x.getBoundingClientRect();return {left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height}};
      const inspector=el.parentElement,pose=el.querySelector('dd'),shadow=inspector.querySelector('.object-shadow-controls'),a=el.querySelector('#change-character-variant'),c=el.querySelector('#replace-character');
      return {inspector:b(inspector),group:b(el),pose:b(pose),actions:[b(a),b(c)],shadow:b(shadow),longTextWrap:pose.scrollWidth<=pose.clientWidth,scrollOk:inspector.scrollWidth<=inspector.clientWidth};
    }""")
    assert curve['scrollOk'] and curve['longTextWrap'],curve
    assert curve['pose']['height']>=30,curve
    left,right=curve['group']['left'],curve['group']['right']
    assert all(x['left']>=left-1 and x['right']<=right+1 and x['height']>=40 for x in curve['actions']),curve
    assert curve['group']['top']<curve['shadow']['top'] and curve['group']['right']-curve['shadow']['right']<2,curve
    if curve['group']['width']<281:
        a,b=curve['actions']
        assert b['top']>=a['bottom'] and min(a['width'],b['width'])>=curve['group']['width']-1,curve
    if os.environ.get('MAND_SHOTS'):
        character.scroll_into_view_if_needed()
        p.screenshot(path=f'/tmp/mand-pose-{width}.png')
    for button,modal in [('change-character-variant','character-variants-dialog'),('replace-character','resource-picker-dialog')]:
        p.locator('#'+button).click();dialog=p.locator('#'+modal);dialog.wait_for()
        dialog.evaluate('el=>el.close()')
    assert not errors and not writes,(errors,writes)
    print(width,height,round(curve['group']['width']), 'pose completa, botones, sombra y dos acciones: OK',flush=True)
    ctx.close()

with sync_playwright() as pw:
    browser=pw.webkit.launch(executable_path=os.environ.get('MAND_WEBKIT'))
    for dims in [(390,844,True),(1024,744,True),(1180,820,True),(1440,900,False)]:exercise(browser,*dims)
    browser.close()
