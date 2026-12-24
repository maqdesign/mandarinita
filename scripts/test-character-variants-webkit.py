"""Full-pose families, legacy selection, preserved geometry. Uses only local fixtures."""
from pathlib import Path
from urllib.parse import unquote, urlparse
import mimetypes
import os
import re
from playwright.sync_api import expect, sync_playwright

ROOT=Path(__file__).resolve().parents[1]
ORIGIN='https://taller.test'
READ="""() => Object.keys(localStorage).filter(key=>key.startsWith('mandarinita-editor-project-v1:')).flatMap(key=>JSON.parse(localStorage.getItem(key)).panels[0].items)"""
GEOMETRY=('id','x','y','w','h','rotation','flipX','flipY','name')

def exercise(browser,width,height):
    context=browser.new_context(viewport={'width':width,'height':height},has_touch=width<900,service_workers='block')
    requests=[];errors=[]
    def serve(route):
        req=route.request;url=urlparse(req.url)
        if url.scheme in ('blob','data'):return route.continue_()
        if req.method!='GET' or url.hostname!='taller.test':
            requests.append((req.method,url.hostname,url.path));return route.abort()
        if url.path.startswith('/api/'):
            return route.fulfill(status=401,json={'error':'Fixture'})
        file=(ROOT/unquote(url.path).lstrip('/')).resolve()
        if not file.is_relative_to(ROOT) or not file.is_file():return route.fulfill(status=404)
        return route.fulfill(path=file,content_type=mimetypes.guess_type(file)[0] or 'application/octet-stream')
    context.route('**/*',serve)
    page=context.new_page();page.set_default_timeout(7000)
    page.on('pageerror',lambda err:errors.append(str(err)))
    page.goto(ORIGIN+'/editor.html')
    page.locator('#new-project').click()
    page.locator('[data-content-type=episode]').click()
    page.locator('[data-template=blank]').click()
    page.locator('#episode-template-form button[type="submit"]').click()
    if not page.locator('#asset-search').is_visible():page.locator('#mobile-library').click()
    query=page.locator('#asset-search')
    query.fill('mando sentado')
    mando=page.get_by_role('button',name='Elegir pose de Mando Mandarinita',exact=True)
    expect(mando).to_have_count(1)
    mando.click()
    dialog=page.get_by_role('dialog',name='Mando Mandarinita')
    expect(dialog).to_be_visible()
    assert dialog.locator('.character-variant-option').count()>=3
    expect(dialog.locator('#character-variant-source')).to_have_attribute('href',re.compile(r'ep-071-.*71\.1\.png'))
    expect(dialog.locator('#character-variant-status')).to_contain_text('Recorte del episodio original')
    assert page.evaluate(READ)==[]
    if os.environ.get('REPORT_DIR'):
        out=Path(os.environ['REPORT_DIR']);out.mkdir(exist_ok=True,parents=True)
        page.screenshot(path=out/f'pose-family-{width}.png')
    assert dialog.locator('#character-variant-art').evaluate('el=>el.decode().then(()=>el.naturalWidth>100)')
    expect(dialog.locator('#character-variant-apply')).to_be_visible()
    dialog.get_by_role('button',name='Ver piezas de Mando Mandarinita').click()
    expect(page.locator('#component-studio-dialog')).to_be_visible()
    expect(page.locator('#component-library-character')).to_have_value('asset:Mando Mandarinita')
    labels=page.locator('#component-studio-character option[value^="asset:"]').all_text_contents()
    assert labels.count('Mando Mandarinita')==1 and not any(' · ' in label for label in labels), labels
    expect(page.locator('#component-library-results')).to_contain_text('Hoja angulosa')
    expect(page.locator('#component-library-results')).not_to_contain_text('Aguacatelo')
    assert page.evaluate(READ)==[]
    page.locator('#component-studio-close').click()
    mando.click()
    expect(dialog).to_be_visible()
    dialog.get_by_role('button', name='Añadir a la viñeta').click()
    expect(dialog).to_be_hidden()
    assert page.evaluate(READ), (errors,page.locator("#toast").inner_text(),page.locator("#stage .placed").count())
    [old]=page.evaluate(READ)
    assert old['assetSource']['assetId']=='mando-espaldas-71-1' and old['characterFamilyId']=='mando'
    if width<1100 and not page.locator('#inspector-panel').evaluate("el=>el.classList.contains('open')"):
        close=page.locator('#close-library')
        if page.locator('#library-panel').evaluate("el=>el.classList.contains('open')") and close.is_visible():close.click()
        page.locator('#mobile-properties').click()
    for key,value in [('name','Mi Mando con giro'),('x','47'),('y','65'),('w','135'),('h','160'),('rot','23')]:
        control=page.locator('#p-'+key)
        control.evaluate("(node,value)=>{node.value=value;node.dispatchEvent(new Event('change',{bubbles:true}));}",value)
    page.locator('#flip-x').evaluate('node=>node.click()')
    [before]=page.evaluate(READ)
    page.get_by_role('button',name='Cambiar pose').click()
    expect(dialog).to_be_visible()
    assert dialog.locator('#character-variant-apply').is_disabled()
    dialog.get_by_role('button',name=re.compile('Ojos entrecerrados')).click()
    assert page.evaluate(READ)==[before]
    page.keyboard.press('Escape')
    expect(dialog).to_be_hidden()
    assert page.evaluate(READ)==[before]
    page.get_by_role('button',name='Cambiar pose').click()
    dialog.get_by_role('button',name=re.compile('Ojos entrecerrados')).click()
    dialog.get_by_role('button',name='Usar esta pose').click()
    [after]=page.evaluate(READ)
    assert 'assetSource' not in after and 'reviewSource' not in after and after['src'].endswith('mando-episodio-82-3.png')
    assert {key:before.get(key) for key in GEOMETRY}=={key:after.get(key) for key in GEOMETRY}
    page.evaluate("""old => {
      const k=Object.keys(localStorage).find(key=>key.startsWith('mandarinita-editor-project-v1:'));
      const project=JSON.parse(localStorage.getItem(k));
      project.panels[0].items=[{
         ...old,name:'Figura del borrador anterior',resourceId:'Mando · sentado de espaldas · 71.1',
         variants:[{name:'Retrato guardado',src:'assets/sr-mandarino-neutral.png'},
                   {name:'URL no autorizada',src:'https://external.example/img.jpg'}]
      }];
      project.panels[0].items[0].reviewSource={...old.assetSource,status:'review'};
      delete project.panels[0].items[0].assetSource;
      delete project.panels[0].items[0].characterFamilyId;delete project.panels[0].items[0].variantName;
      localStorage.setItem(k,JSON.stringify(project));
    }""",old)
    page.reload()
    page.get_by_role('button',name='Abrir Episodio nuevo').click()
    page.locator('#stage .placed[data-id="'+old['id']+'"]').click()
    if width<1100 and not page.locator('#inspector-panel').evaluate("el=>el.classList.contains('open')"):
        close=page.locator('#close-library')
        if page.locator('#library-panel').evaluate("el=>el.classList.contains('open')") and close.is_visible():close.click()
        page.locator('#mobile-properties').click()
    page.get_by_role('button',name='Cambiar pose').click()
    expect(dialog).to_be_visible()
    expect(dialog.get_by_role('button',name='Retrato guardado')).to_have_count(1)
    expect(dialog.get_by_role('button',name='URL no autorizada')).to_have_count(0)
    dialog.get_by_role('button',name=re.compile('Ojos entrecerrados')).click()
    dialog.get_by_role('button',name='Usar esta pose').click()
    page.get_by_role('button',name='Cambiar pose').click()
    expect(dialog.get_by_role('button',name='Retrato guardado')).to_have_count(1)
    dialog.get_by_role('button',name='Retrato guardado').click()
    expect(dialog.locator('#character-variant-status')).to_contain_text('guardada en este borrador')
    dialog.get_by_role('button',name='Usar esta pose').click()
    [reopened]=page.evaluate(READ)
    assert reopened['name']=='Figura del borrador anterior' and reopened['id']==old['id']
    assert reopened['src']=='assets/sr-mandarino-neutral.png'
    assert not requests and not errors,(requests,errors)
    print(width,'single family card, choose before adding, review source, in-place swap, and legacy saved variant passed.',flush=True)
    context.close()

with sync_playwright() as engine:
    browser=engine.webkit.launch(executable_path=os.environ.get('WEBKIT_EXECUTABLE'))
    for size in ((390,844),(820,1100),(1440,900)):
        exercise(browser,*size)
    browser.close()
