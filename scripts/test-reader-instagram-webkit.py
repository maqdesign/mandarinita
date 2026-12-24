"""Verify the public reader at phone, tablet and desktop sizes (WebKit)."""
import json, mimetypes, os
from pathlib import Path
from urllib.parse import urlparse, parse_qs, unquote
from playwright.sync_api import sync_playwright, expect

ROOT=Path(__file__).resolve().parents[1]
SITE='https://mandarinita.test'
LINKED='ep-103-ups-le-dimos-un-botoncito-nuevo-y-miren-esto'
EP15='ep-015-salon-de-la-es-pera'
EP85='ep-085-lo-que-siempre-te-pasa'
POST='https://www.instagram.com/p/DJSn4-5OcNu/'

with sync_playwright() as p:
    browser=p.webkit.launch(executable_path=os.environ.get('WEBKIT_EXECUTABLE'))
    for width in (320,390,820,1440):
        ctx=browser.new_context(viewport={'width':width,'height':844},reduced_motion='reduce')
        def serve(route):
            u=urlparse(route.request.url)
            if u.hostname!='mandarinita.test':return route.abort()
            if u.path=='/api/published-episodes':return route.fulfill(json={'episodes':[],'overrides':[]})
            if u.path=='/api/instagram-episode-links':
                # A profile URL must never appear as an episode link.
                known={LINKED:POST,EP85:'https://instagram.com/mandarinita.art/'}
                ids=parse_qs(u.query).get('ids',[''])[0].split(',')
                return route.fulfill(json={'links':{i:known[i] for i in ids if i in known}})
            f=ROOT/unquote(u.path).lstrip('/')
            if f.is_file():return route.fulfill(path=f,content_type=mimetypes.guess_type(f)[0] or 'application/octet-stream')
            return route.fulfill(status=404)
        ctx.route('**/*',serve)
        page=ctx.new_page()
        page.goto(SITE+'/episodios.html?episode='+LINKED)
        toolbar=page.locator('#reader')
        expect(toolbar).to_be_visible()
        instagram=toolbar.get_by_role('link',name='Ver publicación original en Instagram')
        expect(instagram).to_be_visible()
        expect(instagram).to_have_attribute('href',POST)
        expect(instagram).to_have_attribute('target','_blank')
        box=instagram.bounding_box()
        assert box and box['x']>=0 and box['x']+box['width']<=width,(width,box)
        page.goto(SITE+'/episodios.html?episode='+EP85)
        expect(toolbar).to_be_visible()
        expect(toolbar.locator('.reader-date')).to_have_attribute('datetime','2022-03-27')
        expect(toolbar.locator('.reader-instagram')).to_be_hidden()
        page.goto(SITE+'/episodios.html?episode='+EP15+'&lang=en')
        expect(toolbar).to_be_visible()
        expect(toolbar.locator('.reader-date')).to_have_attribute('datetime','2020-02-22')
        expect(toolbar.locator('.reader-instagram')).to_be_hidden()
        ctx.close()
        print('PASS',width,'px · verified link, no profile fallback, both dates')
    browser.close()
