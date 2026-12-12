import os
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect
root=Path(__file__).resolve().parent.parent
base='http://mandarinita.local'
with sync_playwright() as pw:
    browser=pw.webkit.launch(executable_path=os.getenv('ANIM_WEBKIT_EXECUTABLE'))
    for w,h in [(320,568),(390,844),(844,390),(1024,768),(1440,900)]:
        page=browser.new_page(viewport={'width':w,'height':h},has_touch=w<1100)
        errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
        def serve(route):
            file=(root/urlparse(route.request.url).path.lstrip('/')).resolve()
            assert file.is_relative_to(root)
            route.fulfill(path=file) if file.is_file() else route.fulfill(status=404)
        page.route(base+'/**',serve)
        page.goto(base+'/prototypes/animatic/letra.html')
        loc=lambda k:page.locator('[data-a="'+k+'"]')
        dlg=page.locator('.anim-dialog')
        play=loc('play')
        expect(play).to_be_enabled()
        (play.tap if w<1100 else play.click)()
        expect(play).to_have_accessible_name('Pausar montaje')
        expect(loc('shot')).to_have_text('Viñeta 2',timeout=6500)
        play.click()
        expect(loc('preview-file')).to_be_hidden()
        assert loc('preview-file').get_attribute('src') is None
        # Move the main scroll surface(s). The preview itself should not scroll out.
        dlg.evaluate("""d=>{d.scrollTop=d.scrollHeight;
        for(const cls of ['anim-editor','anim-timeline']){const el=d.querySelector('.'+cls);el.scrollTop=el.scrollHeight;}
        }""")
        bound=play.bounding_box()
        assert bound and bound['y']>=0 and bound['y']+bound['height']<=h,(w,h,bound)
        monitor=page.locator('.anim-stage').bounding_box()
        assert monitor and monitor['height']>=64 and monitor['y']>=0 and monitor['y']+monitor['height']<=h,(w,h,monitor)
        assert dlg.evaluate('el=>el.scrollWidth<=el.clientWidth+1')
        dlg.evaluate("""d=>{d.scrollTop=0;for(const cls of ['anim-editor','anim-timeline'])d.querySelector('.'+cls).scrollTop=0;}""")
        loc('sample').click()
        expect(page.get_by_role('slider',name='Cabezal de reproducción')).to_be_enabled(timeout=8000)
        play.click()
        page.wait_for_timeout(400)
        assert loc('audio').evaluate('el=>el.currentTime')>.05
        expect(loc('play')).to_have_text('Pausar')
        play.click()
        expect(loc('play')).to_have_text('Reproducir')
        slider=page.get_by_role('slider',name='Cabezal de reproducción')
        expect(slider).to_be_enabled()
        slider.press('Home')
        slider.evaluate("el=>el.scrollIntoView({block:'center',inline:'center'})")
        page.wait_for_timeout(300)
        box=slider.bounding_box()
        assert box and box['width']>=44 and box['height']>=44
        x=box['x']+box['width']/2;y=box['y']+box['height']/2
        assert page.evaluate("([x,y])=>document.elementFromPoint(x,y)?.classList.contains('anim-seek-handle')",[x,y]),(w,h,box)
        page.mouse.move(x,y);page.mouse.down();page.mouse.move(x+50,y+5,steps=8);page.mouse.up()
        assert loc('audio').evaluate('el=>el.currentTime')>.35,(w,h,box)
        slider.press('Home');expect(slider).to_have_attribute('aria-valuenow','0')
        slider.press('Shift+ArrowRight');expect(slider).to_have_attribute('aria-valuenow','0.5')
        nxt=page.get_by_role('button',name='Viñeta siguiente',exact=True)
        (nxt.tap if w<1100 else nxt.click)()
        expect(loc('shot')).to_have_text('Viñeta 2')
        page.get_by_role('button',name='Viñeta anterior',exact=True).click()
        expect(loc('shot')).to_have_text('Viñeta 1')
        if w in (390,1440):
            page.screenshot(path=f'/tmp/mand-monitor/dock-{w}.png')
        assert not errors,errors
        print(f'PASS {w}x{h}: dock, live preview, mounted playback, handle and keyboard',flush=True)
        page.close()
    browser.close()
