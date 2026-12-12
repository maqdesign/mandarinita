import os
from pathlib import Path
from urllib.parse import urlparse
from PIL import Image,ImageSequence
from playwright.sync_api import sync_playwright,expect

root=Path(__file__).resolve().parent.parent
base='http://mandarinita.local'
with sync_playwright() as pw:
    b=pw.webkit.launch(executable_path=os.getenv('ANIM_WEBKIT_EXECUTABLE'))
    for w,h in [(390,844),(1024,768)]:
        p=b.new_page(viewport={'width':w,'height':h},has_touch=w<1100,accept_downloads=True)
        errs=[];p.on('pageerror',lambda error:errs.append(str(error)))
        def serve(r):
            f=(root/urlparse(r.request.url).path.lstrip('/')).resolve()
            assert f.is_relative_to(root)
            r.fulfill(path=f) if f.is_file() else r.fulfill(status=404)
        p.route(base+'/**',serve)
        p.goto(base+'/prototypes/animatic/letra.html')
        a=lambda key:p.locator(f'[data-a="{key}"]')
        cel=lambda key:p.locator(f'[data-cel="{key}"]')
        expect(a('board-cels')).to_be_enabled();a('board-cels').click()
        expect(p.get_by_role('dialog',name='Papel cebolla')).to_be_visible()
        expect(cel('ink')).to_be_visible()
        assert p.locator('.anim-cel-dialog').evaluate('x=>x.scrollWidth<=x.clientWidth+1')
        cel('fps').select_option('6')
        cel('color').fill('#f8c213')
        def draw(x,y=.23):
            box=cel('ink').bounding_box()
            xx=box['x']+box['width']*x; yy=box['y']+box['height']*y
            p.mouse.move(xx-7,yy);p.mouse.down();p.mouse.move(xx+7,yy,steps=9);p.mouse.up()
        draw(.25);cel('add').click()
        draw(.5);cel('add').click()
        draw(.75);cel('prev').click()
        def read_ink():
            return cel('ink').evaluate('''c=>[.25,.5,.75].map(x=>[...c.getContext('2d').getImageData(Math.floor(x*c.width),Math.floor(.23*c.height),1,1).data])''')
        p.wait_for_timeout(180);r,y,bl=read_ink()
        assert r[0]>r[2]+70 and 50<r[3]<125,(r,y,bl)
        assert y[0]>200 and y[3]>180,(r,y,bl)
        assert bl[2]>bl[0]+80 and 50<bl[3]<125,(r,y,bl)
        cel('onion').uncheck();p.wait_for_timeout(120)
        r,y,bl=read_ink();assert r[3]==0 and bl[3]==0 and y[3]>180
        cel('erase').click();draw(.5);p.wait_for_timeout(140);assert read_ink()[1][3]<80
        cel('undo').click();p.wait_for_timeout(120);assert read_ink()[1][3]>180
        cel('back').click();expect(p.locator('.anim-cel-dialog')).to_have_count(0)
        expect(p.locator('[data-lane=ink]')).to_contain_text('3 cuadros')
        a('close').click();expect(p.locator('.anim-dialog')).to_have_count(0)
        p.locator('#demo-open').click()
        expect(p.locator('[data-lane=ink]')).to_contain_text('3 cuadros')
        p.get_by_role('tab',name='Salida').click()
        p.get_by_role('button',name='GIF animado',exact=True).click()
        p.get_by_role('button',name='Una vez',exact=True).click()
        p.get_by_role('button',name='Fragmento',exact=True).click()
        a('clip-end').fill('0.64');a('video').click()
        expect(a('video-status')).to_contain_text('GIF listo',timeout=16000)
        with p.expect_download() as event:a('download-video').click()
        with Image.open(event.value.path()) as gif:
            frames=[f.convert('RGB') for f in ImageSequence.Iterator(gif)]
            assert len(frames)==8
            for i,active in [(0,0),(3,1),(5,2)]:
                vals=[frames[i].getpixel((int(x*gif.width),int(.23*gif.height))) for x in (.25,.5,.75)]
                assert vals[active][0]>170 and vals[active][1]>130,(i,vals)
                assert all(v[0]<100 and v[2]<100 for j,v in enumerate(vals) if j!=active),(i,vals)
        assert not errs,errs
        print(f'PASS {w}x{h}: 3 drawings, both guides, erase and undo, saved montage and ghost-free animated GIF',flush=True)
        p.close()
    b.close()
