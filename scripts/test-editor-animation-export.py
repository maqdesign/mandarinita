import os
from pathlib import Path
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
   p.goto(base+path,wait_until='domcontentloaded')
   get=lambda k:p.locator(f'[data-a="{k}"]')
   expect(get('sample')).to_be_enabled()
   get('sample').click()
   expect(get('play')).to_be_enabled(timeout=15000)
   print(name,fmt,p.evaluate("""()=>['video/mp4;codecs=avc1.420028,mp4a.40.2','video/mp4','video/webm;codecs=vp8,opus'].map(t=>[t,MediaRecorder.isTypeSupported(t)])"""),flush=True)
   expect(get('video')).to_be_enabled()
   get('import').click();get('seek').fill('1.25');get('next').click();get('seek').fill('4');get('next').click()
   get('format').select_option(fmt)
   assert p.locator('.anim-dialog').evaluate('(d)=>d.scrollWidth<=d.clientWidth+1')
   get('video').click()
   expect(get('stop-video')).to_be_visible()
   expect(get('download-video')).to_be_visible(timeout=36000)
   with p.expect_download() as dl: get('download-video').click()
   filename=dl.value.suggested_filename
   dl.value.save_as(Path(os.getenv('ANIM_EXPORT_DIR','/tmp'))/(name+'-'+fmt+Path(filename).suffix))
   assert not faults, faults
   print('PASS',name,fmt,filename,flush=True)
   get('video').click()
   get('stop-video').click()
   expect(get('video-status')).to_contain_text('cancelada',timeout=15000)
   expect(get('download-video')).to_be_hidden()
   p.close()
  b.close()
