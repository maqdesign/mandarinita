"""Real lettering tool, clipboard, canvas JPG and vector SVG without any production writes."""
import mimetypes
import os
from pathlib import Path
from xml.etree import ElementTree
from urllib.parse import urlparse,unquote
from playwright.sync_api import expect,sync_playwright

ROOT=Path(__file__).resolve().parents[1]
TITLE="Formato QA"

def exercise(browser,width,height):
    ctx=browser.new_context(viewport={"width":width,"height":height},is_mobile=width<600,has_touch=width<1000,service_workers="block",accept_downloads=True)
    page=ctx.new_page();errors=[];writes=[]
    page.set_default_timeout(9000)
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.add_init_script("""(()=>{
        window.inkCalls=[];
        const orig=CanvasRenderingContext2D.prototype.fillText;
        CanvasRenderingContext2D.prototype.fillText=function(text,...args){
            window.inkCalls.push({text,font:this.font});
            return orig.call(this,text,...args);
        };
    })()""")
    def serve(r):
        req=r.request;u=urlparse(req.url)
        if u.scheme in ("blob","data"):return r.continue_()
        if req.method!="GET":writes.append(u.path);return r.abort()
        if u.hostname!="taller.test":return r.abort()
        if u.path=="/api/auth/session":return r.fulfill(json={"configured":False,"user":None})
        if u.path.startswith("/api/"):return r.fulfill(status=503,json={"error":"Fixture"})
        f=ROOT/("editor.html" if u.path=="/editor" else unquote(u.path).lstrip("/"))
        return r.fulfill(path=f,content_type=mimetypes.guess_type(f)[0] or "application/octet-stream") if f.is_file() else r.fulfill(status=404)
    ctx.route("**/*",serve)
    page.goto("https://taller.test/editor")
    page.locator("#new-project").click()
    page.locator('[data-content-type="design"]').click()
    page.locator('[data-design-template="post"]').click()
    page.locator("#project-title").fill(TITLE)
    page.locator("#show-speech-library").click()
    page.locator('[data-speech-kind="dialogue"]').click()
    bubble=page.locator(".artboard-canvas .bubble-dialogue").first
    direct=bubble.locator("textarea")
    direct.fill("negra cursiva raya")
    direct.press("Tab")
    pane=page.locator("#inspector-panel")
    if width<1000 and not pane.evaluate("el=>el.classList.contains('open')"):
        page.locator("#mobile-properties").click()
    action=page.locator("#p-bubble-lettering")
    action.click()
    dialog=page.get_by_role("dialog",name="Texto del globo")
    editor=dialog.get_by_role("textbox",name="Texto del globo")
    expect(editor).to_have_text("negra cursiva raya")
    def select(a,b):
        editor.evaluate("""(el,[a,b])=>{
          const w=document.createTreeWalker(el,NodeFilter.SHOW_TEXT),r=document.createRange();
          let n, i=0, first=false;
          while(n=w.nextNode()){
            if(!first&&a<=i+n.length){r.setStart(n,a-i);first=true;}
            if(b<=i+n.length){r.setEnd(n,b-i);break;}
            i+=n.length;
          }
          el.focus();const s=getSelection();s.removeAllRanges();s.addRange(r);
        }""",[a,b])
    def use_mark(name):
        button=dialog.get_by_role("button",name=name)
        if width<1000:button.tap()
        else:button.click()
    select(0,5)
    use_mark("Negrita")
    select(6,13)
    use_mark("Cursiva")
    select(14,18)
    use_mark("Subrayado")
    expect(editor.locator(".bubble-mark-1")).to_have_text("negra")
    expect(editor.locator(".bubble-mark-2")).to_have_text("cursiva")
    expect(editor.locator(".bubble-mark-4")).to_have_text("raya")
    select(18,18)
    editor.press("Enter")
    editor.press_sequentially("Mando")
    assert editor.evaluate("el=>el.textContent")=="negra cursiva raya\nMando",repr(editor.evaluate("el=>el.textContent"))
    dialog.get_by_role("button",name="Aplicar al globo").click()
    expect(dialog).to_be_hidden()
    def persisted():
        return page.evaluate("""()=>{
          const row=JSON.parse(localStorage.getItem('mandarinita-editor-projects-v1'))[0];
          return JSON.parse(localStorage.getItem('mandarinita-editor-project-v1:'+row.id)).panels[0].items.find(i=>i.type==='bubble');
        }""")
    assert persisted()["text"]=="negra cursiva raya\nMando"
    assert persisted()["textMarks"]==[{"start":0,"end":5,"flags":1},{"start":6,"end":13,"flags":2},{"start":14,"end":18,"flags":4}],persisted()
    expect(bubble.locator(".bubble-rich-lettering .bubble-mark-1")).to_have_text("negra")
    expect(bubble.locator(".bubble-rich-lettering .bubble-mark-2")).to_have_text("cursiva")
    expect(bubble.locator(".bubble-rich-lettering .bubble-mark-4")).to_have_text("raya")
    action.evaluate("el=>el.click()")
    select(0,5)
    use_mark("Negrita")
    dialog.get_by_role("button",name="Cancelar").click()
    assert persisted()["textMarks"][0]["flags"]==1
    page.locator("#undo").evaluate("el=>el.click()")
    assert "textMarks" not in persisted()
    page.locator("#redo").evaluate("el=>el.click()")
    assert persisted()["textMarks"][1]["flags"]==2
    if width<1000 and pane.evaluate("el=>el.classList.contains('open')"):
        page.locator("#close-inspector").evaluate("el=>el.click()")
    page.evaluate("window.inkCalls.length=0")
    page.locator("#preview-export").click()
    preview=page.locator('#export-preview-dialog[open] #export-preview-pages img').first
    expect(preview).to_be_visible()
    assert preview.evaluate("img=>img.decode().then(()=>img.naturalWidth)")>=1000
    calls=page.evaluate("window.inkCalls")
    assert any(c["text"]=="negra" and ("700" in c["font"] or "bold" in c["font"]) for c in calls),calls[-20:]
    assert any(c["text"]=="cursiva" and "italic" in c["font"] for c in calls),calls[-20:]
    page.locator("#export-preview-close").click()
    if width>=1000:
        with page.expect_download() as d:page.locator("#export-vector").click()
        svg=ElementTree.fromstring(d.value.path().read_text())
        ns={"s":"http://www.w3.org/2000/svg"}
        group=svg.find(".//s:g[@class='bubble-rich-export']",ns)
        assert group is not None
        assert any(n.text=="negra" and n.get("font-weight")=="700" for n in group.findall("s:text",ns))
        assert any(n.text=="cursiva" and n.get("font-style")=="italic" for n in group.findall("s:text",ns))
        assert len(group.findall("s:rect",ns))==1
    page.reload()
    page.get_by_role("button",name="Abrir "+TITLE).click()
    expect(bubble.locator(".bubble-rich-lettering .bubble-mark-4")).to_have_text("raya")
    assert not errors and not writes,(errors,writes)
    print(width,height,"N/C/S, edición, cancelar, historial, JPG/SVG y persistencia: OK",flush=True)
    ctx.close()

if __name__=="__main__":
    with sync_playwright() as p:
        b=p.webkit.launch(executable_path=os.environ.get("WEBKIT_EXECUTABLE"))
        for size in [(390,844),(820,1180),(1440,900)]:exercise(b,*size)
