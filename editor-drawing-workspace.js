(() => {
  'use strict';
  const button = (icon, label, text='') => {
    const b=document.createElement('button');b.type='button';b.setAttribute('aria-label',label);
    b.title=label;b.innerHTML=icon+(text?'<span>'+text+'</span>':'');return b;
  };
  const edges=['top','right','bottom','left'];
  const labels={top:'Arriba',right:'Derecha',bottom:'Abajo',left:'Izquierda'};
  const grips='<svg viewBox="0 0 24 24" fill="currentColor" width="18" height="18" aria-hidden="true"><circle cx="9" cy="6" r="1.5"/><circle cx="15" cy="6" r="1.5"/><circle cx="9" cy="12" r="1.5"/><circle cx="15" cy="12" r="1.5"/><circle cx="9" cy="18" r="1.5"/><circle cx="15" cy="18" r="1.5"/></svg>';
  // The same docking control mounts on either existing ink workbar. Tools keep their actual handlers.
  function dock(bar, surface, defaultEdge='inline') {
    if(!bar||!surface||bar.dataset.dockReady)return;
    bar.dataset.dockReady='true';
    const grip=button(grips,'Mover herramientas de dibujo'), choices=document.createElement('div');
    grip.className='ink-dock-grip';grip.setAttribute('aria-expanded','false');choices.className='ink-dock-choices';choices.hidden=true;
    let placement=defaultEdge, active=null, suppressClick=false;
    function position() {
      if(placement==='inline'||bar.hidden||!bar.getClientRects().length)return;
      const r=surface.getBoundingClientRect();if(!r.width||!r.height)return;
      const horizontal=placement==='top'||placement==='bottom';
      // Use the full dialog width for an upper/lower bar, not the portrait paper width.
      bar.style.setProperty('--dock-width',Math.max(160,r.width-20)+'px');
      bar.style.setProperty('--dock-height',Math.max(80,r.height-18)+'px');
      const width=bar.offsetWidth,height=bar.offsetHeight;
      const x=horizontal?r.left+(r.width-width)/2:placement==='left'?r.left+8:r.right-width-8;
      const y=horizontal?(placement==='top'?r.top+8:r.bottom-height-8):r.top+(r.height-height)/2;
      bar.style.setProperty('--dock-x',Math.max(4,x)+'px');bar.style.setProperty('--dock-y',Math.max(4,y)+'px');
    }
    const options=[...edges,'inline'].map(where=>{
      const el=button('',where==='inline'?'Restablecer barra':labels[where],where==='inline'?'Original':labels[where]);
      el.onclick=()=>{move(where);show(false);grip.focus();};choices.append(el);return [where,el];
    });
    function show(open){choices.hidden=!open;grip.setAttribute('aria-expanded',String(open));if(open)options[0][1].focus();}
    function move(where) {
      placement=where;
      if(where==='inline')delete bar.dataset.inkDock;
      else bar.dataset.inkDock=where;
      bar.querySelectorAll('details[open]').forEach(d=>d.open=false);
      for(const [edge,el] of options)el.setAttribute('aria-pressed',String(edge===where));
      position();
    }
    bar.prepend(grip,choices);
    grip.onclick=()=>{if(suppressClick){suppressClick=false;return;}show(choices.hidden);};
    grip.onpointerdown=e=>{
      if(e.button!==0||!e.isPrimary)return;
      suppressClick=false;
      const r=bar.getBoundingClientRect();
      active={id:e.pointerId,x:e.clientX,y:e.clientY,l:r.left,t:r.top};
      grip.setPointerCapture?.(e.pointerId);
    };
    grip.onpointermove=e=>{
      if(active?.id!==e.pointerId)return;
      const dx=e.clientX-active.x,dy=e.clientY-active.y;
      if(!active.moved&&Math.hypot(dx,dy)<7)return;
      if(!active.moved){active.moved=true;show(false);bar.querySelectorAll('details[open]').forEach(d=>d.open=false);}
      bar.classList.add('ink-dock-dragging');
      bar.style.setProperty('--dock-x',Math.max(0,active.l+dx)+'px');
      bar.style.setProperty('--dock-y',Math.max(0,active.t+dy)+'px');
    };
    function end(e,commit) {
      if(active?.id!==e.pointerId)return;
      const moved=active.moved;active=null;
      bar.classList.remove('ink-dock-dragging');
      if(moved){
        suppressClick=true;
        const r=surface.getBoundingClientRect();
        const distances=[Math.abs(e.clientY-r.top),Math.abs(e.clientX-r.right),Math.abs(e.clientY-r.bottom),Math.abs(e.clientX-r.left)];
        move(commit?edges[distances.indexOf(Math.min(...distances))]:placement);
      }
    }
    grip.onpointerup=e=>end(e,true);
    grip.onpointercancel=grip.onlostpointercapture=e=>end(e,false);
    bar.addEventListener('keydown',e=>{
      if(e.key==='Escape'&&!choices.hidden){e.preventDefault();e.stopImmediatePropagation();show(false);grip.focus();}
    },true);
    bar.addEventListener('focusout',e=>{if(!bar.contains(e.relatedTarget))show(false);});
    const ro=new ResizeObserver(position);ro.observe(surface);ro.observe(bar);
    window.addEventListener('resize',position,{passive:true});
    window.addEventListener('scroll',position,{passive:true,capture:true});
    bar.addEventListener('taller-ink-reset',()=>move(defaultEdge));
    move(defaultEdge);
  }

  // Exposure math mirrors export: a drawing can occupy several FPS ticks.
  function makeFrameClock(frames,fps,exposure) {
    const ends=[];let span=0;
    for(const frame of frames){span+=exposure(frame);ends.push(span);}
    return {
      duration:span/fps,
      offsetAt(index){return (ends[Math.max(0,Math.min(ends.length,index))-1]||0)/fps;},
      indexAt(seconds){
        if(!span)return 0;
        const tick=Math.floor((Math.max(0,seconds)*fps)%span+1e-7)%span;
        return Math.max(0,ends.findIndex(end=>tick<end));
      }
    };
  }
  function frameTimeline({dimensions,frames,exposure,jump,begin,stop,seek}) {
    const el=document.createElement('section');el.className='cel-timeline';
    el.setAttribute('aria-label','Línea de tiempo de Papel cebolla');
    el.innerHTML=`<div class="cel-timeline-transport">
      <button type="button" data-tl="play" aria-label="Reproducir animación"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m8 5 11 7-11 7z"/><path d="M9 5v14m6-14v14"/></svg><span>Reproducir</span></button>
      <label class="cel-timeline-seek"><input data-tl="scrub" type="range" min="1" max="1" value="1" aria-label="Cabezal: ir a un fotograma"></label>
      <output data-tl="index" aria-hidden="true">1 / 1</output>
      <button type="button" data-tl="collapse" aria-expanded="true" aria-label="Ocultar miniaturas" title="Ocultar miniaturas"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></button>
    </div><div class="cel-timeline-rail" aria-label="Miniaturas de fotogramas"></div>`;
    const q=k=>el.querySelector('[data-tl="'+k+'"]'), rail=el.querySelector('.cel-timeline-rail');
    const drawer=window.MandarinitaAnimationCels?.makePainter();
    const thumbnailCache=new WeakMap();
    const [w,h]=dimensions;
    const makeImage=(frame,height,cache)=>{
      if(!frame||!drawer)return '';
      if(cache?.has(frame))return cache.get(frame);
      const surface=document.createElement('canvas');surface.height=height;surface.width=Math.max(1,Math.round(height*w/h));
      try{drawer(surface.getContext('2d'),surface.width,surface.height,frame);const uri=surface.toDataURL();cache?.set(frame,uri);return uri;}catch{return '';}
    };
    let entries=[], count=0, last=-1;
    const seen=typeof IntersectionObserver==='function'?new IntersectionObserver(changes=>{
      for(const entry of changes)if(entry.isIntersecting&&entry.target.isConnected){
        const img=entry.target.querySelector('img'),f=frames()[Number(entry.target.dataset.index)];
        if(img&&f&&!img.getAttribute('src')){const uri=makeImage(f,112,thumbnailCache);if(uri)img.src=uri;}
      }
    },{root:rail,rootMargin:'0px 96px'}):null;
    function create(k){
      const card=document.createElement('div'),btn=document.createElement('button'),img=document.createElement('img'),num=document.createElement('span'),held=document.createElement('small');
      btn.type='button';btn.className='cel-frame-thumb';btn.dataset.index=k;
      img.alt='';img.decoding='async';num.textContent=k+1;
      btn.append(img,num,held);btn.onclick=()=>jump(k);
      btn.addEventListener('keydown',event=>{
        const target=({ArrowLeft:k-1,ArrowRight:k+1,Home:0,End:frames().length-1})[event.key];
        if(target==null)return;
        event.preventDefault();jump(target);
        entries[Math.max(0,Math.min(entries.length-1,target))]?.btn.focus({preventScroll:true});
      });
      card.className='cel-frame-card';
      card.append(btn);
      return {card,btn,img,held,frame:null};
    }
    function show(index,{scroll=false,playing=false}={}) {
      const all=frames();
      if(count!==all.length){
        count=all.length;seen?.disconnect();
        entries=all.map((_,k)=>create(k));last=-1;
        rail.replaceChildren(...entries.map(x=>x.card));
        if(seen)for(const {btn} of entries)seen.observe(btn);
      }
      for(const [k,e] of entries.entries()){
        const f=all[k],n=exposure(f),changed=e.frame!==f;
        if(e.exposure!==n){e.exposure=n;e.btn.setAttribute('aria-label','Fotograma '+(k+1)+(n>1?', sostenido '+n+' cuadros':''));e.held.textContent=n>1?n+' f':'';}
        if(last<0||k===last||k===index){e.btn.setAttribute('aria-current',k===index?'true':'false');e.btn.tabIndex=k===index?0:-1;e.card.classList.toggle('is-current',k===index);}
        if(changed){e.frame=f;e.img.removeAttribute('src');seen?.unobserve(e.btn);seen?.observe(e.btn);}
        if(!seen&&changed){const uri=makeImage(f,112,thumbnailCache);if(uri)e.img.src=uri;}
      }
      last=index;
      const handle=q('scrub');handle.max=String(Math.max(1,all.length));handle.value=String(index+1);handle.disabled=all.length<2;
      handle.setAttribute('aria-valuetext','Fotograma '+(index+1)+' de '+all.length);
      q('index').textContent=(index+1)+' / '+all.length;
      const play=q('play');play.disabled=all.length<2;
      play.dataset.state=playing?'playing':'paused';
      play.setAttribute('aria-label',playing?'Pausar animación':'Reproducir animación');
      play.querySelector('span').textContent=playing?'Pausar':'Reproducir';
      if(scroll&&!rail.hidden){
        const btn=entries[index]?.btn;
        if(btn){
          const r=rail.getBoundingClientRect(),b=btn.getBoundingClientRect();
          if(b.left<r.left||b.right>r.right)rail.scrollLeft+=(b.left-r.left)-(r.width-b.width)/2;
        }
      }
    }
    q('scrub').oninput=e=>seek(Number(e.target.value)-1,false);
    q('scrub').onchange=e=>seek(Number(e.target.value)-1,true);
    q('play').onclick=()=>q('play').dataset.state==='playing'?stop():begin();
    function setCollapsed(hide){
      rail.hidden=hide;
      q('collapse').setAttribute('aria-expanded',String(!hide));
      const label=hide?'Mostrar miniaturas':'Ocultar miniaturas';
      q('collapse').setAttribute('aria-label',label);q('collapse').title=label;
      if(!hide)show(Number(q('scrub').value)-1,{scroll:true,playing:q('play').dataset.state==='playing'});
    }
    q('collapse').onclick=()=>setCollapsed(!rail.hidden);
    if(window.matchMedia?.('(max-width: 550px)').matches)setCollapsed(true);
    return {el,show,makeImage,dispose(){seen?.disconnect();el.remove();}};
  }

  // View-only preferences remain in this browser session, never in the animation track.
  const guidePreferences={enabled:true,previous:true,next:true,opacity:38,before:1,after:1};
  function guideLayers(frames,index,prefs){
    if(!prefs.enabled)return [];
    const layers=[];
    // Draw distant frames first; nearby outlines stay legible.
    for(let distance=3;distance>=1;distance--){
      if(prefs.previous&&distance<=prefs.before&&frames[index-distance])layers.push({frame:frames[index-distance],tint:'#df3b59',alpha:prefs.opacity/100/distance});
      if(prefs.next&&distance<=prefs.after&&frames[index+distance])layers.push({frame:frames[index+distance],tint:'#1598bd',alpha:prefs.opacity/100/distance});
    }
    return layers;
  }
  function openCel(bridge,{track,title,orientation,length,selectedFrame=0,background,onEdit,onExit,appearance}){
    const clone=structuredClone, clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
    const dimensions=orientation==='horizontal'?[711,400]:[400,711];
    const scene=track?.frames?.length?clone(track):{fps:12,frames:[{strokes:[]}]};
    let selected=clamp(selectedFrame,0,scene.frames.length-1), updating=false, studio=null, playing=false, ended=false, lastInk='';
    let replaying=false,animation=0,pendingSeek=0,visible=selected,timeline=null,preview=null;
    const previewCache=new WeakMap();
    const fps=[6,8,12,24].includes(scene.fps)?scene.fps:12;
    scene.fps=fps;
    const ui=document.createElement('div');ui.className='cel-studio-framebar';
    ui.innerHTML=`<div class="cel-studio-navigation" role="group" aria-label="Fotogramas">
      <button type="button" data-frame="previous" aria-label="Fotograma anterior">‹</button><output data-frame="count" aria-live="polite"></output>
      <button type="button" data-frame="next" aria-label="Fotograma siguiente">›</button><button type="button" data-frame="add" aria-label="Nuevo fotograma" title="Nuevo fotograma"><b aria-hidden="true">＋</b> <span>Nuevo</span></button><button type="button" data-frame="duplicate" aria-label="Duplicar fotograma" title="Duplicar fotograma"><b aria-hidden="true">⧉</b> <span>Duplicar</span></button>
    </div><div class="cel-studio-exposure" role="group" aria-label="Tiempo del fotograma">
      <button type="button" data-frame="shorter" aria-label="Acortar fotograma">−</button><output data-frame="hold"></output><button type="button" data-frame="longer" aria-label="Alargar fotograma">+</button>
      <label><select data-frame="fps" aria-label="Fotogramas por segundo"><option>6</option><option>8</option><option>12</option><option>24</option></select> fps</label>
    </div><div class="cel-studio-guides"><label class="cel-guide-master"><input type="checkbox" role="switch" data-frame="guides"> Guías</label><button type="button" data-frame="play" aria-label="Ver fotograma en el montaje"><svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M6 4l10 6-10 6z"/></svg> <span>Montaje</span></button></div>
      <div class="cel-studio-strip" data-frame="strip" role="group" aria-label="Ir a un fotograma"></div>
      <details class="cel-guide-settings"><summary>Configurar guías <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2"><path d="m9 18 6-6-6-6"/></svg></summary>
        <div class="cel-guide-panel">
          <label class="cel-guide-direction"><input type="checkbox" data-frame="before-enabled"><i class="cel-guide-swatch previous" aria-hidden="true"></i> Anteriores</label>
          <label><span class="cel-guide-label">Alcance anterior</span><select data-frame="before" aria-label="Número de fotogramas anteriores"><option>1</option><option>2</option><option>3</option></select></label>
          <label class="cel-guide-direction"><input type="checkbox" data-frame="after-enabled"><i class="cel-guide-swatch next" aria-hidden="true"></i> Siguientes</label>
          <label><span class="cel-guide-label">Alcance siguiente</span><select data-frame="after" aria-label="Número de fotogramas siguientes"><option>1</option><option>2</option><option>3</option></select></label>
          <label class="cel-guide-opacity">Opacidad <input data-frame="opacity" type="range" min="10" max="80" step="1"><output data-frame="opacity-value"></output></label>
          <p>Las guías son solo referencias; no se exportan.</p>
        </div>
      </details>`;
    const get=name=>ui.querySelector('[data-frame="'+name+'"]');
    const prefs=guidePreferences;
    for(const [key,value] of [['guides',prefs.enabled],['before-enabled',prefs.previous],['after-enabled',prefs.next]])get(key).checked=value;
    for(const [key,value] of [['before',prefs.before],['after',prefs.after],['opacity',prefs.opacity]])get(key).value=value;
    let stripSignature='';
    const active=()=>scene.frames[selected], exposure=f=>clamp(Math.trunc(Number(f?.hold)||1),1,96);
    const used=()=>scene.frames.reduce((sum,f)=>sum+exposure(f),0);
    const limit=(fps=scene.fps)=>Math.max(1,Math.min(96,Math.ceil(length*fps-0.0001)));
    const persist=()=>{onEdit(clone(scene));timeline?.show(selected);};
    const update=()=>{
      get('count').textContent=(selected+1)+' / '+scene.frames.length;
      get('previous').disabled=selected===0;get('next').disabled=selected===scene.frames.length-1;
      get('add').disabled=get('duplicate').disabled=get('longer').disabled=used()>=limit();
      get('shorter').disabled=exposure(active())<=1;get('hold').textContent=exposure(active())+' f';
      const signature=scene.frames.length+':'+selected;
      if(signature!==stripSignature){
        const strip=get('strip');
        strip.innerHTML=scene.frames.map((_,i)=>`<button type="button" data-index="${i}" aria-label="Ir al fotograma ${i+1}" aria-current="${i===selected?'true':'false'}">${i+1}</button>`).join('');
        const current=strip.querySelector?.('[aria-current="true"]');
        if(current&&typeof strip.getBoundingClientRect==='function'){
          const bounds=strip.getBoundingClientRect(), target=current.getBoundingClientRect();
          if(target.left<bounds.left)strip.scrollLeft+=target.left-bounds.left-4;
          else if(target.right>bounds.right)strip.scrollLeft+=target.right-bounds.right+4;
        }
        stripSignature=signature;
      }
      get('fps').value=scene.fps;
      for(const option of get('fps').options)option.disabled=Number(option.value)!==scene.fps&&used()>limit(Number(option.value));
    };
    const redrawGuides=()=>{
      get('opacity-value').textContent=prefs.opacity+'%';
      for(const key of ['before-enabled','after-enabled','opacity'])get(key).disabled=!prefs.enabled;
      get('before').disabled=!prefs.enabled||!prefs.previous;
      get('after').disabled=!prefs.enabled||!prefs.next;
      studio?.guides(prefs.enabled&&prefs.previous?scene.frames[selected-1]:null,prefs.enabled&&prefs.next?scene.frames[selected+1]:null,guideLayers(scene.frames,selected,prefs));
    };
    function load(){
      updating=true;
      lastInk=studio.load(active());
      updating=false;update();redrawGuides();timeline?.show(selected,{scroll:true});
    }
    const settle=()=>studio?.settle();
    const jump=i=>{const index=clamp(i,0,scene.frames.length-1);stopPreview();settle();if(index!==selected){selected=index;load();}else{redrawGuides();timeline?.show(selected,{scroll:true});}};
    const step=delta=>jump((replaying||preview?visible:selected)+delta);
    const insert=dup=>{
      if(replaying||preview)jump(visible);
      settle();if(used()>=limit())return;
      const f=dup?clone(active()):{strokes:[]};delete f.hold;
      scene.frames.splice(++selected,0,f);load();persist();
    };
    get('previous').onclick=()=>step(-1);get('next').onclick=()=>step(1);
    get('add').onclick=()=>insert(false);get('duplicate').onclick=()=>insert(true);
    const stretch=delta=>{
      if(replaying||preview)jump(visible);
      const n=exposure(active());if(delta>0&&used()>=limit()||n+delta<1||n+delta>96)return;
      active().hold=n+delta;update();persist();
    };
    get('shorter').onclick=()=>stretch(-1);get('longer').onclick=()=>stretch(1);
    get('fps').onchange=()=>{const n=Number(get('fps').value);if(replaying||preview)jump(visible);if(![6,8,12,24].includes(n)||used()>limit(n)){update();return;}scene.fps=n;update();persist();};
    get('strip').onclick=ev=>{
      const node=ev.target?.closest?.('[data-index]'), index=Number(node?.dataset.index);
      if(node&&Number.isInteger(index)&&index>=0&&index<scene.frames.length)jump(index);
    };
    for(const [key,setting] of [['guides','enabled'],['before-enabled','previous'],['after-enabled','next']])get(key).onchange=()=>{prefs[setting]=get(key).checked;if(replaying||preview)jump(visible);else redrawGuides();};
    for(const key of ['before','after'])get(key).onchange=()=>{prefs[key]=clamp(Math.trunc(Number(get(key).value)||1),1,3);if(replaying||preview)jump(visible);else redrawGuides();};
    get('opacity').oninput=()=>{prefs.opacity=clamp(Math.trunc(Number(get('opacity').value)||38),10,80);if(replaying||preview)jump(visible);else redrawGuides();};
    function stopPreview(){
      replaying=false;if(animation)cancelAnimationFrame(animation);if(pendingSeek)cancelAnimationFrame(pendingSeek);animation=pendingSeek=0;
      if(preview){preview.remove();preview=null;}
      studio?.dialog.classList?.remove('cel-studio-previewing');
    }
    function showPreview(index){
      const view=studio.dialog.querySelector('#component-studio-view');
      const art=studio.dialog.querySelector('#component-studio-layer-stack');
      if(!view||!art||!timeline)return false;
      const uri=timeline.makeImage(scene.frames[index],Math.max(480,dimensions[1]),previewCache);
      if(!uri)return false;
      if(!preview){
        const [w,h]=dimensions;
        preview=document.createElementNS('http://www.w3.org/2000/svg','image');
        for(const [k,v] of Object.entries({width:w,height:h,'aria-hidden':'true','pointer-events':'none'}))preview.setAttribute(k,v);
        studio.guides(null,null);art.before(preview);studio.dialog.classList.add('cel-studio-previewing');
      }
      visible=index;
      if(preview.getAttribute('href')!==uri)preview.setAttribute('href',uri);
      timeline.show(index,{scroll:true,playing:replaying});return true;
    }
    function begin(){
      if(!timeline||scene.frames.length<2||ended||!studio.dialog.open)return;
      // Play from the visible cel, including after a pause/scrub; Home returns to the first.
      const first=preview?visible:selected;
      stopPreview();settle();replaying=true;
      const clock=makeFrameClock(scene.frames,scene.fps,exposure);
      if(!showPreview(first)){jump(selected);return;}
      const start=performance.now(),offset=clock.offsetAt(first);
      const tick=now=>{
        if(!replaying||!studio.dialog.open){stopPreview();return;}
        const index=clock.indexAt(offset+(now-start)/1000);
        if(index!==visible&&!showPreview(index)){jump(visible);return;}
        animation=requestAnimationFrame(tick);
      };
      animation=requestAnimationFrame(tick);
    }
    function seek(i,commit){
      if(commit){jump(i);return;}
      if(replaying){replaying=false;cancelAnimationFrame(animation);animation=0;}
      if(pendingSeek)cancelAnimationFrame(pendingSeek);
      pendingSeek=requestAnimationFrame(()=>{pendingSeek=0;if(!showPreview(i))jump(i);});
    }
    const suspend=()=>{if(document.hidden&&(replaying||preview))jump(visible);};
    get('play').onclick=()=>{playing=true;stopPreview();studio.close();};
    studio=bridge.open({dimensions,title,toolbar:ui,appearance,background,
      onInk(layers,key){
        if(!studio||updating||ended||key===lastInk)return;
        if(replaying||preview){stopPreview();redrawGuides();}
        lastInk=key;const old=active();scene.frames[selected]={...old,ink:{size:dimensions,layers},strokes:[]};persist();
      },
      onClose(){if(ended)return;ended=true;document.removeEventListener?.('visibilitychange',suspend);stopPreview();timeline?.dispose();onExit(playing);}
    });
    if(!studio)return null;
    if(typeof studio.dialog.querySelector==='function'&&window.MandarinitaAnimationCels?.makePainter){
      const shelf=studio.dialog.querySelector('.component-studio-drawing');
      if(shelf){timeline=frameTimeline({dimensions,frames:()=>scene.frames,exposure,jump,begin,stop:()=>jump(visible),seek});shelf.append(timeline.el);ui.classList.add('has-cel-timeline');}
    }
    document.addEventListener?.('visibilitychange',suspend);
    load();return studio.dialog;
  }
  window.MandarinitaDrawingWorkspace={dock,openCel,makeFrameClock};
})();
