"""Regression: gallery and editor use the same private draft title, even with stale listing metadata."""
import json
import mimetypes
import os
from pathlib import Path
from urllib.parse import urlparse

from playwright.sync_api import expect, sync_playwright

BASE = Path(os.environ.get('MANDARINITA_TEST_ROOT') or Path(__file__).resolve().parents[1])
INDEX = 'mandarinita-editor-projects-v1'
STORE = 'mandarinita-editor-project-v1:'
DATE = 1796900000000

def project(ident, title, color):
    return dict(projectId=ident, title=title, schemaVersion=1, status='draft', contentType='episode',
                format='web', exportStyle='classic', updatedAt=DATE, createdAt=DATE, pageHeight=400,
                panels=[dict(id='panel', backgroundColor=color, items=[])])

local = project('draft-local', '', '#ffffff')
remote = project('draft-cloud', 'Tear Hear', '#f6e2b5')
no_art = project('draft-no-art', 'Borrador renombrado', '#ffffff')

def listing(draft, title):
    return dict(id=draft['projectId'], title=title, contentType='episode', status='draft',
                updatedAt=DATE, createdAt=DATE, panels=1, etag='"' + draft['projectId'] + '"')

with sync_playwright() as playwright:
    browser = playwright.webkit.launch(executable_path=os.environ.get('WEBKIT_EXECUTABLE'))
    for width, height in [(390, 844), (820, 1180), (1440, 900)]:
        context = browser.new_context(viewport={'width': width, 'height': height}, service_workers='block')
        payload = {INDEX: json.dumps([listing(local,'Nombre local anterior')]), STORE + local['projectId']: json.dumps(local)}
        context.add_init_script('(() => {if (!sessionStorage.fixture) { for (const [k,v] of Object.entries(' +
                                json.dumps(payload) + ')) localStorage.setItem(k,v); sessionStorage.fixture="1"; }})()')
        writes, reads, errors = [], [], []
        cloud_drafts = {x['projectId']: dict(x) for x in (local, remote, no_art)}
        remote_titles = {local['projectId']:'Nombre local anterior', remote['projectId']:'Episodio sin título',
                         no_art['projectId']:'Nombre anterior sin arte'}
        def serve(route):
            req = route.request
            url = urlparse(req.url)
            if url.scheme in ('data','blob'):
                return route.continue_()
            if url.hostname != 'mandarinita.art':
                return route.abort()
            path = url.path
            if path == '/api/auth/session':
                return route.fulfill(json={'configured':True,'user':{'login':'fixture'}})
            if path == '/api/projects':
                return route.fulfill(json={'projects':[listing(p,remote_titles[i]) for i,p in cloud_drafts.items()]})
            if path.startswith('/api/projects/'):
                ident = path.rsplit('/',1)[1]
                if req.method == 'PUT':
                    body = req.post_data_json
                    writes.append((ident,body['title']))
                    cloud_drafts[ident] = body
                    remote_titles[ident] = body['title']
                    return route.fulfill(json={'ok':True,'etag':'"' + ident + '"'})
                reads.append(ident)
                return route.fulfill(json=cloud_drafts[ident], headers={'ETag':'"' + ident + '"'})
            if req.method != 'GET':
                writes.append(path)
                return route.abort()
            if path.startswith('/api/'):
                return route.fulfill(status=404)
            if path == '/instagram-qa':
                return route.fulfill(json={'publishEnabled':False})
            asset = BASE / ('editor.html' if path == '/editor' else path.strip('/'))
            if asset.is_file():
                return route.fulfill(path=asset,content_type=mimetypes.guess_type(asset)[0] or 'application/octet-stream')
            return route.fulfill(status=404)

        context.route('**/*',serve)
        page = context.new_page()
        page.set_default_timeout(8500)
        page.on('pageerror',lambda error:errors.append(str(error)))
        page.goto('https://mandarinita.art/editor')
        page.wait_for_function("document.querySelectorAll('.project-card').length === 3")
        for old, title in (('Episodio sin título','Tear Hear'),('Nombre anterior sin arte','Borrador renombrado')):
            card = page.locator('.project-card').filter(has_text=title)
            old_card = page.locator('.project-card').filter(has_text=old).filter(has_text='Borrador en la nube')
            if old_card.count() == 1:
                old_card.scroll_into_view_if_needed()
            expect(card.locator('strong')).to_have_text(title,timeout=2500)
            expect(card.locator('button.project-card-open')).to_have_attribute('aria-label','Abrir ' + title)
            expect(card.locator('summary')).to_have_attribute('aria-label','Más opciones para ' + title)
        assert not writes and reads.count(remote['projectId']) == 1 and reads.count(no_art['projectId']) == 1
        assert page.evaluate("(k)=>!localStorage.getItem(k)", STORE + remote['projectId'])
        page.get_by_role('button',name='Abrir Tear Hear',exact=True).click()
        expect(page.locator('#project-title')).to_have_text('Tear Hear')
        page.locator('#back-home').click()
        expect(page.get_by_role('button',name='Abrir Tear Hear',exact=True)).to_be_visible()
        expect(page.get_by_role('button',name='Abrir Borrador renombrado',exact=True)).to_be_visible()
        page.get_by_role('button',name='Abrir Episodio sin título',exact=True).click()
        expect(page.locator('#project-title')).to_have_text('Episodio sin título')
        with page.expect_response(lambda r:r.request.method=='PUT' and r.url.endswith('/draft-local')):
            page.locator('#project-title').fill('Título guardado')
            page.locator('#back-home').click()
            expect(page.get_by_role('button',name='Abrir Título guardado',exact=True)).to_be_visible()
        page.reload()
        expect(page.get_by_role('button',name='Abrir Título guardado',exact=True)).to_be_visible()
        assert writes == [('draft-local','Título guardado')] and not errors, (writes,errors)
        context.close()
        print(f'{width}px: repaired titles with and without art; matching labels; explicit rename persists.',flush=True)
    browser.close()
