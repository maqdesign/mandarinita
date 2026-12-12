from playwright.sync_api import sync_playwright,expect
import os,time
from pathlib import Path
from urllib.parse import urlparse
base=os.getenv("ANIM_BASE","http://127.0.0.1:8769")
launcher=os.getenv('ANIM_WEBKIT_EXECUTABLE')
with sync_playwright() as pw:
  b=pw.webkit.launch(executable_path=launcher)
  def fixture(page):
    if os.getenv('ANIM_SERVE_FILES')!='1':return
    root=Path(__file__).resolve().parent.parent
    fallback=os.getenv('ANIM_FIXTURE_ASSETS')
    def serve(route):
      name=urlparse(route.request.url).path.lstrip('/')
      source=root/name
      assert source.resolve().is_relative_to(root)
      if not source.is_file() and fallback and not name.startswith('api/'):source=Path(fallback)/name
      route.fulfill(path=source) if source.is_file() else route.fulfill(status=404)
    page.route(base+'/**',serve)
  for w,h in [(390,844),(844,390),(1024,768),(1440,900)]:
    c=b.new_context(viewport={"width":w,"height":h},has_touch=w<1100,accept_downloads=True)
    p=c.new_page(); errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
    p.on('dialog',lambda d:d.accept())
    fixture(p)
    p.goto(base+'/prototypes/animatic/'+('letra.html' if base.startswith('http:') else 'letra'),wait_until='domcontentloaded')
    loc=lambda k:p.locator('[data-a="'+k+'"]')
    expect(loc('sample')).to_be_enabled()
    assert p.locator(".anim-dialog").evaluate("(d)=>d.scrollWidth<=d.clientWidth+1")
    loc('sample').click();expect(p.get_by_role('slider',name='Cabezal de reproducción')).to_be_enabled(timeout=15000)
    tab=lambda k:p.locator(f'[data-pane="{k}"]').click()
    fmt_pick=lambda k:p.locator(f'[data-format-choice="{k}"]').click()
    tab('text');loc('import').click();expect(loc('lines').locator('li')).to_have_count(3)
    loc('play').click()
    for _ in range(30):
      if loc('audio').evaluate('(el)=>el.currentTime')>.2:break
      time.sleep(.12)
    assert loc('audio').evaluate('(el)=>el.currentTime')>.2,loc('status').text_content()
    loc('next').click();expect(loc('next')).to_have_text('Marcar frase 2')
    loc('play').click();p.evaluate("document.querySelector('audio').currentTime=4.25")
    time.sleep(.25)
    loc('next').click();expect(loc('next')).to_have_text('Marcar frase 3')
    expect(loc('caption')).to_have_text('Da una vuelta y se va');expect(loc('shot')).to_have_text('Viñeta 2')
    tab('edit');p.locator('.anim-reframe summary').click()
    loc('x').fill('13')
    fmt_pick('horizontal')
    expect(loc('x')).to_have_value('0')
    loc('x').fill('-9')
    fmt_pick('vertical')
    expect(loc('x')).to_have_value('13')
    fmt_pick('horizontal')
    expect(loc('x')).to_have_value('-9')
    expect(p.locator('.anim-frame')).to_have_attribute('data-format','horizontal')
    tab('text')
    with p.expect_download() as info: loc('vtt').click()
    out=info.value.path().read_text()
    assert out.startswith('WEBVTT') and '00:00:04.250' in out and 'Da una vuelta y se va' in out,out
    loc('close').click();expect(p.locator('.anim-dialog')).to_have_count(0)
    p.reload(wait_until='domcontentloaded');expect(loc('play')).to_be_enabled(timeout=15000)
    tab('text');expect(loc('next')).to_have_text('Marcar frase 3');expect(loc('format')).to_have_value('horizontal')
    tab('edit');loc('file').set_input_files({'name':'bad.mp3','mimeType':'audio/mpeg','buffer':b'bad'})
    expect(loc('status')).to_contain_text('No se cambió nada',timeout=15000)
    tab('text');expect(loc('next')).to_have_text('Marcar frase 3')
    assert not errors,errors
    print('PASS demo',w,h,flush=True)
    c.close()
  if base.startswith('http:'):
    p=b.new_page(viewport={'width':390,'height':844})
    errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
    p.add_init_script("""if(!localStorage.getItem('mandarinita-editor-projects-v1')){
    const project={schemaVersion:1, projectId:'animqa',title:'Prueba de integración',contentType:'episode',format:'web',pageHeight:400,panels:[{id:'one',backgroundColor:'#ff8080',items:[]},{id:'two',backgroundColor:'#80ff80',items:[]}]};
    localStorage.setItem('mandarinita-editor-projects-v1', JSON.stringify([{id:project.projectId,title:project.title,contentType:'episode',status:'draft'}]));localStorage.setItem('mandarinita-editor-project-v1:animqa',JSON.stringify(project));}""")
    fixture(p);p.goto(base+'/editor.html');p.locator('.project-card-main').first.click()
    orig=p.evaluate("localStorage.getItem('mandarinita-editor-project-v1:animqa')")
    expect(p.locator('#open-animation')).to_be_visible();p.locator('#open-animation').click()
    expect(p.locator('.anim-dialog canvas').first).to_be_visible()
    p.wait_for_function("document.querySelector('[data-a=art] canvas')?.getContext('2d').getImageData(30,30,1,1).data[0]===255")
    p.locator('[data-pane=text]').click();p.locator('[data-a=lyrics]').fill('Letra desde el Taller')
    p.locator('[data-a=import]').click();p.locator('[data-a=close]').click()
    assert orig==p.evaluate("localStorage.getItem('mandarinita-editor-project-v1:animqa')")
    p.locator('#open-animation').click();p.locator('[data-pane=text]').click();expect(p.locator('[aria-label="Texto de la frase 1"]')).to_have_value("Letra desde el Taller")
    assert not errors,errors
    print('PASS editor existing draft and independent storage',flush=True)
  b.close()
