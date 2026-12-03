"""Verify home episode cards with synthetic associations; no writes or remote requests."""
import mimetypes
import os
from pathlib import Path
from urllib.parse import parse_qs, urlparse
from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
SITE = 'https://mandarinita.art'
POST = 'https://www.instagram.com/p/FakeHomePost/'
COVERS = [
    'assets/episodes/ep-053-ellas-vs-ellos/53.1.png',
    'assets/episodes/ep-022-el-fregao/22.5.png',
    'assets/episodes/ep-053-ellas-vs-ellos/53.3.png',
]
EPISODES = [{
    'id':f'ep-demo-{num}', 'episodeNumber':num, 'title':{'es':title,'en':en},
    'type':'comic', 'complete':True, 'status':'published','publishedAt':'2026-07-03',
    'panels':[{'order':1,'src':cover,'alt':{'es':'Portada de prueba','en':'Demo cover'}}],
    'source':{'instagramPermalink':'https://www.instagram.com/p/PreviouslyLinked/'} if num==2 else {}
} for num,(title,en,cover) in enumerate(zip(['La visita','Un sábado con lluvia','El día de los limones'],['The visit','A rainy Saturday','The lime day'],COVERS), 1)]

with sync_playwright() as pw:
    browser=pw.webkit.launch(executable_path=os.environ.get('WEBKIT_EXECUTABLE'))
    for width,height in [(390,844),(820,1100),(1440,900)]:
        for failure in (False,True):
            ctx=browser.new_context(viewport={'width':width,'height':height},has_touch=width<900,service_workers='block')
            watched=[]
            def route(r):
                u=urlparse(r.request.url)
                if u.scheme in ('data','blob'): return r.continue_()
                if u.hostname!='mandarinita.art': return r.abort()
                assert r.request.method=='GET'
                if u.path=='/api/instagram-episode-links':
                    watched.append(parse_qs(u.query).get('ids',[''])[0].split(','))
                    data={'ep-demo-1':POST,'ep-demo-2':'https://instagram.com/p/PreviouslyLinked/?igsh=123',
                          'ep-demo-3':'https://instagram.com.bad.invalid/p/Nope/'}
                    return r.fulfill(status=503,json={}) if failure else r.fulfill(json={'links':data})
                if u.path=='/api/published-episodes': return r.fulfill(json={'episodes':[]})
                if u.path=='/api/site-content': return r.fulfill(json={'content':{}})
                if u.path=='/episodes.json': return r.fulfill(json={'schemaVersion':1,'editorialPolicy':'manual-approval','episodes':EPISODES})
                p=ROOT/('index.html' if u.path=='/' else u.path.lstrip('/'))
                if p.is_file(): return r.fulfill(path=str(p),content_type=mimetypes.guess_type(p)[0] or 'application/octet-stream')
                return r.fulfill(status=404,body='Synthetic fixture')
            ctx.route('**/*',route)
            page=ctx.new_page()
            page.goto(SITE+'/')
            cards=page.locator('#home-featured-grid .catalog-card')
            expect(cards).to_have_count(3)
            primary=cards.filter(has_text='La visita')
            legacy=cards.filter(has_text='Un sábado con lluvia')
            fake=cards.filter(has_text='El día de los limones')
            expect(legacy.locator('.home-episode-instagram')).to_have_count(1)
            if failure: expect(primary.locator('.home-episode-instagram')).to_have_count(0)
            else:
                expect(primary.locator('.home-episode-instagram')).to_have_attribute('href',POST)
                expect(primary.locator('.home-episode-instagram')).to_have_attribute('rel','noopener noreferrer')
            expect(fake.locator('.home-episode-instagram')).to_have_count(0)
            assert set(watched[0])=={'ep-demo-1','ep-demo-2','ep-demo-3'},watched
            assert cards.evaluate_all('(a)=>a.every(e=>e.scrollWidth<=e.clientWidth+1)')
            primary.get_by_role('button',name='Leer episodio',exact=True).click()
            expect(page.locator('#reader')).to_be_visible()
            ctx.close()
        print(width,'home cards, safe Instagram icons, endpoint failure and reader passed.',flush=True)
    browser.close()
