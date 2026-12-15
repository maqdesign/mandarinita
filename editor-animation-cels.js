(() => {
  'use strict';
  const blank=()=>({strokes:[]});
  const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
  const buttons=Object.freeze({
    back:'<path d="m15 18-6-6 6-6M9 12h12"/>', prev:'<path d="m15 18-6-6 6-6"/>', next:'<path d="m9 18 6-6-6-6"/>',
    plus:'<path d="M12 5v14M5 12h14"/>',copy:'<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>',
    pen:'<path d="m15 5 4 4M4 20l4.5-1 11-11a2.1 2.1 0 0 0-3-3l-11 11L4 20z"/>',
    rub:'<path d="m7 21-4.3-4.3a2.4 2.4 0 0 1 0-3.4L13.3 2.7a2.4 2.4 0 0 1 3.4 0l4.6 4.6a2.4 2.4 0 0 1 0 3.4L11 21H7zM5 14l5 5M12 21h9"/>',
    undo:'<path d="M3 7v6h6M21 17a9 9 0 0 0-15-6.7L3 13"/>', repeat:'<path d="m9 5 12 7-12 7z"/>'
  });
  const icon=name=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${buttons[name]}</svg>`;
  const btn=(key,label,mark,words='')=>`<button type="button" data-cel="${key}" aria-label="${label}" title="${label}">${icon(mark)}${words?'<span>'+words+'</span>':''}</button>`;
  // One coordinate space about the center, scaled by the shorter edge. Changing aspect ratio does not stretch ink.
  function stroke(ctx,w,h,s){
    if(!s?.points?.length)return;
    const scale=Math.min(w,h), size=s.size*scale;
    ctx.globalCompositeOperation=s.erase?'destination-out':'source-over';
    ctx.strokeStyle=ctx.fillStyle=s.erase?'#000':s.color;
    ctx.lineCap=ctx.lineJoin='round';
    const dot=(p,r)=>{ctx.beginPath();ctx.arc(w/2+p[0]*scale,h/2+p[1]*scale,r,0,Math.PI*2);ctx.fill();};
    const thickness=(p,q=p)=>size*(.55+((p[2]+q[2])/2)*.8);
    const p=s.points[0];dot(p,thickness(p)/2);
    for(let k=1;k<s.points.length;k++){
      const a=s.points[k-1],b=s.points[k];ctx.lineWidth=thickness(a,b);ctx.beginPath();
      ctx.moveTo(w/2+a[0]*scale,h/2+a[1]*scale);ctx.lineTo(w/2+b[0]*scale,h/2+b[1]*scale);ctx.stroke();
    }
    ctx.globalCompositeOperation='source-over';
  }
  function makePainter(){
    const layer=document.createElement('canvas'), l=layer.getContext('2d');
    return (target,w,h,cel,options={})=>{
      if(!cel?.strokes?.length&&!cel?.ink&&!options.live)return;
      if(layer.width!==w||layer.height!==h){layer.width=w;layer.height=h;}
      l.clearRect(0,0,w,h);
      for(const s of cel?.strokes??[])stroke(l,w,h,s);
      if(cel?.ink)window.MandarinitaStudioInk?.paint(l,w,h,cel.ink);
      if(options.live)stroke(l,w,h,options.live);
      if(options.tint){l.globalCompositeOperation='source-in';l.fillStyle=options.tint;l.fillRect(0,0,w,h);l.globalCompositeOperation='source-over';}
      target.save();target.globalAlpha=options.alpha??1;target.drawImage(layer,0,0);target.restore();
    };
  }
  const exposure=cel=>clamp(Math.trunc(Number(cel?.hold)||1),1,96);
  const exposureCount=track=>(track?.frames||[]).reduce((sum,cel)=>sum+exposure(cel),0);
  function indexAt(track,elapsed){
    if(!track?.frames?.length)return -1;
    let remaining=Math.floor(Math.max(0,elapsed)*(track.fps||12)+.00001);
    for(let i=0;i<track.frames.length;i++){
      remaining-=exposure(track.frames[i]);
      if(remaining<0)return i;
    }
    return track.frames.length-1;
  }
  const frameAt=(track,elapsed)=>track?.frames?.[indexAt(track,elapsed)];
  function fitBackground(ctx,w,h,image){
    ctx.fillStyle='#211b19';ctx.fillRect(0,0,w,h);
    if(!image)return;
    const iw=image.naturalWidth||image.width,ih=image.naturalHeight||image.height;
    if(!iw||!ih)return;
    const fit=Math.min(w/iw,h/ih);
    ctx.drawImage(image,(w-iw*fit)/2,(h-ih*fit)/2,iw*fit,ih*fit);
  }
  function open(options){
    if(window.MandarinitaDrawingWorkspace&&window.MandarinitaStudioInk) {
      return window.MandarinitaDrawingWorkspace.openCel(window.MandarinitaStudioInk,options);
    }
    const {track,title,orientation,length,selectedFrame=0,background,onEdit,onExit,appearance}=options;
    const d=document.createElement('dialog');d.className='anim-cel-dialog';d.dataset.appearance=appearance||'system';
    d.setAttribute('aria-label','Papel cebolla');
    d.innerHTML=`<header class="anim-cel-head">${btn('back','Volver al montaje','back')}<div><h2>Papel cebolla</h2><p data-cel="title"></p></div>${btn('play','Reproducir desde esta viñeta','repeat','Ver en montaje')}</header>
    <div class="anim-cel-body"><div class="anim-cel-stage"><div class="anim-cel-paper" data-format="${orientation==='horizontal'?'horizontal':'vertical'}"><canvas data-cel="base" aria-hidden="true"></canvas><canvas data-cel="ink" tabindex="0" aria-label="Lienzo para dibujar este cuadro"></canvas></div></div>
    <aside class="anim-cel-tools" aria-label="Controles de dibujos">
      <div class="anim-cel-nav" role="group" aria-label="Cuadros">
        ${btn('prev','Cuadro anterior','prev')}<output data-cel="count"></output>${btn('next','Cuadro siguiente','next')}
        ${btn('add','Añadir cuadro vacío','plus','Nuevo')}${btn('dup','Duplicar cuadro','copy','Duplicar')}
        <div class="anim-cel-hold" role="group" aria-label="Duración del dibujo">
          <button type="button" data-cel="shorter" aria-label="Acortar duración del dibujo">−</button>
          <output data-cel="hold"></output>
          <button type="button" data-cel="longer" aria-label="Alargar duración del dibujo">+</button>
        </div>
      </div>
      <div class="anim-cel-options">
        <label class="anim-cel-switch"><input type="checkbox" role="switch" data-cel="onion" checked><span>Guías</span></label>
        <span class="anim-cel-legend" data-cel="legend"><i></i>Anterior <i></i>Siguiente</span>
        <label class="anim-cel-speed"><span>Cuadros/s</span><select data-cel="fps"><option value="6">6</option><option value="8">8</option><option value="12">12</option><option value="24">24</option></select></label>
      </div>
      <div class="anim-cel-brush" role="group" aria-label="Herramientas de dibujo">
        ${btn('pen','Lápiz','pen')}${btn('erase','Borrador','rub')}${btn('undo','Deshacer trazo','undo')}
        <label class="anim-cel-color"><span>Color</span><input type="color" value="#28211f" data-cel="color" aria-label="Color del lápiz"></label>
        <label class="anim-cel-weight"><span>Grosor</span><input type="range" min="2" max="32" step="1" value="8" data-cel="size" aria-label="Grosor del lápiz"></label>
      </div>
      <p class="anim-cel-note" data-cel="message" role="status">Las guías no salen en el video ni en el GIF.</p>
    </aside></div>`;
    const e=k=>d.querySelector('[data-cel="'+k+'"]'), ink=e('ink'), base=e('base');
    const [w,h]=orientation==='horizontal'?[896,504]:[504,896];
    for(const c of [ink,base]){c.width=w;c.height=h;}
    e('title').textContent=track?.name?title+' · '+track.name:title;
    const ctx=ink.getContext('2d'), draw=makePainter();
    let scene=track?.frames?.length?structuredClone(track):{fps:12,frames:[blank()]};
    let selected=clamp(selectedFrame,0,scene.frames.length-1), erasing=false, gesture=null, raf=0, playOnExit=false;
    const maxFrames=fps=>Math.max(1,Math.min(96,Math.ceil(Math.max(0,length)*fps-0.0001)));
    const count=()=>scene.frames.length, active=()=>scene.frames[selected];
    const msg=s=>e('message').textContent=s;
    function drawInk(){
      raf=0;ctx.clearRect(0,0,w,h);
      if(e('onion').checked){
        draw(ctx,w,h,scene.frames[selected-1],{tint:'#e34659',alpha:.36});
        draw(ctx,w,h,scene.frames[selected+1],{tint:'#1294bd',alpha:.36});
      }
      draw(ctx,w,h,active(),{live:gesture?.stroke});
    }
    function queueInk(){if(!raf)raf=requestAnimationFrame(drawInk);}
    function controls(){
      e('count').textContent=`${selected+1} de ${count()}`;
      e('prev').disabled=selected===0;e('next').disabled=selected===count()-1;
      const used=exposureCount(scene), limit=maxFrames(scene.fps), hold=exposure(active());
      e('add').disabled=e('dup').disabled=used>=limit;
      e('shorter').disabled=hold<=1;e('longer').disabled=used>=limit;
      e('hold').textContent=hold+' '+(hold===1?'cuadro':'cuadros');
      e('hold').title='Tiempo que se mantiene este dibujo';
      e('undo').disabled=!active().strokes.length;
      e('pen').setAttribute('aria-pressed',String(!erasing));e('erase').setAttribute('aria-pressed',String(erasing));
      e('fps').value=scene.fps;
      for(const option of e('fps').options)option.disabled=Number(option.value)!==scene.fps&&maxFrames(Number(option.value))<used;
      e('legend').hidden=!e('onion').checked;
      queueInk();
    }
    const changed=()=>{onEdit(structuredClone(scene));controls();};
    function add(copy){
      if(gesture||exposureCount(scene)>=maxFrames(scene.fps))return;
      scene.frames.splice(selected+1,0,copy?{strokes:structuredClone(active().strokes)}:blank());selected++;
      changed();msg(copy?'Cuadro duplicado.':'Cuadro vacío añadido.');
    }
    function stretch(delta){
      if(gesture||(delta>0&&exposureCount(scene)>=maxFrames(scene.fps)))return;
      const previous=exposure(active()), next=clamp(previous+delta,1,96);
      if(previous!==next){active().hold=next;changed();msg('Este dibujo se mantiene '+next+' '+(next===1?'cuadro.':'cuadros.'));}
    }
    e('shorter').onclick=()=>stretch(-1);e('longer').onclick=()=>stretch(1);
    e('add').onclick=()=>add(false);e('dup').onclick=()=>add(true);
    e('prev').onclick=()=>{if(!gesture&&selected>0){selected--;controls();}};
    e('next').onclick=()=>{if(!gesture&&selected<count()-1){selected++;controls();}};
    e('onion').onchange=controls;
    e('pen').onclick=()=>{erasing=false;controls();};
    e('erase').onclick=()=>{erasing=true;controls();};
    e('undo').onclick=()=>{if(!gesture&&active().strokes.length){active().strokes.pop();changed();msg('Trazo deshecho.');}};
    e('fps').onchange=()=>{
      const fps=Number(e('fps').value);
      if(gesture||![6,8,12,24].includes(fps)||maxFrames(fps)<exposureCount(scene)){controls();return;}
      scene.fps=fps;changed();msg(`${fps} cuadros por segundo.`);
    };
    const color=()=>e('color').value;
    function point(ev,rect){
      const side=Math.min(rect.width,rect.height);
      const x=clamp(ev.clientX-rect.left,0,rect.width)-rect.width*.5;
      const y=clamp(ev.clientY-rect.top,0,rect.height)-rect.height*.5;
      const f=n=>Math.round(n*10000)/10000;
      return [f(x/side),f(y/side),f(ev.pointerType==='pen'&&ev.pressure>0?ev.pressure:.55)];
    }
    ink.onpointerdown=ev=>{
      if(!ev.isPrimary||ev.button!==0||gesture)return;
      if(active().strokes.length>=240){msg('Este cuadro ya tiene 240 trazos. Continúa en otro cuadro.');return;}
      const rect=ink.getBoundingClientRect();if(!rect.width||!rect.height)return;
      ev.preventDefault();ink.setPointerCapture(ev.pointerId);
      gesture={id:ev.pointerId,stroke:{size:Number(e('size').value)/504,color:color(),erase:erasing,points:[point(ev,rect)]}};
      queueInk();
    };
    ink.onpointermove=ev=>{
      if(gesture?.id!==ev.pointerId)return;
      const pts=gesture.stroke.points, rect=ink.getBoundingClientRect();
      const samples=ev.getCoalescedEvents?.();
      for(const step of samples?.length?samples:[ev]){
        if(pts.length>=1800)break;
        const pos=point(step,rect),last=pts.at(-1);
        if(Math.hypot(pos[0]-last[0],pos[1]-last[1])>.0015)pts.push(pos);
      }
      queueInk();
    };
    function end(ev,keep){
      if(gesture?.id!==ev.pointerId)return;
      const {stroke:s}=gesture;gesture=null;
      if(keep){active().strokes.push(s);changed();}
      else queueInk();
    }
    ink.onpointerup=ev=>end(ev,true);ink.onpointercancel=ink.onlostpointercapture=ev=>end(ev,false);
    d.addEventListener('keydown',ev=>{
      if((ev.metaKey||ev.ctrlKey)&&!ev.shiftKey&&ev.key.toLowerCase()==='z'&&!ev.target.matches('input,select')){
        ev.preventDefault();ev.stopPropagation();e('undo').click();
      }
      if(ev.target===ink&&['ArrowLeft','ArrowRight'].includes(ev.key)){
        ev.preventDefault();e(ev.key==='ArrowLeft'?'prev':'next').click();
      }
    });
    e('back').onclick=()=>d.close();
    e('play').onclick=()=>{playOnExit=true;d.close();};
    d.addEventListener('cancel',ev=>{ev.preventDefault();ev.stopPropagation();d.close();});
    d.addEventListener('close',()=>{cancelAnimationFrame(raf);d.remove();onExit(playOnExit);},{once:true});
    fitBackground(base.getContext('2d'),w,h);document.body.append(d);d.showModal();controls();
    Promise.resolve().then(background).then(image=>{if(d.open)fitBackground(base.getContext('2d'),w,h,image);}).catch(()=>{if(d.open)msg('No pude mostrar la viñeta de fondo. Aun así puedes dibujar.');});
    return d;
  }
  window.MandarinitaAnimationCels={open,frameAt,indexAt,exposureCount,makePainter};
})();
