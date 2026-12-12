import os
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect

root=Path(__file__).resolve().parent.parent
base='http://mandarinita.local'
with sync_playwright() as pw:
    b=pw.webkit.launch(executable_path=os.getenv('ANIM_WEBKIT_EXECUTABLE'))
    for w,h in [(390,844),(1024,768),(1440,900)]:
        p=b.new_page(viewport={'width':w,'height':h},has_touch=w<1100)
        errors=[]
        p.on('pageerror',lambda error:errors.append(str(error)))
        def serve(r):
            f=(root/urlparse(r.request.url).path.lstrip('/')).resolve()
            assert f.is_relative_to(root)
            r.fulfill(path=f) if f.is_file() else r.fulfill(status=404)
        p.route(base+'/**',serve)
        p.goto(base+'/prototypes/animatic/letra.html')
        a=lambda k:p.locator('[data-a="'+k+'"]')
        slider=p.get_by_role('slider',name='Cabezal de reproducción')
        expect(slider).to_be_enabled()
        expect(p.locator('[data-lane=sound]')).to_contain_text('Sin pista de audio')
        expect(a('filename')).to_have_text('Sin audio')
        expect(a('span-value')).to_have_text('0:09.00')
        expect(p.locator('[data-lane=panel] [data-clip]')).to_have_count(3)
        p.locator('[data-clip="panel:b"] [data-edge=left]').press('Shift+ArrowRight')
        panel_start=lambda:float(p.locator('[data-clip="panel:b"]').evaluate('node=>parseFloat(node.style.left)'))*float(slider.get_attribute('aria-valuemax'))/100
        def confirm_start():
            for _ in range(20):
                if abs(panel_start()-3.5)<.002:return
                p.wait_for_timeout(90)
            raise AssertionError(panel_start())
        confirm_start()
        slider.press('Home')
        for _ in range(4):slider.press('Shift+ArrowRight')
        a('board-title').click()
        a('titles').locator('input[type=text]').fill('¡PLOP!')
        expect(p.locator('[data-clip="title:0"]')).to_contain_text('¡PLOP!')
        a('board-fade').click()
        expect(p.locator('[data-clip="fade:0"]')).to_be_visible()
        a('play').click();expect(a('play')).to_have_accessible_name('Pausar montaje')
        expect(a('shot')).to_have_text('Viñeta 2',timeout=5000)
        a('play').click()
        a('close').click();expect(p.locator('.anim-dialog')).to_have_count(0)
        p.locator('#demo-open').click()
        expect(p.locator('[data-clip="title:0"]')).to_contain_text('¡PLOP!')
        confirm_start()
        a('more-time').click();expect(a('span-value')).to_have_text('0:10.00')
        expect(slider).to_be_enabled()
        confirm_start()
        # The runner has no recording codec. Assert the actual production renderer arguments,
        # not a fabricated result: a separate real Chrome check covers the encoded file.
        p.evaluate("""()=>{const renderer=MandarinitaAnimationVideo;renderer.supported=()=>true;
        renderer.render=async args=>{window.checkedSilent=[args.file===null,args.silentDuration,args.plans[1].t,args.titleAt(2.1)?.text,args.fades.length];throw Error('Fin de prueba sin codificador');};}""")
        p.get_by_role('tab',name='Salida').click()
        p.get_by_role('button',name='Fragmento',exact=True).click()
        a('clip-end').fill('5')
        a('video').click()
        expect(a('video-status')).to_have_text('Fin de prueba sin codificador')
        assert p.evaluate('window.checkedSilent')==[True,10,3.5,'¡PLOP!',1]
        p.get_by_role('tab',name='Montaje').click()
        a('sample').click()
        expect(p.locator('[data-clip="sound:audio"]')).to_be_visible(timeout=10000)
        confirm_start()
        expect(p.locator('[data-clip="title:0"]')).to_contain_text('¡PLOP!')
        a('remove-audio').click()
        expect(a('filename')).to_have_text('Sin audio')
        expect(p.locator('[data-clip="sound:audio"]')).to_have_count(0)
        confirm_start()
        a('close').click();expect(p.locator('.anim-dialog')).to_have_count(0)
        p.locator('#demo-open').click()
        expect(a('filename')).to_have_text('Sin audio')
        confirm_start()
        assert not errors,errors
        print(f'PASS {w}x{h}: silent cuts, titles, playback, persistence, duration, audio round-trip and render args',flush=True)
        p.close()
    b.close()
