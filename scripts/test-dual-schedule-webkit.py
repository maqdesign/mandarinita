"""Schedule web + Instagram through Ambos on iPad. All routes are fixtures."""
import mimetypes, os
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
base=Path(__file__).resolve().parent.parent
with sync_playwright() as pw:
 b=pw.webkit.launch(executable_path=os.environ.get('WEBKIT_EXECUTABLE'))
 device=os.environ.get('MANDARINITA_PUBLISH_TEST_DEVICE','iPad Mini')
 if device=='Desktop':
  c=b.new_context(viewport={'width':1440,'height':900},has_touch=True,service_workers='block')
 else:
  c=b.new_context(**pw.devices[device],service_workers='block')
 posts=[]; errors=[]; web_dates=[]; banner_jobs=[]; queue=[]; expected_utc=[]; immediate=[]
 def fulfill(route):
  u=urlparse(route.request.url)
  if u.scheme in ('blob','data'): return route.continue_()
  if u.hostname!='mandarinita.art': return route.abort()
  if u.path=='/api/editor/instagram-schedule':
   if route.request.method=='POST':
    assert len(decisions)==2,decisions
    assert b'schedule-to-mandarinita-art' in route.request.post_data_buffer
    assert expected_utc[0].encode() in route.request.post_data_buffer
    posts.append('ig-queue')
    job={'id':'fixture','status':'scheduled','scheduledAt':expected_utc[0],'title':'Carrusel de prueba'}
    queue.append(job)
    return route.fulfill(status=201,json={'ok':True,'job':job})
   if route.request.method=='DELETE':
    posts.append('ig-cancel')
    queue[0]['status']='cancelled'
    return route.fulfill(json={'ok':True,'job':queue[0]})
   return route.fulfill(json={'enabled':True,'jobs':queue})
  if u.path=='/instagram-qa' and 'publish=1' in u.query:
   immediate.append(u.query)
   return route.abort()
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
 p.locator('[data-speech-kind="dialogue"]').evaluate('b=>b.click()')
 p.locator('#stage textarea').first.fill('La pizza ya está en el horno. ¿Quién quiere leer las instrucciones ahora?')
 p.locator('#stage textarea').first.blur()
 p.locator('#preview-export').evaluate('(b) => b.click()')
 p.locator('#export-preview-meta').tap(timeout=10000)
 p.get_by_role('button', name='Ambos').tap()
 p.locator('#publish-episode-dialog').wait_for(timeout=12000)
 p.locator('#publish-episode-create-banner').uncheck()
 assert not p.locator('#publish-banner-copy').is_visible()
 p.locator('#publish-episode-create-banner').check()
 assert p.locator('#publish-banner-copy-es').input_value()=='«¿Quién quiere leer las instrucciones ahora?»'
 assert p.locator('#publish-banner-copy-en').input_value()==''
 p.locator('#publish-banner-copy-es').fill('Ya prendimos el horno. ¿Y las instrucciones?')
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
 assert p.locator('#publish-banner-copy-es').input_value()=='Ya prendimos el horno. ¿Y las instrucciones?'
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
 assert 'fecha propia para Instagram' in p.locator('#ig-action-note').text_content()
 assert '2088-01-18' in web_dates and len(banner_jobs)==1
 assert banner_jobs[0]['episodeBanner'] | dict(copyVersion=1,descriptionEs='Ya prendimos el horno. ¿Y las instrucciones?',descriptionEn='') == banner_jobs[0]['episodeBanner']
 p.locator('#ig-open-schedule').tap()
 stamp=p.evaluate("() => new Date(Math.ceil((Date.now()+3600000)/60000)*60000).toISOString()")
 expected_utc.append(stamp)
 local=p.evaluate("(s) => new Date(Date.parse(s)-4*3600000).toISOString().slice(0,16)",stamp)
 p.locator('#ig-scheduled-at').fill(local)
 p.locator('#ig-schedule-submit').tap()
 p.get_by_text('Carrusel de prueba',exact=True).wait_for()
 assert decisions[1].startswith('¿Programar estas'),decisions
 assert posts==['/api/published-episodes?','/api/admin/banners?','ig-queue'],posts
 assert queue[0]['status']=='scheduled'
 p.get_by_role('button',name='Cancelar envío').tap()
 p.wait_for_function("document.querySelector('#ig-schedule-status').textContent === 'Envío cancelado.'")
 assert posts==['/api/published-episodes?','/api/admin/banners?','ig-queue','ig-cancel'],posts
 assert len(web_dates)==len(banner_jobs)==1 and not immediate,(web_dates,banner_jobs,immediate)
 assert p.evaluate("Object.keys(localStorage).every(key=>!key.startsWith('mandarinita-web-publication-v1:'))")
 assert not errors,errors
 print(f'WebKit {device} passed: Ambos: both schedules separately confirmed, exact Santo Domingo conversion, Instagram cancellation leaves web unchanged, no immediate publish. All writes synthetic.')
 b.close()
