"""Reader-to-Workshop flows; fake account, storage and releases. No live writes."""
import json
import mimetypes
import os
import struct
from PIL import Image
from pathlib import Path
from urllib.parse import urlparse, parse_qs
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
ASSETS = Path(os.environ.get('MAND_ASSET_ROOT', ROOT))
ORIGIN = 'https://mandarinita.art'
ARCHIVE = os.environ.get('ARCHIVE_EPISODE','ep-001-la-mosca')
MODERN = 'ep-reader-test'
DRAFT = 'archive-' + ARCHIVE[3:]
catalog = json.loads((ROOT / 'episodes.json').read_text())
modern = dict(id=MODERN, projectId='reader-test', episodeNumber=500, status='published', type='comic',
    complete=True, sourceType='editor', title={'es':'Prueba del lector','en':'Reader test'}, publishedAt='2026-12-01',
    panels=[dict(order=1,src='/api/published-episodes/ep-reader-test/1.png?v=11111111-1111-1111-1111-111111111111',
        alt={'es':'Historieta de prueba','en':'Test comic'})])
original = next(item for item in catalog['episodes'] if item['id']==ARCHIVE)
projects = {'reader-test': dict(projectId='reader-test', title='Proyecto editable', schemaVersion=1, status='draft',
    contentType='episode', panels=[{'id':'p1','items':[]}], updatedAt=100)}
writes = []
art_updates = []
rendered_art = {}
revision_id = '55555555-5555-4555-8555-555555555555'

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_EXECUTABLE','/usr/bin/chromium'),args=['--no-sandbox'])
    for width, owner in ([(390,True)] if os.environ.get('ARCHIVE_EPISODE') else [(390,False),(390,True),(820,True),(1440,True)]):
        ctx = browser.new_context(viewport={'width':width,'height':900}, reduced_motion='reduce', service_workers='block')
        def serve(route):
            req=route.request; u=urlparse(req.url)
            if u.hostname != 'mandarinita.art': return route.abort()
            path=u.path
            if path=='/api/auth/session':
                return route.fulfill(json={'configured':True, 'user':{'login':'test'} if owner else None,'canEditEpisodes':owner})
            if path.startswith('/api/published-episodes/') and path.endswith('.png'):
                if path.startswith('/api/published-episodes/'+ARCHIVE+'/') and art_updates and art_updates[-1]=='replace':
                    assert parse_qs(u.query).get('v') == [revision_id]
                    return route.fulfill(body=rendered_art['bytes'],content_type='image/png')
                return route.fulfill(path=ROOT/original['panels'][0]['src'],content_type='image/png')
            if path=='/api/published-episodes':
                assert req.method=='GET', 'No publication may happen'
                artwork = [{'id':ARCHIVE,'revision':revision_id,'count':len(original['panels']),'orders':[1]}] if art_updates and art_updates[-1]=='replace' else []
                return route.fulfill(json={'episodes':[modern],'overrides':[],'artwork':artwork})
            if path=='/api/editor/archive-art':
                assert owner
                assert parse_qs(u.query).get('id') == [ARCHIVE]
                revision = revision_id if art_updates and art_updates[-1] == 'replace' else None
                if req.method == 'POST':
                    contents = req.post_data_buffer
                    assert b'confirmedId' in contents and ARCHIVE.encode() in contents
                    action = 'restore' if b'\r\nrestore\r\n' in contents else 'replace'
                    if action == 'restore': assert contents.count(b'image/png') == 0
                    else:
                        assert contents.count(b'image/png') == 1
                        assert b'name="panel-1"' in contents
                        header = contents.index(bytes([137,80,78,71,13,10,26,10]))
                        dimensions = struct.unpack('>II',contents[header+16:header+24])
                        boundary_prefix = req.headers['content-type'].partition('boundary=')[2].encode()
                        rendered_art['bytes'] = contents[header:].split(b'\r\n--' + boundary_prefix, 1)[0]
                        with Image.open(ROOT/(original['panels'][0].get('sourceSrc') or original['panels'][0]['src'])) as existing:
                            assert dimensions == existing.size
                    art_updates.append(action)
                    revision='fictional' if action == 'replace' else None
                return route.fulfill(json=dict(id=ARCHIVE,number=1,title=original['title'],count=len(original['panels']),revision=revision,assets={'1': revision_id} if revision else {},etag='fixture' if revision else None))
            if path=='/api/editor/episodes':
                item=parse_qs(u.query).get('id',[None])[0]
                options=[modern,dict(original,sourceType='catalog')]
                return route.fulfill(status=200 if owner else 401,json={'episodes':[x for x in options if not item or x['id']==item]})
            if path=='/api/projects':
                return route.fulfill(json={'projects':[dict(id=key,title=value['title'],etag='"test-draft"',updatedAt=value['updatedAt'],
                    contentType='episode',panels=len(value['panels']),archiveWorkspace=value.get('archiveWorkspace')) for key,value in projects.items()]})
            if path.startswith('/api/projects/'):
                key=path.rsplit('/',1)[-1]
                if req.method=='PUT':
                    assert owner and key==DRAFT
                    if key in projects: assert req.headers.get('if-match')=='"test-draft"'
                    else: assert req.headers.get('if-none-match')=='*'
                    data=req.post_data_json
                    assert 'publishedEpisodeId' not in data and len(data['panels'])==len(original['panels'])
                    assert all(panel['items'][0]['locked'] is True for panel in data['panels'])
                    if key not in projects:
                        # Simulate an existing imported draft from before ordinal annotations.
                        for panel in data['panels']:
                            panel.pop('archiveOrder',None)
                            panel.pop('archiveSource',None)
                    if key not in projects: writes.append(key)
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
        expect(page.locator('#project-title')).to_contain_text(original['title']['es'])
        expect(page.locator('#stage .placed img').first).to_be_visible()
        if width == 390:
            assert 'archiveArtBase' not in projects[DRAFT]
            assert projects[DRAFT]['archiveWorkspace']=='baseline'
            page.locator('#back-home').evaluate('button=>button.click()')
            expect(page.locator('#project-list')).not_to_contain_text(original['title']['es'])
            page.locator('#show-published-episodes').click()
            page.get_by_role('button',name='Abrir para retocar el episodio '+str(original['episodeNumber']),exact=True).click()
            expect(page.locator('#project-title')).to_contain_text(original['title']['es'])
            page.reload()
            expect(page.locator('#project-title')).to_contain_text(original['title']['es'])
            page.locator('#preview-export').evaluate('button=>button.click()')
            expect(page.locator('#archive-art-status')).to_contain_text('Sin retoques',timeout=15000)
            expect(page.locator('#publish-episode')).to_be_disabled()
            page.locator('#export-preview-close').click()
            page.locator('#add-text').evaluate('button=>button.click()')
            page.locator('#back-home').evaluate('button=>button.click()')
            page.locator('#show-drafts').click()
            expect(page.locator('#project-list')).to_contain_text(original['title']['es'])
            page.get_by_role('button',name='Abrir Borrador · '+original['title']['es'],exact=True).click()
            expect(page.locator('#editor-view')).to_be_visible()
            page.locator('#preview-export').evaluate('button=>button.click()')
            expect(page.locator('#archive-art-status')).to_contain_text('conserva su enlace',timeout=15000)
            expect(page.locator('#publish-episode')).to_be_enabled()
            expect(page.locator('#publish-episode')).to_have_text('Actualizar publicación')
            expect(page.locator('#export-preview-meta')).to_be_hidden()
            assert not art_updates
            page.once('dialog',lambda dialog: dialog.dismiss())
            page.locator('#publish-episode').click()
            assert not art_updates
            page.once('dialog',lambda dialog: dialog.accept())
            page.locator('#publish-episode').click()
            expect(page.locator('#archive-art-status')).to_contain_text('Arte actualizado en el mismo episodio')
            assert art_updates == ['replace']
            page.wait_for_function("(id)=>JSON.parse(localStorage.getItem('mandarinita-editor-project-v1:'+id)).archiveWorkspace==='published'",arg=DRAFT)
            page.wait_for_timeout(1200)
            assert projects[DRAFT]['archiveWorkspace']=='published'
            mirror=browser.new_context(viewport={'width':390,'height':900},service_workers='block')
            mirror.route('**/*',serve)
            mirror_page=mirror.new_page()
            mirror_page.goto(ORIGIN+'/editor')
            expect(mirror_page.locator('#project-storage-label')).to_contain_text('NUBE SINCRONIZADA')
            expect(mirror_page.locator('#project-list')).not_to_contain_text(original['title']['es'])
            mirror.close()
            # Simulate an archive copy published by the older editor. It stays pending
            # until its art is checked and the owner confirms, without changing layers.
            projects[DRAFT].pop('archiveWorkspace')
            legacy=browser.new_context(viewport={'width':390,'height':900},service_workers='block')
            legacy.route('**/*',serve)
            legacy_page=legacy.new_page()
            legacy_page.goto(ORIGIN+'/editor')
            expect(legacy_page.locator('#project-list')).to_contain_text(original['title']['es'])
            legacy_page.get_by_role('button',name='Abrir Borrador · '+original['title']['es'],exact=True).click()
            reviewed=legacy_page.locator('#archive-mark-reviewed')
            legacy_page.locator('#add-text').evaluate('button=>button.click()')
            legacy_page.locator('#preview-export').evaluate('button=>button.click()')
            expect(legacy_page.locator('#archive-art-status')).to_contain_text('conserva su enlace')
            legacy_page.wait_for_timeout(350)
            expect(reviewed).to_be_hidden()
            legacy_page.locator('#export-preview-close').click()
            legacy_page.locator('#undo').evaluate('button=>button.click()')
            legacy_page.locator('#preview-export').evaluate('button=>button.click()')
            expect(reviewed).to_be_visible(timeout=15000)
            legacy_page.once('dialog',lambda dialog:dialog.accept())
            reviewed.click()
            expect(legacy_page.locator('#archive-art-status')).to_contain_text('Copia editable conservada')
            legacy_page.wait_for_timeout(1200)
            assert projects[DRAFT]['archiveWorkspace']=='published'
            assert art_updates==['replace']
            legacy.close()
            public_page=ctx.new_page()
            public_page.goto(ORIGIN+'/episodios.html?episode='+ARCHIVE)
            panel_image=public_page.locator('#reader img[src*="' + revision_id + '"]')
            expect(panel_image).to_be_visible()
            assert panel_image.evaluate('im=>im.complete&&im.naturalWidth>0')
            before_restore_content = json.loads(json.dumps(projects[DRAFT]['panels']))
            expect(page.locator('#restore-archive-art')).to_be_visible()
            page.once('dialog',lambda dialog: dialog.accept())
            page.locator('#restore-archive-art').click()
            expect(page.locator('#archive-art-status')).to_contain_text('Arte anterior restaurado')
            assert page.evaluate('(id)=>JSON.parse(localStorage.getItem("mandarinita-editor-project-v1:"+id)).archiveArtBase',DRAFT)=={}
            assert art_updates == ['replace','restore']
            page.wait_for_function("(id)=>JSON.parse(localStorage.getItem('mandarinita-editor-project-v1:'+id)).archiveWorkspace==='pending'",arg=DRAFT)
            assert projects[DRAFT]['panels'] == before_restore_content
            public_page.reload()
            expect(public_page.locator('#reader')).to_be_visible()
            expect(panel_image).to_have_count(0)
            public_page.close()
            page.locator('#export-preview-close').click()
            if len(original['panels']) > 1:
                page.locator('button[aria-label="Mover viñeta 1 después"]').evaluate('button=>button.click()',timeout=3000)
                page.locator('#preview-export').evaluate('button=>button.click()')
                expect(page.locator('#toast')).to_contain_text('misma posición')
                expect(page.locator('#export-preview-dialog')).to_be_hidden()
                assert art_updates == ['replace','restore']
                page.locator('#undo').evaluate('button=>button.click()')
        page.reload()
        expect(page.locator('#project-title')).to_contain_text(original['title']['es'])
        page.goto(ORIGIN+'/episodios.html?episode='+MODERN)
        expect(edit).to_have_attribute('href','/editor?edit-episode='+MODERN)
        page.goto(ORIGIN+edit.get_attribute('href'))
        expect(page.locator('#project-title')).to_have_text('Proyecto editable')
        ctx.close()
    assert writes==[DRAFT],writes
    print('PASS: historical import/reuse, archived clean and edited drafts, second-device cloud index, safe legacy review, same-ID sparse native retouch, public reader and non-destructive rollback.')
