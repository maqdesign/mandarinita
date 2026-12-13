"""Three-view pilot: touch/keyboard controls, layered drawings and exported GIF."""
import os
from pathlib import Path
from urllib.parse import urlparse
from PIL import Image, ImageChops, ImageSequence
from playwright.sync_api import sync_playwright, expect

base=os.getenv('TURN_BASE','http://mandarinita.local')
root=Path(__file__).resolve().parents[1]
screens=os.getenv('TURN_SCREEN_DIR')
with sync_playwright() as pw:
    b=pw.webkit.launch(executable_path=os.getenv('ANIM_WEBKIT_EXECUTABLE'))
    for w,h in [(390,844),(1180,820)]:
        p=b.new_page(viewport={'width':w,'height':h},has_touch=True,accept_downloads=True)
        faults=[]
        p.on('pageerror',lambda e:faults.append(str(e)))
        if base.startswith('http:'):
            def serve(r):
                f=(root/urlparse(r.request.url).path.lstrip('/')).resolve()
                assert f.is_relative_to(root)
                r.fulfill(path=f) if f.is_file() else r.fulfill(status=404)
            p.route(base+'/**',serve)
        p.goto(base+'/prototypes/animatic/giro'+('.html' if base.startswith('http:') else ''))
        expect(p.locator('#view')).to_have_text('Frente · 0°')
        assert p.evaluate('document.documentElement.scrollWidth <= innerWidth')
        shot=lambda: p.locator('#pose').evaluate('c=>c.toDataURL()')
        front=shot()
        p.get_by_role('button',name='Tres cuartos',exact=True).tap()
        expect(p.locator('#view')).to_have_text('Tres cuartos · 45°')
        diagonal=shot()
        p.locator('#angle').press('ArrowRight')
        expect(p.locator('#angle')).to_have_attribute('aria-valuetext','Perfil')
        profile=shot()
        assert len({front,diagonal,profile})==3
        p.get_by_role('button',name='Solo parpadear').tap()
        p.wait_for_function("old=>document.querySelector('#pose').toDataURL()!==old",arg=profile)
        expect(p.locator('#view')).to_have_text('Perfil · 90°')
        expect(p.get_by_role('button',name='Solo parpadear')).to_be_visible()
        assert shot()==profile
        if screens:p.screenshot(path=Path(screens)/f'giro-{w}.png')
        p.get_by_role('button',name='Ver giro y parpadeo').tap()
        expect(p.locator('#view')).to_have_text('Tres cuartos · 45°',timeout=2600)
        expect(p.locator('#view')).to_have_text('Perfil · 90°',timeout=2200)
        p.get_by_role('button',name='Abrir en Animación').tap()
        a=lambda k:p.locator(f'[data-a="{k}"]')
        cel=lambda k:p.locator(f'[data-cel="{k}"]')
        expect(a('board-cels')).to_be_enabled()
        expect(p.locator('[data-lane=ink]')).to_contain_text('Ojos · Tres cuartos')
        a('next-cut').tap()
        expect(a('shot')).to_have_text('Tres cuartos')
        a('board-cels').tap()
        expect(cel('title')).to_contain_text('Ojos · Tres cuartos')
        expect(cel('count')).to_have_text('1 de 3')
        cel('onion').uncheck()
        ink=cel('ink').evaluate("c=>c.toDataURL()")
        cel('next').tap()
        p.wait_for_function("old=>document.querySelector('[data-cel=ink]').toDataURL()!==old",arg=ink)
        cel('back').tap()
        p.get_by_role('tab',name='Salida').tap()
        p.get_by_role('button',name='GIF animado',exact=True).tap()
        a('video').tap()
        expect(a('video-status')).to_contain_text('GIF listo',timeout=18000)
        with p.expect_download() as info:a('download-video').tap()
        with Image.open(info.value.path()) as gif:
            frames=[f.convert('RGB') for f in ImageSequence.Iterator(gif)]
            assert len(frames)>=36
        assert ImageChops.difference(frames[3],frames[-3]).getbbox()
        box=ImageChops.difference(frames[13],frames[19]).getbbox()
        assert box and (155<box[0]<box[2]<230) and (285<box[1]<box[3]<322),box
        assert not faults,faults
        print(f'PASS {w}×{h}: three angles, separate blink, editable eyes and animated GIF',flush=True)
        p.close()
    b.close()
