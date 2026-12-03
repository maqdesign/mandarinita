"""Private gallery QA with fake project storage and no real requests.

Install Playwright WebKit, or supply WEBKIT_EXECUTABLE when using a local launcher.
"""
import base64
import json
import mimetypes
import os
from pathlib import Path
from urllib.parse import urlparse

from playwright.sync_api import sync_playwright

BASE = Path(__file__).resolve().parents[1]
INDEX = 'mandarinita-editor-projects-v1'
STORE = 'mandarinita-editor-project-v1:'
DATE = 1796303000000


def item(kind, ident, x, y, w, h, **values):
    return {'id': ident, 'type': kind, 'x': x, 'y': y, 'w': w, 'h': h, **values}


def project(ident, title, page_height, panels):
    return {'projectId': ident, 'title': title, 'schemaVersion': 1, 'status': 'draft', 'contentType': 'episode',
            'format': 'web', 'exportStyle': 'classic', 'updatedAt': DATE + ord(ident[0]), 'createdAt': DATE,
            'pageHeight': page_height, 'panels': [{'id': str(i), 'backgroundColor': bg, 'items': layers} for i, (bg, layers) in enumerate(panels)]}


ink = item('drawing', 'ink', 56, 56, 148, 148, color='#271b7a', strokeWidth=18,
           strokes=[{'points': [{'x': 65, 'y': 65}, {'x': 195, 'y': 65}, {'x': 195, 'y': 195}], 'strokeWidth': 18, 'color': '#271b7a'}])
local = project('art', 'La portada que sí dibujé', 400, [('#FFFFFF', []), ('#e3efd9', [
    *[item('text', f'text-{i}', 260, 100 + i * 15, 180, 25, text=f'Línea {i}', color='#1d4638', fontSize=16) for i in range(8)],
    ink,
    item('image', 'outside', 30, 30, 50, 50, src='https://external.test/layer.png'),
    item('drawing', 'hidden', 49, 39, 80, 70, path='M0,0 L60,60', color='#ff0000', strokeWidth=10, hidden=True),
])])
remote = project('cloud', 'Boceto en la nube', 600, [('#f6e2b5', [])])
empty = project('empty', 'Borrador sin arte', 400, [('#FFFFFF', [])])
# An Instagram-style draft contains no drawn layers or catalog assets.
from io import BytesIO
from PIL import Image
buffer = BytesIO()
Image.new('RGB', (24, 30), (18, 115, 72)).save(buffer, format='JPEG', quality=95)
photo = buffer.getvalue()
photo_data = 'data:image/jpeg;base64,' + base64.b64encode(photo).decode()
photos = project('ig-500', 'Un episodio recuperado', 750, [
    ('#FFFFFF', [item('image', 'instagram-photo', 0, 0, 600, 750, src=photo_data, category='instagram')]),
])
version = '12345678-1234-1234-1234-123456789012'
published_cover = '/api/published-episodes/ep-ig-501/1.png?v=' + version
cover_file = BytesIO()
Image.new('RGB', (24, 30), (18, 115, 72)).save(cover_file, format='PNG')
stale = project('ig-501','Versión local de un episodio publicado',750,[('#ffffff',[])])
planned = project('scheduled-fixture','Episodio programado en la nube',750,[('#ffffff',[])])
drafts = [local, remote, empty, photos, stale, planned]


def index(draft):
    return {'id': draft['projectId'], 'title': draft['title'], 'contentType': 'episode', 'status': 'draft',
            'updatedAt': draft['updatedAt'], 'createdAt': DATE, 'etag': '"' + draft['projectId'] + '"'}


with sync_playwright() as playwright:
    browser = playwright.webkit.launch(executable_path=os.environ.get('WEBKIT_EXECUTABLE'))
    for width, height in [(390, 844), (820, 1180), (1440, 900)]:
        context = browser.new_context(viewport={'width': width, 'height': height}, service_workers='block')
        payload = {INDEX: json.dumps([index(local), index(empty), index(photos), index(stale)]),
                   STORE + 'art': json.dumps(local), STORE + 'empty': json.dumps(empty), STORE + 'ig-500': json.dumps(photos), STORE + 'ig-501': json.dumps(stale)}
        context.add_init_script('(() => {if (!sessionStorage.fixture) { for (const [k,v] of Object.entries(' +
                                json.dumps(payload) + ')) localStorage.setItem(k,v); sessionStorage.fixture="1"; }})()')
        writes, external, reads, errors = [], [], [], []

        def serve(route):
            request = route.request
            url = urlparse(request.url)
            if request.method != 'GET':
                writes.append((request.method,url.path))
                if request.method == 'PUT' and url.path == '/api/projects/ig-501':
                    return route.fulfill(json={'ok':True,'etag':'"preview-fixture"'})
                return route.abort()
            if url.scheme in ('blob', 'data'):
                return route.continue_()
            if url.hostname != 'mandarinita.art':
                external.append(url.hostname)
                return route.abort()
            if url.path == '/api/auth/session':
                return route.fulfill(json={'configured': True, 'user': {'login': 'fixture'}})
            if url.path == '/api/projects':
                return route.fulfill(json={'projects': [index(draft) for draft in drafts]})
            if url.path == '/api/projects/cloud':
                reads.append(request.url)
                return route.fulfill(json=remote)
            if url.path == '/api/editor/episodes':
                # The API regression asserts the server generates this revisioned URL from a manifest.
                return route.fulfill(json={'episodes': [
                    {'id':'ep-ig-501', 'projectId':'ig-501', 'episodeNumber':89, 'sourceType':'editor', 'status':'published', 'publishedAt':'2022-08-13', 'title':{'es':'Recuperado y publicado','en':'An existing episode'}, 'panelCount':1, 'thumbnail':published_cover},
                    {'id':'ep-scheduled-fixture', 'projectId':'scheduled-fixture', 'episodeNumber':90, 'sourceType':'editor', 'status':'scheduled', 'publishedAt':'2070-01-01', 'title':{'es':'Programado en la nube'}, 'panelCount':1, 'thumbnail':''},
                    {'id':'ep-missing', 'episodeNumber':93, 'sourceType':'editor', 'status':'unpublished', 'title':{'es':'Sin portada disponible'}, 'panelCount':1, 'thumbnail':''},
                ]})
            if url.path == published_cover.split('?')[0] and url.query == 'v=' + version:
                return route.fulfill(body=cover_file.getvalue(), content_type='image/png')
            if url.path == '/instagram-qa':
                return route.fulfill(json={'publishEnabled': False})
            if url.path.startswith('/api/'):
                return route.fulfill(status=404)
            asset = BASE / ('editor.html' if url.path == '/editor' else url.path.strip('/'))
            if asset.is_file():
                return route.fulfill(path=asset, content_type=mimetypes.guess_type(asset)[0] or 'application/octet-stream')
            return route.fulfill(status=404)

        context.route('**/*', serve)
        page = context.new_page()
        page.set_default_timeout(8500)
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.goto('https://mandarinita.art/editor')
        local_btn = page.get_by_role('button', name='Abrir La portada que sí dibujé')
        page.wait_for_function("document.querySelectorAll('.project-card').length===4")
        local_btn.scroll_into_view_if_needed()
        canvas = local_btn.locator('canvas')
        canvas.wait_for()
        points = canvas.evaluate("""c=>[[5,5],[135,59],[60,135],[145,145]].map(([x,y])=>Array.from(c.getContext('2d').getImageData(x,y,1,1).data))""")
        assert points == [[227,239,217,255],[39,27,122,255],[227,239,217,255],[227,239,217,255]], (width, points)
        assert local_btn.locator('.project-card-main strong').evaluate("el=>parseFloat(getComputedStyle(el).fontSize)") >= 17
        assert page.evaluate("document.documentElement.scrollWidth === innerWidth"), page.evaluate("() => [innerWidth, document.documentElement.scrollWidth, [...document.querySelectorAll('body *')].filter(e=>e.getBoundingClientRect().right > innerWidth+1).slice(0,12).map(e=>[e.tagName,e.id,e.className,e.getBoundingClientRect().right])]")
        if width == 390:
            assert local_btn.bounding_box()['width'] >= 320
        cloud_btn = page.get_by_role('button', name='Abrir Boceto en la nube')
        cloud_btn.scroll_into_view_if_needed()
        cloud = cloud_btn.locator('canvas')
        cloud.wait_for()
        rgb = cloud.evaluate("c=>Array.from(c.getContext('2d').getImageData(10,10,1,1).data)")
        assert rgb == [246,226,181,255]
        assert len(reads) == 1 and page.evaluate("!localStorage.getItem('mandarinita-editor-project-v1:cloud')")
        assert page.get_by_role('button', name='Abrir Borrador sin arte').get_by_text('Sin arte todavía').count() == 1
        photo_btn = page.get_by_role('button', name='Abrir Un episodio recuperado')
        photo_btn.scroll_into_view_if_needed()
        photo_canvas = photo_btn.locator('canvas')
        photo_canvas.wait_for()
        rgb = photo_canvas.evaluate("el=>Array.from(el.getContext('2d').getImageData(el.width/2,el.height/2,1,1).data)")
        assert all(abs(actual - expected) <= 3 for actual,expected in zip(rgb,[18,115,72,255])), (width,rgb)
        page.locator('#show-published-episodes').click()
        published = page.locator('.published-episode-card').filter(has_text='Recuperado y publicado')
        cover = published.locator('img')
        cover.scroll_into_view_if_needed()
        page.wait_for_function("document.querySelector('.published-episode-thumb img')?.naturalWidth === 24")
        assert cover.evaluate("(img) => getComputedStyle(img).objectFit") == 'contain'
        assert page.locator('.published-episode-card').filter(has_text='Sin portada disponible').locator('img').count() == 0
        assert page.locator('.published-episode-card').filter(has_text='Programado en la nube').get_by_text('Programado ·',exact=False).is_visible()
        published.get_by_role('button',name='Abrir en el Taller el episodio 89').click()
        assert page.locator('#project-title').inner_text() == stale['title']
        assert not writes, ('Opening an editable file by itself should not save it',writes)
        assert page.evaluate("document.documentElement.scrollWidth === innerWidth")
        page.locator('#preview-export').evaluate('(button)=>button.click()')
        page.locator('#publish-episode').click()
        page.locator('#publish-episode-dialog').wait_for()
        assert page.locator('#publish-episode-number').input_value() == '89'
        assert page.locator('#publish-episode-date').input_value() == '2022-08-13'
        assert page.locator('#publish-episode-submit').inner_text() == 'Actualizar publicación'
        page.locator('#publish-episode-cancel').click()
        page.locator('#back-home').evaluate('(button)=>button.click()')
        assert page.locator('#show-published-episodes').get_attribute('aria-current') == 'page'
        page.locator('#show-drafts').click()
        assert page.get_by_role('button',name='Abrir Versión local de un episodio publicado').count() == 0
        assert page.get_by_role('button',name='Abrir Episodio programado en la nube').count() == 0
        assert page.evaluate("!!localStorage.getItem('mandarinita-editor-project-v1:ig-501')")
        assert set(writes) <= {('PUT','/api/projects/ig-501')} and not external and not errors, (writes, external, errors)
        if os.environ.get('REPORT_DIR'):
            target = Path(os.environ['REPORT_DIR']); target.mkdir(parents=True, exist_ok=True)
            page.evaluate('scrollTo(0,0)')
            page.screenshot(path=target / f'borradores-{width}.png', full_page=True)
        print(f'{width}px: art and photo-only drafts; published and scheduled removed from drafts; original stays editable; no writes.', flush=True)
        context.close()
    browser.close()
