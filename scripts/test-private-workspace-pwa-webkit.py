"""Verify one private installation, navigation and icons using real markup and SW."""
import json
import mimetypes
import os
import re
import subprocess
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.parse import urlparse

from PIL import Image
from playwright.sync_api import expect, sync_playwright

root = Path(__file__).resolve().parent.parent
manifest = json.loads((root / 'editor.webmanifest').read_text())
assert manifest['id'] == '/editor', 'Do not change the existing installed app identity'
assert manifest['start_url'] == '/admin' and manifest['scope'] == '/'
assert {shortcut['url'] for shortcut in manifest['shortcuts']} == {'/admin', '/editor'}
icons = manifest['icons'] + [
    {'src': '/assets/mandarinita-workspace-180.png', 'sizes': '180x180'},
    *manifest['shortcuts'][0]['icons'],
]
colors = {(248, 114, 9), (96, 125, 59), (85, 80, 77)}
for icon in icons:
    img = Image.open(root / icon['src'].lstrip('/')).convert('RGBA')
    assert icon['sizes'] == f'{img.width}x{img.height}'
    assert colors <= {rgba[:3] for rgba in img.getdata() if rgba[3] == 255}
    if icon.get('purpose') == 'maskable':
        assert img.getchannel('A').getextrema() == (255, 255)
        assert all((x + .5 - img.width / 2) ** 2 + (y + .5 - img.height / 2) ** 2 <= (.4 * img.width) ** 2
                   for y in range(img.height) for x in range(img.width)
                   if img.getpixel((x, y))[:3] != (255, 250, 243))
precache = set(re.findall(r"^  '(/[^']+)'", (root / 'editor-service-worker.js').read_text(), flags=re.M))
tree = set(subprocess.check_output(['git', 'ls-tree', '-r', '--name-only', 'HEAD'], cwd=root, text=True).splitlines())
for target in precache:
    path = urlparse(target).path.lstrip('/')
    assert (root / path).is_file() or path in tree, f'Missing production SW dependency: {target}'
assert all(not path.startswith(('/api/', '/admin')) and not path.endswith('.html') for path in precache)

class Fixture(BaseHTTPRequestHandler):
    def log_message(self, *_): pass

    def do_GET(self):
        target = urlparse(self.path).path
        if target.startswith('/api/'):
            body = json.dumps({'configured': True, 'user': {'login': 'cuenta-de-prueba'}, 'banners': [], 'episodes': [], 'projects': []}).encode()
            return self.respond(200, 'application/json', body)
        aliases = {'/admin': '/admin.html', '/editor': '/editor.html'}
        name = aliases.get(target, target).lstrip('/')
        path = root / name
        if path.is_file():
            media = 'application/manifest+json' if target.endswith('.webmanifest') else mimetypes.guess_type(path)[0]
            return self.respond(200, media or 'application/octet-stream', path.read_bytes())
        # The source checkout can exclude tracked static images; this test doesn't depict them.
        if name in tree and not target.endswith(('.js', '.css', '.html', '.webmanifest')):
            return self.respond(200, 'application/octet-stream', b'tracked asset')
        self.respond(404, 'text/plain', b'')

    def do_POST(self): self.respond(405, 'text/plain', b'no writes')
    do_PUT = do_DELETE = do_PATCH = do_POST

    def respond(self, status, media, body):
        self.send_response(status)
        self.send_header('Content-Type', media)
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Cache-Control', 'no-store')
        self.end_headers()
        self.wfile.write(body)

server = ThreadingHTTPServer(('127.0.0.1', 0), Fixture)
Thread(target=server.serve_forever, daemon=True).start()
origin = f'http://127.0.0.1:{server.server_port}'
try:
    with sync_playwright() as pw:
        browser = pw.webkit.launch(executable_path=os.environ.get('WEBKIT_EXECUTABLE'))
        for width, height in [(320, 568), (390, 844), (820, 1180), (1440, 900)]:
            context = browser.new_context(viewport={'width': width, 'height': height}, has_touch=width < 1000,
                                          color_scheme='dark' if width in (390, 1440) else 'light')
            page = context.new_page()
            errors, writes = [], []
            page.on('pageerror', lambda error: errors.append(str(error)))
            page.on('request', lambda request: writes.append(request.url) if request.method != 'GET' else None)
            page.goto(origin + manifest['start_url'], wait_until='domcontentloaded')
            install = page.locator('[data-workspace-install]')
            expect(install).to_be_visible()
            page.wait_for_function("!!navigator.serviceWorker.controller", timeout=30000)
            records = page.evaluate("async () => (await navigator.serviceWorker.getRegistrations()).map(row => row.scope)")
            assert records == [origin + '/']
            page.locator('link[rel=manifest]').evaluate('(e)=>fetch(e.href, {credentials:"include"}).then(r=>r.json())')
            assert page.locator('link[rel=manifest]').count() == 1
            expect(page.locator('link[rel=manifest]')).to_have_attribute('href','/editor.webmanifest')
            expect(page.locator('link[rel=apple-touch-icon]')).to_have_attribute('href','/assets/mandarinita-workspace-180.png')
            rect = install.bounding_box()
            assert rect and rect['x'] >= 0 and rect['x'] + rect['width'] <= width + 1, rect
            brand = page.locator('.admin-brand img').bounding_box()
            editor_link = page.locator('.admin-editor-shortcut').bounding_box()
            assert brand and editor_link and brand['x'] + brand['width'] <= editor_link['x'] + 1, (brand, editor_link)
            install.click()
            expect(page.get_by_role('dialog', name='Instalar Mandarinita')).to_be_visible()
            expect(page.get_by_text('Una sola app para Administración y el Taller.')).to_be_visible()
            page.get_by_role('button', name='Listo').click()
            expect(page.get_by_role('dialog', name='Instalar Mandarinita')).not_to_be_visible()
            page.locator('.admin-editor-shortcut').click()
            expect(page).to_have_url(origin + '/editor')
            expect(page.locator('link[rel=manifest]')).to_have_attribute('href','/editor.webmanifest')
            apple = page.locator('link[rel=apple-touch-icon]').get_attribute('href')
            assert apple == '/assets/mandarinita-workspace-180.png'
            expect(page.locator('[data-workspace-install]')).to_be_visible()
            assert page.evaluate('async () => (await navigator.serviceWorker.getRegistrations()).length') == 1
            page.locator('.admin-back-link').click()
            expect(page).to_have_url(origin + '/admin')
            assert page.evaluate(r"""async () => {
              const keys = (await Promise.all((await caches.keys()).map(async k => (await (await caches.open(k)).keys()).map(r => new URL(r.url).pathname)))).flat();
              return keys.length > 5 && !keys.some(k=>/^\/(?:api|admin)(?:\/|[.\-]|$)/.test(k) || k.endsWith('.html'));
            }""")
            assert not writes and not errors, (width, writes, errors)
            if os.environ.get('PWA_REPORT'):
                dest = Path(os.environ['PWA_REPORT']); dest.mkdir(exist_ok=True, parents=True)
                page.locator('[data-workspace-install]').click()
                page.screenshot(path=dest / f'instalar-{width}.png')
            print(width, 'shared identity, one worker, install help, both routes, no cached admin/API data', flush=True)
            context.close()
        browser.close()
finally:
    server.shutdown()
