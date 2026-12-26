"""QA editor only; every request is fulfilled locally, no Meta or production requests."""
import mimetypes, os
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect
root=Path(__file__).resolve().parent.parent
SITE='https://mandarinita-taller-qa.pages.dev'
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_EXECUTABLE'))
    for width,height,template,dims in [(390,844,'post',(1080,1080)),(820,1180,'story',(1080,1350)),(1440,900,'post',(1080,1080))]:
        ctx=browser.new_context(viewport={'width':width,'height':height},service_workers='block',has_touch=width<1000,accept_downloads=True)
        posts=[];errors=[]
        def route(r):
            u=urlparse(r.request.url)
            if u.scheme in ('blob','data'):return r.continue_()
            if u.hostname!='mandarinita-taller-qa.pages.dev':return r.abort()
            if u.path=='/api/auth/session':return r.fulfill(json={'configured':False,'user':None})
            if u.path=='/api/published-episodes':return r.fulfill(json={'episodes':[],'publications':[]})
            if u.path=='/instagram-qa':
                if r.request.method=='GET':return r.fulfill(json={'publishEnabled':True})
                assert 'publish=' not in u.query
                assert r.request.post_data_buffer.count(b'name="slide"')==1
                posts.append(u.query)
                return r.fulfill(json={'message':'Meta aceptó la imagen de prueba. No se publicó nada.'})
            if r.request.method!='GET' or u.path.startswith('/api/'):return r.fulfill(status=503,json={'error':'Solo datos de prueba'})
            p=root/('editor.html' if u.path=='/editor' else u.path.strip('/'))
            if p.is_file():return r.fulfill(path=str(p),content_type=mimetypes.guess_type(p)[0] or 'application/octet-stream')
            return r.fulfill(status=404,body='Fixture ausente')
        ctx.route('**/*',route)
        page=ctx.new_page();page.on('pageerror',lambda err:errors.append(str(err)));page.on('dialog',lambda d:d.accept())
        page.goto(SITE+'/editor')
        page.locator('#new-project').click()
        page.locator('[data-content-type="design"]').click()
        page.locator('[data-design-template="'+template+'"]').click()
        page.locator('#preview-export').evaluate('(b)=>b.click()')
        expect(page.locator('#export-preview-meta')).to_be_visible(timeout=25000)
        expect(page.locator('#export-preview-instagram')).to_have_text('Descargar JPG')
        with page.expect_download() as info:page.locator('#export-preview-instagram').click()
        assert info.value.suggested_filename.endswith('-instagram.jpg')
        page.locator('#export-preview-meta').click()
        expect(page.locator('#channel-publication-kind')).to_have_value('publication')
        page.locator('[data-publish-channel="instagram"]').click()
        expect(page.locator('#ig-publisher-subtitle')).to_have_text('Imagen individual · @mandarinita.art')
        expect(page.locator('#ig-preview-nav')).to_be_hidden()
        expect(page.locator('#ig-publish')).to_be_hidden()
        expect(page.locator('#ig-open-schedule')).to_be_hidden()
        image=page.locator('#ig-preview-slide')
        image.evaluate('(img)=>img.decode()')
        assert tuple(image.evaluate('(img)=>[img.naturalWidth,img.naturalHeight]'))==dims
        assert 'Gajitos' in page.locator('#ig-caption').input_value()
        assert 'Desliza' not in page.locator('#ig-caption').input_value()
        page.locator('#ig-test').click()
        expect(page.locator('#ig-result')).to_have_text('Meta aceptó la imagen de prueba. No se publicó en Instagram.')
        assert len(posts)==1,posts
        assert page.locator('#instagram-publisher').evaluate('(el)=>el.scrollWidth<=el.clientWidth+1')
        assert not errors,errors
        print(f'{width}×{height}: {dims}, JPG válido, Gajitos, vista sin flechas, ensayo sin publicación, sin desborde.',flush=True)
        ctx.close()
    browser.close()
