"""Exercise full-size artwork, paper turns, reduced motion, and sharing."""
from pathlib import Path
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright
import json, os

ROOT=Path(__file__).resolve().parents[1]
ASSETS=Path(os.environ.get('MAND_ASSET_ROOT', ROOT))
DYNAMIC='ep-fixture-dec10'
VERS='f6bc489a-9c93-49c8-aa30-7442f35307ea'
EP='ep-001-la-mosca'
class Handler(SimpleHTTPRequestHandler):
    def __init__(self,*args,**kw): super().__init__(*args,directory=ROOT,**kw)
    def log_message(self,*a): pass
    def do_GET(self):
        parsed=urlsplit(self.path)
        if parsed.path=='/episodes.json':
            result=json.loads((ROOT/'episodes.json').read_text())
            result['episodes']=[e for e in result['episodes'] if e['id'] in {EP,'ep-075-notificaciones'}]
            body=json.dumps(result).encode()
            self.send_response(200)
            self.send_header('Content-Type','application/json');self.end_headers();self.wfile.write(body)
            return
        if parsed.path=='/api/published-episodes':
            result={
                'episodes':[{'id':DYNAMIC,'status':'published','type':'comic','complete':True,'episodeNumber':108,
                    'title':{'es':'Prueba de lector','en':'Reader probe'},'publishedAt':'2026-12-09',
                    'panels':[{'order':n,'src':f'/api/published-episodes/{DYNAMIC}/{n}.png?v={VERS}','alt':{'es':f'Viñeta {n}','en':f'Panel {n}'}} for n in (1,2)]}]}
            body=json.dumps(result).encode()
            self.send_response(200)
            self.send_header('Content-Type','application/json');self.end_headers();self.wfile.write(body)
            return
        return super().do_GET()
    def translate_path(self,path):
        path=urlsplit(path).path
        if path.startswith('/api/published-episodes/'+DYNAMIC):
            return str(ASSETS/'assets'/'episodes'/EP/('01.1.png' if path.endswith('1.png') else '01.3.png'))
        target=Path(super().translate_path(path))
        if not target.exists() and path.startswith('/assets/'):
            return str(ASSETS/path.lstrip('/'))
        return str(target)

def bounds(page):
    return page.evaluate('''() => {
      const rect = x=>Object.fromEntries(['x','y','width','height','bottom','right'].map(k=>[k,x.getBoundingClientRect()[k]]));
      const image=document.querySelector('#reader-image');
      const imageBox=rect(image), maxRatio=Math.min(imageBox.width/image.naturalWidth,imageBox.height/image.naturalHeight);
      return { dialog:rect(document.querySelector('#reader')), media:imageBox,
        artworkWidth: Math.round(image.naturalWidth*maxRatio), artworkHeight:Math.round(image.naturalHeight*maxRatio),
        cardWidth:rect(document.querySelector('.work-image')).width,
        footer:rect(document.querySelector('.reader-bottom')),
        arrows:[...document.querySelectorAll('.reader-arrow')].map(rect),
        header:rect(document.querySelector('.reader-top'))};
    }''')

if __name__=='__main__':
    srv=ThreadingHTTPServer(('127.0.0.1',0),Handler)
    Thread(target=srv.serve_forever,daemon=True).start()
    URL=f'http://127.0.0.1:{srv.server_port}'
    with sync_playwright() as p:
        engines = [(p.webkit,{'executable_path':os.environ.get('WEBKIT_EXECUTABLE')})]
        if os.environ.get('CHROMIUM_EXECUTABLE'):
            engines.append((p.chromium,{'executable_path':os.environ['CHROMIUM_EXECUTABLE'],'args':['--no-sandbox']}))
        for engine,args in engines:
            browser=engine.launch(headless=True,**args)
            for width,height in [(320,568),(390,844),(844,390),(820,1180),(1440,900)]:
                page=browser.new_page(viewport={'width':width,'height':height},has_touch=width<900)
                page.route('https://**',lambda route:route.abort())
                page.add_init_script('''window.shareTest=[];Object.defineProperty(navigator,'share',{value: async value=> { window.shareTest.push(value) }})''')
                errors=[]
                page.on('pageerror',lambda e:errors.append(str(e)))
                page.goto(f'{URL}/episodios.html?episode={EP}',wait_until='domcontentloaded')
                page.wait_for_function("document.querySelector('#reader')?.open && document.querySelector('#reader-image')?.naturalWidth>0")
                page.wait_for_timeout(275)
                box=bounds(page)
                assert box['dialog']['height']>=height-24 and box['footer']['bottom']<=height,box
                assert box['artworkHeight']>=height-235 if height<520 else box['artworkWidth']>box['cardWidth'] and box['artworkWidth']>=min(width*.77,height-240),box
                if width<680:
                    assert box['media']['bottom'] <= box['arrows'][0]['y']+1,box
                page.locator('.reader-next').click()
                page.wait_for_function("document.querySelector('.reader-turn-sheet.is-turning')!==null")
                assert page.locator('#reader-count').inner_text()=='2 / 4'
                page.wait_for_function("!document.querySelector('.reader-turn-sheet')")
                page.keyboard.press('ArrowLeft')
                assert page.locator('#reader-count').inner_text()=='1 / 4'
                page.wait_for_function("!document.querySelector('.reader-turn-sheet')")
                page.locator('.reader-share').click()
                assert page.evaluate('shareTest[0].url').endswith(f'/share/{EP}.html')
                page.keyboard.press('Escape')
                page.wait_for_function("!document.querySelector('#reader').open")
                if os.environ.get('MAND_READER_SCREENSHOTS') and width in (390,820,1440) and engine.name=='webkit':
                    page.evaluate("window.openMandarinitaEpisode('ep-001-la-mosca')")
                    page.wait_for_function("document.querySelector('#reader-image')?.naturalWidth>0")
                    page.screenshot(path=f'/tmp/mand-reader-dec10-{width}.png',animations='disabled')
                assert not errors,errors
                print(engine.name,width,height,box['artworkWidth'],box['artworkHeight'],flush=True)
                page.close()
            page=browser.new_page(reduced_motion='reduce',viewport={'width':390,'height':844})
            page.route('https://**',lambda route:route.abort())
            page.add_init_script('''Object.defineProperty(navigator,'share',{value: async ()=> { throw new Error('not available') }});Object.defineProperty(navigator,'clipboard',{value:{writeText:async value=>window.copiedLink=value}})''')
            page.goto(f'{URL}/episodios.html?episode={DYNAMIC}&lang=en',wait_until='domcontentloaded')
            page.wait_for_function("document.querySelector('#reader')?.open && document.querySelector('#reader-image')?.naturalWidth>0")
            page.locator('.reader-share').click()
            page.wait_for_function("window.copiedLink?.includes('/episodios.html?episode=ep-fixture-dec10&lang=en')")
            assert page.locator('#reader-share-status').is_visible()
            assert page.locator('#reader').evaluate("(el)=>getComputedStyle(el).animationName")=='none'
            page.locator('.reader-next').click()
            assert page.locator('#reader-count').inner_text()=='2 / 2' and not page.locator('.reader-turn-sheet').count()
            print(engine.name,'share fallback, dynamic direct link, and reduced motion PASS',flush=True)
            browser.close()
