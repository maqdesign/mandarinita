"""An editable translation suggestion never overwrites text or sends on reopen."""
import os
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

MODULE = Path(__file__).resolve().parents[1] / 'editor-publication-translation.js'
HTML = '''<!doctype html><meta charset="utf-8"><dialog id="publish-episode-dialog" open>
  <input id="publish-episode-title-es" value="Una prueba">
  <input id="publish-episode-title-en" value="My title">
  <div id="publish-translation-controls" hidden><p id="publish-translation-note"></p>
  <button type="button" id="publish-translate-title">Sugerir traducción</button>
  <div id="publish-translation-status" role="status"></div></div>
  </dialog><script type="module" src="/editor-publication-translation.js?v=1"></script>'''

with sync_playwright() as pw:
    browser=pw.webkit.launch(executable_path=os.environ.get('WEBKIT_EXECUTABLE'))
    page=browser.new_page(viewport={'width':390,'height':844},has_touch=True)
    requests=[]
    providers=['Google','Microsoft']
    def serve(route):
        path=route.request.url
        if path.endswith('/editor'):
            return route.fulfill(body=HTML,content_type='text/html')
        if '/editor-publication-translation.js' in path:
            return route.fulfill(path=MODULE,content_type='application/javascript')
        if path.endswith('/api/editor/translate-episode-title'):
            if route.request.method == 'GET':
                return route.fulfill(json={'providers': providers})
            requests.append(route.request.post_data_json)
            if requests[-1]['text']=='No disponible':
                return route.fulfill(status=503,json={'error':'La traducción automática aún no está activa.'})
            return route.fulfill(json={'translation':'A test','provider':'azure'})
        return route.abort()
    page.route('**/*',serve)
    page.goto('https://taller.test/editor')
    en=page.locator('#publish-episode-title-en')
    es=page.locator('#publish-episode-title-es')
    suggest=page.get_by_role('button',name='Sugerir traducción')
    status=page.locator('#publish-translation-status')
    expect(suggest).to_be_visible()
    expect(page.locator('#publish-translation-note')).to_contain_text('Google o Microsoft')
    assert not requests
    suggest.tap()
    expect(status).to_contain_text('A test')
    expect(status).to_contain_text('Microsoft')
    expect(en).to_have_value('My title')
    page.get_by_role('button',name='Reemplazar título en inglés').tap()
    expect(en).to_have_value('A test')
    en.fill('My edited title')
    page.locator('dialog').evaluate('el=>el.close()')
    page.locator('dialog').evaluate('el=>el.showModal()')
    expect(en).to_have_value('My edited title')
    expect(status).to_be_empty()
    assert requests==[{'text':'Una prueba'}]
    es.fill('No disponible')
    suggest.tap()
    expect(status).to_have_text('La traducción automática aún no está activa.')
    expect(en).to_have_value('My edited title')
    providers.clear()
    with page.expect_response('**/api/editor/translate-episode-title'):
        page.reload()
    expect(suggest).to_be_hidden()
    assert len(requests)==2
    print('Editable, opt-in suggestion and manual fallback: OK')
    browser.close()
