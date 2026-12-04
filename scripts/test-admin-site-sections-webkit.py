"""Exercise the site text editor with local fixtures; never writes to the site."""
import json
import mimetypes
import os
import subprocess
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
ORIGIN = 'https://mandarinita.art'
API = '/api/admin/site-content/sections'
DATA = json.loads(subprocess.check_output(['node', '--input-type=module', '-e',
    "import {SECTIONS} from './functions/_lib/site-sections.js';console.log(JSON.stringify(SECTIONS))"],
    cwd=ROOT).decode())
REPORT = os.environ.get('SECTIONS_REPORT')

def exercise(browser, width, height, theme):
    context = browser.new_context(viewport={'width':width, 'height':height}, color_scheme=theme, has_touch=width<1000)
    published, errors = [], []
    def route(r):
        url = urlparse(r.request.url)
        if url.hostname != 'mandarinita.art': return r.abort()
        if url.path == API:
            if r.request.method == 'GET': return r.fulfill(json={'sections': DATA})
            if r.request.method == 'PUT':
                payload = r.request.post_data_json
                published.append(payload)
                if len(published) == 1: return r.fulfill(status=503,json={'error':'No se pudieron publicar los textos.'})
                return r.fulfill(json={'fields': payload['fields']})
        if r.request.method != 'GET': return r.abort()
        path = ROOT / url.path.lstrip('/')
        if path.is_file(): return r.fulfill(path=path, content_type=mimetypes.guess_type(path)[0] or 'application/octet-stream')
        return r.fulfill(status=404)
    context.route('**/*', route)
    page = context.new_page()
    page.on('pageerror',lambda error:errors.append(str(error)))
    page.goto(ORIGIN + '/admin-secciones.html')
    history = page.get_by_role('button', name='Historia', exact=True)
    contacts = page.get_by_role('button', name='Formulario de contacto', exact=True)
    save = page.get_by_role('button', name='Publicar textos')
    expect(history).to_have_attribute('aria-current','true')
    expect(save).to_be_disabled()
    expect(page.locator('[rel=manifest]')).to_have_attribute('href','/editor.webmanifest')
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    if REPORT:
        path=Path(REPORT)/f'secciones-{width}-{theme}.png'
        path.parent.mkdir(parents=True,exist_ok=True)
        page.screenshot(path=path, full_page=True)
    expect(page.locator('#section-open')).to_have_attribute('href','/#historia')
    assert history.evaluate("e=>getComputedStyle(e).backgroundColor") == ('rgb(39, 33, 28)' if theme=='dark' else 'rgb(255, 254, 250)')
    page.get_by_role('group', name='Título', exact=True).get_by_role('textbox', name='Español').fill('Una prueba de historia')
    contacts.click()
    expect(page.locator('#section-title')).to_be_focused()
    expect(page.locator('#section-open')).to_have_attribute('href','/servicios#inquiry-title')
    expect(save).to_be_disabled()
    page.get_by_role('button', name='Historia').click()
    title = page.get_by_role('group', name='Título', exact=True).get_by_role('textbox', name='Español')
    expect(title).to_have_value('Una prueba de historia')
    save.click()
    expect(page.locator('#section-save-status')).to_have_text('No se pudieron publicar los textos.')
    expect(title).to_have_value('Una prueba de historia')
    save.click()
    expect(page.locator('#section-save-status')).to_have_text('Textos publicados.')
    expect(save).to_be_disabled()
    assert len(published)==2 and published[0]==published[1]
    assert published[1]['section']=='historia'
    assert published[1]['fields']['historia.titulo']['es']=='Una prueba de historia'
    assert not errors,errors
    print(width,theme,'theme, bilingual fields, safe publish and retry passed',flush=True)
    context.close()

with sync_playwright() as pw:
    browser = pw.webkit.launch(executable_path=os.environ.get('WEBKIT_EXECUTABLE'))
    for width,height in [(390,844),(820,1180),(1440,900)]:
        for theme in ('light','dark'):
            exercise(browser,width,height,theme)
