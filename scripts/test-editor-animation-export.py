import os
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright,expect
base=os.getenv('ANIM_BASE','http://127.0.0.1:8769')
path='/prototypes/animatic/letra'+('.html' if base.startswith('http:') else '')
with sync_playwright() as pw:
 for engine, binary in [(pw.chromium,os.getenv('ANIM_CHROMIUM_EXECUTABLE'))]:
  name=engine.name
  b=engine.launch(executable_path=binary,args=["--disable-gpu","--no-zygote"])
  for width,height,fmt in [(390,844,'vertical'),(1024,768,'horizontal')]:
   p=b.new_page(viewport={'width':width,'height':height},has_touch=width<1100,accept_downloads=True)
   faults=[];p.on('pageerror',lambda error:faults.append(str(error)))
   if os.getenv('ANIM_SERVE_FILES')=='1':
    def serve(route):
     root=Path(__file__).resolve().parent.parent
     source=root/urlparse(route.request.url).path.lstrip('/')
     assert source.resolve().is_relative_to(root)
     route.fulfill(path=source) if source.is_file() else route.fulfill(status=404)
    p.route(base+'/**',serve)
   p.goto(base+path,wait_until='domcontentloaded')
   get=lambda k:p.locator(f'[data-a="{k}"]')
   expect(get('sample')).to_be_enabled()
   get('sample').click()
   expect(get('play')).to_be_enabled(timeout=15000)
   print(name,fmt,p.evaluate("""()=>['video/mp4;codecs=avc1.420028,mp4a.40.2','video/mp4','video/webm;codecs=vp8,opus'].map(t=>[t,MediaRecorder.isTypeSupported(t)])"""),flush=True)
   expect(get('video')).to_be_enabled()
   get('import').click();get('seek').fill('1.25');get('next').click();get('seek').fill('4');get('next').click()
   get('format').select_option(fmt)
   get('seek').fill('0')
   p.locator('.anim-reframe summary').click()
   get('motion').check()
   expect(get('motion-edge')).to_have_value('end')
   get('zoom').fill('1.8')
   get('x').fill('20')
   get('motion-edge').select_option('start')
   expect(get('zoom')).to_have_value('1')
   get('seek').fill('2')
   transform=lambda: get('art').evaluate('(e)=>e.style.transform')
   assert 'scale(1.4)' in transform(),transform()
   other='horizontal' if fmt=='vertical' else 'vertical'
   get('format').select_option(other)
   expect(get('motion')).not_to_be_checked()
   get('format').select_option(fmt)
   expect(get('motion')).to_be_checked()
   get('seek').fill('0')
   get('play').click()
   p.wait_for_function('()=>{const a=document.querySelector(\'[data-a="audio"]\'),s=document.querySelector(\'[data-a="art"]\').style.transform;return a.currentTime>.45&&s!==\'translate(0%, 0%) scale(1)\';}')
   get('play').click()
   p.locator('.anim-reframe summary').click()
   if fmt=='vertical':
    get('export-scope').select_option('clip')
    get('clip-end').fill('1')
    get('seek').fill('2.5')
    get('mark-start').click()
    expect(get('video')).to_be_disabled()
    get('seek').fill('7.5')
    get('mark-end').click()
    expect(get('clip-duration')).to_contain_text('0:05.00')
    get('play-clip').click()
    expect(get('play-clip')).to_have_text('Detener escucha')
    expect(get('play-clip')).to_have_text('Escuchar fragmento',timeout=8500)
    assert abs(get('audio').evaluate('(a)=>a.currentTime')-7.5)<.1
   assert p.locator('.anim-dialog').evaluate('(d)=>d.scrollWidth<=d.clientWidth+1')
   get('video').click()
   expect(get('stop-video')).to_be_visible()
   expect(get('download-video')).to_be_visible(timeout=36000)
   with p.expect_download() as dl: get('download-video').click()
   filename=dl.value.suggested_filename
   assert ('-fragmento.' in filename)==(fmt=='vertical')
   dl.value.save_as(Path(os.getenv('ANIM_EXPORT_DIR','/tmp'))/(name+'-'+fmt+Path(filename).suffix))
   assert not faults, faults
   print('PASS',name,fmt,filename,flush=True)
   get('video').click()
   get('stop-video').click()
   expect(get('video-status')).to_contain_text('cancelada',timeout=15000)
   expect(get('download-video')).to_be_hidden()
   if fmt=='vertical':
    p.reload(wait_until='domcontentloaded')
    expect(get('export-scope')).to_have_value('clip')
    expect(get('clip-start')).to_have_value('2.5')
    expect(get('clip-end')).to_have_value('7.5')
   p.close()
  b.close()
