(() => {
  'use strict';
  const wrapYaw=value=>((value+180)%360+360)%360-180;
  const yawViews=views=>views.filter(view=>view.pitch===0).sort((a,b)=>wrapYaw(a.yaw)-wrapYaw(b.yaw));
  function nearestYaw(views,yaw){
    const offsets=views.map(view=>[view,Math.abs(wrapYaw(yaw-view.yaw))]);
    return offsets.reduce((best,next)=>!best||next[1]<best[1]?next:best,null)?.[0];
  }
  function angleForDrag(views,start,dx,dy,axis){
    const horizontal=yawViews(views);
    if(axis==='yaw')return nearestYaw(horizontal,start.yaw+dx*1.65)||start;
    const ground=nearestYaw(horizontal,start.yaw),pitch=start.pitch-dy*1.65;
    const candidates=[start,ground,...views.filter(view=>view.pitch!==0)].filter(Boolean);
    return candidates.reduce((best,view)=>Math.abs(pitch-view.pitch)<Math.abs(pitch-best.pitch)?view:best,start);
  }
  function angleForKey(views,start,key){
    const horizontal=yawViews(views);
    if(key==='ArrowUp'||key==='ArrowDown'){
      const direction=key==='ArrowUp'?1:-1;
      return [nearestYaw(horizontal,start.yaw),...views.filter(view=>view.pitch!==0)].filter(view=>view&&(view.pitch-start.pitch)*direction>0)
        .sort((a,b)=>Math.abs(a.pitch-start.pitch)-Math.abs(b.pitch-start.pitch))[0]||start;
    }
    const direction=key==='ArrowRight'?1:-1;
    const relative=view=>((direction*(view.yaw-start.yaw))%360+360)%360||360;
    return horizontal.filter(view=>view.angle!==start.angle).sort((a,b)=>relative(a)-relative(b))[0]||start;
  }
  function mount({getTarget,source,showArtwork,saveAngle,report}){
    const root=document.createElement('div');root.id='character-gyro';root.hidden=true;
    root.innerHTML=`
      <button id="character-gyro-toggle" type="button" aria-label="Giroscopio del personaje" aria-controls="character-gyro-controls" aria-expanded="false" title="Giroscopio del personaje">
        <svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><ellipse cx="12" cy="12" rx="9" ry="4"/></svg>
      </button>
      <div id="character-gyro-controls" hidden>
        <button id="character-gyro-pad" type="button" aria-label="Girar el personaje" aria-describedby="character-gyro-help">
          <svg aria-hidden="true" viewBox="0 0 100 100">
            <circle class="gyro-ring" cx="50" cy="50" r="41"/>
            <ellipse class="gyro-ring" cx="50" cy="50" rx="41" ry="17"/>
            <ellipse class="gyro-ring gyro-vertical" cx="50" cy="50" rx="17" ry="41"/>
            <circle class="gyro-marker" cx="50" cy="33" r="4.5"/>
          </svg>
        </button>
        <output id="character-gyro-angle" aria-live="polite"></output>
        <span id="character-gyro-help" class="character-gyro-sr"></span>
      </div>`;
    document.body.append(root);
    const toggle=root.querySelector('#character-gyro-toggle'), controls=root.querySelector('#character-gyro-controls'), pad=root.querySelector('#character-gyro-pad');
    const label=root.querySelector('#character-gyro-angle'), hint=root.querySelector('#character-gyro-help'), mark=root.querySelector('.gyro-marker');
    let target=null, open=false, drag=null, turnIndex=0, raf=0, painted=null;
    const cache=new Map();
    const sizeObserver=typeof ResizeObserver==='function'?new ResizeObserver(schedule):null;
    const clamp=(n,min,max)=>Math.max(min,Math.min(n,max));
    const drawn=angle=>target?.views.find(view=>view.angle===angle);
    const currentView=()=>drawn(target?.item.characterTurn.angle)||target?.views[0];
    const sameTarget=entry=>entry?.item===target?.item&&entry?.element===target?.element;
    const setBox=(element,x,y,w,h)=>{element.style.left=x+'px';element.style.top=y+'px';if(w)element.style.width=w+'px';if(h)element.style.height=h+'px';};
    function paintLabel(view){
      if(!view)return;
      if(label.value!==view.label)label.value=view.label;
      pad.dataset.angle=view.angle;
      if(open)schedule();
      mark.setAttribute('cx',String(50+Math.sin(view.yaw*Math.PI/180)*36));
      mark.setAttribute('cy',String(50-Math.sin(view.pitch*Math.PI/180)*35-Math.cos(view.yaw*Math.PI/180)*17));
    }
    function place(){
      if(!target)return false;
      const a=target.element.getBoundingClientRect(),b=target.viewport.getBoundingClientRect(),vv=window.visualViewport;
      const x0=Math.max(b.left,0,vv?.offsetLeft||0)+4,y0=Math.max(b.top,0,vv?.offsetTop||0)+4;
      const x1=Math.min(b.right,innerWidth,(vv?.offsetLeft||0)+(vv?.width||innerWidth))-4;
      const y1=Math.min(b.bottom,innerHeight,(vv?.offsetTop||0)+(vv?.height||innerHeight))-4;
      const left=Math.max(a.left,x0),top=Math.max(a.top,y0),right=Math.min(a.right,x1),bottom=Math.min(a.bottom,y1);
      if(right-left<12||bottom-top<12||x1-x0<48||y1-y0<48)return false;
      const px=right-left,py=bottom-top;
      const width=clamp(px,44,x1-x0),height=clamp(py,44,y1-y0);
      const ringX=clamp(left+(px-width)/2,x0,x1-width),ringY=clamp(top+(py-height)/2,y0,y1-height);
      setBox(pad,ringX,ringY,width,height);
      // Prefer outside the artwork and away from its resize handle.
      let x=right+6,y=top;
      if(x+44>x1){
        x=left-50;
        if(x<x0){x=right-44;y=top-50;if(y<y0)y=bottom+6;}
      }
      setBox(toggle,clamp(x,x0,x1-44),clamp(y,y0,y1-44));
      label.style.maxWidth=Math.min(170,x1-x0)+'px';
      const labelWidth=label.offsetWidth||Math.min(116,x1-x0),labelHeight=label.offsetHeight||27;
      const yLabel=bottom+6+labelHeight<=y1?bottom+6:clamp(top-labelHeight-4,y0,y1-labelHeight);
      label.style.left=clamp((left+right)/2,x0+labelWidth/2,x1-labelWidth/2)+'px';
      label.style.top=yLabel+'px';
      return true;
    }
    function restore(){
      if(painted){showArtwork(painted.entry,painted.entry.item.src);painted=null;}
    }
    function release(){
      const old=drag;drag=null;
      if(!old)return;
      pad.classList.remove('is-scrubbing');
      try{if(pad.hasPointerCapture(old.id))pad.releasePointerCapture(old.id);}catch{}
    }
    function close(refocus=false){
      turnIndex++;release();restore();open=false;cache.clear();
      controls.hidden=true;toggle.setAttribute('aria-expanded','false');
      paintLabel(currentView());
      if(refocus&&!root.hidden)toggle.focus({preventScroll:true});
    }
    function sync(){
      raf=0;
      const next=getTarget();
      if(!sameTarget(next)){
        const sameItem=next?.item===target?.item;
        if(!sameItem||drag||painted)close();
        sizeObserver?.disconnect();target=next;
        if(target?.element)sizeObserver?.observe(target.element);
        cache.clear();
      }else target=next;
      const available=Boolean(target&&place());
      root.hidden=!available;
      if(!available){if(open)close();return;}
      if(!drag&&!painted)paintLabel(currentView());
      root.dataset.tilts=String(target.views.some(view=>view.pitch!==0));
      hint.textContent=root.dataset.tilts==='true'?'Arrastra de lado para girar o hacia arriba y abajo para inclinar. También puedes usar las flechas. Solo se muestran vistas dibujadas.':'Arrastra de lado o usa las flechas izquierda y derecha. Solo se muestran vistas dibujadas.';
    }
    function schedule(){
      if(!raf)raf=requestAnimationFrame(sync);
    }
    function prepare(view){
      if(!cache.has(view.angle)){
        const promise=Promise.resolve().then(()=>source(view)).catch(error=>{cache.delete(view.angle);throw error;});
        cache.set(view.angle,promise);
      }
      return cache.get(view.angle);
    }
    function openControls(){
      if(!target)return;
      document.dispatchEvent(new CustomEvent('mandarinita:turn-mode-open',{detail:'character'}));
      open=true;controls.hidden=false;toggle.setAttribute('aria-expanded','true');
      paintLabel(currentView());place();pad.focus({preventScroll:true});
    }
    function scrub(view,gesture){
      if(!view||view.angle===gesture.proposed?.angle)return;
      gesture.proposed=view;paintLabel(view);
      const rev=++gesture.rev,entry=target;
      if(view.angle===entry.item.characterTurn.angle){restore();return;}
      prepare(view).then(src=>{
        if(drag!==gesture||rev!==gesture.rev||!sameTarget(getTarget()))return;
        showArtwork(entry,src);painted={entry,src};
      }).catch(()=>{});
    }
    async function finalize(view){
      const before=target;
      if(!view||!before||view.angle===before.item.characterTurn.angle){restore();paintLabel(currentView());return;}
      const serial=++turnIndex;
      try{
        const src=await prepare(view);
        if(!open||serial!==turnIndex||!sameTarget(getTarget()))return;
        const didSave=saveAngle(before,view,src);
        if(didSave)painted=null;else restore();
        paintLabel(didSave?view:currentView());schedule();
      }catch{
        if(serial!==turnIndex)return;
        restore();paintLabel(currentView());
        report('No pude mostrar esa vista. Se conservó la anterior.');
      }
    }
    toggle.addEventListener('click',()=>{if(open)close(true);else openControls();});
    pad.addEventListener('pointerdown',event=>{
      if(!open||!target||drag||event.button!==0||event.isPrimary===false)return;
      const start=currentView();
      if(!start)return;
      turnIndex++;restore();event.preventDefault();event.stopPropagation();
      pad.focus({preventScroll:true});pad.classList.add('is-scrubbing');
      drag={id:event.pointerId,x:event.clientX,y:event.clientY,start,axis:null,proposed:start,rev:0};
      try{pad.setPointerCapture(event.pointerId);}catch{}
    });
    window.addEventListener('pointermove',event=>{
      if(drag?.id!==event.pointerId)return;
      if(!sameTarget(getTarget())){close();return;}
      const dx=event.clientX-drag.x,dy=event.clientY-drag.y;
      if(!drag.axis&&Math.max(Math.abs(dx),Math.abs(dy))>=8)drag.axis=Math.abs(dx)>=Math.abs(dy)?'yaw':'pitch';
      if(drag.axis)scrub(angleForDrag(target.views,drag.start,dx,dy,drag.axis),drag);
      if(event.cancelable)event.preventDefault();
    },{capture:true,passive:false});
    window.addEventListener('pointerup',event=>{
      if(drag?.id!==event.pointerId)return;
      const dx=event.clientX-drag.x,dy=event.clientY-drag.y;
      const final=drag.axis?angleForDrag(target.views,drag.start,dx,dy,drag.axis):drag.proposed;
      release();finalize(final);
    },true);
    const cancelDrag=event=>{if(drag?.id!==event.pointerId)return;turnIndex++;release();restore();paintLabel(currentView());};
    pad.addEventListener('lostpointercapture',cancelDrag);
    window.addEventListener('pointercancel',cancelDrag,true);
    window.addEventListener('blur',()=>{if(drag)close();});
    pad.addEventListener('keydown',event=>{
      if(!/^Arrow(Left|Right|Up|Down)$/.test(event.key)||drag||!target)return;
      event.preventDefault();event.stopPropagation();const view=angleForKey(target.views,currentView(),event.key);paintLabel(view);finalize(view);
    });
    document.addEventListener('keydown',event=>{
      if(open&&event.key==='Escape'&&!event.defaultPrevented&&!document.querySelector('dialog[open]')){event.preventDefault();event.stopImmediatePropagation();close(true);}
    },true);
    document.addEventListener('mandarinita:turn-mode-open',event=>{if(event.detail!=='character')close();});
    window.addEventListener('pointerdown',event=>{
      if(open&&!root.contains(event.target))close();
    },true);
    window.addEventListener('resize',schedule,{passive:true});
    window.addEventListener('scroll',schedule,{capture:true,passive:true});
    window.visualViewport?.addEventListener('resize',schedule,{passive:true});
    window.visualViewport?.addEventListener('scroll',schedule,{passive:true});
    schedule();
    return {schedule,close};
  }
  window.MandarinitaCharacterGyro={mount,angleForDrag,angleForKey};
})();
