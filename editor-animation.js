(() => {
  'use strict';
  const $ = (root, name) => root.querySelector(name);
  const clamp = (n,a,b) => Math.max(a, Math.min(n,b));
  const time = s => new Date(Math.round(s * 1000)).toISOString().slice(11,23);
  const rest={x:0,y:0,zoom:1};
  function cameraAt(camera,end,t,start,stop){
    if(!end||!(stop>start))return camera;
    const u=clamp((t-start)/(stop-start),0,1), a=u*u*(3-2*u);
    return {x:camera.x+(end.x-camera.x)*a,y:camera.y+(end.y-camera.y)*a,zoom:camera.zoom+(end.zoom-camera.zoom)*a};
  }
  // Waveform bins cover the entire source, including its final partial bin.
  // Only the artist's existing decoded samples are inspected; no sound is created.
  function waveformPeaks(buffer,bins=520){
    const count=Math.min(bins,buffer.length);
    if(!count)return [];
    const channels=Array.from({length:Math.min(buffer.numberOfChannels,2)},(_,i)=>buffer.getChannelData(i));
    const result=new Float32Array(count);
    // Keep the existing iOS editing budget; long playback-only tracks get a sampled overview.
    const stride=Math.max(1,Math.ceil(buffer.length*channels.length/26_000_000));
    for(let i=0;i<count;i++){
      const begin=Math.floor(i*buffer.length/count),end=Math.floor((i+1)*buffer.length/count);
      let peak=0;
      for(const channel of channels){
        for(let j=begin;j<end;j+=stride)peak=Math.max(peak,Math.abs(channel[j]));
        peak=Math.max(peak,Math.abs(channel[end-1]));
      }
      result[i]=Math.min(1,peak);
    }
    return result;
  }
  // Project source bins onto the audible time range, including silence after trimming/moving.
  function waveformColumns(peaks,sourceDuration,edit,viewStart,viewEnd,columns){
    const result=new Float32Array(columns);
    if(!peaks?.length||!(sourceDuration>0)||!(viewEnd>viewStart)||!(edit.out>edit.in))return result;
    const duration=edit.out-edit.in;
    for(let i=0;i<columns;i++){
      const from=Math.max(edit.at,viewStart+(viewEnd-viewStart)*i/columns);
      const to=Math.min(edit.at+duration,viewStart+(viewEnd-viewStart)*(i+1)/columns);
      if(to<=from)continue;
      const begin=Math.max(0,Math.floor((edit.in+from-edit.at)*peaks.length/sourceDuration));
      const end=Math.min(peaks.length,Math.ceil((edit.in+to-edit.at)*peaks.length/sourceDuration));
      for(let j=begin;j<end;j++)result[i]=Math.max(result[i],peaks[j]);
      const localFrom=from-edit.at,localTo=to-edit.at;
      result[i]*=Math.max(audioEnvelope(edit,localFrom),audioEnvelope(edit,localTo),audioEnvelope(edit,clamp(edit.fadeIn||0,localFrom,localTo)));
    }
    return result;
  }
  // Keep source and montage time distinct. Accept only a clip that fits both.
  function validateAudioEdit({at,in:from,out,gain=1,fadeIn=0,fadeOut=0},duration){
    if(![at,from,out,duration].every(Number.isFinite)||duration<=0||at<0||from<0||out>duration||out<=from)return null;
    if(out-from<Math.min(.25,duration)-1e-8||at+out-from>duration+1e-8)return null;
    if(![gain,fadeIn,fadeOut].every(Number.isFinite)||gain<0||gain>1||fadeIn<0||fadeOut<0||fadeIn+fadeOut>out-from+1e-8)return null;
    return {at,in:from,out,...(gain!==1?{gain}:{}),...(fadeIn?{fadeIn}:{}),...(fadeOut?{fadeOut}:{})};
  }
  // Parameters are non-destructive metadata. Shortening a clip limits its fades
  // proportionally; moving it leaves the mix unchanged.
  function fitAudioMix(edit){
    const length=Math.max(0,edit.out-edit.in), gain=clamp(Number.isFinite(edit.gain)?edit.gain:1,0,1);
    let fadeIn=Math.max(0,Number.isFinite(edit.fadeIn)?edit.fadeIn:0),fadeOut=Math.max(0,Number.isFinite(edit.fadeOut)?edit.fadeOut:0);
    if(fadeIn+fadeOut>length){const ratio=length/(fadeIn+fadeOut);fadeIn*=ratio;fadeOut*=ratio;}
    return {...edit,gain,fadeIn,fadeOut};
  }
  function audioEnvelope(edit,t){
    const length=edit.out-edit.in;
    if(!Number.isFinite(t)||t<0||t>length||length<=0)return 0;
    const gain=Number.isFinite(edit.gain)?clamp(edit.gain,0,1):1;
    const fadeIn=edit.fadeIn||0,fadeOut=edit.fadeOut||0;
    return gain*Math.min(1,fadeIn>0?t/fadeIn:1,fadeOut>0?(length-t)/fadeOut:1);
  }
  // Visual envelope, not a simulated audio waveform. Reuses the applied mix.
  function mixCurve(edit){
    const fitted=fitAudioMix(edit),length=fitted.out-fitted.in;
    if(!(length>0))return '0,44 240,44';
    const y=44-fitted.gain*38,fadeIn=fitted.fadeIn,fadeOut=fitted.fadeOut;
    return [[0,fadeIn?44:y],[240*fadeIn/length,y],[240*(length-fadeOut)/length,y],[240,fadeOut?44:y]].map(([x,y])=>x.toFixed(2)+','+y.toFixed(2)).join(' ');
  }
  const short = s => time(s).slice(3,11).replace(/^0(?=\d:)/,'');
  const button = (text, action) => { const el = document.createElement('button'); el.type='button'; el.textContent=text; el.onclick=action; return el; };
  // Lucide (ISC), same paths and line weight as the Taller's smaller icon registry.
  const animGlyphs = {
  "arrowLeft": "<path d=\"m15 18-6-6 6-6M9 12h12\"/>",
  "undo": "<path d=\"M3 7v6h6M21 17a9 9 0 0 0-15-6.7L3 13\"/>",
  "redo": "<path d=\"M21 7v6h-6M3 17a9 9 0 0 1 15-6.7l3 2.7\"/>",
  "zoomIn": "<circle cx=\"11\" cy=\"11\" r=\"8\"/><path d=\"m21 21-4.35-4.35M11 8v6M8 11h6\"/>",
  "zoomOut": "<circle cx=\"11\" cy=\"11\" r=\"8\"/><path d=\"m21 21-4.35-4.35M8 11h6\"/>",
  "text": "<path d=\"M4 6V4h16v2M12 4v16M8 20h8\"/>",
  "layers": "<path d=\"m12 2 9 5-9 5-9-5 9-5zM3 12l9 5 9-5M3 17l9 5 9-5\"/>",
  "layersPlus": "<path d=\"m12 2 9 5-9 5-9-5 9-5zM3 12l9 5 9-5M3 17l9 5 9-5M19 3v6M16 6h6\"/>",
  "monitor": "<rect x=\"3\" y=\"4\" width=\"18\" height=\"13\" rx=\"2\"/><path d=\"M8 21h8m-4-4v4\"/>",
  "eye": "<path d=\"M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z\"/><circle cx=\"12\" cy=\"12\" r=\"3\"/>",
  "sparkles": "<path d=\"m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Zm7 11 .9 2.1L22 17l-2.1.9L19 20l-.9-2.1L16 17l2.1-.9L19 14ZM5 2l.7 1.8L7.5 4.5l-1.8.7L5 7l-.7-1.8L2.5 4.5l1.8-.7L5 2Z\"/>",
  "upload": "<path d=\"M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4m4-5 5-5 5 5m-5-5v12\"/>",
  "download": "<path d=\"M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4m4-5 5 5 5-5m-5 5V3\"/>",
  "fileDown": "<path d=\"M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z\"/><path d=\"M14 2v6h6m-8 3v7m0 0 3-3m-3 3-3-3\"/>",
  "clock": "<circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M12 7v5l3 2\"/>",
  "sliders": "<path d=\"M4 21v-7m0-4V3m8 18v-9m0-4V3m8 18v-5m0-4V3M2 14h4m4-6h4m4 8h4\"/>",
  "type": "<path d=\"M4 6V4h16v2M12 4v16m-4 0h8\"/>",
  "sun": "<circle cx=\"12\" cy=\"12\" r=\"4\"/><path d=\"M12 2v2m0 16v2m10-10h-2M4 12H2m17.07 7.07-1.42-1.42M6.35 6.35 4.93 4.93m14.14 0-1.42 1.42M6.35 17.65l-1.42 1.42\"/>",
  "moon": "<path d=\"M20.985 12.486A9 9 0 1 1 11.514 3.015a7 7 0 0 0 9.471 9.471Z\"/>",
  "close": "<path d=\"m6 6 12 12M18 6 6 18\"/>",
  "replace": "<path d=\"M17 2l4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4m14-1v2a3 3 0 0 1-3 3H3\"/>",
  "chevronLeft": "<path d=\"m15 18-6-6 6-6\"/>",
  "chevronRight": "<path d=\"m9 18 6-6-6-6\"/>",
  "play": "<path d=\"M8 5v14l12-7z\"/>",
  "stop": "<rect x=\"6\" y=\"6\" width=\"12\" height=\"12\" rx=\"1\"/>"
};
  const glyph = name => `<svg class="anim-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${animGlyphs[name]}</svg>`;
  function decorate(el,name,label=null,only=false){
    if(!el)return;
    const shared=name==='undo'||name==='redo'?document.querySelector('#'+name+' svg')?.cloneNode(true):null;
    for(const icon of el.querySelectorAll(':scope > .anim-icon'))icon.remove();
    if(only)el.replaceChildren();
    if(label){el.setAttribute('aria-label',label);el.title=label;}
    if(shared){shared.setAttribute('class','anim-icon');el.prepend(shared);}
    else el.insertAdjacentHTML('afterbegin',glyph(name));
    el.classList.add(only?'anim-icon-only':'anim-icon-label');
  }
  const intro = `<header class="anim-head">
    <button type="button" data-a="close" aria-label="Volver al lienzo" title="Volver al lienzo"></button>
    <div class="anim-heading"><h2 id="anim-title">Animación</h2><p data-a="title"></p></div>
    <div class="anim-themes anim-segment" role="group" aria-label="Apariencia"><button type="button" data-theme-choice="system" aria-pressed="true">Sistema</button><button type="button" data-theme-choice="dark" aria-pressed="false">Oscuro</button><button type="button" data-theme-choice="light" aria-pressed="false">Claro</button></div>
  </header>
  <div class="anim-body">
    <section class="anim-monitor" aria-label="Visor de animación">
       <div class="anim-monitor-top"><span data-a="shot"></span><div class="anim-segment" role="group" aria-label="Vista del visor"><button type="button" data-a="see-edit" aria-pressed="true">Montaje</button><button type="button" data-a="switch-final" aria-pressed="false" disabled><span>Video final</span></button></div></div>
       <div class="anim-stage">    <div class="anim-frame"><div data-a="art"></div><canvas class="anim-ink-preview" data-a="cel-preview" aria-hidden="true" hidden></canvas><canvas data-a="title-preview" aria-hidden="true" hidden></canvas><p data-a="caption" hidden></p><div class="anim-film-fade" data-a="film-fade" aria-hidden="true"></div></div>
<video data-a="preview-file" controls playsinline preload="metadata" aria-label="Video final generado" hidden></video><img data-a="preview-gif" class="anim-gif-preview" alt="GIF animado generado" tabindex="-1" hidden></div>
       <div class="anim-monitor-bottom"><button type="button" class="anim-monitor-play" data-a="play" aria-label="Reproducir montaje" disabled><svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path class="a-play" d="M8 5v14l12-7z" fill="currentColor"/><path class="a-pause" d="M8 5v14m8-14v14" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg><span>Reproducir</span></button><p data-a="screen-note" hidden>Vista del archivo generado</p><button type="button" data-a="open-output">Salida</button>
         <div class="anim-segment anim-formats" role="group" aria-label="Formato del video"><button type="button" data-format-choice="vertical" aria-pressed="true">9:16</button><button type="button" data-format-choice="horizontal" aria-pressed="false">16:9</button></div>    <label class="anim-fallback" hidden>Formato <select data-a="format"><option value="vertical">Vertical · 9:16</option><option value="horizontal">Horizontal · 16:9</option></select></label>
</div>
    </section>
    <section class="anim-timeline" aria-label="Línea de tiempo">
      <div class="anim-track-top"><h3>Línea de tiempo</h3>    <div class="anim-transport"><output data-a="clock">0:00.00</output><div class="anim-cut-shortcuts" role="group" aria-label="Recorrer viñetas"><button type="button" data-a="prev-cut" disabled></button><button type="button" data-a="next-cut" disabled></button></div></div>
</div>
          <div class="anim-track"><canvas data-a="wave" width="640" height="54" aria-hidden="true"></canvas><div data-a="markers" aria-hidden="true"></div><label>Posición del audio <input data-a="seek" type="range" min="0" max="0" step=".01" value="0" disabled></label></div>

      <div class="anim-board-actions"><button type="button" data-a="board-title">Texto</button><button type="button" data-a="board-fade">Fundido</button><button type="button" data-a="board-cels" disabled>Papel cebolla</button><div class="anim-board-history" role="group" aria-label="Historial de la línea de tiempo"><button type="button" data-a="board-undo" disabled></button><button type="button" data-a="board-redo" disabled></button></div><button type="button" data-a="board-zoom" aria-pressed="false"></button></div>
      <p class="anim-board-tip">Arrastra un bloque para moverlo o sus bordes para ajustar el tiempo. Toca la regla para ir a ese punto.</p>
      <div class="anim-board" data-a="board" aria-label="Pistas editables"></div>
      <div class="anim-scene-strip" data-a="scene-strip" hidden></div>
    </section>
    <section class="anim-editor" aria-label="Herramientas de animación">
      <div class="anim-tabs" role="tablist" aria-label="Herramientas"><button type="button" id="anim-tab-edit" data-pane="edit" role="tab" aria-controls="anim-pane-edit" aria-selected="true">Montaje</button><button type="button" id="anim-tab-text" data-pane="text" role="tab" aria-controls="anim-pane-text" aria-selected="false" tabindex="-1">Textos</button><button type="button" id="anim-tab-output" data-pane="output" role="tab" aria-controls="anim-pane-output" aria-selected="false" tabindex="-1">Salida</button></div>
      <section role="tabpanel" id="anim-pane-edit" aria-labelledby="anim-tab-edit">    <div class="anim-audio"><label class="anim-file-pick"><span>Elegir audio</span><input data-a="file" type="file" accept="audio/*,.wav,.mp3,.m4a"></label><span data-a="filename"></span>
    <audio preload="metadata" data-a="audio"></audio><button type="button" data-a="sample" hidden>Cargar audio de muestra</button><button type="button" data-a="remove-audio" hidden>Quitar del montaje</button></div>
    <details class="anim-reframe" data-a="audio-edit" hidden><summary>Audio · recorte y mezcla</summary>
      <div class="anim-audio-inspector">
      <div class="anim-audio-mix-heading"><strong>Recorte</strong><small>Segundos · origen y montaje</small></div>
      <div class="anim-trim-fields">
        <label>Desde<input data-a="audio-in" aria-label="Inicio en el original (segundos)" type="number" min="0" step=".001" inputmode="decimal"></label>
        <label>Hasta<input data-a="audio-out" aria-label="Final en el original (segundos)" type="number" min="0" step=".001" inputmode="decimal"></label>
        <label>Posición<input data-a="audio-at" aria-label="Posición en el montaje (segundos)" type="number" min="0" step=".001" inputmode="decimal"></label>
      </div>
      <div class="anim-audio-mix">
        <div class="anim-audio-mix-heading"><strong>Mezcla</strong><small>El sonido original se conserva.</small></div>
        <label class="anim-gain-label" for="anim-audio-gain"><span>Volumen</span><output data-a="gain-value">100%</output></label>
        <input id="anim-audio-gain" data-a="audio-gain" type="range" min="0" max="100" step="1" value="100" aria-label="Volumen del audio en porcentaje">
        <div class="anim-fade-fields"><label>Entrada suave (s)<input data-a="audio-fade-in" type="number" min="0" step=".05" inputmode="decimal" value="0"></label><label>Salida suave (s)<input data-a="audio-fade-out" type="number" min="0" step=".05" inputmode="decimal" value="0"></label></div>
        <figure class="anim-mix-envelope">
          <figcaption><span>Curva de volumen</span><span data-a="mix-duration"></span></figcaption>
          <svg viewBox="0 0 240 48" preserveAspectRatio="none" role="img" aria-label="Curva de volumen del recorte" data-a="mix-graph">
            <path d="M0 44H240M0 6H240" class="anim-mix-grid"/>
            <polygon data-a="mix-area" points="0,44 0,6 240,6 240,44"/>
            <polyline data-a="mix-line" points="0,6 240,6"/>
          </svg>
          <div class="anim-mix-endpoints"><span>Inicio</span><span>Fin</span></div>
        </figure>
        <p class="anim-mix-note">Se aplica al monitor y al video exportado. Conserva el archivo original.</p>
      </div>
      <p data-a="audio-edit-status" role="status"></p>
      <div class="anim-mix-actions"><button type="button" data-a="audio-apply" class="primary">Aplicar audio</button>
      <button type="button" data-a="audio-restore">Restaurar original</button></div>
      </div>
    </details>
    <div class="anim-silent-span" data-a="silent-span" hidden><span>Duración</span><div role="group" aria-label="Duración del montaje sin audio"><button type="button" data-a="less-time" aria-label="Quitar un segundo">−1 s</button><output data-a="span-value"></output><button type="button" data-a="more-time" aria-label="Añadir un segundo">+1 s</button></div></div>
    <details class="anim-plans"><summary>Viñetas de la animación</summary><p>Las viñetas mantienen su orden. Puedes ajustar cuándo empieza cada plano.</p><div data-a="plans"></div></details>
    <details class="anim-turn" data-a="turn" hidden>
      <summary>Giro del personaje</summary>
      <div class="anim-turn-controls">
        <label>Personaje <select data-a="turn-item"></select></label>
        <label>Vista final <select data-a="turn-end"></select></label>
        <p data-a="turn-route"></p>
      </div>
    </details>
    <details class="anim-reframe"><summary>Encuadre de esta viñeta</summary>
      <div class="anim-motion">
        <label><input type="checkbox" role="switch" data-a="motion"> Mover el encuadre durante la viñeta</label>
        <div data-a="motion-controls" hidden>
          <p>Ajusta el inicio y el final. La cámara se mueve suavemente entre ambos.</p>
          <label>Editar <select data-a="motion-edge"><option value="start">Encuadre inicial</option><option value="end">Encuadre final</option></select></label>
        </div>
      </div>
      <label>Horizontal <input data-a="x" type="range" min="-100" max="100" step="1"></label>
      <label>Vertical <input data-a="y" type="range" min="-100" max="100" step="1"></label>
      <label>Acercar <input data-a="zoom" type="range" min="1" max="3" step=".01"></label>
      <button data-a="reset" type="button">Restaurar encuadre</button>
    </details>
</section>
      <section role="tabpanel" id="anim-pane-text" aria-labelledby="anim-tab-text" hidden>    <section class="anim-lyrics" aria-label="Letra sincronizada"><h3>Letra sincronizada</h3>
    <details data-a="paste" open><summary>Pegar letra</summary><label for="anim-paste">Una frase por línea</label><textarea id="anim-paste" data-a="lyrics" rows="3" maxlength="40000"></textarea><button type="button" data-a="import">Crear pista de letra</button></details>
    <p data-a="instruction">Reproduce el audio y toca «Marcar» justo al empezar cada frase.</p>
    <div class="anim-markbar"><button class="primary" type="button" data-a="next" disabled>Marcar siguiente frase</button><button type="button" data-a="vtt" disabled>Descargar subtítulos (.vtt)</button></div>
    <ol data-a="lines"></ol></section>
    <details class="anim-text">
      <summary>Textos en pantalla</summary>
      <p>Agrega un título o una onomatopeya. Estos textos van en el video, no en los subtítulos .vtt.</p>
      <button type="button" data-a="add-title" disabled>Añadir texto aquí</button>
      <p data-a="title-status" role="status"></p>
      <ol data-a="titles"></ol>
    </details>
</section>
      <section role="tabpanel" id="anim-pane-output" aria-labelledby="anim-tab-output" hidden>    <section class="anim-video" aria-label="Exportación">
      <div class="anim-export-type"><div class="anim-segment" role="group" aria-label="Tipo de archivo">
        <button type="button" data-file-choice="video" aria-pressed="true">Video</button>
        <button type="button" data-file-choice="gif" aria-pressed="false">GIF animado</button>
      </div><div data-a="gif-options" hidden><span>Repetición</span><div class="anim-segment" role="group" aria-label="Repetición del GIF">
        <button type="button" data-loop-choice="once" aria-pressed="false">Una vez</button>
        <button type="button" data-loop-choice="forever" aria-pressed="true">En bucle</button>
      </div></div></div>
      <div class="anim-segment anim-export-choices" role="group" aria-label="Qué exportar"><button type="button" data-range-choice="full" aria-pressed="true">Video completo</button><button type="button" data-range-choice="clip" aria-pressed="false">Fragmento</button></div><label hidden>Qué exportar <select data-a="export-scope" disabled><option value="full">Video completo</option><option value="clip">Solo un fragmento</option></select></label>
      <div class="anim-export-range" data-a="export-range" hidden>
        <p>Mueve el cabezal, marca el inicio y el final, y escucha el corte antes de exportar.</p>
        <div class="anim-export-points">
          <label>Inicio (segundos)<input data-a="clip-start" type="number" min="0" step=".001" inputmode="decimal"></label>
          <button type="button" data-a="mark-start">Marcar inicio aquí</button>
          <label>Final (segundos)<input data-a="clip-end" type="number" min="0" step=".001" inputmode="decimal"></label>
          <button type="button" data-a="mark-end">Marcar final aquí</button>
        </div>
        <p data-a="clip-duration" role="status"></p>
        <button type="button" data-a="play-clip">Escuchar fragmento</button>
      </div>
      <div class="anim-video-actions"><button type="button" data-a="video" disabled><span>Generar video</span></button><button type="button" data-a="see-final" hidden><span>Ver video final</span></button><button type="button" data-a="stop-video" hidden>Cancelar exportación</button><a data-a="download-video" hidden>Descargar video</a></div>
      <p data-a="video-note">Incluye el audio, los textos en pantalla y la letra marcada. Puedes verlo aquí antes de descargarlo.</p>
      <progress data-a="video-progress" max="100" value="0" aria-label="Progreso de exportación" hidden></progress>
      <p data-a="video-status" role="status"></p>
    </section>
</section>
      <p class="anim-status" data-a="status" role="status"></p>
    </section>
  </div>`;
  function db() {
    return new Promise((resolve,reject) => {
      const req=indexedDB.open('mandarinita-animation',1);
      req.onupgradeneeded=()=>req.result.createObjectStore('projects');
      req.onsuccess=()=>resolve(req.result); req.onerror=()=>reject(req.error);
    });
  }
  async function io(key, record, replacementAudio) {
    const d=await db();
    try {return await new Promise((resolve,reject)=>{
      const tx=d.transaction('projects',record?'readwrite':'readonly'), os=tx.objectStore('projects');
      const req=record?os.put(record,key):os.get(key);
      const audioKey=`${key}:audio-data`;
      const sound=record?(replacementAudio?os.put(replacementAudio,audioKey):null):os.get(audioKey);
      tx.oncomplete=()=>resolve(record?null:{record:req.result,sound:sound.result});
      tx.onabort=tx.onerror=()=>reject(tx.error||req.error);
    });} finally {d.close();}
  }
  function makeSample() {
    const rate=16000, length=rate*12, buffer=new ArrayBuffer(44+length*2), v=new DataView(buffer);
    for (const [offset,s] of [[0,'RIFF'],[8,'WAVEfmt '],[36,'data']]) [...s].forEach((c,i)=>v.setUint8(offset+i,c.charCodeAt(0)));
    v.setUint32(4,36+length*2,true);v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);
    v.setUint32(24,rate,true);v.setUint32(28,rate*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);v.setUint32(40,length*2,true);
    for(let i=0;i<length;i++){const t=i/rate;const phase=t%0.5;v.setInt16(44+i*2,Math.sin(t*2*Math.PI*(Math.floor(t*2)%4===0?392:294))*Math.max(0,1-phase*4)*6000,true);}
    return new File([buffer],'Compás de muestra.wav',{type:'audio/wav'});
  }
  let active = false, pending = Promise.resolve();
  async function open({key,title,panels=[],renderPanel,renderVideoPanel=renderPanel,demo=false,initialCelTracks=[],initialSilentSpan=0}) {
    if(active)return;
    active=true;
    const trigger=document.activeElement;
    const dlg=document.createElement('dialog');dlg.className='anim-dialog';dlg.setAttribute('aria-labelledby','anim-title');dlg.innerHTML=intro;
    const e=k=>$(dlg,`[data-a="${k}"]`);
    for(const [control,icon,label] of [
      ['close','arrowLeft','Volver al lienzo'],['board-undo','undo','Deshacer'],['board-redo','redo','Rehacer'],
      ['board-zoom','zoomIn','Ampliar línea de tiempo'],['prev-cut','chevronLeft','Viñeta anterior'],['next-cut','chevronRight','Viñeta siguiente']
    ])decorate(e(control),icon,label,true);
    for(const [control,icon] of [
      ['board-title','text'],['board-fade','sparkles'],['board-cels','layers'],['open-output','fileDown'],['vtt','download'],
      ['remove-audio','close'],['see-final','eye'],['video','fileDown'],['stop-video','stop'],['add-title','text'],['reset','replace'],['import','text']
    ])decorate(e(control),icon);
    decorate(dlg.querySelector('.anim-file-pick'),'upload');
    // Secondary actions retain their words; only common transport/history controls are icon-only.
    const audio=e('audio'), art=e('art'), frame=art.parentElement;
    const tabs=[...dlg.querySelectorAll('[data-pane]')];
    function pane(name) {
      for(const tab of tabs){
        const active=tab.dataset.pane===name;
        tab.setAttribute('aria-selected',active);tab.tabIndex=active?0:-1;
        dlg.querySelector('#'+tab.getAttribute('aria-controls')).hidden=!active;
      }
    }
    tabs.forEach((tab,i)=>{
      tab.onclick=()=>pane(tab.dataset.pane);
      tab.onkeydown=ev=>{
        const target=ev.key==='ArrowLeft'?tabs[(i+2)%3]:ev.key==='ArrowRight'?tabs[(i+1)%3]:ev.key==='Home'?tabs[0]:ev.key==='End'?tabs[2]:null;
        if(target){ev.preventDefault();target.click();target.focus();}
      };
    });
    const themes=[...dlg.querySelectorAll('[data-theme-choice]')];
    function theme(value){
      if(!['system','dark','light'].includes(value))value='system';
      dlg.dataset.appearance=value;
      for(const control of themes)control.setAttribute('aria-pressed',control.dataset.themeChoice===value);
      try{localStorage.setItem('mandarinita-animation-appearance',value);}catch{}
    }
    let initialTheme='system';try{initialTheme=localStorage.getItem('mandarinita-animation-appearance')||'system';}catch{}
    theme(initialTheme);
    for(const control of themes)control.onclick=()=>theme(control.dataset.themeChoice);
    const formatControls=[...dlg.querySelectorAll('[data-format-choice]')];
    const rangeControls=[...dlg.querySelectorAll('[data-range-choice]')];
    function syncFormat(){
      for(const c of formatControls){c.setAttribute('aria-pressed',e('format').value===c.dataset.formatChoice);c.disabled=e('format').disabled;}
    }
    for(const c of formatControls)c.onclick=()=>{e('format').value=c.dataset.formatChoice;e('format').dispatchEvent(new Event('change'));};
    for(const c of rangeControls)c.onclick=()=>{e('export-scope').value=c.dataset.rangeChoice;e('export-scope').dispatchEvent(new Event('change'));};
    const final=e('preview-file'), finalGif=e('preview-gif');
    let exportKind='video', repeatGif=true, outputKind='video';
    const fileButtons=[...dlg.querySelectorAll('[data-file-choice]')], loopButtons=[...dlg.querySelectorAll('[data-loop-choice]')];
    for(const b of fileButtons)b.onclick=()=>{
      if(exporting||exportKind===b.dataset.fileChoice)return;
      exportKind=b.dataset.fileChoice;clearOutput();videoMessage('');renderRange();
    };
    for(const b of loopButtons)b.onclick=()=>{
      const repeat=b.dataset.loopChoice==='forever';
      if(exporting||repeat===repeatGif)return;
      repeatGif=repeat;clearOutput();videoMessage('');renderRange();
    };
    function viewFinal(show,scroll=false){
      if(show&&!outputUrl)return;
      if(show){stopSilent();stopAudition();audio.pause();}
      else {final.pause();}
      const gif=outputKind==='gif';
      final.hidden=!show||gif;finalGif.hidden=!show||!gif;frame.hidden=show;
      if(gif&&show&&!finalGif.getAttribute('src'))finalGif.src=outputUrl;
      else if(!show)finalGif.removeAttribute('src');
      e('screen-note').hidden=!show;e('play').hidden=show;
      e('see-edit').setAttribute('aria-pressed',!show);e('switch-final').setAttribute('aria-pressed',show);
      if(show&&scroll){dlg.querySelector('.anim-monitor').scrollIntoView({block:'nearest'});(gif?finalGif:final).focus({preventScroll:true});}
    }
    finalGif.onerror=()=>{if(outputUrl&&outputKind==='gif'&&!finalGif.hidden){viewFinal(false);videoMessage('No pude mostrar el GIF aquí. Puedes descargarlo.');}};
    final.onerror=()=>{if(outputUrl&&outputKind==='video'){viewFinal(false);videoMessage('El navegador no abrió el reproductor. Puedes descargar el archivo.');}};
    e('open-output').onclick=()=>{pane('output');const control=dlg.querySelector('#anim-tab-output');control.scrollIntoView({block:'nearest'});control.focus({preventScroll:true});};
    e('see-edit').onclick=()=>viewFinal(false);
    e('switch-final').onclick=()=>viewFinal(true,true);
    e('see-final').onclick=()=>viewFinal(true,true);
    let savingRevision=0, selecting=false, unsavedAudio=null, currentFile=null, playbackFile=null, exporting=null, outputUrl="";
    let model={format:'vertical',lines:[],titles:[],starts:{},framing:{},motion:{},fades:[],turns:[],celTracks:structuredClone(initialCelTracks),silentSpan:initialSilentSpan,audioName:null}, storageOK=true, url='', ready=false, peaks=null, waveSeq=0, visibleId=null, revision=0, dirty=false;
    let silentAt=0,silentStart=null,silentRaf=0, monitorObserver=null;
    let decodedAudio=null, sourceDuration=0, restoreTime=null, preparingSound=false, soundRevision=0, audioFieldKey='';
    const cache=new Map(), boardThumbs=new Map();
    let thumbObserver;
    let lastOverlay='', celPaintKey='', celRevision=0, celDialog=null, visibleArtId='', turnPanelId=null, turnItemId=null;
    const findTurn=(panel)=>model.turns?.find(item=>item.panel===panel?.id);
    function turnRoute(option,end){
      const from=option?.views.find(view=>view.id===option.from), to=option?.views.find(view=>view.id===end);
      if(!from||!to||from.id===to.id)return [];
      const distance=(yaw,start,sign)=>((sign*(yaw-start))%360+360)%360;
      const direction=distance(to.yaw,from.yaw,1)<=180?1:-1;
      const span=distance(to.yaw,from.yaw,direction);
      return option.views.map(view=>({view,at:distance(view.yaw,from.yaw,direction)}))
        .filter(entry=>entry.at<=span).sort((a,b)=>a.at-b.at).map(entry=>entry.view);
    }
    function turnSegments(panel,from,to){
      const saved=findTurn(panel),option=panel?.turnOptions?.find(item=>item.id===saved?.item);
      const route=turnRoute(option,saved?.end);
      if(route.length<2||to-from<.25)return [{...panel,t:from,originT:from}];
      return route.map((view,index)=>({...panel,t:from+(to-from)*index/route.length,originT:from,
        turnPose:{item:option.id,view:view.id,label:view.label}}));
    }
    function turnPanel(scene,list,time){
      if(!scene)return null;
      const index=list.indexOf(scene);
      return turnSegments(scene,index>0?scene.t:0,list[index+1]?.t??total()).findLast(entry=>entry.t<=time)||scene;
    }
    function syncTurn(scene,force=false){
      const section=e('turn'), options=scene?.turnOptions||[], id=scene?.id??null;
      section.hidden=!options.length;
      if(turnPanelId!==id){turnPanelId=id;turnItemId=null;force=true;}
      if(!force)return;
      const saved=findTurn(scene), item=e('turn-item'), end=e('turn-end'), route=e('turn-route');
      const option=options.find(entry=>entry.id===turnItemId)||options.find(entry=>entry.id===saved?.item)||options[0];
      if(!option){item.replaceChildren();end.replaceChildren();route.textContent='';return;}
      turnItemId=option.id;
      item.replaceChildren(...options.map(entry=>new Option(entry.label,entry.id)));
      item.value=option.id;
      end.replaceChildren(new Option('No girar',''),...option.views.filter(view=>view.id!==option.from).map(view=>new Option(view.label,view.id)));
      end.value=saved?.item===option.id&&Array.from(end.options).some(choice=>choice.value===saved.end)?saved.end:'';
      const sequence=turnRoute(option,end.value);
      const other=saved&&saved.item!==option.id&&options.find(entry=>entry.id===saved.item);
      route.textContent=sequence.length?sequence.map(view=>view.label).join(' → '):
        other?`Ahora gira ${other.label}. Si eliges otra vista final, cambiarás el personaje que gira.`:
        'Elige dónde termina el giro. Solo se usan vistas dibujadas.';
    }
    function currentTurnPanel(){
      const t=audio.currentTime||0,list=frames();
      return list.findLast(panel=>panel.t<=t)||list[0];
    }
    e('turn-item').onchange=()=>{turnItemId=e('turn-item').value;syncTurn(currentTurnPanel(),true);};
    e('turn-end').onchange=()=>{
      const panel=currentTurnPanel();
      const option=panel?.turnOptions?.find(entry=>entry.id===turnItemId);
      if(!option||exporting||preparingSound)return;
      const end=e('turn-end').value;
      if(!end&&findTurn(panel)?.item!==option.id)return;
      const route=turnRoute(option,end);
      rememberTimeline();
      model.turns=(model.turns||[]).filter(item=>item.panel!==panel.id);
      if(route.length)model.turns.push({panel:panel.id,item:option.id,end});
      syncTurn(panel,true);queueBoard();tick();void save();
    };
    const celTools=window.MandarinitaAnimationCels;
    const celPainter=celTools?.makePainter();
    const celOf=(id,tracks=model.celTracks)=>(tracks||[]).find(x=>x.id===id);
    function paintCells(t,list){
      const panel=list.findLast(p=>p.t<=t)??list[0], track=panel&&celOf(panel.id), ink=e('cel-preview');
      const i=celTools?.indexAt(track,t-(panel===list[0]?0:panel?.t??0))??-1;
      if(i<0){ink.hidden=true;celPaintKey='';return;}
      const key=`${panel.id}:${i}:${model.format}:${celRevision}`;
      if(key===celPaintKey)return;celPaintKey=key;
      const [w,h]=model.format==='horizontal'?[896,504]:[504,896];
      if(ink.width!==w||ink.height!==h){ink.width=w;ink.height=h;}
      ink.hidden=false;const ctx=ink.getContext('2d');ctx.clearRect(0,0,w,h);
      celPainter(ctx,w,h,track.frames[i]);
    }
    function openCells(){
      if(!ready||exporting||preparingSound||!celTools||celDialog?.open)return;
      viewFinal(false);stopSilent();audio.pause();
      const list=frames(), t=total()?audio.currentTime:silentAt;
      const i=Math.max(0,list.findLastIndex(p=>p.t<=t)), panel=list[i];
      if(!panel)return;
      const begin=i===0?0:panel.t, stop=list[i+1]?.t??(total()||panels.length*3);
      if(stop<=begin||begin>=total()){announce('Coloca esta viñeta dentro de la duración del montaje para dibujar.');return;}
      celDialog=celTools.open({
        track:celOf(panel.id),title:panel.label,selectedFrame:Math.max(0,celTools.indexAt(celOf(panel.id),t-begin)),orientation:model.format,length:stop-begin,appearance:dlg.dataset.appearance,
        background:()=>renderPanel(turnPanel(panel,list,t)),
        onEdit:track=>{
          model.celTracks=[...(model.celTracks||[]).filter(x=>x.id!==panel.id),{...track,id:panel.id}];
          celRevision++;renderMarkers();tick();void save();
        },
        onExit:play=>{
          celDialog=null;if(!dlg.open)return;
          e('board-cels').focus({preventScroll:true});
          if(play){audio.currentTime=begin;tick();if(audio.paused)togglePreview();}
        }
      });
    }
    e('board-cels').onclick=openCells;
    let timelineUndo=[], timelineRedo=[], timelineAfter=null, historyBusy=false, zoomBoard=false, boardDrag=false, boardFrame=0, autoFollowBoard=false;
    const boardFocus=(kind,part,edge)=>[...e('board').querySelectorAll('[data-clip]')].find(el=>el.dataset.clip===kind+':'+part)?.querySelector('[data-edge='+edge+']');
    let auditionEnd=null, auditionFrame=0, editingPose=false, poseKey=null, motionRaf=0;
    const roundSec=n=>Math.round(n*1000)/1000;
    const total=()=>sourceDuration||0;
    const announce=s=>{e('status').textContent=s;};
    const save=()=>{
      if(!ready||!storageOK)return pending;
      if(outputUrl){clearOutput();videoMessage('Vuelve a generar el archivo para incluir tus cambios.');}
      const snapshot=structuredClone(model); dirty=true;
      const revision=++savingRevision, replacement=unsavedAudio;
      pending=pending.catch(()=>{}).then(()=>io(key,snapshot,replacement&&unsavedAudio===replacement?replacement:null)).then(()=>{
        if(unsavedAudio===replacement)unsavedAudio=null;
        if(revision===savingRevision)dirty=false;
      },()=>{
        dirty=true; announce('No pude guardar en este dispositivo. Descarga los subtítulos antes de cerrar.');
      });
      return pending;
    };
    const frames=()=>{
      const span=total()||panels.length*3;
      return panels.map((p,i)=>({...p,t:Number.isFinite(model.starts[p.id])?model.starts[p.id]:panels.length?i*span/panels.length:0})).sort((a,b)=>a.t-b.t);
    };
    const cues=()=>model.lines.flatMap((line,i)=>{
      if(!Number.isFinite(line.t)||line.t>=total())return [];
      const next=model.lines.slice(i+1).find(l=>Number.isFinite(l.t));
      const end=Math.min(total(),next?.t??total(),line.end??(line.t+5));
      return end>line.t?[{start:line.t,end,text:line.text}]:[];
    });
    // The original is never replaced in storage. Preview and export use the same aligned audio.
    function trackBounds(d=total()){
      const e=model.audioEdit;
      if(!e||!d)return fitAudioMix({at:0,in:0,out:d});
      const at=clamp(Number(e.at)||0,0,d), a=clamp(Number(e.in)||0,0,d);
      return fitAudioMix({...e,at,in:a,out:clamp(Number(e.out)||d,a,Math.min(d,a+d-at))});
    }
    function drawMixEnvelope(){
      const from=e('audio-in').valueAsNumber,out=e('audio-out').valueAsNumber,gain=e('audio-gain').valueAsNumber/100;
      const fadeIn=e('audio-fade-in').valueAsNumber,fadeOut=e('audio-fade-out').valueAsNumber;
      const shape=validateAudioEdit({at:e('audio-at').valueAsNumber,in:from,out,gain,fadeIn,fadeOut},total());
      const curve=shape?mixCurve(shape):'0,44 240,44';
      e('mix-line').setAttribute('points',curve);e('mix-area').setAttribute('points','0,44 '+curve+' 240,44');
      e('mix-graph').setAttribute('aria-label',shape?'Curva de volumen: '+Math.round(gain*100)+'%, entrada '+fadeIn+' s, salida '+fadeOut+' s':'Curva no disponible: revisa los tiempos');
      e('mix-duration').textContent=shape?Number((out-from).toFixed(3))+' s':'Revisar tiempos';
    }
    function renderAudioEdit(){
      const d=total(), edit=trackBounds(), key=JSON.stringify([waveSeq,d,edit]);
      e('audio-edit').hidden=!currentFile;
      if(key!==audioFieldKey){
        audioFieldKey=key;
        for(const field of ['in','out','at']){
          const input=e('audio-'+field);
          input.max=d;
          input.value=edit[field];
        }
        e('audio-gain').value=Math.round(edit.gain*100);e('gain-value').textContent=e('audio-gain').value+'%';
        e('audio-fade-in').max=e('audio-fade-out').max=Math.max(0,edit.out-edit.in);
        e('audio-fade-in').value=Math.floor(edit.fadeIn*1000+1e-8)/1000;e('audio-fade-out').value=Math.floor(edit.fadeOut*1000+1e-8)/1000;
        e('audio-edit-status').textContent='';
      }
      drawMixEnvelope();
      const busy=!d||Boolean(exporting)||preparingSound||historyBusy||selecting;
      for(const field of ['in','out','at','gain','fade-in','fade-out'])e('audio-'+field).disabled=busy||!decodedAudio;
      e('audio-apply').disabled=busy||!decodedAudio;
      e('audio-restore').disabled=busy||!model.audioEdit;
      if(!decodedAudio&&d&&currentFile)e('audio-edit-status').textContent='Recorte no disponible para este archivo. Puedes conservar o restaurar el original.';
    }
    e('audio-gain').oninput=()=>{e('gain-value').textContent=e('audio-gain').value+'%';drawMixEnvelope();};
    for(const field of ['in','out','at','fade-in','fade-out'])e('audio-'+field).addEventListener('input',drawMixEnvelope);
    async function applyAudioEdit(next){
      if(!currentFile||exporting||preparingSound||historyBusy||selecting||next&&!decodedAudio)return;
      const previous=model.audioEdit;
      if(JSON.stringify(previous??null)===JSON.stringify(next))return;
      const rollback=rememberTimeline();
      model.audioEdit=next;clearOutput();videoMessage('');
      const ok=await syncAlignedSound();
      if(!dlg.open)return;
      if(!ok){model.audioEdit=previous;rollback();}
      else {timelineAfter=JSON.stringify(model);void save();}
      audioFieldKey='';drawWave();audioState();
      e('audio-edit-status').textContent=ok?'Audio actualizado. El original se conserva.':'No se aplicó el cambio. Se conserva el montaje anterior.';
    }
    e('audio-apply').onclick=()=>{
      const times={at:e('audio-at').valueAsNumber,in:e('audio-in').valueAsNumber,out:e('audio-out').valueAsNumber};
      const next=validateAudioEdit({...times,gain:e('audio-gain').valueAsNumber/100,fadeIn:e('audio-fade-in').valueAsNumber,fadeOut:e('audio-fade-out').valueAsNumber},total());
      if(!next){
        e('audio-edit-status').textContent=validateAudioEdit(times,total())?'Revisa los fundidos: su duración combinada no puede superar la del recorte.':'Revisa los tres tiempos: el recorte debe durar al menos 0.25 s (o el archivo completo si es más corto) y caber en el montaje.';
        return;
      }
      void applyAudioEdit(next);
    };
    e('audio-restore').onclick=()=>void applyAudioEdit(null);
    async function makeAlignedSound(buf,edit,isCurrent){
      const rate=buf.sampleRate, n=Math.min(buf.numberOfChannels,2), count=buf.length;
      const output=new ArrayBuffer(44+count*n*2), v=new DataView(output);
      for(const [start,tag] of [[0,'RIFF'],[8,'WAVEfmt '],[36,'data']])for(let i=0;i<tag.length;i++)v.setUint8(start+i,tag.charCodeAt(i));
      v.setUint32(4,output.byteLength-8,true);v.setUint32(16,16,true);v.setUint16(20,1,true);
      v.setUint16(22,n,true);v.setUint32(24,rate,true);v.setUint32(28,rate*n*2,true);
      v.setUint16(32,n*2,true);v.setUint16(34,16,true);v.setUint32(40,output.byteLength-44,true);
      const input=Math.round(edit.in*rate), at=Math.round(edit.at*rate), length=Math.min(count-at,count-input,Math.round((edit.out-edit.in)*rate));
      const channels=Array.from({length:n},(_,i)=>buf.getChannelData(i));
      for(let off=0;off<length;off+=65536){
        if(!isCurrent())return null;
        for(let i=off;i<Math.min(off+65536,length);i++){
          const level=audioEnvelope(edit,i/rate);
          for(let ch=0;ch<n;ch++){
            const x=clamp(channels[ch][input+i]*level,-1,1);
            v.setInt16(44+((at+i)*n+ch)*2,x*(x<0?32768:32767),true);
          }
        }
        if(off+65536<length)await new Promise(resolve=>setTimeout(resolve,0));
      }
      return new File([output],'audio-montaje.wav',{type:'audio/wav'});
    }
    async function syncAlignedSound(){
      const token=++soundRevision, renderedModel=JSON.stringify(model.audioEdit??null);
      const valid=()=>dlg.open&&token===soundRevision&&renderedModel===JSON.stringify(model.audioEdit??null);
      if(!model.audioEdit&&currentFile===playbackFile)return true;
      if(!decodedAudio&&model.audioEdit)return false;
      const when=audio.currentTime||0;
      audio.pause();stopAudition();preparingSound=true;
      audioState();
      try{
        const track=model.audioEdit?await makeAlignedSound(decodedAudio,trackBounds(),valid):currentFile;
        if(!valid()||!track)return false;
        const next=URL.createObjectURL(track), old=url;
        url=next;playbackFile=track; restoreTime=when;
        audio.src=next;audio.load();
        if(old)URL.revokeObjectURL(old);
        return true;
      }catch{
        if(valid())announce('No pude preparar este cambio de audio. Se conserva el sonido anterior.');
        return false;
      }finally{
        if(token===soundRevision){preparingSound=false;drawWave();renderRange();e('play').disabled=audio.readyState<1||Boolean(model.audioEdit&&currentFile===playbackFile)||Boolean(exporting);}
      }
    }

    function paintWave(canvas,edit={at:0,in:0,out:total()},viewStart=0,viewEnd=total()){
      const ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
      ctx.clearRect(0,0,w,h);ctx.fillStyle=getComputedStyle(dlg).getPropertyValue('--anim-accent');
      ctx.globalAlpha=.28;ctx.fillRect(0,h/2,w,1);ctx.globalAlpha=1;
      const visible=waveformColumns(peaks,total(),edit,viewStart,viewEnd,w);
      for(let i=0;i<visible.length;i++)if(visible[i]>0){
        const v=Math.max(1,visible[i]*h*.47);ctx.fillRect(i,h/2-v,1,v*2);
      }
    }
    function drawWave(){
      paintWave(e('wave'),trackBounds());queueBoard();
    }
    async function decode(file,seq){
      const C=window.AudioContext||window.webkitAudioContext;if(!C||file.size>30_000_000)return;
      let ctx;
      try {
        ctx=new C();const buf=await ctx.decodeAudioData(await file.arrayBuffer());
        if(seq!==waveSeq||!dlg.open)return;
        decodedAudio=buf.length*buf.numberOfChannels<=26_000_000?buf:null;
        if(model.audioEdit&&decodedAudio&&sourceDuration&&!preparingSound)void syncAlignedSound();
        peaks=waveformPeaks(buf);drawWave();renderAudioEdit();
      }catch{/* Playback and time marking still work without a waveform. */}finally{if(ctx)void ctx.close().catch(()=>{});if(seq===waveSeq&&dlg.open)renderAudioEdit();}
    }
    function silentWave(seconds){
      const rate=8000, count=Math.ceil(seconds*rate), bytes=new ArrayBuffer(44+count*2), v=new DataView(bytes);
      for(const [at,tag] of [[0,'RIFF'],[8,'WAVEfmt '],[36,'data']])for(let i=0;i<tag.length;i++)v.setUint8(at+i,tag.charCodeAt(i));
      v.setUint32(4,bytes.byteLength-8,true);v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);
      v.setUint32(24,rate,true);v.setUint32(28,rate*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);v.setUint32(40,bytes.byteLength-44,true);
      return new Blob([bytes],{type:'audio/wav'});
    }
    function loadSilentClock(position=0) {
      if(!panels.length)return;
      stopSilent(true);stopAudition();audio.pause();
      const old=url;
      const seconds=clamp(model.silentSpan||panels.length*3,1,1800);
      sourceDuration=seconds;restoreTime=clamp(position,0,seconds);
      ++soundRevision;++waveSeq;decodedAudio=peaks=null;preparingSound=false;
      currentFile=playbackFile=null;model.silent=true;model.audioName=null;model.audioEdit=null;
      url=URL.createObjectURL(silentWave(seconds));audio.src=url;audio.load();
      if(old)URL.revokeObjectURL(old);
      e('filename').textContent='Sin audio';drawWave();audioState();
    }
    function loadAudio(file,reset=false,first=false) {
      stopSilent(true);audio.pause();if(url)URL.revokeObjectURL(url);
      ++soundRevision;decodedAudio=null;sourceDuration=0;restoreTime=null;preparingSound=false;
      if(reset&&!first){model.audioEdit=null;model.fades=[];resetTimelineHistory();model.lines=model.lines.map(l=>({text:l.text,t:null,end:null}));model.starts={};model.titles=model.titles.map(item=>({...item,start:null,end:null}));model.exportClip=null;if(ready){e('export-scope').value='full';clearOutput();videoMessage('');}}
      if(reset&&first){resetTimelineHistory();model.audioEdit=null;clearOutput();}
      currentFile=playbackFile=file;model.silent=false;model.audioName=file.name; peaks=null; ++waveSeq;
      url=URL.createObjectURL(file);audio.src=url;audio.load();
      e('filename').textContent=file.name||'Audio local';drawWave();if(reset)void save();
      void decode(file,waveSeq);
    }
    function renderMarkers(){
      const d=total();
      const marks=[...cues().map(c=>({...c,kind:'lyric'})),...model.titles.filter(c=>c.text.trim()&&Number.isFinite(c.start)&&Number.isFinite(c.end)).map(c=>({...c,kind:'text'}))];
      e('markers').replaceChildren(...marks.map(c=>{
        const el=document.createElement('span');el.dataset.kind=c.kind;el.style.left=`${c.start/d*100}%`;el.style.width=`${(c.end-c.start)/d*100}%`;return el;
      }));
      e('vtt').disabled=!cues().length;
      renderRange();queueBoard();
    }
    function setLine(i, t, end=false, focus=false) {
      const line=model.lines[i];if(!line||!total()||!Number.isFinite(t))return;
      t=Math.round(t*100)/100;
      if(end){
        const next=model.lines.slice(i+1).find(l=>Number.isFinite(l.t));
        if(!Number.isFinite(line.t)||t<=line.t||t>Math.min(total()+.005,next?.t??Infinity)){announce('El final debe quedar después del inicio y antes de la frase siguiente.');return;}
        line.end=Math.min(total(),t);
      }else{
        const prev=model.lines.slice(0,i).reverse().find(l=>Number.isFinite(l.t));
        const next=model.lines.slice(i+1).find(l=>Number.isFinite(l.t));
        if(t<0||t>=total()||prev&&t<=prev.t||next&&t>=next.t){announce('Marca el inicio entre la frase anterior y la siguiente.');return;}
        line.t=t;if(line.end!==null&&line.end<=t)line.end=null;
      }
      refreshLines(focus?i:null);renderMarkers();tick();void save();
      announce(`Frase ${i+1}: ${end?'final':'inicio'} en ${short(t)}.`);
    }
    function refreshLines(focus=null){
      const d=total(), idx=model.lines.findIndex(l=>!Number.isFinite(l.t));
      e('next').disabled=!d||idx<0;
      e('next').textContent=idx<0&&model.lines.length?'Todas las frases marcadas':idx>=0?`Marcar frase ${idx+1}`:'Marcar siguiente frase';
      const nodes=model.lines.map((line,i)=>{
        const li=document.createElement('li');if(i===idx)li.dataset.next='';
        const row=document.createElement('div');row.className='anim-line';
        const input=document.createElement('input');input.type='text';input.maxLength=1000;input.value=line.text;input.setAttribute('aria-label',`Texto de la frase ${i+1}`);
        input.oninput=()=>{if(input.value.trim()){line.text=input.value.trim();tick();}};
        input.onchange=()=>{void save();};
        input.onblur=()=>{input.value=line.text;};
        const seek=button(Number.isFinite(line.t)?short(line.t):'Sin marcar',()=>{audio.currentTime=line.t;});seek.disabled=!d||!Number.isFinite(line.t);seek.setAttribute('aria-label',`Ir al inicio de la frase ${i+1}`);
        const mark=button(Number.isFinite(line.t)?'Volver a marcar':'Marcar',()=>setLine(i,audio.currentTime,false,true));mark.disabled=!d;mark.setAttribute('aria-label',`Marcar inicio de la frase ${i+1}`);
        row.append(input,seek,mark);
        const fine=document.createElement('details');const summary=document.createElement('summary');summary.textContent='Ajustar tiempo';fine.append(summary);
        const timeField=(label,v,fn)=>{
          const wrap=document.createElement('label');wrap.textContent=label;
          const n=document.createElement('input');n.type='number';n.inputMode='decimal';n.min='0';n.max=String(d);n.step='.01';n.disabled=!d;n.value=Number.isFinite(v)?v:'';n.onchange=()=>{fn(n.valueAsNumber);if(dlg.contains(n))n.value=Number.isFinite(label.startsWith('Inicio')?line.t:line.end)?(label.startsWith('Inicio')?line.t:line.end):'';};wrap.append(n);return wrap;
        };
        fine.append(timeField('Inicio (s)',line.t,v=>setLine(i,v)),timeField('Fin (s)',line.end,v=>{if(Number.isNaN(v)){line.end=null;renderMarkers();tick();void save();}else setLine(i,v,true);}));
        const clear=button('Quitar marca',()=>{line.t=null;line.end=null;refreshLines(i);renderMarkers();tick();void save();});clear.disabled=!Number.isFinite(line.t);fine.append(clear);
        li.append(row,fine);return li;
      });
      const list=e('lines');const openRows=[...list.children].map(el=>el.querySelector('details').open);list.replaceChildren(...nodes);
      nodes.forEach((row,i)=>{row.querySelector('details').open=!!openRows[i];});
      if(focus!==null)nodes[focus]?.querySelector('.anim-line button:last-child')?.focus({preventScroll:true});
      else if(document.activeElement===document.body&&openRows.some(Boolean))nodes[openRows.lastIndexOf(true)]?.querySelector('summary')?.focus({preventScroll:true});
    }
    function refreshSceneStrip(){
      queueBoard();
      const d=total(), list=frames();
      e('scene-strip').replaceChildren(...list.map((panel,i)=>{
        const from=i===0?0:panel.t, end=list[i+1]?.t??d;
        const jump=button(panel.label,()=>{viewFinal(false);editingPose=false;audio.currentTime=from;tick();});
        jump.disabled=!d; jump.dataset.shot=panel.id; jump.setAttribute('aria-label',`Ir a ${panel.label}, ${short(from)}`);
        jump.setAttribute('aria-current',panel.id===visibleId?'true':'false');
        jump.style.flexGrow=String(Math.max(.1,end-from));
        return jump;
      }));
    }
    function refreshPlans(){
      refreshSceneStrip();
      const rows=panels.map((p,i)=>{
        const label=document.createElement('label');label.textContent=p.label;
        const input=document.createElement('input');input.type='number';input.min=0;input.step='.01';input.inputMode='decimal';input.setAttribute('aria-label',`Inicio de ${p.label} en segundos`);
        const span=total()||panels.length*3;input.max=span;input.value=Number.isFinite(model.starts[p.id])?model.starts[p.id]:+(i*span/panels.length).toFixed(2);
        input.onchange=()=>{const t=input.valueAsNumber;if(!Number.isFinite(t)){input.value=model.starts[p.id]??+(i*span/panels.length).toFixed(2);return;}model.starts[p.id]=clamp(t,0,span);input.value=model.starts[p.id];refreshSceneStrip();tick();void save();};
        label.append(input);return label;
      }); e('plans').replaceChildren(...rows);
    }
    const framingKey=()=>visibleId?`${visibleId}:${model.format}`:null;
    function reframe(t=audio.currentTime||0,list=frames(),syncControls=true){
      const key=framingKey(), start=model.framing[key]||rest, end=model.motion[key];
      if(poseKey!==key){poseKey=key;editingPose=false;e('motion-edge').value='start';}
      const selected=e('motion-edge').value;
      const plan=list.findIndex(p=>p.id===visibleId), from=plan<=0?0:list[plan].t;
      const stop=list[plan+1]?.t??total();
      const values=editingPose&&audio.paused&&end?(selected==='end'?end:start):cameraAt(start,end,t,from,stop);
      art.style.transform=e('cel-preview').style.transform=`translate(${values.x}%,${values.y}%) scale(${values.zoom})`;
      if(!syncControls)return;
      e('motion').checked=Boolean(end);
      e('motion').disabled=!key||!total()||!audio.paused;
      e('motion-controls').hidden=!end;
      e('motion-edge').disabled=!audio.paused;
      for(const k of ['x','y','zoom']){e(k).disabled=!key||!audio.paused;e(k).value=values[k];}
      e('reset').disabled=!key||!audio.paused;
    }
    const changedCamera=()=>{clearOutput();videoMessage('');reframe();void save();};
    e('motion').onchange=()=>{
      const key=framingKey();if(!key)return;
      if(e('motion').checked){
        const start=model.framing[key]||rest;
        model.motion[key]={...start,zoom:start.zoom<2.8?Math.min(3,start.zoom+.24):Math.max(1,start.zoom-.24)};
        e('motion-edge').value='end';editingPose=true;
      }else{delete model.motion[key];editingPose=false;}
      changedCamera();
    };
    e('motion-edge').onchange=()=>{editingPose=true;reframe();};
    const targetPose=key=>model.motion[key]&&e('motion-edge').value==='end'?model.motion:model.framing;
    for(const k of ['x','y','zoom']){
      e(k).oninput=()=>{
        const key=framingKey();if(!key)return;
        const poses=targetPose(key);
        poses[key]={...(poses[key]||rest),[k]:Number(e(k).value)};
        editingPose=true;clearOutput();videoMessage('');reframe();
      };
      e(k).onchange=()=>{void save();};
    }
    e('reset').onclick=()=>{const key=framingKey();if(!key)return;targetPose(key)[key]={...rest};editingPose=true;changedCamera();};
    const activeTitle=(items,t)=>items.findLast(item=>item.text.trim()&&Number.isFinite(item.start)&&Number.isFinite(item.end)&&t>=item.start&&t<item.end);
    function paintTitle(t){
      const item=activeTitle(model.titles,t), canvas=e('title-preview');
      const identity=item?JSON.stringify([model.format,item.text,item.style,item.position]):'';
      if(identity===lastOverlay)return;
      lastOverlay=identity; canvas.hidden=!item;
      if(!item)return;
      const [w,h]=model.format==='horizontal'?[960,540]:[540,960];
      if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
      const ctx=canvas.getContext('2d');ctx.clearRect(0,0,w,h);
      window.MandarinitaAnimationVideo?.paintTitle(ctx,w,h,item);
    }
    function titleStatus(text){e('title-status').textContent=text;}
    function titleChanged(){
      clearOutput(); videoMessage('');paintTitle(audio.currentTime||0);renderMarkers();void save();
    }
    function refreshTitles(){
      const d=total(), list=e('titles');
      e('add-title').disabled=!d||model.titles.length>=20;
      list.replaceChildren(...model.titles.map((item,i)=>{
        const row=document.createElement('li');row.className='anim-title-row';
        const lab=(text,node)=>{const label=document.createElement('label');label.append(text,node);return label;};
        const input=document.createElement('input');input.type='text';input.maxLength=100;input.value=item.text;input.placeholder='Ej. ¡PLOP!';
        input.oninput=()=>{item.text=input.value;titleChanged();};
        const fields=document.createElement('div');fields.className='anim-title-fields';
        for(const edge of ['start','end']){
          const start=edge==='start', desc=start?'Inicio':'Final', field=document.createElement('input');
          field.type='number';field.min=0;field.step='.01';field.inputMode='decimal';field.max=Math.ceil(d*100)/100;
          field.value=Number.isFinite(item[edge])?Math.round(item[edge]*100)/100:'';
          const set=raw=>{
            const value=raw===Number(field.max)?d:raw;
            if(!Number.isFinite(value)||value<0||value>d||(start?(item.end!=null&&value>=item.end||value>=d):(item.start!=null&&value<=item.start))){
              titleStatus('El inicio debe quedar antes del final, dentro del audio.');
              field.value=Number.isFinite(item[edge])?Math.round(item[edge]*100)/100:'';
              return;
            }
            item[edge]=value;field.value=Math.round(value*100)/100;titleStatus('');titleChanged();
          };
          field.onchange=()=>set(field.valueAsNumber); field.disabled=!d;
          const mark=button(start?'Marcar inicio aquí':'Marcar final aquí',()=>set(Math.round(audio.currentTime*100)/100));
          mark.disabled=!d;fields.append(lab(desc+' (s)',field),mark);
        }
        const style=document.createElement('select'), position=document.createElement('select');
        style.append(new Option('Título','title'),new Option('Onomatopeya','impact'));
        position.append(new Option('Arriba','top'),new Option('Centro','center'));
        style.value=item.style;position.value=item.position;
        style.onchange=()=>{item.style=style.value;titleChanged();};
        position.onchange=()=>{item.position=position.value;titleChanged();};
        const remove=button('Quitar texto',()=>{model.titles.splice(i,1);titleChanged();refreshTitles();e('add-title').focus();});
        row.append(lab('Texto '+(i+1),input),fields,lab('Estilo',style),lab('Posición',position),remove);
        return row;
      }));
    }
    e('add-title').onclick=()=>{
      if(!total()||model.titles.length>=20)return;
      const start=Math.min(Math.round(audio.currentTime*100)/100,Math.max(0,total()-.25));
      model.titles.push({text:'',style:'title',position:'top',start,end:Math.min(start+2,total())});
      titleChanged();refreshTitles();e('titles').lastElementChild?.querySelector('input')?.focus();
    };
    function tick() {
      const t=total()?audio.currentTime||0:silentAt; e('clock').textContent=short(t);updateBoardPosition(t);
      e('film-fade').style.opacity=String(window.MandarinitaAnimationVideo?.fadeAt(model.fades,t)??0);
      if(e('seek')!==document.activeElement)e('seek').value=t;
      paintTitle(t);
      const c=cues().find(c=>t>=c.start&&t<c.end);
      e('caption').hidden=!c;e('caption').textContent=c?.text??'';
      const list=frames(), panel=list.findLast(p=>p.t<=t)??list[0];
      paintCells(t,list);
      const navBlocked=Boolean(exporting)||preparingSound||Boolean(currentFile&&!total());
      e('prev-cut').disabled=navBlocked||!list.some(p=>p.t<t-.12);
      e('next-cut').disabled=navBlocked||!list.some(p=>p.t>t+.02);
      e('shot').textContent=panel?.label??'Este borrador no tiene viñetas.';
      syncTurn(panel);
      e('turn-item').disabled=e('turn-end').disabled=navBlocked||!audio.paused;
      const scene=turnPanel(panel,list,t), pose=scene?.turnPose;
      const cacheId=scene?JSON.stringify([scene.id,pose?.item,pose?.view]):'';
      const shotChanged=(panel?.id??null)!==visibleId;
      visibleId=panel?.id??null;
      if(shotChanged)for(const c of e('scene-strip').children)c.setAttribute('aria-current',String(c.dataset.shot===visibleId));
      reframe(t,list);
      if(cacheId===visibleArtId)return;
      visibleArtId=cacheId;
      const seq=++revision;
      if(shotChanged||!scene)art.replaceChildren();
      if(!scene)return;
      if(!cache.has(cacheId)){
        if(cache.size>=8)cache.delete(cache.keys().next().value);
        cache.set(cacheId,Promise.resolve().then(()=>renderPanel(scene)));
      }
      cache.get(cacheId).then(node=>{if(seq===revision&&dlg.open&&node)art.replaceChildren(node);}).catch(()=>{if(seq===revision){art.textContent='No pude mostrar esta viñeta.'; cache.delete(cacheId);}});
    }
    function audioState() {
      if(Number.isFinite(audio.duration)&&audio.duration>0&&!sourceDuration)sourceDuration=audio.duration;
      if(restoreTime!==null&&audio.readyState>=1){audio.currentTime=Math.min(restoreTime,total());restoreTime=null;}
      const d=total();e('seek').max=d;e('seek').disabled=!d||preparingSound||audio.readyState<1;
      e('play').disabled=preparingSound||Boolean(model.audioEdit&&currentFile===playbackFile)||Boolean(exporting)||!((d||currentFile)?d&&audio.readyState>=1:panels.length);
      refreshLines();refreshPlans();refreshTitles();syncRangeFields();renderMarkers();tick();drawWave();
      if(model.audioEdit&&decodedAudio&&sourceDuration&&playbackFile===currentFile&&!preparingSound)void syncAlignedSound();
    }
    audio.onloadedmetadata=audio.ondurationchange=audioState;
    audio.ontimeupdate=audio.onseeked=tick;
    function playing(active){
      const el=e('play');el.dataset.playing=String(active);
      el.querySelector('span').textContent=active?'Pausar':'Reproducir';
      el.setAttribute('aria-label',active?'Pausar montaje':'Reproducir montaje');
    }
    function stopSilent(reset=false){
      if(silentStart!==null){cancelAnimationFrame(silentRaf);silentStart=null;playing(false);}
      if(reset)silentAt=0;
    }
    function togglePreview(){
      if(preparingSound||exporting||Boolean(model.audioEdit&&currentFile===playbackFile)||currentFile&&audio.readyState<1)return;
      viewFinal(false);
      if(total()){
        if(audio.paused){editingPose=false;return audio.play().catch(()=>announce('No pude iniciar la reproducción.'));}
        audio.pause();return;
      }
      const duration=3*panels.length;
      if(!duration)return;
      if(silentStart!==null){stopSilent();return;}
      if(silentAt>=duration)silentAt=0;
      silentStart=performance.now()-1000*silentAt;playing(true);
      const advance=now=>{
        if(silentStart===null||!dlg.open)return;
        silentAt=Math.min(duration,Math.max(0,(now-silentStart)/1000));tick();
        if(silentAt>=duration){stopSilent();return;}
        silentRaf=requestAnimationFrame(advance);
      };
      silentRaf=requestAnimationFrame(advance);
    }
    audio.onplay=()=>{
      editingPose=false;playing(true);reframe();cancelAnimationFrame(motionRaf);
      const drawMotion=()=>{
        if(audio.paused||!dlg.open)return;
        paintTitle(audio.currentTime);
        const t=audio.currentTime,list=frames();updateBoardPosition(t);paintCells(t,list);
        e('film-fade').style.opacity=String(window.MandarinitaAnimationVideo?.fadeAt(model.fades,t)??0);
        const panel=list.findLast(p=>p.t<=t)??list[0];
        if((panel?.id??null)!==visibleId||findTurn(panel))tick();
        else if(model.motion[framingKey()])reframe(t,list,false);
        motionRaf=requestAnimationFrame(drawMotion);
      };
      motionRaf=requestAnimationFrame(drawMotion);
    };
    audio.onpause=audio.onended=()=>{cancelAnimationFrame(motionRaf);stopAudition();playing(silentStart!==null);tick();};
    audio.onerror=()=>{if(playbackFile===currentFile)sourceDuration=0;audioState();announce('No pude reproducir este archivo. Prueba con MP3, M4A o WAV.');};
    e('play').onclick=togglePreview;
    function moveCut(which){
      const d=total(), cuts=frames(), t=d?audio.currentTime:silentAt;
      const dest=which<0?cuts.findLast(p=>p.t<t-.12):cuts.find(p=>p.t>t+.02);
      if(!dest||exporting||preparingSound||currentFile&&!d)return;
      viewFinal(false);editingPose=false;
      if(d){if(auditionEnd!==null){stopAudition();audio.pause();}audio.currentTime=dest.t;tick();}
      else {stopSilent();silentAt=dest.t;tick();}
    }
    e('prev-cut').onclick=()=>moveCut(-1);e('next-cut').onclick=()=>moveCut(1);
    e('seek').oninput=()=>{viewFinal(false);editingPose=false;if(auditionEnd!==null){stopAudition();audio.pause();}audio.currentTime=Number(e('seek').value);tick();};
    e('format').onchange=()=>{syncFormat();clearOutput();videoMessage('');model.format=e('format').value;frame.dataset.format=model.format;tick();void save();};
    async function choose(file){
      if(!ready||selecting||exporting||preparingSound||historyBusy)return;
      if(file.size>100_000_000){announce('El archivo supera el límite local de 100 MB. Prueba con un MP3.');return;}
      selecting=true;
      const probe=document.createElement('audio'), candidate=URL.createObjectURL(file);
      try{
        await new Promise((resolve,reject)=>{
          const timer=setTimeout(reject,12000);
          const done=fn=>{clearTimeout(timer);fn();};
          probe.onloadedmetadata=()=>done(Number.isFinite(probe.duration)&&probe.duration>0?resolve:reject);
          probe.onerror=()=>done(reject);
          probe.preload='metadata';probe.src=candidate;probe.load();
        });
        if(!dlg.open)return;
        if(model.audioName&&(model.lines.some(l=>Number.isFinite(l.t))||model.titles.some(l=>Number.isFinite(l.start)))&&!confirm('Cambiar de audio conservará el texto, pero quitará los tiempos marcados. ¿Continuar?'))return;
        const bytes=await file.arrayBuffer();
        if(!dlg.open)return;
        const first=!currentFile, oldSpan=total();
        if(first&&oldSpan&&(Object.keys(model.starts).length||model.titles.length||model.fades.length||model.lines.some(l=>Number.isFinite(l.t)))){
          for(const p of frames())model.starts[p.id]=p.t;
        }
        unsavedAudio={bytes,name:file.name,type:file.type};
        loadAudio(file,true,first);
        announce(first&&probe.duration<oldSpan?'Audio cargado. Ahora el video termina donde termina el audio.':'Audio cargado solo en este dispositivo.');
      }catch{if(dlg.open)announce('No pude abrir ese audio. No se cambió nada. Prueba con MP3, M4A o WAV.');}
      finally{probe.removeAttribute('src');probe.load();URL.revokeObjectURL(candidate);selecting=false;if(dlg.open)renderAudioEdit();}
    }
    e('file').onchange=()=>{const file=e('file').files?.[0];if(file)choose(file);e('file').value='';};
    e('sample').hidden=!demo;e('sample').onclick=()=>choose(makeSample());
    e('remove-audio').onclick=()=>{
      if(!currentFile||exporting||preparingSound||selecting)return;
      model.silentSpan=total();resetTimelineHistory();clearOutput();videoMessage('');
      loadSilentClock(audio.currentTime);void save();announce('Audio quitado. Se conservaron los cortes, textos y efectos.');
    };
    function changeSpan(delta){
      if(currentFile||!total()||exporting||preparingSound)return;
      const old=total(), next=clamp(Math.round(old+delta),1,1800);
      const currentCuts=frames();
      const floor=Math.max(1,...currentCuts.map(p=>p.t+.1),...model.titles.map(x=>x.end??0),...model.fades.map(x=>x.end??0),
        ...model.lines.map(x=>x.end??((x.t??-.1)+.1)),model.exportClip?.end??0);
      if(next<floor){announce('Mueve o acorta el último bloque antes de reducir la duración.');return;}
      if(next===old)return;
      for(const p of currentCuts)model.starts[p.id]=p.t;
      resetTimelineHistory();clearOutput();model.silentSpan=next;loadSilentClock(audio.currentTime);void save();
      announce('Duración del montaje: '+short(next)+'.');
    }
    e('less-time').onclick=()=>changeSpan(-1);e('more-time').onclick=()=>changeSpan(1);
    e('import').onclick=()=>{
      const lines=e('lyrics').value.split(/\r?\n/).map(l=>l.trim()).filter(Boolean);
      if(!lines.length){announce('Pega la letra primero.');return;}
      if(lines.length>300||lines.some(l=>l.length>1000)){announce('Usa hasta 300 frases, una por línea, de hasta 1000 caracteres.');return;}
      if(model.lines.length&&!confirm('¿Reemplazar toda la pista y sus marcas? También puedes corregir cada frase sin reemplazarla.'))return;
      model.lines=lines.map(text=>({text,t:null,end:null}));e('paste').open=false;
      refreshLines();renderMarkers();tick();void save(); e('next').focus();announce(`${lines.length} frases en la pista.`);
    };
    e('next').onclick=()=>{const i=model.lines.findIndex(l=>!Number.isFinite(l.t));if(i>=0){setLine(i,audio.currentTime);if(!e('next').disabled)e('next').focus({preventScroll:true});}};
    e('vtt').onclick=()=>{
      const plain=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
      const vtt='WEBVTT\n\n'+cues().map(c=>`${time(c.start)} --> ${time(c.end)}\n${plain(c.text)}\n`).join('\n');
      const href=URL.createObjectURL(new Blob([vtt],{type:'text/vtt;charset=utf-8'}));
      const a=document.createElement('a');a.href=href;a.download='letra-mandarinita.vtt';a.click();setTimeout(()=>URL.revokeObjectURL(href),2000);
    };
    const videoMessage=text=>{e('video-status').textContent=text;};
    const clearOutput=()=>{
      if(outputUrl){
        viewFinal(false);finalGif.removeAttribute('src');final.removeAttribute('src');final.load();URL.revokeObjectURL(outputUrl);
      }
      e('see-final').hidden=true;e('switch-final').disabled=true;
      outputUrl='';e('download-video').hidden=true;e('download-video').removeAttribute('href');
    };
    function rangeValues(){
      const d=total();
      if(!d)return null;
      if(e('export-scope').value==='full')return {start:0,end:null,length:d};
      const start=e('clip-start').valueAsNumber, rawEnd=e('clip-end').valueAsNumber;
      const end=rawEnd===roundSec(d)?d:rawEnd;
      return Number.isFinite(start)&&Number.isFinite(end)&&start>=0&&end<=d&&end-start>=.25
        ? {start,end,length:end-start} : null;
    }
    function syncRangeFields(){
      const d=total();if(!d)return;
      const saved=model.exportClip;
      for(const [name,value] of [['clip-start',saved?.start??0],['clip-end',saved?.end??d]]){
        e(name).max=roundSec(d);e(name).value=Number.isFinite(value)?roundSec(value):'';
      }
    }
    function renderRange(){
      queueBoard();renderAudioEdit();
      const d=total(), busy=Boolean(exporting)||preparingSound||Boolean(model.audioEdit&&currentFile===playbackFile)||audio.readyState<1, scoped=e('export-scope').value==='clip', range=rangeValues();
      e('export-range').hidden=!scoped;
      e('export-scope').disabled=!d||busy;
      for(const c of rangeControls){c.disabled=!d||busy;c.setAttribute('aria-pressed',c.dataset.rangeChoice===e('export-scope').value);}
      for(const name of ['clip-start','clip-end','mark-start','mark-end','play-clip'])e(name).disabled=!d||busy;
      e('play-clip').disabled=!range||busy;
      e('clip-duration').textContent=!d?'Añade una viñeta primero.':range
        ? `${short(range.start)} → ${short(range.end??d)} · ${short(range.length)} de duración`
        : 'El fragmento debe durar al menos 0.25 s y quedar dentro del audio.';
      const gif=exportKind==='gif', engine=window.MandarinitaAnimationVideo;
      const gifLimit=engine?.GIF_LIMIT??20, gifLong=gif&&range&&range.length>gifLimit+.0005;
      e('gif-options').hidden=!gif;
      for(const b of fileButtons){b.disabled=Boolean(exporting);b.setAttribute('aria-pressed',String(b.dataset.fileChoice===exportKind));}
      for(const b of loopButtons){b.disabled=Boolean(exporting);b.setAttribute('aria-pressed',String((b.dataset.loopChoice==='forever')===repeatGif));}
      e('video').querySelector('span').textContent=gif?'Generar GIF':'Generar video';
      e('see-final').querySelector('span').textContent=gif?'Ver GIF final':'Ver video final';
      e('switch-final').querySelector('span').textContent=gif?'GIF final':'Video final';
      e('video').disabled=!range||!panels.length||busy||Boolean(gifLong)||(gif?!engine?.renderGif:!engine?.supported(!playbackFile));
      e('video-note').textContent=model.audioEdit&&currentFile===playbackFile?'El recorte aún no está disponible. Espera o restaura el audio completo antes de exportar.':gif
        ?gifLong?'Para un GIF, elige un fragmento de hasta '+gifLimit+' segundos.':'El GIF no lleva audio. Incluye los cortes, textos y efectos.'
        :!engine?.supported(!playbackFile)?'Este navegador no admite exportación de video. Puedes probar con GIF.'
        :playbackFile?'Incluye el audio, los textos en pantalla y la letra marcada. Puedes verlo aquí antes de descargarlo.'
        :'Sin pista de audio. Los textos y efectos quedan integrados en el video.';
      e('remove-audio').hidden=!currentFile;e('remove-audio').disabled=Boolean(exporting)||preparingSound||audio.readyState<1;
      e('silent-span').hidden=Boolean(currentFile)||!d;
      e('span-value').textContent=d?short(d):'';
      e('less-time').disabled=busy||d<=1;e('more-time').disabled=busy||d>=1800;
      e('play').disabled=Boolean(exporting)||preparingSound||!((d||currentFile)?d&&audio.readyState>=1:panels.length);
      e('board-cels').disabled=busy||!d||!panels.length||!celTools;
    }
    function saveRange(){
      if(auditionEnd!==null){stopAudition();audio.pause();}
      clearOutput();videoMessage('');
      const range=rangeValues();
      if(range){
        model.exportClip=range.end===null?null:{start:range.start,end:range.end};
        void save();
      }
      renderRange();
    }
    function stopAudition(){
      auditionEnd=null;cancelAnimationFrame(auditionFrame);e('play-clip').textContent=playbackFile?'Escuchar fragmento':'Ver fragmento';
    }
    e('export-scope').onchange=saveRange;
    for(const edge of ['start','end']){
      e('clip-'+edge).oninput=saveRange;
      e('mark-'+edge).onclick=()=>{
        e('clip-'+edge).value=roundSec(clamp(audio.currentTime,0,total()));saveRange();
      };
    }
    e('play-clip').onclick=()=>{
      if(preparingSound||exporting||Boolean(model.audioEdit&&currentFile===playbackFile))return;
      if(auditionEnd!==null){stopAudition();audio.pause();return;}
      const range=rangeValues();if(!range||range.end===null)return;
      viewFinal(false);audio.currentTime=range.start;auditionEnd=range.end;tick();
      e('play-clip').textContent='Detener escucha';
      audio.play().catch(()=>{stopAudition();announce('No pude reproducir el fragmento.');});
      const watch=()=>{
        if(auditionEnd===null)return;
        if(audio.currentTime>=auditionEnd){const end=auditionEnd;stopAudition();audio.pause();audio.currentTime=end;tick();return;}
        auditionFrame=requestAnimationFrame(watch);
      };
      auditionFrame=requestAnimationFrame(watch);
    };
    e('stop-video').onclick=()=>exporting?.abort();
    e('video').onclick=async()=>{
      const range=rangeValues();
      if(exporting||preparingSound||Boolean(model.audioEdit&&currentFile===playbackFile)||!range||!panels.length)return;
      const gif=exportKind==='gif';
      if(e('video').disabled)return;
      stopAudition();audio.pause();clearOutput();
      const cancel=new AbortController();exporting=cancel;
      const lyricTrack=cues(),orientation=model.format, titles=structuredClone(model.titles), fades=structuredClone(model.fades);
      const shots=frames(), drawingTracks=structuredClone(model.celTracks||[]);
      const outputInk=drawingTracks.length?celTools?.makePainter():null;
      const inkAt=outputInk?(ctx,w,h,t,shot)=>{
        const track=celOf(shot.id,drawingTracks);
        outputInk(ctx,w,h,celTools.frameAt(track,t-(shot.originT??shot.t)));
      }:null;
      const planned=shots.flatMap((p,i)=>{
        const key=`${p.id}:${orientation}`;
        const start={...(model.framing[key]||rest)}, end=model.motion[key]?{...model.motion[key]}:null;
        const from=i===0?0:p.t, stop=shots[i+1]?.t??total();
        return turnSegments(p,from,stop).map(scene=>({...scene,framing:start,framingAt:t=>cameraAt(start,end,t,from,stop)}));
      });
      const meter=e('video-progress');meter.value=0;meter.hidden=false;
      e('stop-video').hidden=false;renderMarkers();
      const omitted=model.lines.length-lyricTrack.length;
      videoMessage(gif?'Preparando el GIF…':'Preparando el video. Mantén el Taller abierto mientras termina.');
      try {
        const engine=window.MandarinitaAnimationVideo;
        const result=await (gif?engine.renderGif:engine.render)({
          loop:repeatGif,file:playbackFile,silentDuration:total(),orientation,range,plans:planned,subtitles:lyricTrack,fades,inkAt,titleAt:t=>activeTitle(titles,t),loadPanel:(scene,w,h)=>renderVideoPanel(scene,w,h,planned.length),signal:cancel.signal,
          progress:value=>{meter.value=value;}
        });
        if(!dlg.open||cancel.signal.aborted)return;
        const filename=(title||'mandarinita').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,60)||'mandarinita';
        outputKind=gif?'gif':'video';outputUrl=URL.createObjectURL(result.blob);
        if(!gif)final.src=outputUrl;e('see-final').hidden=false;e('switch-final').disabled=false;
        const link=e('download-video');link.href=outputUrl;link.download=`${filename}-${orientation}${range.end===null?'':'-fragmento'}.${result.extension}`;link.hidden=false;
        link.textContent=`Descargar ${result.extension.toUpperCase()}`;decorate(link,'download');
        videoMessage(`${gif?'GIF listo':'Video listo'} · ${result.width} × ${result.height}${range.end===null?'':' · '+short(result.duration)}.${omitted?` No incluí ${omitted===1?'una frase sin marcar':omitted+' frases sin marcar'}.`:''}`);
        e('see-final').focus();
      }catch(error){
        if(dlg.open)videoMessage(error?.name==='AbortError'?'Exportación cancelada. Puedes volver a intentarlo.':error?.message||(gif?'No pude exportar el GIF.':'No pude exportar el video.'));
      }finally{
        exporting=null;
        if(dlg.open){e('stop-video').hidden=true;meter.hidden=true;renderMarkers();}
      }
    };
    function showTimelineHistory(){
      const blocked=historyBusy||Boolean(exporting)||preparingSound;
      e('board-undo').disabled=blocked||!timelineUndo.length;
      e('board-redo').disabled=blocked||!timelineRedo.length;
    }
    function resetTimelineHistory(){
      timelineUndo=[];timelineRedo=[];timelineAfter=null;showTimelineHistory();
    }
    function rememberTimeline(){
      if(timelineAfter!==null&&timelineAfter!==JSON.stringify(model))resetTimelineHistory();
      const before=structuredClone(model), oldRedo=timelineRedo;
      timelineUndo.push(before);if(timelineUndo.length>24)timelineUndo.shift();
      timelineRedo=[];showTimelineHistory();
      queueMicrotask(()=>{timelineAfter=JSON.stringify(model);});
      return ()=>{
        if(timelineUndo.at(-1)===before)timelineUndo.pop();
        timelineRedo=oldRedo;timelineAfter=JSON.stringify(model);showTimelineHistory();
      };
    }
    function redrawTimelineModel(){
      e('export-scope').value=model.exportClip?'clip':'full';
      syncRangeFields();refreshPlans();refreshLines();refreshTitles();renderMarkers();syncTurn(currentTurnPanel(),true);tick();
    }
    async function restoreTimeline(redo){
      const from=redo?timelineRedo:timelineUndo,to=redo?timelineUndo:timelineRedo;
      if(!from.length||exporting||preparingSound||historyBusy)return;
      if(timelineAfter!==JSON.stringify(model)){
        resetTimelineHistory();announce('Otra edición cambió el montaje. No se reemplazó nada.');return;
      }
      const before=model,next=from.pop();
      const audioChanged=JSON.stringify(before.audioEdit)!==JSON.stringify(next.audioEdit);
      historyBusy=true;model=next;showTimelineHistory();redrawTimelineModel();
      if(audioChanged&&!await syncAlignedSound()){
        model=before;from.push(next);redrawTimelineModel();drawWave();historyBusy=false;showTimelineHistory();renderAudioEdit();return;
      }
      to.push(before);timelineAfter=JSON.stringify(model);historyBusy=false;showTimelineHistory();renderAudioEdit();void save();
      announce(redo?'Se rehizo el cambio en la línea de tiempo.':'Se deshizo el cambio en la línea de tiempo.');
    }
    e('board-undo').onclick=()=>void restoreTimeline(false);
    e('board-redo').onclick=()=>void restoreTimeline(true);
    dlg.addEventListener('keydown',ev=>{
      if(!(ev.metaKey||ev.ctrlKey)||ev.altKey||ev.key.toLowerCase()!=='z'||ev.target.closest('input,textarea,select,[contenteditable]'))return;
      if(e(ev.shiftKey?'board-redo':'board-undo').disabled)return;
      ev.preventDefault();ev.stopPropagation();void restoreTimeline(ev.shiftKey);
    });
    e('board-zoom').onclick=()=>{
      zoomBoard=!zoomBoard;e('board-zoom').setAttribute('aria-pressed',String(zoomBoard));
      decorate(e('board-zoom'),zoomBoard?'zoomOut':'zoomIn',zoomBoard?'Reducir línea de tiempo':'Ampliar línea de tiempo',true);
      renderBoard();autoFollowBoard=true;updateBoardPosition(audio.currentTime||0);autoFollowBoard=false;
    };
    e('board-title').onclick=()=>{
      if(!total()||exporting)return;
      pane('text');dlg.querySelector('.anim-text').open=true;e('add-title').click();
    };
    e('board-fade').onclick=()=>{
      const d=total();if(d<.2||model.fades.length>=20||exporting)return;
      rememberTimeline();
      const start=Math.min(audio.currentTime,Math.max(0,d-.65));
      model.fades.push({start,end:Math.min(d,start+1.1)});
      queueBoard();tick();void save();announce('Fundido añadido. Arrastra sus bordes para ajustar la duración.');
    };
    function queueBoard(){
      if(boardFrame||boardDrag)return;
      boardFrame=requestAnimationFrame(()=>{boardFrame=0;if(dlg.open&&!boardDrag)renderBoard();});
    }
    function updateBoardPosition(t){
      const d=total(), head=e('board').querySelector('.anim-board-head');if(!head||!d)return;
      head.style.left=100*clamp(t,0,d)/d+'%';
      const handle=head.querySelector('[role=slider]');
      if(handle){handle.setAttribute('aria-valuenow',String(roundSec(clamp(t,0,d))));handle.setAttribute('aria-valuetext',short(clamp(t,0,d)));}
      if((!audio.paused||autoFollowBoard)&&!boardDrag){
        const b=e('board'), x=head.offsetLeft+head.parentElement.offsetLeft;
        if(x>b.scrollLeft+b.clientWidth-36||x<b.scrollLeft+64)b.scrollLeft=Math.max(0,x-88);
      }
    }
    function renderBoard(){
      const board=e('board'), d=total(), min=.08;
      thumbObserver?.disconnect();
      const paintThumb=el=>{const id=el.dataset.panelThumb,p=panels.find(p=>p.id===id);if(!p)return;
        if(!boardThumbs.has(id))boardThumbs.set(id,Promise.resolve().then(()=>renderPanel(p)).then(node=>{const c=document.createElement('canvas');c.width=80;c.height=48;const w=node.naturalWidth||node.width,h=node.naturalHeight||node.height;const scale=Math.min(80/w,48/h);c.getContext('2d').drawImage(node,(80-w*scale)/2,(48-h*scale)/2,w*scale,h*scale);return c;}).catch(()=>null));
        boardThumbs.get(id).then(c=>{if(c&&el.isConnected)el.getContext('2d').drawImage(c,0,0);});
      };
      thumbObserver=new IntersectionObserver(entries=>{for(const entry of entries){if(entry.isIntersecting){thumbObserver.unobserve(entry.target);paintThumb(entry.target);}}},{root:board});
      e('board-title').disabled=!d||Boolean(exporting)||model.titles.length>=20;
      e('board-fade').disabled=d<.2||Boolean(exporting)||model.fades.length>=20;
      e('board-zoom').disabled=!d;
      showTimelineHistory();
      if(!d){board.textContent='Añade una viñeta para empezar el montaje.';return;}
      const scroll=board.scrollLeft, stack=document.createElement('div');stack.className='anim-board-stack';
      stack.classList.toggle('is-zoomed',zoomBoard);
      const lanes = {};
      const hasCels=Boolean(model.celTracks?.length);
      stack.classList.toggle('has-cels',hasCels);
      for(const [key,label] of [['ruler','Tiempo'],['panel','Viñetas'],...(hasCels?[['ink','Dibujo']]:[]),['sound','Audio'],['range','Salida'],['lyric','Letra'],['title','Texto'],['fade','Efectos']]){
        const row=document.createElement('div');row.className='anim-board-row';
        const tag=document.createElement('span');tag.className='anim-board-label';tag.textContent=label;
        const lane=document.createElement('div');lane.className='anim-board-lane';lane.dataset.lane=key;
        row.append(tag,lane);stack.append(row);lanes[key]=lane;
      }
      const ruler=lanes.ruler;
      const line=document.createElement('div');line.className='anim-board-head';ruler.append(line);
      const rail=button('',null);rail.className='anim-board-ruler';rail.tabIndex=-1;rail.setAttribute('aria-hidden','true');ruler.append(rail);
      for(let i=0;i<=4;i++){
        const mark=document.createElement('span');mark.textContent=short(d*i/4);mark.style.left=25*i+'%';ruler.append(mark);
      }
      const seekHandle=button('',null);seekHandle.className='anim-seek-handle';seekHandle.setAttribute('role','slider');
      seekHandle.setAttribute('aria-label','Cabezal de reproducción');seekHandle.setAttribute('aria-valuemin','0');seekHandle.setAttribute('aria-valuemax',String(roundSec(d)));
      seekHandle.disabled=Boolean(exporting)||preparingSound||audio.readyState<1;
      const guide=document.createElement('i');guide.className='anim-board-guide';guide.setAttribute('aria-hidden','true');line.append(guide,seekHandle);
      const jump=t=>{if(exporting||preparingSound||audio.readyState<1)return;viewFinal(false);editingPose=false;
        if(auditionEnd!==null){stopAudition();audio.pause();}
        audio.currentTime=clamp(t,0,d);tick();
      };
      function bindSeek(target,absolute){
        target.onpointerdown=ev=>{
          if(!ev.isPrimary||ev.button!==0||seekHandle.disabled)return;
          const r=ruler.getBoundingClientRect();
          const grab=absolute?0:ev.clientX-(r.left+(audio.currentTime/d)*r.width);
          boardDrag=true;target.setPointerCapture(ev.pointerId);
          const slide=x=>{const box=ruler.getBoundingClientRect();if(box.width)jump((x-box.left-grab)/box.width*d);};
          if(absolute){ev.preventDefault();seekHandle.focus({preventScroll:true});slide(ev.clientX);}
          target.onpointermove=evt=>{if(evt.pointerId===ev.pointerId)slide(evt.clientX);};
          target.onlostpointercapture=evt=>{
            if(evt.pointerId!==ev.pointerId)return;
            target.onpointermove=target.onlostpointercapture=null;
            boardDrag=false;
          };
        };
      }
      bindSeek(rail,true);bindSeek(seekHandle,false);
      seekHandle.onkeydown=ev=>{
        if(!['ArrowLeft','ArrowRight','Home','End'].includes(ev.key))return;
        ev.preventDefault();jump(ev.key==='Home'?0:ev.key==='End'?d:audio.currentTime+(ev.key==='ArrowLeft'?-1:1)*(ev.shiftKey?.5:.1));
      };
      if(!currentFile){const label=document.createElement('span');label.className='anim-no-audio';label.textContent='Sin pista de audio';lanes.sound.append(label);}
      const wave=document.createElement('canvas');wave.width=e('wave').width;wave.height=e('wave').height;wave.setAttribute('aria-hidden','true');paintWave(wave);lanes.sound.append(wave);
      wave.hidden=!currentFile;
      const listen=button('',null);listen.hidden=!currentFile;listen.className='anim-board-ruler';listen.setAttribute('aria-label','Escuchar desde este punto del audio');listen.onclick=ev=>{const r=lanes.sound.getBoundingClientRect();if(ev.detail)jump((ev.clientX-r.left)/r.width*d);else jump(audio.currentTime);};lanes.sound.append(listen);
      const clip=(kind,id,label,start,end,limits,apply,options={})=>{
        const box=document.createElement('div');box.dataset.clip=kind+':'+id;box.className='anim-board-clip';box.dataset.kind=kind;
        function place(a,b){box.style.left=100*a/d+'%';box.style.width=100*(b-a)/d+'%';}
        place(start,end);
        const movement=(edge,delta)=>{
          let a=start,b=end;
          if(edge==='left')a=clamp(start+delta,limits[0],end-(options.min||min));
          else if(edge==='right')b=clamp(end+delta,start+(options.min||min),limits[1]);
          else {const bounds=options.moveLimits||limits;const off=clamp(delta,bounds[0]-start,bounds[1]-end);a+=off;b+=off;}
          return [roundSec(a),Math.min(d,roundSec(b))];
        };
        const commit=(edge,delta,restoreFocus=false)=>{
          const [a,b]=movement(edge,delta);
          if(Math.abs(a-start)+Math.abs(b-end)<.001){place(start,end);return;}
          const rollback=rememberTimeline();const operation=apply(a,b,edge);queueBoard();tick();if(operation?.then){void operation.then(ok=>{if(ok)void save();else rollback();});}else void save();
          announce(label+': '+short(a)+' a '+short(b)+'.');
          if(restoreFocus)requestAnimationFrame(()=>boardFocus(kind,id,edge)?.focus({preventScroll:true}));
        };
        function control(edge,caption,visibleText=''){
          const el=button(visibleText,null);el.dataset.edge=edge;
          el.setAttribute('aria-label',caption+' '+label);el.title=caption+' '+label;
          el.disabled=Boolean(exporting)||preparingSound;
          el.onclick=()=>{if(edge==='move'){jump(start);options.onVisit?.();}};
          el.onpointerdown=ev=>{
            if(!ev.isPrimary||ev.button!==0||exporting||preparingSound)return;
            const x=ev.clientX,w=lanes[kind].clientWidth;let changed=false;
            if(!w)return;
            el.onclick=()=>{if(edge==='move'){jump(start);options.onVisit?.();}};boardDrag=true;el.setPointerCapture(ev.pointerId);
            el.onpointermove=m=>{
              if(!changed&&Math.abs(m.clientX-x)<4)return;
              changed=true;place(...movement(edge,(m.clientX-x)/w*d));
            };
            const finish=(m,commitIt)=>{
              el.onpointermove=el.onpointerup=el.onpointercancel=el.onlostpointercapture=null;boardDrag=false;
              if(commitIt&&changed){el.onclick=evt=>evt.preventDefault();commit(edge,(m.clientX-x)/w*d);}
              else {place(start,end);if(commitIt&&edge==='move')jump(start);}
            };
            el.onpointerup=m=>finish(m,true);el.onpointercancel=m=>finish(m,false);
            el.onlostpointercapture=m=>finish(m,false);
          };
          el.onkeydown=ev=>{
            if(!['ArrowLeft','ArrowRight'].includes(ev.key)||!apply)return;
            ev.preventDefault();
            commit(edge,(ev.key==='ArrowLeft'?-1:1)*(ev.shiftKey?.5:.1),true);
          };
          if(!apply)el.onpointerdown=null;
          return el;
        }
        const body=control('move',options.edgesOnly?'Ir a':'Mover',label);
        if(options.edgesOnly){body.onpointerdown=null;body.onkeydown=null;}
        if(kind==='sound'&&options.source){
          const waveClip=document.createElement('canvas');waveClip.width=e('wave').width;waveClip.height=e('wave').height;waveClip.setAttribute('aria-hidden','true');
          paintWave(waveClip,options.source,options.source.at,options.source.at+options.source.out-options.source.in);
          box.append(waveClip);
        }
        if(kind==='panel'){const thumb=document.createElement('canvas');thumb.width=80;thumb.height=48;thumb.dataset.panelThumb=id;thumb.setAttribute('aria-hidden','true');box.append(thumb);}
        box.append(body);
        if(options.edges){if(!options.noLeft)box.append(control('left','Ajustar inicio de'));if(!options.noRight)box.append(control('right','Ajustar final de'));}
        for(const stop of options.turnStops||[]){
          const mark=document.createElement('span');mark.className='anim-turn-mark';mark.style.left=stop.at+'%';
          mark.title=stop.label;mark.setAttribute('aria-hidden','true');box.append(mark);
        }
        if(options.motion){const k=document.createElement('span');k.className='anim-board-keys';k.setAttribute('aria-label','Encuadres de inicio y fin');k.title='Encuadres de inicio y fin';box.append(k);}
        if(options.remove){const del=control('remove','Quitar','×');del.onpointerdown=del.onkeydown=null;del.onclick=()=>{rememberTimeline();options.remove();queueBoard();tick();void save();};box.append(del);}
        lanes[kind].append(box);
      };
      const shots=frames();
      shots.forEach((p,i)=>{
        const start=i?p.t:0,end=shots[i+1]?.t??d;
        if(end-start<min)return;
        const base=shots[i-1]?.t??0, orientation=model.format;
        const change=(a,b,edge)=>{
          if(edge==='move'||edge==='left'){
            if(i)model.starts[p.id]=clamp(a,base+min,end-min);
            if(edge==='move'&&shots[i+1])model.starts[shots[i+1].id]=clamp(b,model.starts[p.id]+min,shots[i+2]?.t?shots[i+2].t-min:d-min);
          }
          if(edge==='right'&&shots[i+1])model.starts[shots[i+1].id]=clamp(b,start+min,shots[i+2]?.t?shots[i+2].t-min:d-min);
          refreshPlans();
        };
        const turnStops=turnSegments(p,start,end).slice(1).map(scene=>({at:100*(scene.t-start)/(end-start),label:scene.turnPose.label}));
        clip('panel',p.id,p.label,start,end,[i?base+min:0,shots[i+2]?.t?shots[i+2].t-min:(shots[i+1]?d-min:d)],change,
          {edges:true,edgesOnly:!i||!shots[i+1],noLeft:!i,noRight:!shots[i+1],motion:Boolean(model.motion[p.id+':'+orientation]),turnStops});
      });
      if(hasCels)shots.forEach((p,i)=>{
        const track=celOf(p.id), start=i?p.t:0, end=Math.min(shots[i+1]?.t??d,start+(celTools?.exposureCount(track)??0)/(track?.fps||12));
        if(!track?.frames?.length||end<=start)return;
        const label=track.name||(track.frames.length===1?'1 cuadro':track.frames.length+' cuadros');
        clip('ink',p.id,label,start,end,[start,end],null,{edgesOnly:true,onVisit:openCells});
      });
      if(decodedAudio){
        wave.classList.add('anim-source-wave');
        const old=trackBounds(), finish=old.at+old.out-old.in;
        if(finish-old.at>=.24)clip('sound','audio',currentFile?.name||'Audio',old.at,finish,[Math.max(0,old.at-old.in),Math.min(d,old.at+d-old.in)],async(a,b,edge)=>{
          const prior=model.audioEdit;
          model.audioEdit=fitAudioMix(edge==='move'?{...old,at:a}:edge==='left'?{...old,at:a,in:roundSec(old.in+a-old.at)}:{...old,out:Math.min(d,roundSec(old.in+b-old.at))});
          clearOutput();
          if(await syncAlignedSound())return true;
          model.audioEdit=prior;drawWave();return false;
        },{edges:true,min:.25,source:old,moveLimits:[0,d]});
      }
      const range=rangeValues();
      const start=range?.start??0,end=range?.end??d;
      if(end-start>=.25)clip('range','take',range?.end==null?'Video completo':'Fragmento',start,end,[0,d],(a,b)=>{
        e('export-scope').value='clip';e('clip-start').value=a;e('clip-end').value=b;saveRange();
      },{edges:true,min:.25});
      model.lines.forEach((l,i)=>{
        const cue=cues().find(c=>c.start===l.t);if(!cue||cue.end-cue.start<min)return;
        const prev=model.lines.slice(0,i).reverse().find(x=>Number.isFinite(x.t));
        const next=model.lines.slice(i+1).find(x=>Number.isFinite(x.t));
        clip('lyric',i,l.text,cue.start,cue.end,[prev?Math.max(prev.t+min,Math.min(prev.end??cue.start,cue.start)):0,next?.t??d],(a,b)=>{
          l.t=a;l.end=b;refreshLines();renderMarkers();
        },{edges:true});
      });
      model.titles.forEach((l,i)=>{
        if(!l.text||!Number.isFinite(l.start)||!Number.isFinite(l.end)||l.end-l.start<min)return;
        clip('title',i,l.text,l.start,l.end,[0,d],(a,b)=>{l.start=a;l.end=b;refreshTitles();renderMarkers();},{edges:true});
      });
      model.fades.forEach((l,i)=>{
        if(!Number.isFinite(l.start)||!Number.isFinite(l.end)||l.end-l.start<min)return;
        clip('fade',i,'Fundido',l.start,l.end,[0,d],(a,b)=>{l.start=a;l.end=b;},{edges:true,remove:()=>model.fades.splice(i,1)});
      });
      board.replaceChildren(stack);stack.querySelectorAll('[data-panel-thumb]').forEach(x=>thumbObserver.observe(x));board.scrollLeft=scroll;updateBoardPosition(audio.currentTime||0);
    }

    async function close(){
      if(preparingSound){announce('Espera a que termine el ajuste de audio.');return;}
      if(exporting&&!confirm('¿Cancelar la exportación y volver al lienzo?'))return;
      exporting?.abort();
      stopSilent(true);audio.pause();if(document.activeElement?.matches('.anim-line input'))document.activeElement.blur();await pending;
      if((dirty||!storageOK&&Boolean(model.audioName||model.lines.length))&&!confirm('Los cambios no quedaron guardados. ¿Cerrar de todos modos?'))return;
      dlg.close();
    }
    e('close').onclick=close;dlg.oncancel=ev=>{ev.preventDefault();void close();};
    dlg.onclose=()=>{if(celDialog?.open)celDialog.close();monitorObserver?.disconnect();stopSilent(true);++soundRevision;thumbObserver?.disconnect();cancelAnimationFrame(boardFrame);cancelAnimationFrame(motionRaf);stopAudition();++waveSeq;audio.pause();audio.removeAttribute('src');audio.load();if(url)URL.revokeObjectURL(url);clearOutput();dlg.remove();active=false;window.dispatchEvent(new CustomEvent('mandarinita:animation-closed',{detail:{key}}));trigger?.focus();};
    e('title').textContent=title;
    e('file').disabled=e('sample').disabled=e('import').disabled=e('format').disabled=true;
    syncFormat();document.body.append(dlg);dlg.showModal();
    const header=dlg.querySelector('.anim-head'), monitor=dlg.querySelector('.anim-monitor');
    const updateDock=()=>{
      dlg.style.setProperty('--anim-header-height',header.offsetHeight+'px');
      dlg.style.setProperty('--anim-dock-height',(header.offsetHeight+monitor.offsetHeight+6)+'px');
    };
    monitorObserver=new ResizeObserver(updateDock);monitorObserver.observe(header);monitorObserver.observe(monitor);updateDock();
    let restoredSound;
    try {const result=await io(key);model={...model,...result.record};restoredSound=result.sound;}catch{storageOK=false;}
    if(!dlg.open)return;
    ready=true;
    e('file').disabled=e('sample').disabled=e('import').disabled=e('format').disabled=false;
    e('format').value=model.format;frame.dataset.format=model.format;syncFormat();
    e('export-scope').value=model.exportClip?'clip':'full';
    if(restoredSound&&!model.silent)loadAudio(new File([restoredSound.bytes],restoredSound.name,{type:restoredSound.type}));
    else loadSilentClock();
    if(demo&&!model.lines.length)e('lyrics').value='La mandarina rueda\nDa una vuelta y se va\nY vuelve por el café';
    if(model.lines.length)e('paste').open=false;
    audioState();drawWave();
    announce(storageOK?'El montaje y el audio se guardan solo en este navegador. El episodio no cambia.':'El navegador no permitió guardar. Puedes exportar los subtítulos antes de salir.');
  }
  async function panelTracks(key){
    // A panel only needs its drawings. Do not read the audio blob when the
    // editor renders its headings or a draft with no animation.
    const d=await db();
    let record;
    try{
      record=await new Promise((resolve,reject)=>{
        const req=d.transaction('projects','readonly').objectStore('projects').get(key);
        req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
      });
    } finally {d.close();}
    return new Map((record?.celTracks||[]).filter(track=>track.frames?.some(cel=>cel.strokes?.length||cel.ink?.layers?.some(layer=>layer.visible!==false&&layer.strokes?.length)))
      .map(track=>[track.id,{track,orientation:record.format}]));
  }
  function playPanelCels(board,entry,width,height,onEnd){
    const tools=window.MandarinitaAnimationCels;
    if(!tools||!entry.track?.frames?.length||!board.isConnected)return null;
    const track=entry.track;
    const duration=tools.exposureCount(track)/(track.fps||12);
    const holder=document.createElement('div'),canvas=document.createElement('canvas');
    holder.className='panel-cel-playback';holder.setAttribute('aria-hidden','true');
    const [w,h]=entry.orientation==='horizontal'?[896,504]:[504,896];
    const fit=Math.min(w/width,h/height);
    canvas.width=w;canvas.height=h;
    canvas.style.width=w/fit+'px';canvas.style.height=h/fit+'px';
    holder.append(canvas);board.append(holder);
    const ctx=canvas.getContext('2d');
    if(!ctx){holder.remove();return null;}
    const paint=tools.makePainter(),start=performance.now();
    let frame=0,previous=-1,stopped=false;
    const stop=()=>{stopped=true;cancelAnimationFrame(frame);holder.remove();};
    const tick=now=>{
      if(stopped)return;
      const elapsed=(now-start)/1000;
      if(!board.isConnected||elapsed>=duration){stop();onEnd();return;}
      const index=tools.indexAt(track,elapsed);
      if(index!==previous){
        previous=index;ctx.clearRect(0,0,w,h);paint(ctx,w,h,track.frames[index]);
        holder.dataset.frame=String(index);
      }
      frame=requestAnimationFrame(tick);
    };
    tick(start);
    return stop;
  }
  window.MandarinitaAnimation={open,panelTracks,playPanelCels,waveformPeaks,waveformColumns,validateAudioEdit,fitAudioMix,audioEnvelope,mixCurve};
})();
