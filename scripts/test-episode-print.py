#!/usr/bin/env python3
"""Local end-to-end print regression for the static site.

python scripts/test-episode-print.py --site /path/to/checkout --overlay /path/to/print/files
Requires playwright, Pillow and PyMuPDF; QR validation additionally uses pyzbar/libzbar.
"""
import argparse
import io
import json
import mimetypes
import os
import re
import tempfile
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlsplit

import pymupdf
from PIL import Image
from playwright.sync_api import sync_playwright
from pyzbar.pyzbar import decode

REV = '11111111-1111-1111-1111-111111111111'
MIXED = 'ep-901-impresion-prueba-variantes'
MISSING = 'ep-902-impresion-prueba-incompleta'
FIRST = 'ep-001-la-mosca'
SPECIAL = 'ep-022-el-fregao'
PORTRAIT = 'ep-103-ups-le-dimos-un-botoncito-nuevo-y-miren-esto'
VIDEO = 'ep-075-notificaciones'
FIXTURE_DIMS = [(900,350),(200,480),(650,530),(630,600),(1000,400),(600,600),(600,600)]


def example(episode, dims):
    panels = [{'src': f'/api/published-episodes/{episode}/{n}.png?v={REV}', 'order': n,
               'alt': {'en': f'Test panel {n}', 'es': f'Viñeta de prueba {n}'}}
              for n in reversed(range(1, len(dims)+1))]
    return {'id':episode, 'type':'comic', 'status':'published','complete':True,'episodeNumber':901,
            'title':{'es':'Prueba de tamaños: viñetas apaisadas, estrechas y cuadradas',
                     'en':'Size test: wide, thin and square panels'},
            'format':'special', 'panels':panels}


def serve(site, overlay):
    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *_):
            pass

        def send_data(self, data, content_type='text/html', status=200):
            if isinstance(data,str):
                data=data.encode()
            self.send_response(status)
            self.send_header('Content-Type', content_type)
            self.send_header('Content-Length', str(len(data)))
            self.end_headers()
            self.wfile.write(data)

        def do_GET(self):
            parts=urlsplit(self.path)
            path=unquote(parts.path.lstrip('/'))
            if '..' in Path(path).parts:
                return self.send_error(404)
            if path=='api/published-episodes':
                return self.send_data(json.dumps({'schemaVersion':1,
                    'episodes':[example(MIXED,FIXTURE_DIMS),example(MISSING,FIXTURE_DIMS)],
                    'overrides':[{'id':'ep-003-preguntan-y-preguntan','status':'unpublished'}]}),
                    'application/json')
            match=re.fullmatch(r'api/published-episodes/(ep-[\w-]+)/(\d+)\.png',path)
            if match:
                name, order=match[1],int(match[2])
                if name==MIXED or (name==MISSING and order!=2):
                    dims=FIXTURE_DIMS[order-1]
                    b=io.BytesIO()
                    Image.new('RGB',dims,(35*order,180,60)).save(b,'PNG')
                    return self.send_data(b.getvalue(),'image/png')
                return self.send_error(404)
            path=path or 'index.html'
            target=next((root/path for root in [overlay,site] if (root/path).is_file()),None)
            if target is None:
                return self.send_error(404)
            content=target.read_bytes()
            # If testing isolated files before wiring, add precisely the documented
            # reader hooks only to fixture responses (no writes to the checkout).
            if path in ('episodios.html','index.html') and b'/episode-print-reader.js' not in content:
                content=content.replace(b'</head>',b'<script src="/episode-print-reader.js" defer></script></head>')
            if path=='app.js' and b'MandarinitaPrintReader?.update' not in content:
                content=content.replace(b'function renderPanel() {\n  const work = works[activeWork];',
                    b'function renderPanel() {\n  const work = works[activeWork];\n  window.MandarinitaPrintReader?.update(dialog, work, language);')
            self.send_data(content,mimetypes.guess_type(path)[0] or 'application/octet-stream')
    server=ThreadingHTTPServer(('127.0.0.1',0), Handler)
    threading.Thread(target=server.serve_forever,daemon=True).start()
    return server


def print_url(base,id,lang='es'):
    return f'{base}/imprimir-episodio.html?episode={id}&lang={lang}'


def canonical(id,lang):
    return f'https://mandarinita.art/episodios.html?episode={id}&lang={lang}'


def pdf_validate(data,id,lang,expected_pages,expected_order):
    with pymupdf.open(stream=data) as doc:
        assert len(doc)==expected_pages,(id,len(doc),expected_pages)
        for paper in doc:
            links=[link.get('uri') for link in paper.get_links()]
            assert 'https://mandarinita.art/' in links,links
            assert canonical(id,lang) in links,links
            assert 'Mauricio Quezada' in paper.get_text(),paper.get_text()
            assert 'Yosdina García' in paper.get_text(),paper.get_text()
            pic=paper.get_pixmap(dpi=180,colorspace=pymupdf.csGRAY)
            qr=Image.frombytes('L',(pic.width,pic.height),pic.samples)
            found=[symbol.data.decode() for symbol in decode(qr)]
            assert canonical(id,lang) in found,(id,found)
        # Original art is represented on the physical pages, not just the footer.
        rendered_art=sum(len(page.get_images(full=True)) for page in doc)
        assert rendered_art >= len(expected_order), (id,rendered_art,expected_order)


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--site',type=Path,default=Path.cwd())
    parser.add_argument('--overlay',type=Path,default=Path.cwd())
    parser.add_argument('--out',type=Path)
    parser.add_argument('--webkit',type=Path)
    args=parser.parse_args()
    server=serve(args.site,args.overlay)
    base=f'http://127.0.0.1:{server.server_port}'
    output=args.out or Path(tempfile.mkdtemp(prefix='episode-print-'))
    output.mkdir(parents=True,exist_ok=True)
    with sync_playwright() as playwright:
        chromium=playwright.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
        page=chromium.new_page(viewport={'width':1100,'height':860})
        page.route('https://fonts.googleapis.com/**',lambda route:route.abort())
        for identifier,lang,count,sheets in [(FIRST,'es',4,1),(SPECIAL,'es',10,3),(PORTRAIT,'es',9,3),(MIXED,'en',7,None),(VIDEO,'es',1,1)]:
            page.goto(print_url(base,identifier,lang))
            page.wait_for_function("!document.querySelector('#print-button').disabled")
            orders=page.locator('[data-panel-order]').evaluate_all("(panels)=>panels.map(panel=>Number(panel.dataset.panelOrder))")
            assert orders==list(range(1,count+1)),orders
            if identifier==VIDEO:
                assert page.get_by_text('Escanea para verla.',exact=True).is_visible()
            actual=page.locator('.print-sheet').count()
            assert sheets is None or actual==sheets,(identifier,actual)
            for size in ['Letter','A4']:
                filename=output/f'{identifier}-{size}.pdf'
                result=page.pdf(path=filename,format=size,print_background=True)
                pdf_validate(result,identifier,lang,actual,orders)
            print(identifier,lang,count,actual)
        for identifier in [MISSING,'ep-nada','ep-003-preguntan-y-preguntan']:
            page.goto(print_url(base,identifier))
            page.wait_for_selector('.print-loading-error')
            assert page.locator('#print-button').is_disabled()
            assert page.locator('.print-sheet').count()==0
        for width in (390,768,1440):
            page.set_viewport_size({'width':width,'height':850})
            page.goto(print_url(base,FIRST))
            page.wait_for_function("!document.querySelector('#print-button').disabled")
            assert page.evaluate('document.documentElement.scrollWidth') == width
            page.screenshot(path=output/f'preview-{width}.png',full_page=True)
        page.goto(f'{base}/episodios.html?episode={FIRST}&lang=es&view=calendario&year=2019')
        button=page.get_by_role('link',name='Imprimir episodio')
        button.wait_for()
        button.click()
        page.wait_for_function("!document.querySelector('#print-button').disabled")
        page.evaluate('window.print = () => { window.printCalled = true }')
        page.get_by_role('button',name='Imprimir / Guardar PDF').click()
        assert page.evaluate('window.printCalled')
        page.get_by_role('link',name='Volver al episodio').click()
        page.locator('#reader[open]').wait_for()
        assert FIRST in page.url
        assert parse_qs(urlsplit(page.url).query).get('year') == ['2019']
        page.goto(f'{base}/episodios.html?episode={VIDEO}&lang=es')
        page.locator('#reader[open]').wait_for()
        page.get_by_role('link',name='Imprimir episodio').click()
        page.wait_for_function("!document.querySelector('#print-button').disabled")
        assert page.get_by_text('Escanea para verla.',exact=True).is_visible()
        assert page.locator('.print-panel').count()==1
        chromium.close()
        if args.webkit:
            safari=playwright.webkit.launch(executable_path=args.webkit)
            tab=safari.new_page(viewport={'width':390,'height':844})
            tab.route('https://fonts.googleapis.com/**',lambda route:route.abort())
            tab.goto(print_url(base,SPECIAL))
            tab.wait_for_function("!document.querySelector('#print-button').disabled")
            assert tab.locator('.print-sheet').count()==3
            assert tab.evaluate('document.documentElement.scrollWidth') == 390
            tab.screenshot(path=output/'webkit-mobile-special.png',full_page=True)
            safari.close()
    print('PASS: order, page breaks, official QR codes, mobile/tablet/desktop, reader, print, unavailable and video behavior.')
    server.shutdown()

if __name__=='__main__':
    main()
