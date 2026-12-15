"""Release check: create an isolated draft through the real Taller UI, not the demo."""
import io
import os
import re
import struct
import subprocess
import wave
from pathlib import Path
from urllib.parse import urlparse

from PIL import Image, ImageSequence
from playwright.sync_api import sync_playwright, expect

root=Path(__file__).resolve().parents[1]
origin='http://mandarinita-local.test'
screens=os.getenv('ANIM_SCREEN_DIR')
chromium=os.getenv('ANIM_CHROMIUM_EXECUTABLE')
def tone():
    out=io.BytesIO()
    with wave.open(out,'wb') as sound:
        sound.setparams((1,2,16000,0,'NONE','not compressed'))
        sound.writeframes(struct.pack('<'+str(48000)+'h',*([1700,-1700]*24000)))
    return out.getvalue()

def run(browser,w,h,export):
    context=browser.new_context(viewport={'width':w,'height':h},has_touch=True,accept_downloads=True,service_workers='block')
    external=[];writes=[]
    def serve(r):
        req=r.request
        u=urlparse(req.url)
        if req.method not in ('GET','HEAD'):
            writes.append(req.method+' '+u.path)
            return r.fulfill(status=405)
        if f'{u.scheme}://{u.netloc}'!=origin:
            external.append(u.netloc)
            return r.abort()
        f=(root/u.path.lstrip('/')).resolve()
        assert f.is_relative_to(root)
        if u.path.startswith('/api/'):
            return r.fulfill(status=401,content_type='application/json',body='{}')
        return r.fulfill(path=f) if f.is_file() else r.fulfill(status=404)
    context.route(re.compile(r'^https?://'),serve)
    p=context.new_page()
    p.set_default_timeout(7000)
    faults=[]
    p.on('pageerror',lambda err:faults.append(str(err)))
    p.goto(origin+'/editor.html')
    a=lambda k:p.locator(f'[data-a="{k}"]')
    cel=lambda k:p.locator(f'[data-cel="{k}"]')
    show=lambda name:p.get_by_role('tab',name=name,exact=True).tap()
    p.locator('#new-project').tap()
    p.locator('#new-content-dialog [data-content-type=episode]').tap()
    p.locator('#episode-template-count').fill('1')
    p.get_by_role('button',name='Crear borrador',exact=True).tap()
    title=p.locator('#project-title')
    title.fill('Prueba local de animación')
    title.press('Tab')
    p.wait_for_function("""()=>Object.entries(localStorage).some(([k,v])=>k.startsWith('mandarinita-editor-project-v1:')&&v.includes('Prueba local de animación'))""")
    stable=lambda: p.evaluate("""()=>Object.entries(localStorage).filter(([k])=>k.startsWith('mandarinita-editor-project-v1:'))""")
    before=stable()
    assert len(before)==1
    p.locator('#open-animation').tap()
    expect(a('board-cels')).to_be_enabled()
    expect(a('shot')).to_have_text('Viñeta 1')
    a('board-cels').tap()
    expect(cel('title')).to_have_text('Viñeta 1')
    expect(cel('ink')).to_be_visible()
    box=cel('ink').bounding_box()
    assert box['height']>=h*.35,box
    assert p.locator('.anim-cel-dialog').evaluate('d=>d.scrollWidth<=d.clientWidth+1')
    cel('color').fill('#e91916')
    x=box['x']+box['width']*.34
    y=box['y']+box['height']*.50
    p.mouse.move(x-8,y);p.mouse.down();p.mouse.move(x+8,y,steps=8);p.mouse.up()
    cel('longer').tap()
    expect(cel('hold')).to_have_text('2 cuadros')
    cel('add').tap()
    cel('color').fill('#172bea')
    x=box['x']+box['width']*.66
    p.mouse.move(x-8,y);p.mouse.down();p.mouse.move(x+8,y,steps=8);p.mouse.up()
    expect(cel('count')).to_have_text('2 de 2')
    if screens: p.screenshot(path=Path(screens)/f'taller-{w}-papel.png')
    cel('play').tap()
    expect(p.locator('.anim-cel-dialog')).to_have_count(0)
    p.wait_for_function("""()=>Number(document.querySelector('[data-a=audio]').currentTime)>.3""")
    a('play').tap()
    a('close').tap()
    expect(p.locator('.anim-dialog')).to_have_count(0)
    assert stable()==before, 'Animation unexpectedly changed the episode'
    p.reload(wait_until='domcontentloaded')
    p.locator('.project-card-main').filter(has_text='Prueba local de animación').tap()
    p.locator('#open-animation').tap()
    expect(p.locator('[data-lane=ink]')).to_contain_text('2 cuadros')
    if export=='video':
        a('file').set_input_files({'name':'tono.wav','mimeType':'audio/wav','buffer':tone()})
        expect(p.locator('[data-clip="sound:audio"]')).to_be_visible(timeout=15000)
    show('Salida')
    if export=='gif':
        p.get_by_role('button',name='GIF animado',exact=True).tap()
    p.get_by_role('button',name='Fragmento',exact=True).tap()
    a('clip-end').fill('1.00')
    a('video').tap()
    expect(a('video-status')).to_contain_text('GIF listo' if export=='gif' else 'Video listo',timeout=22000)
    a('see-final').tap()
    expect(a('download-video')).to_be_visible()
    with p.expect_download() as dl:
        a('download-video').tap()
    path=dl.value.path()
    if export=='gif':
        with Image.open(path) as img:
            frames=[f.convert('RGB') for f in ImageSequence.Iterator(img)]
            assert len(frames) in (12,13)
            red=frames[0].getpixel((int(img.width*.34),img.height//2))
            blue=frames[5].getpixel((int(img.width*.66),img.height//2))
            assert red[0]>160 and red[1]<120 and blue[2]>160 and blue[0]<120,(red,blue)
    else:
        info=subprocess.check_output(['ffprobe','-v','error','-show_entries','stream=codec_type,width,height','-of','csv=p=0',str(path)],text=True)
        assert 'video,1080,1920' in info and 'audio' in info,info
        p.wait_for_function("""()=>document.querySelector('[data-a=preview-file]').readyState>=2""")
        a('preview-file').evaluate('v=>v.play()')
        p.wait_for_function("""()=>document.querySelector('[data-a=preview-file]').currentTime>.2""")
    assert stable()==before
    assert not writes and not faults and not external,(writes,faults,external)
    print(f'PASS {w}×{h} {export}: new Taller draft, editable drawings, live play, reopen, export, source unmodified',flush=True)
    context.close()

with sync_playwright() as pw:
    for w,h in [(390,844),(1180,820)]:
        b=pw.webkit.launch(executable_path=os.getenv('ANIM_WEBKIT_EXECUTABLE'))
        run(b,w,h,'gif')
        b.close()
    if chromium:
        b=pw.chromium.launch(executable_path=chromium,args=['--disable-gpu','--no-zygote'])
        run(b,1024,768,'video')
        b.close()
