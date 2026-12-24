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
  function paint(ctx, width, height, image, framing, caption, title, drawInk) {
    ctx.fillStyle = '#211c19';ctx.fillRect(0,0,width,height);
    if (image) {
      const iw = image.naturalWidth || image.width, ih = image.naturalHeight || image.height;
      const zoom = Math.min(width/iw,height/ih) * (framing?.zoom ?? 1);
      const drawWidth = iw*zoom, drawHeight = ih*zoom;
      ctx.drawImage(image,(width-drawWidth)/2+(framing?.x??0)*width/100,
        (height-drawHeight)/2+(framing?.y??0)*height/100,drawWidth,drawHeight);
    }
    if(drawInk){
      const zoom=framing?.zoom??1;
      ctx.save();
      ctx.translate(width*(.5+(framing?.x??0)/100),height*(.5+(framing?.y??0)/100));
      ctx.scale(zoom,zoom);ctx.translate(-width/2,-height/2);
      drawInk(ctx,width,height);ctx.restore();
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
  async function render({file,silentDuration,orientation,range,plans,subtitles,fades,titleAt,inkAt,loadPanel,signal,progress=()=>{}}) {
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
        paint(ctx,width,height,scene.image,scene.framingAt?.(t)??scene.framing,text,titleAt?.(t),inkAt?((...args)=>inkAt(...args,t,scene)):null);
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
  // GIF89a, Appendix F: indexed frames, LZW, and 255-byte data sub-blocks.
  // https://giflib.sourceforge.net/gifstandard/GIF89a.html
  const GIF_LIMIT=20;
  const gifKey=(r,g,b)=>(r>>3)*1024+(g>>3)*32+(b>>3);
  function gifPalette(hist){
    const bins=[];
    for(const [key,entry] of hist)bins.push({key,n:entry[0],rgb:entry.slice(1).map(x=>Math.round(x/entry[0]))});
    function box(list){
      const lo=[255,255,255],hi=[0,0,0];let n=0;
      for(const color of list){n+=color.n;for(let k=0;k<3;k++){lo[k]=Math.min(lo[k],color.rgb[k]);hi[k]=Math.max(hi[k],color.rgb[k]);}}
      const ranges=hi.map((v,k)=>v-lo[k]), max=Math.max(...ranges);
      return {list,n,axis:ranges.indexOf(max),score:list.length>1?max*Math.sqrt(n):-1};
    }
    const boxes=[box(bins)];
    while(boxes.length<256){
      boxes.sort((a,b)=>b.score-a.score);
      const head=boxes.shift();
      if(!head||head.score<=0){if(head)boxes.unshift(head);break;}
      const {list,n,axis}=head;
      list.sort((a,b)=>a.rgb[axis]-b.rgb[axis]);
      let count=0,i=0;
      for(;i<list.length-1;i++){count+=list[i].n;if(count>=n/2)break;}
      i=Math.min(i+1,list.length-1);
      boxes.push(box(list.slice(0,i)),box(list.slice(i)));
    }
    const colors=boxes.map(({list,n})=>{
      const rgb=[0,0,0];
      for(const point of list)for(let k=0;k<3;k++)rgb[k]+=point.n*point.rgb[k];
      return rgb.map(v=>Math.round(v/Math.max(1,n)));
    });
    const palette=new Uint8Array(768);
    colors.forEach((rgb,i)=>palette.set(rgb,i*3));
    const cache=new Int16Array(32768);cache.fill(-1);
    function quantize(rgba){
      const indices=new Uint8Array(rgba.length>>2);
      for(let x=0,i=0;x<rgba.length;x+=4,i++){
        const r=rgba[x],g=rgba[x+1],b=rgba[x+2],key=gifKey(r,g,b);
        let best=cache[key];
        if(best<0){
          let dist=Infinity;best=0;
          for(let j=0;j<colors.length;j++){
            const c=colors[j],dr=c[0]-r,dg=c[1]-g,db=c[2]-b;
            const e=dr*dr*2+dg*dg*3+db*db;
            if(e<dist){dist=e;best=j;if(!e)break;}
          }
          cache[key]=best;
        }
        indices[i]=best;
      }
      return indices;
    }
    return {palette,quantize};
  }
  function gifLzw(pixels){
    const clear=256, end=257, dict=new Map(), bytes=[];
    let bitSize=9,next=258,bits=0,value=0;
    function emit(n){
      value|=n<<bits;bits+=bitSize;
      while(bits>=8){bytes.push(value&255);value>>>=8;bits-=8;}
    }
    emit(clear);
    let prefix=pixels[0];
    for(let i=1;i<pixels.length;i++){
      const color=pixels[i],key=(prefix<<8)|color, match=dict.get(key);
      if(match!==undefined){prefix=match;continue;}
      emit(prefix);
      if(next<4096){
        dict.set(key,next++);
        // GIF's decoder has one fewer dictionary entry before it reads the next code.
        if(next>(1<<bitSize)&&bitSize<12)bitSize++;
      }else{
        emit(clear);dict.clear();next=258;bitSize=9;
      }
      prefix=color;
    }
    emit(prefix);
    // Reading the final pixel sequence can bring the decoder to the next bit width.
    if(next===(1<<bitSize)&&bitSize<12)bitSize++;
    emit(end);if(bits)bytes.push(value&255);
    const data=new Uint8Array(2+bytes.length+Math.ceil(bytes.length/255));
    data[0]=8;let source=0,target=1;
    while(source<bytes.length){
      const n=Math.min(255,bytes.length-source);data[target++]=n;
      for(let j=0;j<n;j++)data[target++]=bytes[source++];
    }
    data[target]=0;
    return data;
  }
  async function renderGif({orientation,range,silentDuration,plans,subtitles,fades,titleAt,inkAt,loadPanel,signal,progress=()=>{},loop=true}){
    const start=range?.start??0,end=Math.min(range?.end??silentDuration,silentDuration),duration=end-start;
    if(!Number.isFinite(duration)||duration<.245||start<0)throw Error('El fragmento del GIF debe durar al menos 0.25 s.');
    if(duration>GIF_LIMIT+.0005)throw Error('Elige un fragmento de hasta '+GIF_LIMIT+' segundos para el GIF.');
    const [width,height]=orientation==='horizontal'?[640,360]:[360,640];
    const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
    const ctx=canvas.getContext('2d',{alpha:false,willReadFrequently:true});
    if(!ctx)throw Error('El navegador no pudo preparar el lienzo para el GIF.');
    const check=()=>{if(signal?.aborted||document.hidden)throw abort();};
    const breathe=()=>new Promise(resolve=>setTimeout(resolve,0));
    const candidate=plans.slice(Math.max(0,plans.findLastIndex(p=>p.t<=start))).filter((p,i)=>i===0||p.t<end);
    const scenes=[];
    for(const p of candidate){check();const image=await loadPanel(p,width,height);if(!image)throw Error('No pude preparar una viñeta.');scenes.push({...p,image});}
    if(!scenes.length)throw Error('Agrega una viñeta antes de exportar.');
    const frameAt=t=>{
      const scene=scenes.findLast(p=>p.t<=t)??scenes[0];
      const text=subtitles.find(c=>t>=c.start&&t<c.end)?.text||'';
      paint(ctx,width,height,scene.image,scene.framingAt?.(t)??scene.framing,text,titleAt?.(t),inkAt?((...args)=>inkAt(...args,t,scene)):null);
      const alpha=fadeAt(fades,t);
      if(alpha){ctx.save();ctx.globalAlpha=alpha;ctx.fillStyle='#000';ctx.fillRect(0,0,width,height);ctx.restore();}
      return ctx.getImageData(0,0,width,height).data;
    };
    const hist=new Map(), samples=Math.min(8,Math.max(2,Math.ceil(duration*2)));
    for(let s=0;s<samples;s++){
      check();
      const rgba=frameAt(start+Math.max(0,duration-.01)*s/(samples-1));
      for(let i=0;i<rgba.length;i+=28){
        const key=gifKey(rgba[i],rgba[i+1],rgba[i+2]);
        const v=hist.get(key);
        if(v){v[0]++;v[1]+=rgba[i];v[2]+=rgba[i+1];v[3]+=rgba[i+2];}
        else hist.set(key,[1,rgba[i],rgba[i+1],rgba[i+2]]);
      }
      await breathe();
    }
    const {palette,quantize}=gifPalette(hist), le=n=>[n&255,(n>>>8)&255];
    const parts=[Uint8Array.of(71,73,70,56,57,97,...le(width),...le(height),0xf7,0,0),palette];
    // The Netscape extension's count 0 means infinite. Do not write it for a single play.
    if(loop)parts.push(Uint8Array.of(0x21,0xff,11,78,69,84,83,67,65,80,69,50,46,48,3,1,0,0,0));
    const cs=Math.round(duration*100), descriptor=Uint8Array.of(0x2c,0,0,0,0,...le(width),...le(height),0);
    let size=0;
    const count=Math.ceil(cs/8);
    for(let i=0;i<count;i++){
      const offset=Math.floor(i*cs/count), next=Math.floor((i+1)*cs/count);
      check();
      const rgba=frameAt(start+offset/100), encoded=gifLzw(quantize(rgba));
      size+=encoded.length+descriptor.length+8;
      if(size>20_000_000)throw Error('Este GIF pesa demasiado. Prueba con un fragmento más corto.');
      const delay=next-offset;
      parts.push(Uint8Array.of(0x21,0xf9,4,4,...le(delay),0,0),descriptor,encoded);
      progress(Math.floor(next*100/cs));await breathe();
    }
    check();parts.push(Uint8Array.of(0x3b));
    return {blob:new Blob(parts,{type:'image/gif'}),extension:'gif',width,height,duration:cs/100};
  }

  window.MandarinitaAnimationVideo={supported,render,paintTitle,fadeAt,renderGif,GIF_LIMIT};
})();
