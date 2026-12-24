"""Reader-to-Workshop flows; fake account, storage and releases. No live writes."""
import json
import mimetypes
import os
from pathlib import Path
from urllib.parse import urlparse, parse_qs
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
ASSETS = Path(os.environ.get('MAND_ASSET_ROOT', ROOT))
ORIGIN = 'https://mandarinita.test'
ARCHIVE = 'ep-001-la-mosca'
MODERN = 'ep-reader-test'
DRAFT = 'archive-001-la-mosca'
catalog = json.loads((ROOT / 'episodes.json').read_text())
modern = dict(id=MODERN, projectId='reader-test', episodeNumber=500, status='published', type='comic',
    complete=True, sourceType='editor', title={'es':'Prueba del lector','en':'Reader test'}, publishedAt='2026-12-01',
    panels=[dict(order=1,src='/api/published-episodes/ep-reader-test/1.png?v=11111111-1111-1111-1111-111111111111',
        alt={'es':'Historieta de prueba','en':'Test comic'})])
original = next(item for item in catalog['episodes'] if item['id']==ARCHIVE)
projects = {'reader-test': dict(projectId='reader-test', title='Proyecto editable', schemaVersion=1, status='draft',
    contentType='episode', panels=[{'id':'p1','items':[]}], updatedAt=100)}
writes = []

with sync_playwright() as pw:
    browser = pw.webkit.launch(executable_path=os.environ.get('WEBKIT_EXECUTABLE'))
    for width, owner in [(390,False),(390,True),(820,True),(1440,True)]:
        ctx = browser.new_context(viewport={'width':width,'height':900}, reduced_motion='reduce', service_workers='block')
        def serve(route):
            req=route.request; u=urlparse(req.url)
            if u.hostname != 'mandarinita.test': return route.abort()
            path=u.path
            if path=='/api/auth/session':
                return route.fulfill(json={'configured':True, 'user':{'login':'test'} if owner else None,'canEditEpisodes':owner})
            if path.startswith('/api/published-episodes/') and path.endswith('.png'):
                return route.fulfill(path=ROOT/original['panels'][0]['src'],content_type='image/png')
            if path=='/api/published-episodes':
                assert req.method=='GET', 'No publication may happen'
                return route.fulfill(json={'episodes':[modern],'overrides':[]})
            if path=='/api/editor/episodes':
                item=parse_qs(u.query).get('id',[None])[0]
                options=[modern,dict(original,sourceType='catalog')]
                return route.fulfill(status=200 if owner else 401,json={'episodes':[x for x in options if not item or x['id']==item]})
            if path=='/api/projects':
                return route.fulfill(json={'projects':[dict(id=key,title=value['title'],etag='"test-draft"',updatedAt=value['updatedAt'],
                    contentType='episode',panels=len(value['panels'])) for key,value in projects.items()]})
            if path.startswith('/api/projects/'):
                key=path.rsplit('/',1)[-1]
                if req.method=='PUT':
                    assert owner and key==DRAFT and req.headers.get('if-none-match')=='*'
                    data=req.post_data_json
                    assert 'publishedEpisodeId' not in data and len(data['panels'])==len(original['panels'])
                    assert all(panel['items'][0]['locked'] is True for panel in data['panels'])
                    assert key not in projects
                    writes.append(key)
                    projects[key]=data
                    return route.fulfill(json={'etag':'"test-draft"'})
                if key in projects:
                    return route.fulfill(json=projects[key],headers={'ETag':'"test-draft"'})
                return route.fulfill(status=404,json={'error':'Not found'})
            if path.startswith('/api/'): return route.fulfill(json={})
            rel='editor.html' if path=='/editor' else path.lstrip('/')
            f=next((base/rel for base in (ROOT,ASSETS) if (base/rel).is_file()),None)
            return route.fulfill(path=f,content_type=mimetypes.guess_type(f)[0] or 'application/octet-stream') if f else route.fulfill(status=404)
        ctx.route('**/*',serve)
        page=ctx.new_page()
        page.goto(ORIGIN+'/episodios.html?episode='+ARCHIVE)
        expect(page.locator('#reader')).to_be_visible()
        edit=page.locator('.reader-workshop')
        if not owner:
            expect(edit).to_have_count(0)
            expect(page.locator('.reader-share')).to_be_visible()
            ctx.close(); continue
        expect(edit).to_have_attribute('href','/editor?edit-episode='+ARCHIVE)
        page.locator('.reader-next').evaluate('b=>b.click()')
        expect(edit).to_have_attribute('href','/editor?edit-episode='+ARCHIVE)
        # Navigate using the control's exact target, allowing popup-independent test.
        page.goto(ORIGIN+edit.get_attribute('href'))
        expect(page.locator('#project-title')).to_contain_text('La mosca')
        expect(page.locator('#stage .placed img[src$="01.1.png"]').first).to_be_visible()
        page.reload()
        expect(page.locator('#project-title')).to_contain_text('La mosca')
        page.goto(ORIGIN+'/episodios.html?episode='+MODERN)
        expect(edit).to_have_attribute('href','/editor?edit-episode='+MODERN)
        page.goto(ORIGIN+edit.get_attribute('href'))
        expect(page.locator('#project-title')).to_have_text('Proyecto editable')
        ctx.close()
    assert writes==[DRAFT],writes
    print('PASS: public sharing with no pencil; owner-only editor and one reused legacy draft at 390, 820, 1440px.')
