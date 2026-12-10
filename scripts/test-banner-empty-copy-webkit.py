import mimetypes,os
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright,expect
root=Path(__file__).resolve().parents[1]
def translations(es,en=None):return {'es':es,'en':es if en is None else en}
def banner(id,es,en):return {'id':id,'fields':{'hero.title.first':translations('Episodio'), 'hero.title.second':translations('Ejemplo'),'hero.description':translations(es,en),'hero.mediaType':translations('episode'),'hero.image':translations(''),'hero.stickers':translations('[]')}}
with sync_playwright() as pw:
 b=pw.webkit.launch(executable_path=os.environ['WEBKIT_EXECUTABLE'])
 for opt in [pw.devices['iPhone 13'],dict(viewport=dict(width=1440,height=900))]:
  ctx=b.new_context(**opt,reduced_motion='reduce',service_workers='block')
  p=ctx.new_page()
  def route(r):
   u=urlparse(r.request.url)
   if u.hostname!='mandarinita.art':return r.abort()
   if u.path=='/api/site-content':return r.fulfill(json={'banners':[banner('copy','¿Y las instrucciones?',''),banner('blank','',''),banner('back','Otra historieta','Another comic')]})
   if u.path.startswith('/api/'):return r.fulfill(status=404)
   f=root/('index.html' if u.path=='/' else u.path.lstrip('/'))
   if f.is_file():return r.fulfill(path=str(f),content_type=mimetypes.guess_type(f)[0] or 'application/octet-stream')
   return r.fulfill(status=404)
  p.route('**/*',route)
  p.goto('https://mandarinita.art/')
  description=p.locator('.hero-description')
  expect(description).to_have_text('¿Y las instrucciones?')
  expect(description).to_be_visible()
  target=p.locator('[data-banner-next], #hero-banner-next, [data-hero-next]').first
  if not target.count():target=p.get_by_role('button',name='Banner siguiente')
  target.evaluate('b=>b.click()');expect(description).to_be_hidden();expect(description).to_have_text('')
  target.evaluate('b=>b.click()');expect(description).to_be_visible();expect(description).to_have_text('Otra historieta')
  print('Public card clears empty copy and restores next caption',flush=True)
  ctx.close()
