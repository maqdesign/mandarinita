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

  function openCel(bridge,{track,title,orientation,length,selectedFrame=0,background,onEdit,onExit,appearance}){
    const clone=structuredClone, clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
    const dimensions=orientation==='horizontal'?[711,400]:[400,711];
    const scene=track?.frames?.length?clone(track):{fps:12,frames:[{strokes:[]}]};
    let selected=clamp(selectedFrame,0,scene.frames.length-1), updating=false, studio=null, playing=false, ended=false, lastInk='';
    const fps=[6,8,12,24].includes(scene.fps)?scene.fps:12;
    scene.fps=fps;
    const ui=document.createElement('div');ui.className='cel-studio-framebar';
    ui.innerHTML=`<div class="cel-studio-navigation" role="group" aria-label="Fotogramas">
      <button type="button" data-frame="previous" aria-label="Fotograma anterior">‹</button><output data-frame="count" aria-live="polite"></output>
      <button type="button" data-frame="next" aria-label="Fotograma siguiente">›</button><button type="button" data-frame="add" aria-label="Nuevo fotograma" title="Nuevo fotograma"><b aria-hidden="true">＋</b> <span>Nuevo</span></button><button type="button" data-frame="duplicate" aria-label="Duplicar fotograma" title="Duplicar fotograma"><b aria-hidden="true">⧉</b> <span>Duplicar</span></button>
    </div><div class="cel-studio-exposure" role="group" aria-label="Tiempo del fotograma">
      <button type="button" data-frame="shorter" aria-label="Acortar fotograma">−</button><output data-frame="hold"></output><button type="button" data-frame="longer" aria-label="Alargar fotograma">+</button>
      <label><select data-frame="fps" aria-label="Fotogramas por segundo"><option>6</option><option>8</option><option>12</option><option>24</option></select> fps</label>
    </div><div class="cel-studio-guides"><label><input type="checkbox" role="switch" data-frame="guides" checked> Guías</label><button type="button" data-frame="play" aria-label="Ver fotograma en el montaje"><svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M6 4l10 6-10 6z"/></svg> <span>Montaje</span></button></div>`;
    const get=name=>ui.querySelector('[data-frame="'+name+'"]');
    const active=()=>scene.frames[selected], exposure=f=>clamp(Math.trunc(Number(f?.hold)||1),1,96);
    const used=()=>scene.frames.reduce((sum,f)=>sum+exposure(f),0);
    const limit=(fps=scene.fps)=>Math.max(1,Math.min(96,Math.ceil(length*fps-0.0001)));
    const persist=()=>onEdit(clone(scene));
    const update=()=>{
      get('count').textContent=(selected+1)+' / '+scene.frames.length;
      get('previous').disabled=selected===0;get('next').disabled=selected===scene.frames.length-1;
      get('add').disabled=get('duplicate').disabled=get('longer').disabled=used()>=limit();
      get('shorter').disabled=exposure(active())<=1;get('hold').textContent=exposure(active())+' f';
      get('fps').value=scene.fps;
      for(const option of get('fps').options)option.disabled=Number(option.value)!==scene.fps&&used()>limit(Number(option.value));
    };
    const redrawGuides=()=>studio?.guides(get('guides').checked?scene.frames[selected-1]:null,get('guides').checked?scene.frames[selected+1]:null);
    function load(){
      updating=true;
      lastInk=studio.load(active());
      updating=false;update();redrawGuides();
    }
    const settle=()=>studio?.settle();
    const step=delta=>{settle();selected=clamp(selected+delta,0,scene.frames.length-1);load();};
    const insert=dup=>{
      settle();if(used()>=limit())return;
      const f=dup?clone(active()):{strokes:[]};delete f.hold;
      scene.frames.splice(++selected,0,f);load();persist();
    };
    get('previous').onclick=()=>step(-1);get('next').onclick=()=>step(1);
    get('add').onclick=()=>insert(false);get('duplicate').onclick=()=>insert(true);
    const stretch=delta=>{
      const n=exposure(active());if(delta>0&&used()>=limit()||n+delta<1||n+delta>96)return;
      active().hold=n+delta;update();persist();
    };
    get('shorter').onclick=()=>stretch(-1);get('longer').onclick=()=>stretch(1);
    get('fps').onchange=()=>{const n=Number(get('fps').value);if(![6,8,12,24].includes(n)||used()>limit(n)){update();return;}scene.fps=n;update();persist();};
    get('guides').onchange=redrawGuides;
    get('play').onclick=()=>{playing=true;studio.close();};
    studio=bridge.open({dimensions,title,toolbar:ui,appearance,background,
      onInk(layers,key){
        if(!studio||updating||ended||key===lastInk)return;
        lastInk=key;active().ink={size:dimensions,layers};active().strokes=[];persist();
      },
      onClose(){if(ended)return;ended=true;onExit(playing);}
    });
    if(!studio)return null;
    load();return studio.dialog;
  }
  window.MandarinitaDrawingWorkspace={dock,openCel};
})();
