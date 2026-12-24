"""Verify all fourteen cast cards and the filtered public reader archive in WebKit."""
import json, mimetypes, os, re, subprocess
from pathlib import Path
from urllib.parse import urlparse, parse_qs
from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
ORIGIN = 'https://mandarinita.art'
CAST = json.loads((ROOT/'characters.json').read_text())['characters']
CATALOG = json.loads((ROOT/'episodes.json').read_text())['episodes']
JS = """
import {publicEpisodeCharacters} from './functions/_lib/episode-character-backfill.js';
const fixture = [
  {episodeNumber:104,id:'ep-ig-17910331569168126',revision:'957d7a4d-3fb2-44b7-9919-2027b12da735'},
  {episodeNumber:106,id:'ep-b55551b8-ced1-4e8c-a6e7-a26e5755a2a2',revision:'12345678-1234-1234-1234-123456789012',metadata:{characters:['mando-mandarinita','aguacatelo']}},
  {episodeNumber:107,id:'ep-fixture-unsupported',revision:'12345678-1234-1234-1234-123456789012',metadata:{characters:['greg-el-zanahorio']},status:'unpublished'}
];
console.log(JSON.stringify({episodes:fixture.filter(record => !record.status).map(record => ({...record,status:'published',type:'comic',complete:true,publishedAt:'2026-10-08',title:{es:`Prueba ${record.episodeNumber}`,en:`Test ${record.episodeNumber}`},
    characters:publicEpisodeCharacters(record), panels:[{order:1,src:`/api/published-episodes/${record.id}/1.png?v=${record.revision}`,alt:{es:'Viñeta de prueba',en:'Test panel'}}]
  }))}));
"""
FIXTURE = json.loads(subprocess.check_output(['node','--input-type=module','-e',JS],cwd=ROOT))
POSTER = ROOT / 'assets/episodes/ep-001-la-mosca/01.1.png'

def run(browser,width):
    context = browser.new_context(viewport={'width':width,'height':880},has_touch=width<1000,service_workers='block')
    errors=[]
    def route(r):
        u=urlparse(r.request.url)
        if u.hostname!='mandarinita.art' or r.request.method!='GET': return r.abort()
        if u.path=='/api/published-episodes': return r.fulfill(json=FIXTURE)
        if u.path.startswith('/api/published-episodes/'): return r.fulfill(path=POSTER,content_type='image/png')
        if u.path=='/api/auth/session': return r.fulfill(json={'configured':False,'user':None})
        if u.path.startswith('/api/'): return r.fulfill(json={})
        f=ROOT/u.path.strip('/')
        return r.fulfill(path=f,content_type=mimetypes.guess_type(f)[0] or 'application/octet-stream') if f.is_file() else r.fulfill(status=404)
    context.route('**/*',route)
    page=context.new_page()
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto(ORIGIN+'/personajes.html')
    for person in CAST:
        card=page.locator(f'.cast-card[data-character-id="{person["id"]}"]')
        count=sum(person['id'] in entry.get('characters',[]) for entry in [*CATALOG,*FIXTURE['episodes']] if entry['status']=='published' and entry.get('complete') and entry['type'] in ('comic','reel') and entry['episodeNumber'] is not None)
        expect(card.locator('.character-episode-count')).to_contain_text(f'En {count} episodio' if count else 'Aún no hemos vinculado episodios')
        assert parse_qs(urlparse(card.locator('.character-episode-all').get_attribute('href')).query)['character']==[person['id']]
    for character,needed in [('aguacatelo',{68,98,104,106}),('morita',{40,59,65}),('don-guineo',{3,98}),('mando-mandarinita',{75})]:
        card=page.locator(f'.cast-card[data-character-id="{character}"]')
        page.goto(card.locator('.character-episode-all').get_attribute('href')+'&sort=newest')
        expect(page.locator('#character-archive-filter')).to_be_visible()
        if character=='mando-mandarinita':
            # The animation is older than the first batch; ask for the exact link.
            animated=next(ep for ep in CATALOG if ep['episodeNumber']==75)
            page.goto(ORIGIN+f'/episodios.html?character={character}&episode={animated["id"]}')
            expect(page.locator('#reader')).to_be_visible()
            expect(page.locator('#reader video')).to_be_visible()
        else:
            for number in needed:
                expect(page.locator(f'#episode-{number}')).to_be_visible()
            actual={int(x.rsplit('-',1)[1]) for x in page.locator('#episode-grid .catalog-card').evaluate_all('(cards)=>cards.map(x=>x.id)')}
            expected={e['episodeNumber'] for e in [*CATALOG,*FIXTURE['episodes']] if e['status']=='published' and character in e.get('characters',[])}
            assert actual==expected,(character,actual,expected)
        page.goto(ORIGIN+'/personajes.html')
        expect(page.locator('.character-episode-count').first).to_contain_text('episodio')
    assert not errors,errors
    context.close()

with sync_playwright() as pw:
    b=pw.webkit.launch(executable_path=os.environ.get('WEBKIT_EXECUTABLE'))
    for width in (390,1360):
        run(b,width)
        print(f'WebKit {width}: 14 cards, confirmed cast filters and numbered animation')
    b.close()
