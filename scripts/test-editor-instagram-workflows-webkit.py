"""Same-origin browser fixtures. No requests are sent to production or Meta."""
import mimetypes, os
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect

root = Path(__file__).resolve().parent.parent
SITE = 'https://mandarinita.art'
PHOTO = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAOb+D/UAAAAASUVORK5CYII='
POST={'id':'12345','type':'IMAGE','caption':'La viñeta recuperada','permalink':'https://www.instagram.com/p/fixture123/','publishedAt':'2026-07-03T12:00:00.000Z','ticket':'fixture'}

with sync_playwright() as pw:
    b = pw.webkit.launch(executable_path=os.environ.get('WEBKIT_EXECUTABLE'))
    for width,height in [(390,844),(820,1180),(1440,900)]:
        c=b.new_context(viewport={'width':width,'height':height},service_workers='block',has_touch=width<1000)
        requests=[]; errors=[]; queue=[]; archived=[False]
        episode={'id':'ep-test','episodeNumber':104,'status':'unpublished','sourceType':'editor','title':{'es':'Episodio de prueba'},'panelCount':3,'canArchive':True}
        valid_when={'utc':None}
        def route(r):
            u=urlparse(r.request.url); method=r.request.method
            if u.scheme in ('blob','data'): return r.continue_()
            if u.hostname!='mandarinita.art': return r.abort()
            if method!='GET': requests.append((method,u.path))
            if u.path=='/api/auth/session':return r.fulfill(json={'configured':False,'user':None})
            if u.path=='/api/editor/episodes':
                if method=='PATCH': archived[0]=r.request.post_data_json['archiveListHidden']; return r.fulfill(json={'ok':True})
                return r.fulfill(json={'episodes':[{**episode,'archiveListHidden':archived[0]}] if archived[0]==('archived=1' in u.query) else []})
            if u.path=='/api/published-episodes': return r.fulfill(json={'episodes':[]})
            if u.path=='/api/editor/instagram-links' and method=='GET': return r.fulfill(json={'links':[]})
            if u.path=='/api/editor/instagram-links-sync' and method=='POST': return r.fulfill(json={'ok':True})
            if u.path=='/api/editor/instagram-import':
                if method=='POST':
                    assert r.request.post_data_json['id']==POST['id']
                    return r.fulfill(json={'post':POST,'images':[{'mime':'image/png','body':PHOTO}]})
                return r.fulfill(json={'posts':[POST],'nextCursor':None})
            if u.path=='/api/editor/instagram-schedule':
                if method=='POST':
                    assert b'schedule-to-mandarinita-art' in r.request.post_data_buffer
                    assert valid_when['utc'].encode() in r.request.post_data_buffer
                    job={'id':'fixture','scheduledAt':valid_when['utc'],'status':'scheduled','title':'Prueba de programación'}
                    queue.append(job)
                    return r.fulfill(status=201,json={'ok':True,'job':job})
                if method=='DELETE':
                    queue[0]['status']='cancelled'
                    return r.fulfill(json={'ok':True,'job':queue[0]})
                return r.fulfill(json={'enabled':True,'jobs':queue})
            if u.path=='/instagram-qa' and method=='GET':return r.fulfill(json={'publishEnabled':True})
            if method!='GET' or u.path.startswith('/api/'):return r.fulfill(status=503,json={'error':'Only test fixtures'})
            p=root/('editor.html' if u.path=='/editor' else u.path.strip('/'))
            if p.is_file():return r.fulfill(path=str(p),content_type=mimetypes.guess_type(p)[0] or 'application/octet-stream')
            return r.fulfill(status=404,body='Missing fixture')
        c.route('**/*',route)
        page=c.new_page();page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:d.accept())
        page.goto(SITE+'/editor')
        page.locator('#show-published-episodes').click()
        page.get_by_role('button',name='Archivar episodio 104').click()
        expect(page.get_by_text('No hay episodios en el catálogo.',exact=False)).to_be_visible()
        page.locator('#show-archived-publications').click()
        expect(page.get_by_role('button',name='Volver a mostrar episodio 104')).to_be_visible()
        page.locator('#show-drafts').click()
        page.locator('#open-ig-import-home').click()
        page.get_by_role('button',name='Traer como borrador').click()
        expect(page.locator('#editor-view')).to_be_visible()
        expect(page.locator('#project-title')).to_have_text(POST['caption'])
        page.locator('#back-home').evaluate('(b)=>b.click()')
        page.locator('#new-project').click()
        page.locator('[data-content-type="episode"]').click()
        page.locator('[data-template="carousel"]').click()
        page.locator('#episode-template-form button[type="submit"]').click()
        page.locator('#preview-export').evaluate('(b)=>b.click()')
        page.locator('#export-preview-meta').click()
        page.locator('[data-publish-channel="instagram"]').click()
        page.locator('#ig-open-schedule').click()
        stamp=page.evaluate("() => new Date(Math.ceil((Date.now()+3600000)/60000)*60000).toISOString()")
        valid_when['utc']=stamp
        local=page.evaluate("(s) => new Date(Date.parse(s)-4*3600000).toISOString().slice(0,16)",stamp)
        page.locator('#ig-scheduled-at').fill(local)
        page.locator('#ig-schedule-submit').click()
        expect(page.get_by_text('Prueba de programación',exact=True)).to_be_visible()
        page.get_by_role('button',name='Cancelar envío').click()
        expect(page.locator('#ig-schedule-status')).to_have_text('Envío cancelado.')
        editorial = [entry for entry in requests if entry != ('POST','/api/editor/instagram-links-sync')]
        assert editorial==[('PATCH','/api/editor/episodes'),('POST','/api/editor/instagram-import'),('POST','/api/editor/instagram-schedule'),('DELETE','/api/editor/instagram-schedule')],requests
        assert not errors,errors
        c.close();print(width,'Archive, import/private draft, time-zone scheduling, and cancellation passed. All requests stubbed.',flush=True)
