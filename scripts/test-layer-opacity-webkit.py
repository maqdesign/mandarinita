"""The layer slider is live, undoable, and matches the exported composite."""
import mimetypes, os
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect
root=Path(__file__).resolve().parents[1]
with sync_playwright() as pw:
    b=pw.webkit.launch(executable_path=os.environ.get('WEBKIT_EXECUTABLE'))
    for label,opt in [('iPad window',dict(viewport=dict(width=1100,height=650),has_touch=True)),('desktop',dict(viewport=dict(width=1440,height=900)))]:
        c=b.new_context(**opt,service_workers='block')
        def serve(route):
            u=urlparse(route.request.url)
            if u.scheme in ('data','blob'):return route.continue_()
            if u.hostname!='mandarinita.art':return route.abort()
            if u.path=='/api/auth/session':return route.fulfill(json={'configured':False,'user':None})
            if u.path.startswith('/api/'):return route.fulfill(status=503,json={'error':'Synthetic only'})
            f=root/('editor.html' if u.path in ('/','/editor') else u.path.lstrip('/'))
            if f.is_file():return route.fulfill(path=str(f),content_type=mimetypes.guess_type(f)[0] or 'application/octet-stream')
            return route.fulfill(status=404)
        c.route('**/*',serve)
        p=c.new_page()
        errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.goto('https://mandarinita.art/editor')
        p.locator('#new-project').click()
        if p.locator('[data-content-type="episode"]').is_visible():p.locator('[data-content-type="episode"]').click()
        p.locator('[data-template="carousel"]').click()
        p.locator('#episode-template-form button[type="submit"]').click()
        p.evaluate("""() => {
          const key=Object.keys(localStorage).find(k=>k.startsWith('mandarinita-editor-project-v1:'));
          const project=JSON.parse(localStorage.getItem(key));
          const svg='<svg xmlns="http://www.w3.org/2000/svg" width="200" height="280"><rect width="200" height="280" fill="#e00000"/></svg>';
          project.panels[0].items=[{id:'alpha-fixture',type:'image',category:'character',name:'Imagen de prueba',src:'data:image/svg+xml;base64,'+btoa(svg),x:500,y:200,w:200,h:280,rotation:0,locked:false}];
          localStorage.setItem(key,JSON.stringify(project));
          sessionStorage.setItem('opacity-fixture',key);
        }""")
        p.reload()
        p.locator('.project-card-main').first.click()
        p.locator('#stage .placed[data-id="alpha-fixture"]').evaluate('el=>el.click()')
        opacity=p.locator('#p-opacity')
        expect(opacity).to_have_value('100')
        opacity.evaluate("""s=>{s.value=50;s.dispatchEvent(new Event('input',{bubbles:true}));}""")
        expect(p.locator('#p-opacity-value')).to_have_text('50 %')
        expect(p.locator('#stage .placed[data-id="alpha-fixture"] > img')).to_have_css('opacity','0.5')
        expect(p.locator('#stage .panel-continuation-copy[data-source-id="alpha-fixture"] > img').first).to_have_css('opacity','0.5')
        opacity.dispatch_event('change')
        assert p.evaluate("JSON.parse(localStorage.getItem(sessionStorage.getItem('opacity-fixture'))).panels[0].items[0].opacity")==50
        p.locator('#undo').evaluate('b=>b.click()')
        expect(p.locator('#stage .placed[data-id="alpha-fixture"] > img')).to_have_css('opacity','1')
        p.locator('#redo').evaluate('b=>b.click()')
        expect(p.locator('#stage .placed[data-id="alpha-fixture"] > img')).to_have_css('opacity','0.5')
        p.locator('#preview-export').evaluate('b=>b.click()')
        expect(p.locator('#export-preview-pages .export-preview-page')).to_have_count(4,timeout=15000)
        for card,ratio in [(0,.90),(1,.08)]:
            art=p.locator('#export-preview-pages .export-preview-page img').nth(card)
            color=art.evaluate("""async (img,x)=>{
              await img.decode();const cv=document.createElement('canvas');cv.width=img.naturalWidth;cv.height=img.naturalHeight;
              const ctx=cv.getContext('2d');ctx.drawImage(img,0,0);
              return [...ctx.getImageData(Math.floor(cv.width*x),Math.floor(cv.height*.45),1,1).data];
            }""",ratio)
            assert abs(color[0]-240)<=5 and abs(color[1]-128)<=5 and abs(color[2]-128)<=5,color
        p.locator('#export-preview-close').click()
        p.locator('#stage .placed[data-id="alpha-fixture"]').evaluate('el=>el.click()')
        p.locator('#p-object-shadow').select_option('floating')
        expect(p.locator('#stage .placed[data-id="alpha-fixture"] > .object-shadow')).to_have_css('opacity','0.275')
        opacity.evaluate("s=>{s.value=0;s.dispatchEvent(new Event('input',{bubbles:true}));s.dispatchEvent(new Event('change',{bubbles:true}));}")
        expect(p.locator('#stage .placed[data-id="alpha-fixture"] > img')).to_have_css('opacity','0')
        expect(p.locator('#stage .placed[data-id="alpha-fixture"] > .move-handle')).to_be_visible()
        assert not errors,errors
        print('Layer opacity, continuation, history, JPG and selection verified:',label,flush=True)
        c.close()
