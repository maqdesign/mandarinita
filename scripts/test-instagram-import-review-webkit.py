"""Instagram review UI smoke test with local fixtures. No request reaches Meta or production."""
import base64
import mimetypes
import os
from pathlib import Path
from urllib.parse import parse_qs, urlparse

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
SITE = 'https://mandarinita.art'
THUMB = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAOb+D/UAAAAASUVORK5CYII='
PHOTO = 'data:image/png;base64,' + THUMB
STAMP = '2026-07-03T12:00:00.000Z'
TICKET = '1783080000000.' + 'a'*64
POSTS = [
    {'id':'12345', 'type':'IMAGE', 'caption':'La pieza editable\nUn titular y trazos', 'permalink':'https://www.instagram.com/p/fixture123/', 'publishedAt':STAMP, 'ticket':TICKET},
    {'id':'54321', 'type':'CAROUSEL_ALBUM', 'caption':'La copia de fotos', 'permalink':'https://www.instagram.com/p/fixture543/', 'publishedAt':STAMP, 'ticket':TICKET},
    {'id':'87543', 'type':'IMAGE', 'caption':'No está en el catálogo', 'permalink':'https://www.instagram.com/p/fixture875/', 'publishedAt':STAMP, 'ticket':TICKET},
]
EPISODES = [
    {'id':'ep-original', 'episodeNumber':104, 'status':'published', 'title':{'es':'La pieza editable'}, 'projectId':'already-published', 'instagramMediaId':'12345'},
    {'id':'ep-fotos', 'episodeNumber':105, 'status':'published', 'title':{'es':'Época de la canción secreta · ' + 'Extraordinariamente' * 16}, 'instagramPermalink':POSTS[1]['permalink']},
] + [
    {'id':f'ep-picker-{n}', 'episodeNumber':n, 'status':'published', 'title':{'es':f'Entrada del catálogo {n}'}}
    for n in range(200,218)
]
ORIGINAL = {
    'projectId':'already-published', 'title':'La pieza editable', 'contentType':'episode','status':'published',
    'schemaVersion':1, 'format':'portrait', 'pageHeight':750, 'episodeNumber':104,
    'publishedEpisodeId':'ep-original','publishedAt':'2026-07-03','unpublishAt':'2026-08-04','episodeTitleEn':'Prior text',
    'instagramMediaId':'12345','instagramPermalink':POSTS[0]['permalink'],
    'instagramSource':{'mediaId':'12345','permalink':POSTS[0]['permalink']},
    'editorialMetadata':{'characters':['Mandy'], 'externalLinks':[{'label':'Instagram','url':POSTS[0]['permalink']}]},
    'panels':[{'id':'panel-1','backgroundColor':'#ffffff','items':[
        {'id':'ink-1','type':'drawing','name':'Tinta original','x':10,'y':10,'w':50,'h':30,'path':'M 0 0 L 45 25','strokeWidth':3,'color':'#302d2a'},
        {'id':'text-1','type':'text','name':'Titular','x':65,'y':20,'w':100,'h':50,'text':'Texto editable'},
    ]}],
}

def check_copy(project, source_project_id):
    assert project['projectId'] != source_project_id and not project['projectId'].startswith('ig-')
    assert project['status'] == 'review'
    assert not {'publishedEpisodeId','episodeNumber','publishedAt','unpublishAt','episodeTitleEn',
                'instagramSource','instagramMediaId','instagramPermalink','externalLinks','source'} & project.keys()
    assert project['editorialMetadata']['externalLinks'] == []

def run(browser, width, height):
    context = browser.new_context(viewport={'width':width,'height':height}, has_touch=width<1000, service_workers='block')
    writes, saves, decisions, errors = [], [], [], []
    records = {}
    refuse_links_once = True

    def route(r):
        nonlocal refuse_links_once
        request = r.request
        url = urlparse(request.url)
        if url.scheme in ('blob','data'):
            return r.continue_()
        if url.hostname != 'mandarinita.art':
            return r.abort()
        method = request.method
        if method != 'GET':
            writes.append((method,url.path))
        if url.path == '/api/auth/session':
            return r.fulfill(json={'configured':True,'user':{'login':'fixture'}})
        if url.path == '/api/projects':
            return r.fulfill(json={'projects':[]})
        if url.path == '/api/projects/already-published' and method == 'GET':
            return r.fulfill(json=ORIGINAL, headers={'ETag':'"original"'})
        if url.path.startswith('/api/projects/'):
            if method == 'PUT':
                assert request.headers.get('if-none-match') == '*', request.headers
                candidate = request.post_data_json
                assert url.path.rsplit('/',1)[-1] == candidate['projectId'] != ORIGINAL['projectId']
                saves.append(candidate)
                return r.fulfill(json={'ok':True,'etag':'"new"'})
            return r.fulfill(status=404,json={'error':'No hay un borrador previo'})
        if url.path == '/api/editor/episodes':
            return r.fulfill(json={'episodes':EPISODES})
        if url.path == '/api/editor/instagram-links':
            if method == 'POST':
                request_data = request.post_data_json
                decisions.append(request_data)
                records[(request_data['postId'],request_data['episodeId'])] = request_data
                return r.fulfill(json={'ok':True,'links':list(records.values())})
            if refuse_links_once:
                refuse_links_once = False
                return r.fulfill(status=503,json={'error':'Comparison unavailable'})
            return r.fulfill(json={'links':list(records.values())})
        if url.path == '/api/editor/instagram-import':
            if method == 'POST':
                post = next(post for post in POSTS if post['id'] == request.post_data_json['id'])
                return r.fulfill(json={'post':post,'images':[{'mime':'image/png','body':THUMB}]})
            if url.query:
                query = parse_qs(url.query)
                assert query['ticket'] == [TICKET] and query['thumbnail'][0] in {post['id'] for post in POSTS}
                return r.fulfill(status=200,content_type='image/png',body=base64.b64decode(THUMB))
            return r.fulfill(json={'posts':POSTS,'nextCursor':None})
        if method != 'GET' or url.path.startswith('/api/'):
            return r.fulfill(status=503,json={'error':'Fixture only'})
        path = ROOT/('editor.html' if url.path == '/editor' else url.path.strip('/'))
        if path.is_file():
            return r.fulfill(path=str(path),content_type=mimetypes.guess_type(path)[0] or 'application/octet-stream')
        return r.fulfill(status=404,body='Missing fixture')

    context.route('**/*',route)
    page=context.new_page()
    page.on('pageerror',lambda error: errors.append(str(error)))
    page.goto(SITE+'/editor')
    expect(page.locator('#cloud-status')).to_have_text('Sincronización al día')
    page.locator('#open-ig-import-home').click()
    dialog = page.locator('#ig-import-dialog')
    rows = dialog.locator('.ig-import-entry')
    expect(rows).to_have_count(3)
    expect(dialog.get_by_text('Comparación no disponible')).to_have_count(3)
    expect(dialog.get_by_role('link',name='Ver original')).to_have_count(3)
    expect(dialog.get_by_role('button',name='Traer como borrador')).to_have_count(0)
    expect(dialog.get_by_role('button',name='Crear copia editable')).to_have_count(0)
    dialog.get_by_role('button',name='Reintentar').click()
    first = rows.filter(has_text='La pieza editable')
    flat = rows.filter(has_text='La copia de fotos')
    expect(dialog.get_by_text('Coincidencia automática')).to_have_count(2)
    expect(first.get_by_role('link',name='Ver original')).to_have_attribute('href',POSTS[0]['permalink'])
    expect(first.get_by_role('link',name='Ver original')).to_have_attribute('rel','noopener noreferrer')
    expect(first.locator('img')).to_have_attribute('loading','lazy')
    expect(first.locator('img')).to_have_js_property('naturalWidth',1)
    expect(first.get_by_role('button',name='Traer como borrador')).to_have_count(0)
    assert dialog.evaluate('(el) => el.scrollWidth <= el.clientWidth + 1')
    assert first.get_by_role('button',name='Crear copia editable').bounding_box()['height'] >= 44
    first.get_by_role('button',name='Crear copia editable').click()
    expect(page.locator('#project-title')).to_have_text('Copia · La pieza editable')
    check_copy(saves[-1],'already-published')
    assert saves[-1]['panels'] == ORIGINAL['panels']
    assert ('POST','/api/editor/instagram-import') not in writes
    page.locator('#back-home').evaluate('(b)=>b.click()')
    page.locator('#open-ig-import-home').click()
    flat.get_by_role('button',name='Crear copia editable').click()
    expect(page.locator('#project-title')).to_have_text('Copia · La copia de fotos')
    check_copy(saves[-1],'ig-54321')
    assert saves[-1]['projectId'] != saves[-2]['projectId']
    assert saves[-1]['panels'][0]['items'][0]['type'] == 'image'
    page.locator('#back-home').evaluate('(b)=>b.click()')
    page.locator('#open-ig-import-home').click()
    flat.get_by_text('Revisar vínculo',exact=True).click()
    flat.get_by_role('button',name='Rechazar coincidencia').click()
    expect(flat.get_by_text('Vínculo retirado')).to_be_visible()
    flat.get_by_text('Vincular a un episodio',exact=True).click()
    picker = flat.locator('.ig-import-episode-picker')
    search = picker.get_by_role('searchbox', name='Buscar episodio')
    results = picker.get_by_role('list', name='Episodios encontrados')
    save = flat.get_by_role('button',name='Guardar vínculo')
    expect(save).to_be_disabled()
    expect(results.get_by_role('button')).to_have_count(12)
    assert results.evaluate('(el) => el.scrollHeight > el.clientHeight && el.scrollWidth <= el.clientWidth + 1')
    search.fill('xyz-inexistente')
    expect(picker.get_by_text('No hay episodios para esa búsqueda.')).to_be_visible()
    expect(results).to_be_hidden()
    picker.get_by_role('button',name='Limpiar búsqueda').click()
    expect(search).to_have_value('')
    expect(search).to_be_focused()
    search.fill('105')
    expect(results.get_by_role('button')).to_have_count(1)
    expect(results.get_by_role('button')).to_contain_text('Episodio 105')
    search.fill('epoca 105 cancion')
    result = results.get_by_role('button')
    expect(result).to_contain_text('Época de la canción')
    assert result.evaluate('(el) => el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight > 44')
    assert dialog.evaluate('(el) => el.scrollWidth <= el.clientWidth + 1')
    search.press('ArrowDown')
    expect(result).to_be_focused()
    result.press('ArrowUp')
    expect(search).to_be_focused()
    search.press('Enter')
    expect(result).to_have_attribute('aria-pressed','true')
    expect(save).to_be_focused()
    assert [entry['decision'] for entry in decisions] == ['rejected']
    save.press('Enter')
    expect(flat.get_by_text('Vínculo confirmado')).to_be_visible()
    expect(flat.get_by_role('button',name='Traer como borrador')).to_have_count(0)
    flat.get_by_text('Revisar vínculo',exact=True).click()
    flat.get_by_role('button',name='Desvincular').click()
    expect(flat.get_by_text('Vínculo retirado')).to_be_visible()
    assert [entry['decision'] for entry in decisions] == ['rejected','linked','rejected']
    ordinary=rows.filter(has_text='No está en el catálogo')
    ordinary.get_by_role('button',name='Traer como borrador').click()
    expect(page.locator('#project-title')).to_have_text(POSTS[2]['caption'])
    assert saves[-1]['projectId']=='ig-87543' and saves[-1]['instagramSource']['mediaId']=='87543'
    assert all(path.startswith('/api/projects/') or path in ('/api/editor/instagram-links','/api/editor/instagram-import') for method,path in writes), writes
    assert not errors,errors
    print(width,'Instagram review, thumbnails, retry, isolated layered/photo copies, and keyboard episode search, and link/reject/unlink passed.',flush=True)
    context.close()

with sync_playwright() as playwright:
    browser=playwright.webkit.launch(executable_path=os.environ.get('WEBKIT_EXECUTABLE'))
    for width,height in [(390,844),(820,1100),(1440,900)]:
        run(browser,width,height)
    browser.close()
