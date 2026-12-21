(() => {
  const root = document.documentElement;
  const stage = document.querySelector('.home-greeting');
  const backdrop = stage?.querySelector('.home-greeting-backdrop');
  const mark = stage?.querySelector('.home-greeting-mark');
  const eye = stage?.querySelector('.home-greeting-eye');
  const leaf = stage?.querySelector('svg > path[fill="#607D3B"]');
  const target = document.querySelector('.site-header .brand img');
  const hero = document.querySelector('.hero');
  const footer = document.querySelector('.site-footer');
  const script = document.currentScript;
  if (!eye || !target || !hero || !footer || !script || !Element.prototype.animate) {
    delete root.dataset.homeGreeting;
    return;
  }
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const preferenceKey = 'mandarinita:home-wink-off';
  const readPreference = () => {
    try { return localStorage.getItem(preferenceKey) === '1'; }
    catch { return false; }
  };
  let winkOff = readPreference();
  const skipWink = () => winkOff || reduced.matches;
  const duration = { fill:390, wink:790, retract:415, dock:515, impact:225, reveal:295 };
  let animations = [];
  let run = 0;
  let fail;
  let quietScrollUntil=0;
  function clean() {
    run++;
    clearTimeout(fail);
    delete root.dataset.homeGreeting;
    animations.forEach(animation=>animation.cancel());
    animations=[];
    backdrop.style.clipPath='';
    backdrop.hidden=false;
    mark.removeAttribute('style');
  }
  async function play(replay=false) {
    if (skipWink() || document.hidden || !target.getClientRects().length
      || document.body.classList.contains('hero-only-preview')
      || (!replay && (location.hash || window.scrollY>8))) return clean();
    clean();
    const sequence=run;
    // Footer replay may still have native scroll momentum. Pointer, wheel and
    // keyboard still interrupt; ignore the inertial and programmatic scroll events.
    quietScrollUntil=replay?performance.now()+duration.fill+350:0;
    root.dataset.homeGreeting='filling';
    fail=setTimeout(clean,3200);
    try {
      // The crest is an opaque SVG edge. Only the water moves, not the page.
      const fill=backdrop.animate([
        {transform:'translateY(calc(100% + 72px))'},
        {transform:'translateY(0)'}
      ],{duration:duration.fill,easing:'cubic-bezier(.48,.08,.24,1)',fill:'both'});
      animations.push(fill);
      await fill.finished;
    } catch { if(sequence===run)clean(); return; }
    if(sequence!==run)return;
    if(replay && scrollY>0){
      quietScrollUntil=Math.max(quietScrollUntil,performance.now()+200);
      window.scrollTo({top:0,behavior:'instant'});
    }
    // Keep the banner in layout, but hold back its orange until the impact.
    root.dataset.homeGreeting='playing';
    const large=mark.getBoundingClientRect(), dock=target.getBoundingClientRect();
    const endScale=Math.min(dock.width/405,dock.height/151);
    const endX=dock.left+(dock.width-405*endScale)/2;
    const endY=dock.top+(dock.height-151*endScale)/2;
    if(!large.width||!endScale||endY<-10||endX+120*endScale>innerWidth)return clean();
    const startScale=large.width/120;
    Object.assign(mark.style,{width:'120px',height:'151px',left:'0px',top:'0px'});
    const transform=(x,y,s)=>'translate3d('+x+'px,'+y+'px,0) scale('+s+')';
    const first=transform(large.left,large.top,startScale);
    const last=transform(endX,endY,endScale);
    mark.style.transform=first;

    // Close the eye while the official smile has the entire orange screen.
    const wink=eye.animate([
      {transform:'scaleY(1)',offset:0},
      {transform:'scaleY(1)',offset:.29},
      {transform:'scaleY(.13)',offset:.46},
      {transform:'scaleY(.13)',offset:.59},
      {transform:'scaleY(1)',offset:.78},
      {transform:'scaleY(1)',offset:1}
    ],{duration:duration.wink,easing:'ease-in-out'});
    animations.push(wink);
    void wink.finished.then(()=>{
      if(sequence!==run)return;
      const centerX=large.left+60.5*startScale,centerY=large.top+100.452*startScale;
      const edge=Math.hypot(Math.max(centerX,innerWidth-centerX),Math.max(centerY,innerHeight-centerY))+2;
      const ellipse=(x,y)=>`ellipse(${x}px ${y}px at ${centerX}px ${centerY}px)`;
      // Both shapes are opaque. The last oval fits inside the original orange fruit
      // path, so we can lift the clipped viewport without a fade or color shift.
      const retract=backdrop.animate([
        {clipPath:ellipse(edge,edge),offset:0,easing:'cubic-bezier(.52,.06,.65,.92)'},
        {clipPath:ellipse(73*startScale,73*startScale),offset:.73,easing:'ease-out'},
        {clipPath:ellipse(44*startScale,32*startScale),offset:1}
      ],{duration:duration.retract,fill:'both'});
      animations.push(retract);
      if(leaf)animations.push(leaf.animate([
        {opacity:0,offset:0},{opacity:0,offset:.40},{opacity:1,offset:.9},{opacity:1,offset:1}
      ],{duration:duration.retract,easing:'ease-in-out',fill:'both'}));
      return retract.finished;
    }).then(()=>{
      if(sequence!==run)return;
      backdrop.hidden=true;
      // A quadratic arc approaches the actual logo from a little above, not a
      // direct diagonal. Timing is applied over the arc so it eases at both ends.
      const controlX=large.left+(endX-large.left)*.62;
      const controlY=Math.min(large.top,endY)-Math.min(110,innerHeight*.14);
      const frames=Array.from({length:21},(_,index)=>{
        const t=index/20,u=1-t;
        return {offset:t,transform:transform(
          u*u*large.left+2*t*u*controlX+t*t*endX,
          u*u*large.top+2*t*u*controlY+t*t*endY,
          startScale+(endScale-startScale)*t
        )};
      });
      frames[0].transform=first;
      frames[frames.length-1].transform=last;
      const dockMotion=mark.animate(frames,{duration:duration.dock,easing:'cubic-bezier(.58,.09,.23,1)',fill:'both'});
      animations.push(dockMotion);
      return dockMotion.finished;
    }).then(()=>{
      if(sequence!==run)return;
      // Swap the overlay out only when it sits exactly on the real mark.
      // The existing header logo takes the impact without moving its layout box.
      mark.style.visibility='hidden';
      const origin='15% 65%';
      const impact=target.animate([
        {transform:'translate(0,0) scale(1)',transformOrigin:origin,offset:0,easing:'ease-out'},
        {transform:'translate(2px,1px) scale(.956,.94)',transformOrigin:origin,offset:.28,easing:'ease-in-out'},
        {transform:'translate(-.5px,0) scale(1.017,1.012)',transformOrigin:origin,offset:.65,easing:'ease-in-out'},
        {transform:'translate(0,0) scale(1)',transformOrigin:origin,offset:1}
      ],{duration:duration.impact});
      animations.push(impact);
      return impact.finished;
    }).then(()=>{
      if(sequence!==run)return;
      root.dataset.homeGreeting='reveal';
      const reveal=hero.animate([
        {clipPath:'inset(0 0 100% 0)'},
        {clipPath:'inset(0 0 0% 0)'}
      ],{duration:duration.reveal,easing:'cubic-bezier(.22,.72,.26,1)',fill:'both'});
      animations.push(reveal);
      return reveal.finished;
    }).then(()=>{
      if(sequence===run)clean();
    }).catch(()=>{
      if(sequence===run)clean();
    });
  }
  for(const event of ['pointerdown','keydown','wheel','scroll','resize','pagehide'])
    window.addEventListener(event,()=>{
      if(event==='scroll' && performance.now()<quietScrollUntil)return;
      if(root.dataset.homeGreeting)clean();
    },{passive:true,capture:true});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)clean();});
  if(root.dataset.homeGreeting==='opening')play(location.hash==='#inicio');
  window.addEventListener('pageshow',event=>{if(event.persisted)play(location.hash==='#inicio');});
  for(const link of document.querySelectorAll('a.brand[href$="#inicio"], a.footer-logo[href$="#inicio"]')){
    link.addEventListener('click',event=>{
      if(skipWink() || event.defaultPrevented || event.button!==0 ||
        event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)return;
      if(location.hash && location.hash!=='#inicio')history.pushState(null,'',location.pathname+location.search);
      event.preventDefault();
      play(true);
    });
  }

  const style=document.createElement('link');
  style.rel='stylesheet';
  style.href=new URL('home-greeting.css?v=20261215-wink-switch',script.src);
  style.onload=()=>{
    const replay=document.createElement('button');
    replay.type='button';
    replay.className='home-greeting-replay';
    replay.innerHTML='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 10a9 9 0 1 1 2 8m-2-8V4m0 6h6"/></svg><span></span>';
    replay.onclick=()=>play(true);
    const controls=document.createElement('div');
    controls.className='home-greeting-controls';
    const label=document.createElement('label');
    label.className='home-greeting-switch';
    const toggle=document.createElement('input');
    toggle.type='checkbox';
    toggle.setAttribute('role','switch');
    const track=document.createElement('span');
    track.className='home-greeting-switch-track';
    track.setAttribute('aria-hidden','true');
    const caption=document.createElement('span');
    label.append(toggle,track,caption);
    const systemNote=document.createElement('span');
    systemNote.className='home-greeting-system-note';
    systemNote.id='home-greeting-system-note';
    toggle.setAttribute('aria-describedby',systemNote.id);
    const update=()=>{
      const en=root.lang.startsWith('en');
      replay.hidden=skipWink();
      replay.querySelector('span').textContent=en?'Replay the wink':'Ver el guiño otra vez';
      toggle.checked=winkOff;
      caption.textContent=en?'Turn off the wink':'Desactivar el guiño';
      systemNote.hidden=!reduced.matches;
      systemNote.textContent=en?'Your device requests reduced motion.':'Tu dispositivo tiene activado «Reducir movimiento».';
      if(skipWink())clean();
    };
    toggle.addEventListener('change',()=>{
      winkOff=toggle.checked;
      try { localStorage.setItem(preferenceKey,winkOff?'1':'0'); } catch {}
      update();
    });
    window.addEventListener('storage',event=>{
      if(event.key!==preferenceKey&&event.key!==null)return;
      winkOff=readPreference();
      update();
    });
    controls.append(replay,label,systemNote);
    footer.append(controls);
    update();
    reduced.addEventListener('change',update);
    new MutationObserver(update).observe(root,{attributes:true,attributeFilter:['lang']});
  };
  document.head.append(style);
})();
