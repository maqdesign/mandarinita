"""Continuity: long bubble tails alone cross the correct edge in DOM and JPG preview."""
import mimetypes
import os
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import expect, sync_playwright

ROOT=Path(__file__).resolve().parents[1]

def run(browser,width,height):
    ctx=browser.new_context(viewport={"width":width,"height":height},has_touch=width<1200,
        is_mobile=width<600,service_workers="block")
    page=ctx.new_page(); errors=[]; writes=[]
    page.set_default_timeout(9000)
    page.on("pageerror",lambda e:errors.append(str(e)))
    def serve(r):
        q=r.request; u=urlparse(q.url)
        if u.scheme in ("blob","data"):return r.continue_()
        if q.method!="GET":writes.append(u.path);return r.abort()
        if u.hostname!="taller.test":return r.abort()
        if u.path=="/api/auth/session":return r.fulfill(json={"configured":False,"user":None})
        if u.path.startswith("/api/"):return r.fulfill(status=503,json={"error":"Fixture"})
        f=ROOT/("editor.html" if u.path=="/editor" else u.path.lstrip("/"))
        return r.fulfill(path=f,content_type=mimetypes.guess_type(f)[0] or "application/octet-stream") if f.is_file() else r.fulfill(status=404)
    ctx.route("**/*",serve)
    page.goto("https://taller.test/editor")
    page.locator("#new-project").click()
    page.locator('[data-content-type="episode"]').click()
    page.locator('[data-template="carousel"]').click()
    page.locator('#episode-template-form button[type="submit"]').click()
    page.locator("#project-title").fill("Cruce de cola QA")
    page.locator("#back-home").click()
    page.evaluate("""()=>{
      const index=JSON.parse(localStorage.getItem('mandarinita-editor-projects-v1'))[0];
      const key='mandarinita-editor-project-v1:'+index.id,draft=JSON.parse(localStorage.getItem(key));
      const bubble=(id,fields)=>({id,type:'bubble',kind:'dialogue',name:id,shape:'oval',bubbleGeometry:'contour',
        w:130,h:80,text:'Fuera de cuadro',fontSize:17,tail:true,tailAngle:0,tailLength:260,
        tailStyle:'serpentine',tailCurve:62,...fields});
      for(const p of draft.panels){p.backgroundColor='#EDBB71';p.items=[];}
      draft.exportStyle='bleed'; draft.active=1;draft.selected=null;
      draft.panels[1].items=[
        bubble('derecha',{x:315,y:180}),
        bubble('izquierda',{x:155,y:393,flipX:true,rotation:12}),
        bubble('no-cruza',{x:292,y:510,tailAngle:90,tailLength:205})
      ];
      localStorage.setItem(key,JSON.stringify(draft));
    }""")
    page.reload()
    page.get_by_role("button",name="Abrir Cruce de cola QA").click()
    def panel(i):return page.locator(f'.artboard-canvas[data-panel-index="{i}"]')
    def incoming(i,id):return panel(i).locator(f'.panel-continuation-copy[data-source-id="{id}"]')
    def uses_same_path(id,dest):
        original=panel(1).locator(f':scope > .placed[data-id="{id}"] .bubble-tail-svg path')
        copy=incoming(dest,id).locator('.bubble-tail-svg path')
        expect(copy).to_have_attribute("d",original.get_attribute("d"))
        assert incoming(dest,id).evaluate("el=>el.parentElement.getAttribute('aria-hidden')")=="true"
    uses_same_path("derecha",2)
    uses_same_path("izquierda",0)
    assert incoming(0,"derecha").count()==incoming(2,"izquierda").count()==incoming(2,"no-cruza").count()==0
    assert panel(2).locator(':scope > .placed').count()==0
    def verify_jpg(right, left):
        page.locator('#preview-export').click()
        photos=page.locator('#export-preview-dialog #export-preview-pages img')
        expect(photos).to_have_count(4)
        # Count white pixels near the receiving edges. Neither receiving
        # panel has an editable item; the only white here must be tail.
        scoring="""async (img,side)=>{
          await img.decode();
          const c=document.createElement('canvas');c.width=img.naturalWidth;c.height=img.naturalHeight;
          const ctx=c.getContext('2d'); ctx.drawImage(img,0,0);
          const x=side==='left'?0:Math.floor(c.width*.85),w=Math.floor(c.width*.15);
          const y=Math.floor(c.height*.17),h=Math.floor(c.height*.52);
          let n=0;const a=ctx.getImageData(x,y,w,h).data;
          for(let i=0;i<a.length;i+=4)if(a[i]>250&&a[i+1]>248&&a[i+2]>245)n++;
          return n;
        }"""
        a=photos.nth(2).evaluate(scoring,"left")
        b=photos.nth(0).evaluate(scoring,"right")
        assert (a>45)==right and (b>45)==left,(width,a,b,right,left)
        page.locator('#export-preview-close').click()
    verify_jpg(True,True)
    page.locator('#export-style').evaluate("""el=>{el.value='classic';el.dispatchEvent(new Event('change',{bubbles:true}));}""")
    expect(incoming(2,"derecha")).to_have_count(0)
    expect(incoming(0,"izquierda")).to_have_count(0)
    page.locator('#export-style').evaluate("""el=>{el.value='bleed';el.dispatchEvent(new Event('change',{bubbles:true}));}""")
    uses_same_path("derecha",2)
    # Edit the tail in place: the neighbouring pane updates without a reload.
    page.locator('[data-id="derecha"] textarea').evaluate("el=>el.click()")
    page.locator('#p-tail-length').evaluate("""el=>{el.value='24';el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));}""")
    expect(incoming(2,"derecha")).to_have_count(0)
    verify_jpg(False,True)
    # Add a second tail to the very same balloon and point it left.
    pane=page.locator('#inspector-panel')
    if width<1000 and not pane.evaluate("el=>el.classList.contains('open')"):
        page.locator('#mobile-properties').click()
    def slider(name,value):
        page.locator(name).evaluate("""(el,value)=>{el.value=value;el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));}""",value)
    slider('#p-tail-length',260)
    page.get_by_role('button',name='Añadir cola').click()
    expect(page.locator('#p-tail-select')).to_have_value('1')
    page.locator('#p-tail-style').select_option('serpentine')
    slider('#p-tail-angle',180)
    slider('#p-tail-length',550)
    uses_same_path('derecha',0)
    uses_same_path('derecha',2)
    page.locator('#p-tail-select').select_option('0')
    expect(page.locator('#p-tail-angle')).to_have_value('0')
    expect(page.locator('#p-tail-length')).to_have_value('260')
    page.locator('#p-tail-select').select_option('1')
    expect(page.locator('#p-tail-angle')).to_have_value('180')
    expect(page.locator('#p-tail-length')).to_have_value('550')
    page.get_by_role('button',name='Quitar esta cola').click()
    expect(incoming(0,'derecha')).to_have_count(0)
    uses_same_path('derecha',2)
    page.locator('#undo').evaluate('el=>el.click()')
    uses_same_path('derecha',0)
    uses_same_path('derecha',2)
    if width<1000 and pane.evaluate("el=>el.classList.contains('open')"):
        page.locator('#close-inspector').click()
    verify_jpg(True,True)
    page.reload()
    page.get_by_role("button",name="Abrir Cruce de cola QA").click()
    uses_same_path('derecha',0)
    uses_same_path('derecha',2)
    assert not writes and not errors,(writes,errors)
    ctx.close()
    print(width,height,"continuidad en ambos sentidos, JPG, varias colas, edición y persistencia sin duplicados: OK",flush=True)

if __name__=="__main__":
    with sync_playwright() as p:
        browser=p.webkit.launch(executable_path=os.environ.get("WEBKIT_EXECUTABLE"))
        for size in [(390,844),(820,1180),(1440,900)]:run(browser,*size)
