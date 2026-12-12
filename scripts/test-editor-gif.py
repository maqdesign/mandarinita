import os
from pathlib import Path
from urllib.parse import urlparse
from PIL import Image,ImageSequence
from playwright.sync_api import sync_playwright,expect

root=Path(__file__).resolve().parent.parent
base='http://mandarinita.local'
with sync_playwright() as pw:
    b=pw.webkit.launch(executable_path=os.getenv('ANIM_WEBKIT_EXECUTABLE'))
    for w,h,orientation,loop in [(390,844,'vertical',False),(1024,768,'horizontal',True)]:
        p=b.new_page(viewport={'width':w,'height':h},has_touch=w<1100,accept_downloads=True)
        errors=[];p.on('pageerror',lambda er:errors.append(str(er)))
        def serve(r):
            f=(root/urlparse(r.request.url).path.lstrip('/')).resolve()
            assert f.is_relative_to(root)
            r.fulfill(path=f) if f.is_file() else r.fulfill(status=404)
        p.route(base+'/**',serve)
        p.goto(base+'/prototypes/animatic/letra.html')
        a=lambda k:p.locator(f'[data-a="{k}"]')
        tab=lambda k:p.get_by_role('tab',name=k,exact=True)
        btn=lambda k:p.get_by_role('button',name=k,exact=True)
        slider=p.get_by_role('slider',name='Cabezal de reproducción')
        expect(slider).to_be_enabled()
        if loop:
            a('sample').click()
            expect(p.locator('[data-clip="sound:audio"]')).to_be_visible(timeout=10000)
        p.locator(f'[data-format-choice={orientation}]').click()
        a('board-title').click()
        a('titles').locator('input[type=text]').fill('¡PLOP!')
        p.locator('[data-clip="panel:b"] [data-edge=left]').press('Shift+ArrowLeft')
        tab('Salida').click()
        btn('GIF animado').click()
        btn('En bucle' if loop else 'Una vez').click()
        btn('Fragmento').click();a('clip-end').fill('4.5')
        expect(a('video')).to_be_enabled();btn('Generar GIF').click()
        expect(a('video-status')).to_contain_text('GIF listo',timeout=35000)
        btn('Ver GIF final').click()
        img=a('preview-gif');expect(img).to_be_visible()
        link=a('download-video')
        assert img.get_attribute('src')==link.get_attribute('href')
        expect(a('preview-file')).to_be_hidden()
        for _ in range(20):
            if img.evaluate('el=>el.complete&&el.naturalWidth>0'):break
            p.wait_for_timeout(100)
        assert img.evaluate('el=>el.complete&&el.naturalWidth>0')
        with p.expect_download(timeout=10000) as info:link.click()
        path=info.value.path()
        with Image.open(path) as animated:
            assert animated.format=='GIF'
            assert animated.size==((640,360) if orientation=='horizontal' else (360,640)),animated.size
            assert animated.info.get('loop')==(0 if loop else None),animated.info
            assert animated.n_frames==57,animated.n_frames
            center=set();duration=0
            for frame in ImageSequence.Iterator(animated):
                duration+=frame.info['duration']
                c=frame.convert('RGB')
                center.add(c.getpixel((animated.width//2,animated.height//2)))
            assert duration==4500,duration
            assert len(center)>=2,center
        too_long=p.evaluate("""async()=>{try{await MandarinitaAnimationVideo.renderGif({silentDuration:21});return false;}catch(e){return e.message.includes('20 segundos');}}""")
        assert too_long
        btn('Video').click();expect(a('gif-options')).to_be_hidden()
        expect(a('preview-gif')).to_be_hidden()
        assert a('video').inner_text()=='Generar video'
        assert not errors,errors
        print('PASS',w,h,orientation,'loop' if loop else 'once','57 decoded frames, 4.5s, live same-file preview')
        p.close()
    b.close()
