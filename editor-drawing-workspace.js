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
      indexAt(seconds){
        if(!span)return 0;
        const tick=Math.floor((Math.max(0,seconds)*fps)%span+1e-7)%span;
        return Math.max(0,ends.findIndex(end=>tick<end));
      }
    };
  }
  function frameTimeline({dimensions,frames,exposure,jump,begin,stop,seek,reorder}) {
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
      drawer(surface.getContext('2d'),surface.width,surface.height,frame);
      const uri=surface.toDataURL();cache?.set(frame,uri);return uri;
    };
    let entries=[], count=0, last=-1, drag=null, dragTick=0;
    function dragDestination(x) {
      const railRect=rail.getBoundingClientRect();
      if(x<railRect.left+43)rail.scrollLeft-=12;
      if(x>railRect.right-43)rail.scrollLeft+=12;
      let i=0,best=Infinity;
      entries.forEach(({card},k)=>{const r=card.getBoundingClientRect();const d=Math.abs(r.x+r.width/2-x);if(d<best){best=d;i=k;}});
      entries[drag.to]?.card.classList.remove('cel-frame-drop');
      drag.to=i;
      entries[i]?.card.classList.add('cel-frame-drop');
    }
    function followDrag() {
      if(!drag?.moved)return;
      dragDestination(drag.x);dragTick=requestAnimationFrame(followDrag);
    }
    function abortDrag(commit=false) {
      if(dragTick)cancelAnimationFrame(dragTick);dragTick=0;
      if(!drag)return;
      const {from,to,moved}=drag;drag=null;
      entries[from]?.card.classList.remove('cel-frame-drag');
      entries[to]?.card.classList.remove('cel-frame-drop');
      if(commit&&moved&&from!==to)reorder(from,to);
    }
    const seen=typeof IntersectionObserver==='function'?new IntersectionObserver(changes=>{
      for(const entry of changes)if(entry.isIntersecting&&entry.target.isConnected){
        const img=entry.target.querySelector('img'),f=frames()[Number(entry.target.dataset.index)];
        if(img&&f&&!img.getAttribute('src'))img.src=makeImage(f,112,thumbnailCache);
      }
    },{root:rail,rootMargin:'0px 96px'}):null;
    function create(k){
      const card=document.createElement('div'),grip=document.createElement('button'),btn=document.createElement('button'),img=document.createElement('img'),num=document.createElement('span'),held=document.createElement('small');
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
      card.append(btn,grip);
      grip.type='button';grip.className='cel-frame-grip';grip.tabIndex=-1;
      grip.setAttribute('aria-label','Arrastrar fotograma '+(k+1));
      grip.innerHTML='<svg viewBox="0 0 12 12" width="12" height="12" fill="currentColor" aria-hidden="true"><circle cx="4" cy="3" r="1"/><circle cx="8" cy="3" r="1"/><circle cx="4" cy="6" r="1"/><circle cx="8" cy="6" r="1"/><circle cx="4" cy="9" r="1"/><circle cx="8" cy="9" r="1"/></svg>';
      grip.onpointerdown=e=>{
        if(e.button!==0||!e.isPrimary||drag||frames().length<2)return;
        e.preventDefault();drag={id:e.pointerId,from:k,to:k,x:e.clientX,start:e.clientX,moved:false};
        grip.setPointerCapture?.(e.pointerId);
      };
      grip.onpointermove=e=>{
        if(drag?.id!==e.pointerId)return;
        drag.x=e.clientX;
        if(!drag.moved&&Math.abs(e.clientX-drag.start)>=6){drag.moved=true;card.classList.add('cel-frame-drag');followDrag();}
      };
      grip.onpointerup=e=>{if(drag?.id===e.pointerId){if(drag.moved)dragDestination(e.clientX);abortDrag(true);}};
      grip.onpointercancel=grip.onlostpointercapture=e=>{if(drag?.id===e.pointerId)abortDrag();};
      grip.onclick=()=>{};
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
        if(!seen&&changed)e.img.src=makeImage(f,112,thumbnailCache);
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
    q('collapse').onclick=()=>{
      const hide=!rail.hidden;rail.hidden=hide;
      q('collapse').setAttribute('aria-expanded',String(!hide));
      const label=hide?'Mostrar miniaturas':'Ocultar miniaturas';
      q('collapse').setAttribute('aria-label',label);q('collapse').title=label;
      if(!hide)show(Number(q('scrub').value)-1,{scroll:true,playing:q('play').dataset.state==='playing'});
    };
    return {el,show,makeImage,dispose(){abortDrag();seen?.disconnect();el.remove();}};
  }

  function openCel(bridge,{track,title,orientation,length,selectedFrame=0,background,onEdit,onExit,appearance}){
    const clone=structuredClone, clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
    const dimensions=orientation==='horizontal'?[711,400]:[400,711];
    const scene=track?.frames?.length?clone(track):{fps:12,frames:[{strokes:[]}]};
    let selected=clamp(selectedFrame,0,scene.frames.length-1), updating=false, studio=null, playing=false, ended=false, lastInk='';
    let replaying=false, animation=0, pendingSeek=0, visible=selected, timeline=null, preview=null;
    const previewCache=new WeakMap(),structural=[];
    const fps=[6,8,12,24].includes(scene.fps)?scene.fps:12;
    scene.fps=fps;
    const ui=document.createElement('div');ui.className='cel-studio-framebar';
    ui.innerHTML=`<div class="cel-studio-navigation" role="group" aria-label="Fotogramas">
      <button type="button" data-frame="previous" aria-label="Fotograma anterior">‹</button><output data-frame="count" aria-live="polite"></output>
      <button type="button" data-frame="next" aria-label="Fotograma siguiente">›</button><button type="button" data-frame="add"><b aria-hidden="true">＋</b> Nuevo</button><button type="button" data-frame="duplicate"><b aria-hidden="true">⧉</b> Duplicar</button>
      <details class="cel-frame-actions"><summary>Acciones</summary>
        <div><button type="button" data-frame="left">Mover antes</button>
        <button type="button" data-frame="right">Mover después</button>
        <button type="button" data-frame="delete">Borrar fotograma</button>
        <button type="button" data-frame="undo-edit">Deshacer cambio de fotograma</button></div>
      </details><span class="cel-edit-feedback" data-frame="edit-status" role="status"></span>
    </div><div class="cel-studio-exposure" role="group" aria-label="Tiempo del fotograma">
      <button type="button" data-frame="shorter" aria-label="Acortar fotograma">−</button><output data-frame="hold"></output><button type="button" data-frame="longer" aria-label="Alargar fotograma">+</button>
      <label><select data-frame="fps" aria-label="Fotogramas por segundo"><option>6</option><option>8</option><option>12</option><option>24</option></select> fps</label>
    </div><div class="cel-studio-guides"><label><input type="checkbox" role="switch" data-frame="guides" checked> Guías</label><button type="button" data-frame="play" aria-label="Ver fotograma en el montaje"><svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M6 4l10 6-10 6z"/></svg> <span>Montaje</span></button></div>`;
    const get=name=>ui.querySelector('[data-frame="'+name+'"]');
    const active=()=>scene.frames[selected], exposure=f=>clamp(Math.trunc(Number(f?.hold)||1),1,96);
    const used=()=>scene.frames.reduce((sum,f)=>sum+exposure(f),0);
    const limit=(fps=scene.fps)=>Math.max(1,Math.min(96,Math.ceil(length*fps-0.0001)));
    const persist=()=>{onEdit(clone(scene));timeline?.show(selected);};
    const update=()=>{
      get('count').textContent=(selected+1)+' / '+scene.frames.length;
      get('previous').disabled=selected===0;get('next').disabled=selected===scene.frames.length-1;
      get('add').disabled=get('duplicate').disabled=get('longer').disabled=used()>=limit();
      get('shorter').disabled=exposure(active())<=1;
      get('delete').disabled=scene.frames.length<=1;
      get('left').disabled=selected===0;
      get('right').disabled=selected===scene.frames.length-1;
      get('undo-edit').disabled=!structural.length;get('hold').textContent=exposure(active())+' f';
      get('fps').value=scene.fps;
      for(const option of get('fps').options)option.disabled=Number(option.value)!==scene.fps&&used()>limit(Number(option.value));
    };
    const redrawGuides=()=>studio?.guides(get('guides').checked?scene.frames[selected-1]:null,get('guides').checked?scene.frames[selected+1]:null);
    function load(){
      updating=true;
      lastInk=studio.load(active());
      updating=false;update();redrawGuides();timeline?.show(selected,{scroll:true});
    }
    const settle=()=>studio?.settle();
    const jump=i=>{
      const index=clamp(i,0,scene.frames.length-1);
      stopPreview();settle();
      if(index!==selected){selected=index;load();}
      else {redrawGuides();timeline?.show(selected,{scroll:true});}
    };
    const step=delta=>jump((replaying?visible:selected)+delta);
    const insert=dup=>{
      if(replaying)jump(visible);
      settle();if(used()>=limit())return;
      const f=dup?clone(active()):{strokes:[]};delete f.hold;
      const before=selected,at=++selected;
      scene.frames.splice(at,0,f);
      remember(()=>{scene.frames.splice(at,1);selected=before;});
      finishEdit(dup?'Fotograma duplicado':'Fotograma añadido');
    };
    function remember(inverse){
      structural.push(inverse);if(structural.length>24)structural.shift();
    }
    function finishEdit(message){load();persist();get('edit-status').textContent=message;}
    function reorder(from,to){
      const count=scene.frames.length;
      if(from===to||from<0||to<0||from>=count||to>=count)return;
      stopPreview();settle();
      const before=selected;
      const swap=(a,b)=>scene.frames.splice(b,0,scene.frames.splice(a,1)[0]);
      swap(from,to);selected=to;
      remember(()=>{swap(to,from);selected=before;});
      finishEdit('Fotograma movido');
    }
    function eraseFrame(){
      if(replaying)jump(visible);
      if(scene.frames.length<2)return;
      settle();const before=selected,[f]=scene.frames.splice(before,1);
      selected=Math.min(before,scene.frames.length-1);
      remember(()=>{scene.frames.splice(before,0,f);selected=before;});
      finishEdit('Fotograma borrado. Puedes deshacerlo en Acciones.');
    }
    function undoStructure(){
      if(!structural.length)return;
      stopPreview();settle();structural.pop()();
      finishEdit('Cambio de fotograma deshecho');
    }
    get('left').onclick=()=>reorder(selected,selected-1);
    get('right').onclick=()=>reorder(selected,selected+1);
    get('delete').onclick=eraseFrame;get('undo-edit').onclick=undoStructure;
    get('previous').onclick=()=>step(-1);get('next').onclick=()=>step(1);
    get('add').onclick=()=>insert(false);get('duplicate').onclick=()=>insert(true);
    const stretch=delta=>{
      if(replaying)jump(visible);
      const n=exposure(active());if(delta>0&&used()>=limit()||n+delta<1||n+delta>96)return;
      active().hold=n+delta;update();persist();
    };
    get('shorter').onclick=()=>stretch(-1);get('longer').onclick=()=>stretch(1);
    get('fps').onchange=()=>{const n=Number(get('fps').value);if(replaying)jump(visible);if(![6,8,12,24].includes(n)||used()>limit(n)){update();return;}scene.fps=n;update();persist();};
    get('guides').onchange=()=>{if(replaying)jump(visible);else redrawGuides();};
    function stopPreview(){
      replaying=false;if(animation)cancelAnimationFrame(animation);if(pendingSeek)cancelAnimationFrame(pendingSeek);animation=pendingSeek=0;
      if(preview){preview.remove();preview=null;}
      studio?.dialog.classList?.remove('cel-studio-previewing');
    }
    function showPreview(index){
      const view=studio.dialog.querySelector('#component-studio-view');
      const art=studio.dialog.querySelector('#component-studio-layer-stack');
      if(!view||!art)return;
      if(!preview){
        const [w,h]=dimensions;
        preview=document.createElementNS('http://www.w3.org/2000/svg','image');
        for(const [k,v] of Object.entries({width:w,height:h,'aria-hidden':'true','pointer-events':'none'}))preview.setAttribute(k,v);
        studio.guides(null,null);art.before(preview);studio.dialog.classList.add('cel-studio-previewing');
      }
      visible=index;
      const uri=timeline.makeImage(scene.frames[index],Math.max(480,dimensions[1]),previewCache);
      if(uri&&preview.getAttribute('href')!==uri)preview.setAttribute('href',uri);
      timeline.show(index,{scroll:true,playing:replaying});
    }
    function begin(){
      if(scene.frames.length<2||ended||!studio.dialog.open)return;
      stopPreview();settle();replaying=true;
      const clock=makeFrameClock(scene.frames,scene.fps,exposure);
      const start=performance.now();
      const tick=now=>{
        if(!replaying||!studio.dialog.open){stopPreview();return;}
        const index=clock.indexAt((now-start)/1000);
        if(index!==visible)showPreview(index);
        animation=requestAnimationFrame(tick);
      };
      showPreview(0);animation=requestAnimationFrame(tick);
    }
    function seek(i,commit){
      if(commit){jump(i);return;}
      if(replaying){replaying=false;cancelAnimationFrame(animation);animation=0;}
      cancelAnimationFrame(pendingSeek);
      pendingSeek=requestAnimationFrame(()=>{pendingSeek=0;showPreview(i);});
    }
    get('play').onclick=()=>{playing=true;studio.close();};
    studio=bridge.open({dimensions,title,toolbar:ui,appearance,background,
      onInk(layers,key){
        if(!studio||updating||ended||key===lastInk)return;
        lastInk=key;const old=active();scene.frames[selected]={...old,ink:{size:dimensions,layers},strokes:[]};persist();
      },
      onClose(){if(ended)return;ended=true;stopPreview();timeline?.dispose();onExit(playing);}
    });
    if(!studio)return null;
    if(typeof studio.dialog.querySelector==='function'){
      const shelf=studio.dialog.querySelector('.component-studio-drawing');
      if(shelf){
        timeline=frameTimeline({dimensions,frames:()=>scene.frames,exposure,jump,begin,stop:()=>jump(visible),seek,reorder});
        shelf.append(timeline.el);
      }
    }
    load();return studio.dialog;
  }
  window.MandarinitaDrawingWorkspace={dock,openCel,makeFrameClock};
})();
