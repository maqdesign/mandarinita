"""Exercise the import and publication review with isolated WebKit routes."""
import mimetypes
import os
from pathlib import Path
from urllib.parse import parse_qs, urlparse
from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
ORIGIN = 'https://mandarinita.art'
PHOTO = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAOb+D/UAAAAASUVORK5CYII='
TICKET = '1783080000000.' + 'a'*64
STAMP = '2022-08-14T03:20:00+0000'
HISTORICAL = {'id':'8900','caption':'🍊 Ep. 89 - ¿Persiguiendo tus sueños o ellos a ti?', 'permalink':'https://www.instagram.com/p/fixture89/','ticket':TICKET,'type':'IMAGE','publishedAt':STAMP}
UNKNOWN = {**HISTORICAL,'id':'9900','caption':'Una publicación sin número','permalink':'https://www.instagram.com/p/fixture99/','publishedAt':None}
ARCHIVE = [{'id':f'ep-{n}', 'episodeNumber':n, 'status':'published', 'type':'comic', 'complete':True,'title':{'es':f'Episodio {n}'}} for n in range(1,106) if n != 89]
CATALOG = {'episodes':ARCHIVE,'recoveryPlaceholders':[{'episodeNumber':89,'title':{'es':'¿Persiguiendo tus sueños o ellos a ti?'}}]}
LEGACY_POST = {**HISTORICAL,'id':'7600','caption':'STOP!', 'permalink':'https://www.instagram.com/p/fixture76/', 'publishedAt':'2021-11-15T03:20:00Z'}
LEGACY_PROJECT = {'projectId':'ig-7600','title':'STOP!','schemaVersion':1,'status':'review','contentType':'episode',
                  'format':'portrait','exportStyle':'bleed','pageHeight':750,'createdAt':1796303000000,'updatedAt':1796303000000,
                  'panels':[{'id':'legacy-panel','items':[{'id':'legacy-photo','type':'image','category':'instagram',
                    'src':'data:image/png;base64,'+PHOTO,'x':0,'y':0,'w':600,'h':750}]}]}

def run(browser, width):
    context = browser.new_context(viewport={'width':width,'height':860},has_touch=width<1000,service_workers='block')
    pages, writes, errors = [], [], []
    legacy_ready = False
    def route(r):
        u, method = urlparse(r.request.url), r.request.method
        if u.scheme in ('blob','data'): return r.continue_()
        if u.hostname != 'mandarinita.art': return r.abort()
        if method != 'GET': writes.append((method,u.path))
        if u.path == '/api/auth/session': return r.fulfill(json={'configured':False,'user':None})
        if u.path == '/api/editor/episodes':
            older = {'episodes':[e for e in ARCHIVE if e['episodeNumber']!=76],
                     'recoveryPlaceholders':CATALOG['recoveryPlaceholders']+[{'episodeNumber':76,'title':{'es':'STOP!'}}]}
            return r.fulfill(json=older if legacy_ready else CATALOG)
        if u.path == '/api/editor/instagram-links': return r.fulfill(json={'links':[]})
        if u.path == '/api/editor/instagram-links-sync': return r.fulfill(json={'ok':True})
        if u.path == '/api/editor/instagram-import':
            q = parse_qs(u.query)
            if 'thumbnail' in q: return r.fulfill(status=404,body='No thumbnail')
            if method=='POST':
                post = next(post for post in (HISTORICAL,UNKNOWN) if post['id']==r.request.post_data_json['id'])
                return r.fulfill(json={'post':post,'images':[{'mime':'image/png','body':PHOTO}]})
            cursor = q.get('cursor',[''])[0]
            pages.append(cursor)
            if legacy_ready:
                return r.fulfill(json={'posts':[LEGACY_POST] if cursor=='older' else [UNKNOWN],'nextCursor':None if cursor=='older' else 'older'})
            return r.fulfill(json={'posts':[HISTORICAL] if cursor=='older' else [UNKNOWN],'nextCursor':None if cursor=='older' else 'older'})
        if u.path.startswith('/api/') or method != 'GET': return r.fulfill(status=503,json={'error':'Synthetic fixture'})
        p = ROOT/('editor.html' if u.path=='/editor' else u.path.strip('/'))
        if p.is_file(): return r.fulfill(path=str(p),content_type=mimetypes.guess_type(p)[0] or 'application/octet-stream')
        return r.fulfill(status=404,body='Missing fixture')
    context.route('**/*',route)
    page = context.new_page()
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto(ORIGIN+'/editor')
    page.locator('#open-ig-import-home').click()
    importer = page.locator('#ig-import-dialog')
    expect(importer.locator('summary').first).to_have_text('Falta el episodio 89 en la web')
    importer.locator('#ig-recovery-summary').click()
    importer.get_by_role('button',name='Buscar el episodio 89 en Instagram').click()
    suggestion = importer.get_by_role('button',name='Ver sugerencia para el episodio 89')
    expect(suggestion).to_be_visible()
    assert pages == ['', 'older'], pages
    assert importer.evaluate('(el) => el.scrollWidth <= el.clientWidth + 1')
    suggestion.click()
    historical = importer.locator('[data-post-id="8900"]')
    expect(historical.get_by_role('heading')).to_be_focused()
    expect(historical.get_by_text('Posible episodio 89 · Falta en la web')).to_be_visible()
    historical.get_by_role('button',name='Traer como borrador').click()
    expect(page.locator('#project-title')).to_contain_text('Ep. 89')
    def web_review():
        page.locator('#preview-export').evaluate('(button)=>button.click()')
        page.locator('#publish-episode').click()
        expect(page.locator('#publish-episode-dialog')).to_be_visible()
    web_review()
    expect(page.locator('#publish-episode-number')).to_have_value('89')
    expect(page.locator('#publish-episode-date')).to_have_value('2022-08-13')
    expect(page.locator('#publish-episode-create-banner')).not_to_be_checked()
    expect(page.locator('#publish-episode-date-note')).to_contain_text('Fecha original de Instagram')
    page.locator('#publish-episode-cancel').click()
    page.locator('#back-home').evaluate('(button)=>button.click()')
    page.locator('#open-ig-import-home').click()
    importer.locator('[data-post-id="9900"]').get_by_role('button',name='Traer como borrador').click()
    web_review()
    expect(page.locator('#publish-episode-number')).to_have_value('')
    expect(page.locator('#publish-episode-date')).to_have_value('')
    assert not page.locator('#publish-episode-form').evaluate('(el)=>el.checkValidity()')
    page.locator('#publish-episode-cancel').click()
    page.evaluate('''p => {
      const indexKey = 'mandarinita-editor-projects-v1';
      const old = JSON.parse(localStorage.getItem(indexKey) || '[]');
      localStorage.setItem(indexKey,JSON.stringify([...old,{id:p.projectId,title:p.title,status:p.status,contentType:p.contentType,updatedAt:p.updatedAt,createdAt:p.createdAt}]));
      localStorage.setItem('mandarinita-editor-project-v1:'+p.projectId,JSON.stringify(p));
    }''',LEGACY_PROJECT)
    legacy_ready = True
    page.locator('#back-home').evaluate('(button)=>button.click()')
    page.get_by_role('button',name='Abrir STOP!').click()
    web_review()
    expect(page.locator('#publish-episode-number')).to_have_value('76')
    expect(page.locator('#publish-episode-date')).to_have_value('2021-11-14')
    expect(page.locator('#publish-episode-date-note')).to_contain_text('Fecha verificada en la publicación original')
    expect(page.locator('#publish-home-banner-help')).to_contain_text('Episodio destacado')
    expect(page.locator('#publish-episode-create-banner')).not_to_be_checked()
    page.locator('#publish-episode-title-en').fill('Stop!')
    page.locator('#publish-episode-create-banner').check()
    confirmations = []
    def decline(dialog):
        confirmations.append(dialog.message)
        dialog.dismiss()
    page.on('dialog',decline)
    page.locator('#publish-episode-submit').click()
    assert len(confirmations)==1 and all(value in confirmations[0] for value in ('#76','2021-11-14','Episodio destacado')),confirmations
    assert not [path for _,path in writes if path in ('/api/published-episodes','/api/admin/banners','/instagram-qa')], writes
    assert not errors, errors
    context.close()

with sync_playwright() as pw:
    b = pw.webkit.launch(executable_path=os.environ.get('WEBKIT_EXECUTABLE'))
    for width in (390,820,1440):
        run(b,width)
    print('PASS: mobile/tablet/desktop. Locate #89 in older posts, import & review original date/number, leave ambiguous numbers blank; legacy #76 restores verified date and previews Featured; no publishing.')
    b.close()
