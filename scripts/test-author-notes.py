"""Isolated editor tests: private notes never appear in the rendered review."""
import io,json,mimetypes,os,zipfile,uuid,time
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright,expect
BASE=Path(__file__).resolve().parents[1]
OUT=Path(os.getenv('NOTES_OUTPUT','/tmp/mandarinita-notes'));OUT.mkdir(exist_ok=True,parents=True)
HOST='mandarinita-taller-qa.pages.dev'
def archive(project):
    b=io.BytesIO()
    with zipfile.ZipFile(b,'w',compression=zipfile.ZIP_STORED) as z:z.writestr('proyecto.json',json.dumps(project,ensure_ascii=False,indent=2))
    return b.getvalue()
def bubble(text,x,y,w,h,who):
    return dict(id=str(uuid.uuid4()),type='bubble',kind='dialogue',name='Diálogo · '+who,text=text,x=x,y=y,w=w,h=h,fontSize=26,align='center',shape='auto',bubbleGeometry='contour',tail=True,tailAngle=90,tailLength=34,actionStyle='raised',bubbleHeightFloor=h,locked=False)
def project(title,notes=None):
    now=int(time.time()*1000)
    dialogs=[[bubble('Diálogo ficticio de prueba.',100,40,400,120,'Personaje')] for _ in range(4)]
    result=dict(schemaVersion=1,projectId=str(uuid.uuid4()),title=title,contentType='episode',status='draft',format='portrait',exportStyle='bleed',pageHeight=750,active=0,selected=None,zoom=1,grid=False,panels=[dict(id=str(uuid.uuid4()),items=layers) for layers in dialogs],customComponents=[],createdAt=now,updatedAt=now)
    if notes is not None:result['authorNotes']=notes
    return result

notes={'origin':'Origen ficticio para probar persistencia.','intent':'Intención de prueba.','direction':'Indicaciones de prueba para una composición.'}
ep=project('Borrador ficticio de QA',notes)
EP=OUT/'fixture-notes.mandarinita';EP.write_bytes(archive(ep))

def check(browser,w,h):
    ctx=browser.new_context(viewport={'width':w,'height':h},has_touch=True,accept_downloads=True,service_workers='block')
    errors=[];writes=[]
    def serve(route):
        req=route.request;u=urlparse(req.url)
        if u.hostname!=HOST:return route.abort()
        if req.method not in ('GET','HEAD'):writes.append((req.method,u.path));return route.fulfill(status=405)
        if u.path=='/api/auth/session':return route.fulfill(json={'configured':True,'user':{'login':'fixture'},'canUsePrivateTaller':True,'canEditEpisodes':False})
        if u.path.startswith('/api/'):return route.fulfill(status=404)
        f=BASE/('editor.html' if u.path=='/editor' else u.path.lstrip('/'))
        if f.is_file():return route.fulfill(path=f,content_type='text/javascript' if f.suffix=='.mjs' else mimetypes.guess_type(f)[0] or 'application/octet-stream')
        return route.fulfill(status=404)
    ctx.route('**/*',serve)
    p=ctx.new_page();p.on('pageerror',lambda error:errors.append(str(error)))
    p.goto('https://'+HOST+'/editor')
    p.locator('#project-file').set_input_files(str(EP))
    expect(p.locator('#project-title')).to_have_text('Borrador ficticio de QA')
    p.locator('#open-author-notes').click()
    expect(p.locator('#author-notes-origin')).to_have_value(notes['origin'])
    expect(p.locator('#author-notes-intent')).to_have_value(notes['intent'])
    expect(p.locator('#author-notes-direction')).to_have_value(notes['direction'])
    p.screenshot(path=OUT/f'notes-{w}.png')
    p.locator('#author-tab-sketch').click()
    canvas=p.locator('#author-sketch-canvas')
    canvas.scroll_into_view_if_needed()
    b=canvas.bounding_box()
    p.mouse.move(b['x']+b['width']*.20,b['y']+b['height']*.20)
    p.mouse.down();p.mouse.move(b['x']+b['width']*.40,b['y']+b['height']*.40,steps=8);p.mouse.up()
    assert canvas.evaluate("(c)=>c.getContext('2d').getImageData(240,180,1,1).data[3]")>0
    expect(p.locator('#author-sketch-undo')).to_be_enabled()
    p.screenshot(path=OUT/f'sketchbook-{w}.png')
    with p.expect_download() as sheet:p.locator('#author-sketch-download').click()
    assert sheet.value.suggested_filename.endswith('-hoja-1.png')
    p.locator('#author-sheet-add').click()
    expect(p.locator('#author-sheet-index')).to_have_text('2 / 2')
    p.locator('#author-tab-text').click()
    bounds=p.locator('#author-notes-dialog').bounding_box()
    assert bounds['x']>=0 and bounds['x']+bounds['width']<=w+1 and bounds['y']>=0 and bounds['y']+bounds['height']<=h+1,bounds
    marker='PRIVADO_TEST_NO_PUBLICAR'
    p.locator('#author-notes-intent').fill(marker)
    p.get_by_role('button',name='Guardar notas').click()
    expect(p.locator('#author-notes-dialog')).not_to_be_visible()
    p.locator('#open-author-notes').click();expect(p.locator('#author-notes-intent')).to_have_value(marker)
    p.locator('#author-notes-close').click()
    # Review ZIP contains artwork and public metadata only.
    p.locator('#taller-downloads-trigger').click()
    with p.expect_download(timeout=60000) as d:p.locator('#export-project').click()
    with zipfile.ZipFile(d.value.path()) as z:
        assert len([n for n in z.namelist() if n.endswith('.png')])==4
        assert all(marker.encode() not in z.read(n) and b'authorNotes' not in z.read(n) and b'authorSketches' not in z.read(n) for n in z.namelist())
        baseline=[z.read(n) for n in z.namelist() if n.endswith('.png')]
    # Portable source has notes, import again after fresh browser load.
    p.locator('#taller-downloads-trigger').click()
    with p.expect_download() as d:p.locator('#download-source').click()
    source=d.value.path()
    with zipfile.ZipFile(source) as z:
        saved=json.loads(z.read('proyecto.json'))
        assert saved['authorNotes']['intent']==marker and saved['format']=='portrait'
        assert len(saved['authorSketches'])==2 and saved['authorSketches'][0]['strokes']
    p.locator('#back-home').click()
    p.locator('#project-file').set_input_files(source)
    expect(p.locator('#project-title')).to_have_text('Borrador ficticio de QA')
    p.locator('#open-author-notes').click()
    expect(p.locator('#author-notes-intent')).to_have_value(marker)
    p.locator('#author-notes-intent').fill('Otra nota privada')
    p.locator('#author-notes-close').click()
    p.locator('#taller-downloads-trigger').click()
    with p.expect_download(timeout=60000) as d:p.locator('#export-project').click()
    with zipfile.ZipFile(d.value.path()) as z:
        changed=[z.read(n) for n in z.namelist() if n.endswith('.png')]
        assert changed==baseline,'Private notes altered rendered panels'
    # Compatibility with previous drafts that lack notes.
    p.locator('#back-home').click()
    p.locator('#project-file').set_input_files({'name':'legacy.mandarinita','mimeType':'application/octet-stream','buffer':archive(project('Borrador anterior sin notas'))})
    expect(p.locator('#project-title')).to_have_text('Borrador anterior sin notas')
    p.locator('#open-author-notes').click()
    for key in notes:expect(p.locator('#author-notes-'+key)).to_have_value('')
    p.locator('#author-notes-close').click()
    assert not writes,writes
    assert not errors,errors
    ctx.close()
    print(f'{w}×{h}: import, notes edit, review ZIP, editable export, reimport, identical imagery, legacy compatibility PASS',flush=True)
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.getenv('CHROMIUM_EXECUTABLE','/usr/bin/chromium'),args=['--no-sandbox','--disable-dev-shm-usage'])
    check(browser,390,844);check(browser,1194,834)
    browser.close()
print('PASS')
