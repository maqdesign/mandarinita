"""Runs the scheduling UI with mocked routes; no network writes."""
import mimetypes, os
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
base=Path(__file__).resolve().parent.parent
with sync_playwright() as pw:
 b=pw.webkit.launch(executable_path=os.environ.get('WEBKIT_EXECUTABLE'))
 device=os.environ.get('MANDARINITA_PUBLISH_TEST_DEVICE','iPhone 13')
 if device=='Desktop':
  c=b.new_context(viewport={'width':1440,'height':900},has_touch=True,service_workers='block')
 else:
  c=b.new_context(**pw.devices[device],service_workers='block')
 posts=[]; errors=[]; web_dates=[]; banner_jobs=[]
 def fulfill(route):
  u=urlparse(route.request.url)
  if u.scheme in ('blob','data'): return route.continue_()
  if u.hostname!='mandarinita.art': return route.abort()
  if route.request.method!='GET':
   if u.path not in ['/api/published-episodes','/api/admin/banners','/instagram-qa']:
    return route.fulfill(status=503,json={"error":"Synthetic fixture"})
   posts.append(u.path+"?"+u.query)
   if u.path=='/api/published-episodes':
    assert b'2088-01-18' in route.request.post_data_buffer
    assert b'"publishTime":"18:15"' in route.request.post_data_buffer
    assert b'"unpublishTime":"22:30"' in route.request.post_data_buffer
    web_dates.append('2088-01-18')
    return route.fulfill(status=201,json={"scheduled":True})
   if u.path=='/api/admin/banners':
    banner_jobs.append(route.request.post_data_json)
    return route.fulfill(status=201,json={"created":True})
   return route.fulfill(status=200,json={"message":"Meta aceptó el carrusel simulado."})
  if u.path=='/instagram-qa': return route.fulfill(status=200,json={"publishEnabled":True})
  if u.path=='/api/auth/session': return route.fulfill(status=200,json={"configured":False,"user":None})
  if u.path=='/api/editor/episodes': return route.fulfill(status=200,json={"episodes":[{"episodeNumber":103}]})
  if u.path.startswith('/api/'): return route.fulfill(status=503,json={"error":"Synthetic fixture"})
  p=base/('editor.html' if u.path in ['/','/editor'] else u.path.strip('/'))
  if p.is_file(): return route.fulfill(path=str(p),content_type=mimetypes.guess_type(p)[0] or 'application/octet-stream')
  return route.fulfill(status=404,body='Missing fixture')
 c.route('**/*',fulfill)
 p=c.new_page()
 p.on('pageerror', lambda e:(errors.append(str(e)),print('PAGE ERROR', e)))
 decisions=[]
 def dialog(d):
  decisions.append(d.message)
  d.accept()
 p.on('dialog',dialog)
 p.goto('https://mandarinita.art/editor')
 p.locator('#new-project').tap(timeout=8000)
 if p.locator('[data-content-type="episode"]').is_visible(): p.locator('[data-content-type="episode"]').tap()
 p.locator('[data-template="carousel"]').tap()
 p.locator('#episode-template-form button[type="submit"]').tap()
 p.locator('#preview-export').evaluate('(b) => b.click()')
 p.locator('#export-preview-meta').tap(timeout=10000)
 p.get_by_role('button', name='Ambos').tap()
 p.locator('#publish-episode-dialog').wait_for(timeout=12000)
 p.locator('#publish-episode-title-es').fill('La prueba futura')
 p.locator('#publish-episode-title-en').fill('The future test')
 for selector,value in (
     ('#publish-episode-date','2088-01-18'),('#publish-episode-time','18:15'),
     ('#publish-episode-unpublish-date','2088-01-18'),('#publish-episode-unpublish-time','22:30')):
  p.locator(selector).fill(value)
 assert p.locator('#publish-episode-form').evaluate('form=>form.checkValidity()')
 p.locator('#publish-episode-unpublish-time').fill('18:14')
 assert not p.locator('#publish-episode-unpublish-date').evaluate('input=>input.validity.valid')
 p.locator('#publish-episode-unpublish-time').fill('22:30')
 assert p.locator('#publish-episode-dialog').evaluate('el=>el.scrollWidth <= el.clientWidth+1')
 assert p.locator('#publish-episode-dialog').evaluate('''el=>{
   const left=el.getBoundingClientRect().left,right=el.getBoundingClientRect().right;
   return [...el.querySelectorAll('.publish-timing input')].every(input=>{
     const b=input.getBoundingClientRect(),l=input.closest('label').getBoundingClientRect();
     return b.left>=left && b.right<=right && b.right<=l.right+1;
   });
 }''')
 p.locator('#publish-episode-close').tap()
 p.locator('#preview-export').evaluate('(b) => b.click()')
 p.locator('#export-preview-meta').tap(timeout=10000)
 p.get_by_role('button', name='Ambos').tap()
 p.locator('#publish-episode-dialog').wait_for(timeout=12000)
 assert p.locator('#publish-episode-title-en').input_value()=='The future test'
 assert p.locator('#publish-episode-time').input_value()=='18:15'
 assert p.locator('#publish-episode-unpublish-time').input_value()=='22:30'
 assert 'Se recuperó' in p.locator('#publish-episode-draft-status').text_content()
 assert posts == []
 p.get_by_role('button', name='Publicar en la web y continuar').tap()
 p.get_by_role('heading', name='Publicador de Instagram').wait_for(timeout=12000)
 assert posts == ['/api/published-episodes?','/api/admin/banners?'],posts
 assert decisions[0].startswith('¿Programar')
 assert '2088-01-18 a las 18:15 (Santo Domingo)' in decisions[0]
 assert 'La publicación web ya quedó programada' in p.locator('#ig-action-note').text_content()
 assert 'sale ahora' in p.locator('#ig-action-note').text_content()
 assert '2088-01-18' in web_dates and len(banner_jobs)==1
 p.locator('#ig-publish').tap()
 p.wait_for_function("document.querySelector('#ig-result').textContent.includes('aceptó')")
 assert decisions[-1].startswith('¿Publicar ahora estas'),decisions
 assert posts == ['/api/published-episodes?','/api/admin/banners?','/instagram-qa?episode=1&publish=1'],posts
 assert p.evaluate("Object.keys(localStorage).every(key=>!key.startsWith('mandarinita-web-publication-v1:'))")
 assert not errors,errors
 print(f'WebKit {device} passed: future web date/time, same-day retirement, responsive fields, draft recovery, banner stub; Instagram only sends after separate immediate-publish confirmation. All writes synthetic.')
 b.close()
