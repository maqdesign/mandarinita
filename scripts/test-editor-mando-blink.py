import os
from pathlib import Path
from urllib.parse import urlparse
from PIL import Image, ImageChops, ImageSequence
from playwright.sync_api import sync_playwright, expect

root=Path(__file__).resolve().parents[1]
base='http://mandarinita.local'
with sync_playwright() as pw:
    b=pw.webkit.launch(executable_path=os.getenv('ANIM_WEBKIT_EXECUTABLE'))
    for w,h,format in [(390,844,'vertical'),(1024,768,'horizontal')]:
        page=b.new_page(viewport={'width':w,'height':h},has_touch=True,accept_downloads=True)
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        def serve(r):
            f=(root/urlparse(r.request.url).path.lstrip('/')).resolve()
            assert f.is_relative_to(root)
            r.fulfill(path=f) if f.is_file() else r.fulfill(status=404)
        page.route(base+'/**',serve)
        page.goto(base+'/prototypes/animatic/mando.html')
        a=lambda key:page.locator(f'[data-a="{key}"]')
        cel=lambda key:page.locator(f'[data-cel="{key}"]')
        expect(a('board-cels')).to_be_enabled()
        a('board-cels').click()
        expect(cel('title')).to_contain_text('Ojos')
        expect(cel('count')).to_have_text('1 de 5')
        expect(cel('hold')).to_have_text('11 cuadros')
        cel('longer').tap()
        expect(cel('hold')).to_have_text('12 cuadros')
        expect(cel('count')).to_have_text('1 de 5')
        cel('next').tap()
        expect(cel('hold')).to_have_text('1 cuadro')
        expect(cel('shorter')).to_be_disabled()
        cel('back').tap()
        expect(page.locator('.anim-cel-dialog')).to_have_count(0)
        a('close').click()
        page.reload()
        expect(a('board-cels')).to_be_enabled()
        a('board-cels').click()
        expect(cel('hold')).to_have_text('12 cuadros')
        cel('back').tap()
        expect(page.locator('.anim-cel-dialog')).to_have_count(0)
        page.locator(f'[data-format-choice={format}]').tap()
        page.get_by_role('tab',name='Salida').click()
        page.get_by_role('button',name='GIF animado',exact=True).click()
        page.get_by_role('button',name='En bucle',exact=True).click()
        page.get_by_role('button',name='Fragmento',exact=True).click()
        a('clip-end').fill('1.60')
        a('video').click()
        expect(a('video-status')).to_contain_text('GIF listo',timeout=18000)
        with page.expect_download() as event:
            a('download-video').click()
        with Image.open(event.value.path()) as gif:
            assert gif.size==((360,640) if format=='vertical' else (640,360))
            assert gif.info['loop']==0
            frames=[f.convert('RGB') for f in ImageSequence.Iterator(gif)]
        assert len(frames)==20,len(frames)
        before,closed,after=frames[4],frames[14],frames[18]
        assert ImageChops.difference(before,after).getbbox() is None
        box=ImageChops.difference(before,closed).getbbox()
        assert box, 'The exported eyes did not move'
        gw,gh=before.size
        s=min(gw,gh)/504
        assert box[0]>gw/2-40*s and box[2]<gw/2+85*s,box
        assert box[1]>gh/2-60*s and box[3]<gh/2,box
        assert not errors,errors
        print(f'PASS {w}×{h}: editable eye exposures persist; {format} GIF loops and only the eyes change',flush=True)
        page.close()
    b.close()
