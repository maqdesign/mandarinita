"""Synthetic fixture only: mobile visual layout, keyboard-like viewport, no user data."""
import io,json,mimetypes,os,zipfile,uuid,time
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright,expect
BASE=Path(__file__).resolve().parents[1]
OUT=Path(os.getenv('NOTES_OUTPUT','/tmp/mandarinita-notes-mobile'));OUT.mkdir(exist_ok=True,parents=True)
HOST='mandarinita-taller-qa.pages.dev'
fixture=dict(schemaVersion=1,projectId=str(uuid.uuid4()),title='Prueba ficticia de interfaz',
  contentType='episode',status='draft',format='portrait',exportStyle='bleed',pageHeight=750,
  active=0,selected=None,zoom=1,grid=False,panels=[dict(id=str(uuid.uuid4()),items=[]),dict(id=str(uuid.uuid4()),items=[])],
  customComponents=[],createdAt=1770000000000,updatedAt=1770000000000,
  authorNotes=dict(origin='Origen de prueba. '*8,intent='Intención ficticia. '*8,direction='Dirección de prueba. '*15),
  authorSketches=[dict(strokes=[dict(tool='ink',color='#302d2a',width=4,points=[[20,30,50],[100,150,80]])])])
b=io.BytesIO()
with zipfile.ZipFile(b,'w',compression=zipfile.ZIP_STORED) as z:z.writestr('proyecto.json',json.dumps(fixture,ensure_ascii=False))
def check(browser,w,h):
    ctx=browser.new_context(viewport={'width':w,'height':h},has_touch=True,accept_downloads=True,service_workers='block',color_scheme='dark')
    def serve(route):
        req=route.request;u=urlparse(req.url)
        if u.hostname!=HOST:return route.abort()
        if req.method not in ('GET','HEAD'):return route.fulfill(status=405)
        if u.path=='/api/auth/session':return route.fulfill(json={'configured':True,'user':{'login':'fixture'},'canUsePrivateTaller':True,'canEditEpisodes':False})
        if u.path.startswith('/api/'):return route.fulfill(status=404)
        f=BASE/('editor.html' if u.path=='/editor' else u.path.lstrip('/'))
        if f.is_file():return route.fulfill(path=f,content_type='text/javascript' if f.suffix=='.mjs' else mimetypes.guess_type(f)[0] or 'application/octet-stream')
        return route.fulfill(status=404)
    ctx.route('**/*',serve)
    p=ctx.new_page();p.goto('https://'+HOST+'/editor')
    p.locator('#project-file').set_input_files({'name':'fixture.mandarinita','mimeType':'application/octet-stream','buffer':b.getvalue()})
    expect(p.locator('#project-title')).to_have_text(fixture['title'])
    p.locator('#open-author-notes').click()
    for key in ['origin','intent','direction']:
        control=p.locator('#author-notes-'+key)
        height=control.evaluate('(e)=>e.getBoundingClientRect().height')
        assert height>=100,(key,height,w)
        expect(control).to_have_value(fixture['authorNotes'][key])
    p.screenshot(path=OUT/f'notes-{w}.png')
    control=p.locator('#author-notes-direction');control.scroll_into_view_if_needed()
    body=p.locator('#author-text-panel').bounding_box();footer=p.locator('.author-notes-footer').bounding_box()
    assert body['y']+body['height']<=footer['y']+1
    assert footer['y']+footer['height']<=h+1
    if w<600:
        p.set_viewport_size({'width':w,'height':340})
        control.focus();control.scroll_into_view_if_needed()
        footer=p.locator('.author-notes-footer').bounding_box()
        assert footer['y']+footer['height']<=341,footer
        assert control.evaluate('(e)=>e.getBoundingClientRect().height')>=100
        p.set_viewport_size({'width':w,'height':h})
    p.locator('#author-tab-sketch').click()
    expect(p.locator('#author-sketch-canvas')).to_be_visible()
    p.locator('.author-sketch-note').scroll_into_view_if_needed()
    p.screenshot(path=OUT/f'legacy-{w}.png')
    p.locator('#author-notes-close').click();p.locator('#toggle-draw').click()
    bar=p.locator('#draw-toolbar');canvas=p.locator('#stage-wrap')
    if w<600:
        more=p.locator('#ink-compact-more');expect(more).to_be_visible()
        assert bar.bounding_box()['height']<=60,bar.bounding_box()
        assert bar.bounding_box()['y']+bar.bounding_box()['height']<=canvas.bounding_box()['y']+1
        more.click();expect(p.locator('#brush-pencil')).to_be_visible()
        p.locator('#brush-pencil').click();more.click();expect(p.locator('#brush-pencil')).to_be_visible()
        expect(p.locator('#brush-pen')).not_to_be_visible()
        assert bar.bounding_box()['height']<=60
    else:expect(p.locator('#ink-compact-more')).not_to_be_visible()
    p.screenshot(path=OUT/f'palette-{w}.png')
    ctx.close();print(f'{w}x{h} PASS',flush=True)
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.getenv('CHROMIUM_EXECUTABLE','/usr/bin/chromium'),args=['--no-sandbox','--disable-dev-shm-usage'])
    for w,h in [(320,568),(390,844),(1194,834)]:check(browser,w,h)
    browser.close()
