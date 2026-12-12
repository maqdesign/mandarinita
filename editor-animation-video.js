(() => {
  'use strict';
  const Ctx = window.AudioContext || window.webkitAudioContext;
  // Older Safari can record AVC/AAC in MP4 without advertising codec strings.
  // On other browsers prefer WebM to an unspecified MP4 track combination.
  const appleWebKit = /AppleWebKit/.test(navigator.userAgent) &&
    (!/Chrome|Chromium|Edg|OPR/.test(navigator.userAgent) || /iPhone|iPad|iPod/.test(navigator.userAgent));
  const basicMp4 = ['video/mp4','mp4'];
  const formats = [
    ['video/mp4;codecs=avc1.420028,mp4a.40.2','mp4'],
    ['video/mp4;codecs=avc1,mp4a.40.2','mp4'],
    ...(appleWebKit?[basicMp4]:[]),
    ['video/webm;codecs=vp8,opus','webm'],
    ['video/webm','webm'],
    ...(!appleWebKit?[basicMp4]:[])
  ];
  const videoOnlyFormats = [
    ['video/mp4;codecs=avc1.420028','mp4'],
    ['video/mp4;codecs=avc1','mp4'],
    ...(appleWebKit?[basicMp4]:[]),
    ['video/webm;codecs=vp8','webm'],
    ['video/webm','webm'],
    ...(!appleWebKit?[basicMp4]:[])
  ];
  const codelist = silent => silent ? videoOnlyFormats : formats;
  const supported = (silent=false) => Boolean(Ctx && window.MediaRecorder && HTMLCanvasElement.prototype.captureStream
    && codelist(silent).some(([mime]) => MediaRecorder.isTypeSupported(mime)));
  const abort = () => new DOMException('Exportación cancelada','AbortError');
  function captionLines(ctx, text, width) {
    const rows = [];
    let line = '';
    for (const word of text.trim().split(/\s+/)) {
      const next = line ? line + ' ' + word : word;
      if (ctx.measureText(next).width <= width) {line = next;continue;}
      if(line) rows.push(line);
      line = '';
      for (const g of Array.from(word)) {
        if (line && ctx.measureText(line + g).width > width) {rows.push(line);line = '';}
        line += g;
      }
    }
    if(line)rows.push(line);
    return rows;
  }
  function paintCaption(ctx, text, width, height) {
    const font = size => '650 '+size+'px "Work Sans", sans-serif';
    let size = Math.round(width * (height > width ? .041 : .027));
    let rows;
    do {
      ctx.font = font(size);rows = captionLines(ctx,text,width*.78);
      if(rows.length * size * 1.22 < height*.62 || size <= 18)break;
      size -= 2;
    } while(true);
    const step = Math.round(size*1.23), pad = Math.round(size*.34);
    const bottom = height * (height > width ? .83 : .90);
    const run = Math.max(...rows.map(row=>ctx.measureText(row).width));
    const top = bottom - rows.length*step - 2*pad;
    ctx.fillStyle = 'rgba(23,19,16,.94)';
    ctx.fillRect(Math.round((width-run)/2-pad),Math.round(top),Math.ceil(run+pad*2),rows.length*step+pad*2);
    ctx.fillStyle = '#fff';ctx.textAlign = 'center';ctx.textBaseline = 'middle';
    rows.forEach((row,i)=>ctx.fillText(row,width/2,top+pad+(i+.5)*step,width*.78));
  }
  function paintTitle(ctx,w,h,item){
    if(!item?.text.trim())return;
    ctx.save();
    const impact=item.style==='impact', width=w*.78;
    let size=Math.round(w*(impact?.069:.048)), rows;
    do{
      ctx.font=(impact?'900 ':'750 ')+size+'px system-ui,sans-serif';
      rows=captionLines(ctx,item.text,width);
      if((rows.length*1.16+.68)*size<=h*.34||size<=14)break;
      size-=2;
    }while(true);
    const step=size*1.16,pad=size*.34;
    const center=h*(item.position==='center'?.5:.22);
    const top=center-(rows.length*step)/2;
    const run=Math.max(...rows.map(row=>ctx.measureText(row).width));
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineJoin='round';
    if(!impact){ctx.fillStyle='#211c19';ctx.fillRect((w-run)/2-pad,top-pad,run+pad*2,rows.length*step+pad*2);}
    ctx.fillStyle=impact?'#ffcf74':'#fff8ec';ctx.strokeStyle='#211c19';ctx.lineWidth=size*.09;
    rows.forEach((row,i)=>{
      const y=top+(i+.5)*step;
      if(impact)ctx.strokeText(row,w/2,y,width);
      ctx.fillText(row,w/2,y,width);
    });
    ctx.restore();
  }
  function paint(ctx, width, height, image, framing, caption, title) {
    ctx.fillStyle = '#211c19';ctx.fillRect(0,0,width,height);
    if (image) {
      const iw = image.naturalWidth || image.width, ih = image.naturalHeight || image.height;
      const zoom = Math.min(width/iw,height/ih) * (framing?.zoom ?? 1);
      const drawWidth = iw*zoom, drawHeight = ih*zoom;
      ctx.drawImage(image,(width-drawWidth)/2+(framing?.x??0)*width/100,
        (height-drawHeight)/2+(framing?.y??0)*height/100,drawWidth,drawHeight);
    }
    if(title)paintTitle(ctx,width,height,title);
    if(caption) paintCaption(ctx,caption,width,height);
  }

  function fadeAt(fades,t){
    return (fades||[]).reduce((alpha,{start,end})=>{
      if(!(start<t&&t<end))return alpha;
      const x=(t-start)/(end-start);
      return Math.max(alpha,1-Math.abs(x*2-1));
    },0);
  }
  async function render({file,silentDuration,orientation,range,plans,subtitles,fades,titleAt,loadPanel,signal,progress=()=>{}}) {
    const silent=!file;
    if (!supported(silent)) throw Error('Este navegador no puede grabar la exportación. Prueba en Safari o Chrome actualizado.');
    if(signal?.aborted)throw abort();
    const engine = new Ctx();
    // Resume from the original button gesture, before any awaited operations.
    const unlocked = engine.resume();
    void unlocked.catch(()=>{});
    let videoStream, destination, quiet, source, rec, wake, raf, timeout, detach, frameCanvas;
    const cleanup = () => {
      cancelAnimationFrame(raf); clearTimeout(timeout); detach?.();
      if(rec && rec.state!=='inactive') {try{rec.stop();}catch{}}
      if(source) {source.onended=null; try{source.stop();}catch{} source.disconnect();}
      quiet?.disconnect();
      videoStream?.getTracks().forEach(t=>t.stop());
      destination?.stream.getTracks().forEach(t=>t.stop());
      if(wake)void wake.release().catch(()=>{});
      void engine.close().catch(()=>{});
    };
    try {
      const buffer=file?await engine.decodeAudioData(await file.arrayBuffer()):null;
      const span=buffer?.duration??silentDuration;
      if(!Number.isFinite(span)||span<=0)throw Error('El montaje no tiene una duración válida.');
      const from=range?.start??0, to=Math.min(range?.end??span,span), duration=to-from;
      if(!Number.isFinite(duration)||from<0||duration<=0||(range?.end!=null&&duration<.245))
        throw Error('El fragmento queda fuera de la pista. Ajusta el inicio o el final.');
      const firstPlan=plans.findLastIndex(p=>p.t<=from);
      const visiblePlans=plans.slice(Math.max(0,firstPlan)).filter((p,i)=>i===0||p.t<to);
      const [width,height] = orientation==='horizontal'?[1920,1080]:[1080,1920];
      frameCanvas=document.createElement('canvas');
      frameCanvas.width=width;frameCanvas.height=height;
      const ctx=frameCanvas.getContext('2d',{alpha:false});
      const scenes=[];
      for(const plan of visiblePlans){
        if(signal?.aborted||document.hidden)throw abort();
        const image=await loadPanel(plan,width,height);
        if(!image)throw Error('No pude preparar una de las viñetas.');
        scenes.push({...plan,image});
      }
      if(!scenes.length)throw Error('Agrega una viñeta antes de exportar.');
      if(signal?.aborted||document.hidden)throw abort();
      await unlocked;
      const currentFrame = t => {
        const scene=scenes.findLast(p=>p.t<=t)??scenes[0];
        const text=subtitles.find(c=>t>=c.start&&t<c.end)?.text||'';
        paint(ctx,width,height,scene.image,scene.framingAt?.(t)??scene.framing,text,titleAt?.(t));
        const alpha=fadeAt(fades,t);
        if(alpha){ctx.save();ctx.globalAlpha=alpha;ctx.fillStyle='#000';ctx.fillRect(0,0,width,height);ctx.restore();}

      };
      currentFrame(from);
      videoStream = frameCanvas.captureStream(30);
      let stream=videoStream;
      if(buffer){
        destination=engine.createMediaStreamDestination();
        source=engine.createBufferSource();source.buffer=buffer;source.connect(destination);
        stream=new MediaStream([...videoStream.getVideoTracks(),...destination.stream.getAudioTracks()]);
      }else{
        // Keep the same precise render clock without putting an audio track into the file.
        source=engine.createOscillator();quiet=engine.createGain();quiet.gain.value=0;
        source.connect(quiet);quiet.connect(engine.destination);
      }
      if(stream.getVideoTracks().length!==1||stream.getAudioTracks().length!==(silent?0:1))throw Error('No pude preparar las pistas del video.');
      let extension;
      for(const [mime,ext] of codelist(silent)){
        if(!MediaRecorder.isTypeSupported(mime))continue;
        try {rec=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:5_500_000,...(silent?{}:{audioBitsPerSecond:160_000})});extension=ext;break;}catch{/* Try another supported container. */}
      }
      if(!rec)throw Error('No pude iniciar el codificador de video.');
      if(navigator.wakeLock?.request)void navigator.wakeLock.request('screen').then(lock=>{
        if(engine.state==='closed')void lock.release();else wake=lock;
      }).catch(()=>{});
      return await new Promise((resolve,reject)=>{
        let finished=false,start=null, stoppedNormally=false,lastTick=-1,totalBytes=0;
        const chunks=[];
        const fail=error=>{if(finished)return;finished=true;reject(error);};
        const hidden=()=>{if(document.hidden)fail(abort());};
        const cancelled=()=>fail(abort());
        const interrupted=()=>{if(engine.state==='interrupted')fail(Error('El sistema interrumpió el audio. Vuelve a exportar con el Taller abierto.'));};
        detach=()=>{signal?.removeEventListener('abort',cancelled);document.removeEventListener('visibilitychange',hidden);engine.removeEventListener('statechange',interrupted);};
        signal?.addEventListener('abort',cancelled,{once:true});
        document.addEventListener('visibilitychange',hidden);
        engine.addEventListener('statechange',interrupted);
        if(signal?.aborted||document.hidden){fail(abort());return;}
        rec.ondataavailable=event=>{
          if(!event.data.size)return;
          totalBytes+=event.data.size;
          if(totalBytes>450_000_000){fail(Error('El video es demasiado grande para exportarlo en este navegador.'));return;}
          chunks.push(event.data);
        };
        rec.onerror=()=>fail(Error('El navegador interrumpió la grabación. No se guardó un video incompleto.'));
        rec.onstop=()=>{
          if(finished)return;
          if(!stoppedNormally||!totalBytes){fail(Error('No se creó un video completo.'));return;}
          finished=true;
          const mime=rec.mimeType?.split(';')[0] || chunks[0].type?.split(';')[0] || 'video/'+extension;
          resolve({blob:new Blob(chunks,{type:mime}),extension:mime==='video/mp4'?'mp4':extension,width,height,duration});
        };
        source.onended=()=>{
          if(finished)return;
          stoppedNormally=true;progress(100);
          try {rec.stop();}catch(error){fail(error);}
        };
        try{
          rec.start(800);
          start=engine.currentTime+.12;
          if(silent){source.start(start);source.stop(start+duration);}
          else source.start(start,from,duration);
          const draw=()=>{
            if(finished||stoppedNormally)return;
            const t=Math.max(0,Math.min(duration,engine.currentTime-start));
            try{currentFrame(from+t);}catch(error){fail(error);return;}
            const pct=Math.floor(t/duration*100);
            if(pct!==lastTick){lastTick=pct;progress(pct);}
            raf=requestAnimationFrame(draw);
          };
          draw();
          if(!finished)timeout=setTimeout(()=>fail(Error('La exportación no pudo terminar. Intenta nuevamente con el Taller abierto.')),(duration+15)*1000);
        }catch(error){fail(error);}

      });
    }finally{cleanup();}
  }
  window.MandarinitaAnimationVideo={supported,render,paintTitle,fadeAt};
})();
