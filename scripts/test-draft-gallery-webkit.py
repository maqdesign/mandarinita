"""Private gallery QA with fake project storage and no real requests.

Install Playwright WebKit, or supply WEBKIT_EXECUTABLE when using a local launcher.
"""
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
drafts = [local, remote, empty]


def index(draft):
    return {'id': draft['projectId'], 'title': draft['title'], 'contentType': 'episode', 'status': 'draft',
            'updatedAt': draft['updatedAt'], 'createdAt': DATE, 'etag': '"' + draft['projectId'] + '"'}


with sync_playwright() as playwright:
    browser = playwright.webkit.launch(executable_path=os.environ.get('WEBKIT_EXECUTABLE'))
    for width, height in [(390, 844), (820, 1180), (1440, 900)]:
        context = browser.new_context(viewport={'width': width, 'height': height}, service_workers='block')
        payload = {INDEX: json.dumps([index(local), index(empty)]),
                   STORE + 'art': json.dumps(local), STORE + 'empty': json.dumps(empty)}
        context.add_init_script('(() => {if (!sessionStorage.fixture) { for (const [k,v] of Object.entries(' +
                                json.dumps(payload) + ')) localStorage.setItem(k,v); sessionStorage.fixture="1"; }})()')
        writes, external, reads, errors = [], [], [], []

        def serve(route):
            request = route.request
            url = urlparse(request.url)
            if request.method != 'GET':
                writes.append(url.path)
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
        page.wait_for_function("document.querySelectorAll('.project-card').length===3")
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
        assert not writes and not external and not errors, (writes, external, errors)
        if os.environ.get('REPORT_DIR'):
            target = Path(os.environ['REPORT_DIR']); target.mkdir(parents=True, exist_ok=True)
            page.evaluate('scrollTo(0,0)')
            page.screenshot(path=target / f'borradores-{width}.png', full_page=True)
        print(f'{width}px: actual art including layer nine; mobile title; private cloud thumbnail; zero writes.', flush=True)
        context.close()
    browser.close()
