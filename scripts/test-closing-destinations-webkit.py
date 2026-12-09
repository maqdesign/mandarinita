"""Verify the real Taller UI and publishing payloads using isolated routes."""
import mimetypes
import os
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect

root=Path(__file__).resolve().parents[1]
with sync_playwright() as pw:
    browser=pw.webkit.launch(executable_path=os.environ.get('WEBKIT_EXECUTABLE'))
    for device in ('Windowed iPad','iPhone 13','Desktop'):
        opts=dict(viewport=dict(width=1100,height=650),has_touch=True) if device=='Windowed iPad' else pw.devices[device] if device!='Desktop' else dict(viewport=dict(width=1440,height=900))
        ctx=browser.new_context(**opts,service_workers='block')
        published=[]
        def serve(route):
            u=urlparse(route.request.url)
            if u.scheme in ('data','blob'):return route.continue_()
            if u.hostname!='mandarinita.art':return route.abort()
            if u.path=='/api/auth/session':return route.fulfill(json={'configured':False,'user':None})
            if u.path=='/api/editor/episodes':return route.fulfill(json={'episodes':[]})
            if u.path=='/instagram-qa':return route.fulfill(json={'publishEnabled':True})
            if u.path=='/api/published-episodes' and route.request.method=='POST':
                published.append(route.request.post_data_buffer)
                return route.fulfill(status=201,json={'scheduled':False})
            if u.path.startswith('/api/'):return route.fulfill(status=503,json={'error':'Synthetic only'})
            f=root/('editor.html' if u.path in ('/','/editor') else u.path.lstrip('/'))
            if f.is_file():return route.fulfill(path=str(f),content_type=mimetypes.guess_type(f)[0] or 'application/octet-stream')
            return route.fulfill(status=404)
        ctx.route('**/*',serve)
        page=ctx.new_page()
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.on('dialog',lambda d:d.accept())
        page.goto('https://mandarinita.art/editor')
        page.locator('#new-project').click()
        if page.locator('[data-content-type="episode"]').is_visible():page.locator('[data-content-type="episode"]').click()
        page.locator('[data-template="carousel"]').click()
        page.locator('#episode-template-form button[type="submit"]').click()
        page.locator('#add-cta-panel').evaluate('b=>b.click()')
        expect(page.locator('#closing-instagram')).to_be_checked()
        expect(page.locator('#closing-web')).not_to_be_checked()
        page.locator('#closing-save').click()
        expect(page.locator('#panel-list .panel-thumb').last).to_contain_text('Cierre')
        expect(page.locator('#stage img[src="/assets/mandarinita-logo.svg"]').last).to_have_js_property('complete',True)
        assert page.locator('#stage img[src="/assets/mandarinita-logo.svg"]').last.evaluate('i=>i.naturalWidth')>0
        assert page.locator('#stage textarea').evaluate_all("els=>els.some(e=>e.value==='Compártela.') && !els.some(e=>e.value.includes('Síguenos'))")
        page.locator('[data-filter="brand"]').evaluate('b=>b.click()')
        expect(page.locator('#asset-grid .asset-card')).to_have_count(3)
        page.locator('#asset-grid .asset-card').nth(1).evaluate('b=>b.click()')
        expect(page.locator('#stage img[src="/assets/favicon.svg"]').last).to_have_js_property('complete',True)
        page.locator('#preview-export').evaluate('b=>b.click()')
        expect(page.locator('#export-preview-pages .export-preview-page')).to_have_count(5,timeout=15000)
        assert page.locator('#export-preview-dialog').evaluate('''d=>{
            const r=d.getBoundingClientRect();
            const a=[...d.querySelectorAll('.export-preview-actions button:not([hidden])')];
            return a.length===3 && a.every(b=>{
                const q=b.getBoundingClientRect();
                return q.top>=r.top && q.bottom<=Math.min(r.bottom,innerHeight) &&
                       q.left>=r.left && q.right<=Math.min(r.right,innerWidth) &&
                       b.contains(document.elementFromPoint(q.left+q.width/2,q.top+q.height/2));
            });
        }'''), 'Preview actions must remain inside the visible window'

        if device=='Desktop':
            page.locator('#export-preview-pages .export-preview-page').last.locator('img').screenshot(path='/tmp/mand-cierre-art.png')
        page.locator('#export-preview-destination').select_option('web')
        expect(page.locator('#export-preview-pages .export-preview-page')).to_have_count(4,timeout=15000)
        expect(page.locator('#export-preview-meta')).to_be_visible()
        page.locator('#export-preview-meta').click()
        page.locator('[data-publish-channel="instagram"]').click()
        expect(page.locator('#instagram-publisher')).to_be_visible()
        expect(page.locator("#ig-slide-number")).to_have_text("1 de 5")
        page.locator('#instagram-publisher').evaluate('d=>d.close()')
        page.locator('#export-preview-dialog').evaluate('d=>d.close()')
        page.locator('#add-cta-panel').evaluate('b=>b.click()')
        page.locator('#closing-web').check()
        page.locator('#closing-instagram').uncheck()
        page.locator('#closing-save').click()
        page.locator('#preview-export').evaluate('b=>b.click()')
        expect(page.locator('#export-preview-pages .export-preview-page')).to_have_count(4,timeout=15000)
        page.locator('#export-preview-destination').select_option('web')
        expect(page.locator('#export-preview-pages .export-preview-page')).to_have_count(5,timeout=15000)
        page.locator('#export-preview-meta').click()
        page.locator('[data-publish-channel="web"]').click()
        expect(page.locator('#publish-panel-descriptions section')).to_have_count(5)
        assert page.locator('#publish-panel-descriptions h3').last.inner_text()=='Cierre'
        page.locator('#publish-episode-title-es').fill('La prueba del cierre')
        page.locator('#publish-episode-title-en').fill('The closing panel test')
        page.locator('#publish-episode-create-banner').uncheck()
        page.locator('#publish-episode-submit').evaluate('b=>b.click()')
        page.wait_for_function("!document.querySelector('#publish-episode-dialog').open",timeout=20000)
        assert len(published)==1 and b'name="panel-5"' in published[0] and b'name="panel-6"' not in published[0]
        assert not errors,errors
        print('Closing destinations, official logo and isolated publication verified:',device,flush=True)
        ctx.close()
