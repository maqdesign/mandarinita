from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect
import sys,os
root=Path(__file__).resolve().parent.parent
def serve(p):
    def route(r):
        rel=urlparse(r.request.url).path.lstrip('/')
        f=(root/rel).resolve()
        assert f.is_relative_to(root)
        if f.is_file(): r.fulfill(path=f)
        else: r.fulfill(status=404)
    p.route('http://mandarinita.local/**',route)
with sync_playwright() as pw:
  for name in os.getenv('ANIM_ENGINES','chromium,webkit').split(','):
    eng=getattr(pw,name)
    b=eng.launch(executable_path=(os.getenv('ANIM_CHROMIUM_EXECUTABLE') if name=='chromium' else os.getenv('ANIM_WEBKIT_EXECUTABLE')),args=(['--no-sandbox'] if name=='chromium' else []))
    for w,h in [(390,844),(1024,768),(1440,900)]:
      p=b.new_page(viewport={'width':w,'height':h},has_touch=w<1100)
      p.add_init_script('''window.testBlobs=new Map();const create=URL.createObjectURL.bind(URL);URL.createObjectURL=blob=>{const url=create(blob);window.testBlobs.set(url,blob);return url;};''')
      serve(p)
      errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
      p.goto('http://mandarinita.local/prototypes/animatic/letra.html')
      a=lambda k: p.locator('[data-a="'+k+'"]')
      expect(a('sample')).to_be_enabled();a('sample').click()
      expect(p.locator('[data-clip="sound:audio"]')).to_be_visible(timeout=15000)
      expect(p.locator('[data-lane=panel] [data-clip]')).to_have_count(3)
      expect(p.locator('[data-lane=panel] [data-panel-thumb]')).to_have_count(3)
      expect(p.locator('[data-lane=sound] > canvas')).to_be_visible()
      assert p.locator('.anim-dialog').evaluate('(el)=>el.scrollWidth<=el.clientWidth+1')
      def edge(clip,k):return p.locator(f'[data-clip="{clip}"] [data-edge={k}]')
      def x(clip):return float(p.locator(f'[data-clip="{clip}"]').evaluate('(el)=>parseFloat(el.style.left)'))
      def seek(t):a('audio').evaluate(f'el=>el.currentTime={t}');p.wait_for_timeout(100)
      def drag(control,delta):
        control.scroll_into_view_if_needed()
        box=control.bounding_box();xp=box['x']+box['width']/2;yp=box['y']+box['height']/2
        p.mouse.move(xp,yp);p.mouse.down();p.mouse.move(xp+delta,yp,steps=6);p.mouse.up();p.wait_for_timeout(100)
      p.wait_for_timeout(450)
      old=x('panel:b')
      drag(edge('panel:b','left'),18);assert x('panel:b')>old
      for label,k in [('Deshacer','board-undo'),('Rehacer','board-redo')]:
        ref=p.get_by_role('button',name=label,exact=True)
        assert ref.inner_text()==''
        expect(ref.locator('svg[aria-hidden=true]')).to_have_count(1)
        size=ref.bounding_box();assert size['width']>=44 and size['height']>=44
      moved=x('panel:b')
      a('board-undo').click();p.wait_for_timeout(70);assert abs(x('panel:b')-old)<.01
      expect(a('board-redo')).to_be_enabled()
      (a('board-redo').tap if w<1100 else a('board-redo').click)()
      p.wait_for_timeout(70);assert abs(x('panel:b')-moved)<.01
      a('board-undo').click();p.wait_for_timeout(70);assert abs(x('panel:b')-old)<.01
      seek(1.5);a('board-fade').click()
      expect(p.locator('[data-clip="fade:0"]')).to_be_visible()
      old=x('fade:0');edge('fade:0','move').press('Shift+ArrowRight')
      for _ in range(20):
        if x('fade:0')>old: break
        p.wait_for_timeout(80)
      assert x('fade:0')>old,(old,x('fade:0'),a('status').text_content(),errors)
      seek(2.55);assert float(a('film-fade').evaluate('el=>el.style.opacity'))>.8
      p.locator('[data-pane=text]').click();a('import').click();seek(2);a('next').click()
      expect(p.locator('[data-clip="lyric:0"]')).to_be_visible()
      old=x('lyric:0');drag(edge('lyric:0','move'),18);assert x('lyric:0')>old,(old,x('lyric:0'),a('status').text_content(),errors)
      a('board-title').click();a('titles').locator('input[type=text]').fill('PLOP')
      expect(p.locator('[data-clip="title:0"]')).to_be_visible()
      edge('range:take','left').press('Shift+ArrowRight')
      expect(a('export-scope')).to_have_value('clip')
      expect(a('clip-start')).to_have_value('0.5')
      origLyric=x('lyric:0')
      expect(p.locator('[data-clip="sound:audio"]')).to_be_visible()
      edge('sound:audio','right').press('Shift+ArrowLeft')
      expect(a('play')).to_be_enabled(timeout=10000)
      edge('sound:audio','move').press('Shift+ArrowRight')
      for _ in range(50):
        if x('sound:audio')>3: break
        p.wait_for_timeout(100)
      assert x('sound:audio')>3
      expect(a('play')).to_be_enabled(timeout=10000)
      wave=a('audio').evaluate('''async audio=>{
        const b=await window.testBlobs.get(audio.src).arrayBuffer(),v=new DataView(b);
        const rate=v.getUint32(24,true), channels=v.getUint16(22,true);
        const power=(start,duration)=>{let max=0;for(let i=start;i<start+duration;i++)max=Math.max(max,Math.abs(v.getInt16(44+i*2*channels,true)));return max;};
        return [power(0,rate/3),power(rate/2,rate/3)];
      }''')
      assert wave[0]==0 and wave[1]>100, wave
      assert x('lyric:0')==origLyric
      a('board-zoom').click()
      assert a('board').evaluate('(el)=>el.scrollWidth>el.clientWidth')
      if w in (390,1440):
        a('board-zoom').click();a('board').scroll_into_view_if_needed()
        p.screenshot(path=f'/tmp/mand-timeline/board-{w}.png')
      p.reload();expect(p.locator('[data-clip="title:0"]')).to_be_visible()
      expect(a('clip-start')).to_have_value('0.5')
      for _ in range(40):
        restored=a('audio').evaluate("el=>el.readyState>=1&&window.testBlobs.get(el.src)?.name==='audio-montaje.wav'")
        if restored: break
        p.wait_for_timeout(150)
      assert restored
      assert x('sound:audio')>3
      assert not errors,errors
      print('PASS',name,w,h,flush=True)
      p.close()
    b.close()
