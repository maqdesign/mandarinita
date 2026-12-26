(function(root, factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.MandarinitaAuthorSketchbook=api;
})(typeof globalThis==='object'?globalThis:this,function(){
  'use strict';
  const WIDTH=1200,HEIGHT=900,MAX_PAGES=12,MAX_POINTS=18000,MAX_STROKES=1200;
  const COLORS=['#302d2a','#f87209','#607d38','#315f9a'];
  const finite=(value,min,max)=>typeof value==='number'&&Number.isFinite(value)&&value>=min&&value<=max;
  const blank=()=>({strokes:[]});
  const point=p=>Array.isArray(p)&&p.length===3&&finite(p[0],0,WIDTH)&&finite(p[1],0,HEIGHT)&&finite(p[2],0,100);
  function normalize(input){
    if(!Array.isArray(input))return [];
    let points=0,strokes=0;
    const pages=[];
    for(const page of input.slice(0,MAX_PAGES)){
      const next=blank();
      for(const stroke of (Array.isArray(page?.strokes)?page.strokes:[]).slice(0,MAX_STROKES)){
        if(strokes>=MAX_STROKES||points>=MAX_POINTS)break;
        if(!stroke||!['ink','erase'].includes(stroke.tool)||!COLORS.includes(stroke.color)||!finite(stroke.width,2,32)||!Array.isArray(stroke.points)||!stroke.points.length)continue;
        const clean=[];
        for(const p of stroke.points.slice(0,MAX_POINTS-points))if(point(p))clean.push(p.map(Math.round));
        if(clean.length){next.strokes.push({tool:stroke.tool,color:stroke.color,width:stroke.width,points:clean});points+=clean.length;strokes++;}
      }
      pages.push(next);
    }
    return pages;
  }
  function hasInk(input){return normalize(input).some(page=>page.strokes.some(s=>s.tool==='ink'));}
  function count(input){return input.reduce((sum,page)=>sum+page.strokes.reduce((n,s)=>n+s.points.length,0),0);}
  function strokeWidth(stroke,pressure){return stroke.tool==='erase'?stroke.width:stroke.width*(0.45+0.9*pressure/100);}
  function paint(ctx,stroke,start=0){
    if(!stroke.points.length)return;
    ctx.save();ctx.globalCompositeOperation=stroke.tool==='erase'?'destination-out':'source-over';
    ctx.strokeStyle=ctx.fillStyle=stroke.color;ctx.lineCap='round';ctx.lineJoin='round';
    if(start===0){const p=stroke.points[0];ctx.beginPath();ctx.arc(p[0],p[1],strokeWidth(stroke,p[2])/2,0,Math.PI*2);ctx.fill();}
    for(let i=Math.max(1,start);i<stroke.points.length;i++){
      const a=stroke.points[i-1],b=stroke.points[i];ctx.lineWidth=strokeWidth(stroke,(a[2]+b[2])/2);
      ctx.beginPath();ctx.moveTo(a[0],a[1]);ctx.lineTo(b[0],b[1]);ctx.stroke();
    }
    ctx.restore();
  }
  function create(dialog,downloadPage){
    const $=selector=>dialog.querySelector(selector);
    const canvas=$('#author-sketch-canvas'),ctx=canvas.getContext('2d');
    const panel=$('#author-sketch-panel'),textPanel=$('#author-text-panel');
    let pages=[],active=0,tool='ink',color=COLORS[0],width=4,current=null,pointer=null,redo=[];
    const page=()=>pages[active];
    const settle=()=>{if(current?.points.length)page().strokes.push(current);current=null;pointer=null;};
    function render(){
      ctx.clearRect(0,0,WIDTH,HEIGHT);for(const stroke of page()?.strokes||[])paint(ctx,stroke);
      const total=pages.length;
      $('#author-sheet-index').textContent=(active+1)+' / '+total;
      $('#author-sheet-prev').disabled=active===0;$('#author-sheet-next').disabled=active>=total-1;
      $('#author-sheet-add').disabled=total>=MAX_PAGES;
      $('#author-sketch-undo').disabled=!page()?.strokes.length;
      $('#author-sketch-redo').disabled=!redo.length;
      $('#author-sketch-download').disabled=!page()?.strokes.length;
      $('#author-sketch-status').textContent='Hoja '+(active+1)+' · privada';
    }
    function show(mode){
      const sketch=mode==='sketch';
      textPanel.hidden=sketch;panel.hidden=!sketch;
      $('#author-tab-text').setAttribute('aria-selected',String(!sketch));
      $('#author-tab-sketch').setAttribute('aria-selected',String(sketch));
      if(sketch)render();
      else settle();
    }
    function switchPage(index){settle();active=index;redo=[];render();}
    function location(event){
      const rect=canvas.getBoundingClientRect();
      return [Math.round(Math.max(0,Math.min(WIDTH,(event.clientX-rect.left)/rect.width*WIDTH))),Math.round(Math.max(0,Math.min(HEIGHT,(event.clientY-rect.top)/rect.height*HEIGHT))),Math.round(event.pointerType==='pen'?Math.max(1,Math.min(100,event.pressure*100)):50)];
    }
    canvas.addEventListener('pointerdown',event=>{
      if(pointer!==null||event.button!==0)return;event.preventDefault();
      if(!finite(count(pages),0,MAX_POINTS-1)||pages.reduce((n,p)=>n+p.strokes.length,0)>=MAX_STROKES){$('#author-sketch-status').textContent='Límite del cuaderno. Descarga una hoja antes de borrar trazos.';return;}
      pointer=event.pointerId;canvas.setPointerCapture(pointer);redo=[];
      current={tool,color,width:tool==='erase'?24:width,points:[location(event)]};paint(ctx,current);
    });
    canvas.addEventListener('pointermove',event=>{
      if(pointer!==event.pointerId||!current)return;event.preventDefault();
      if(count(pages)+current.points.length>=MAX_POINTS)return;
      const p=location(event),old=current.points.at(-1);
      if(p[0]===old[0]&&p[1]===old[1]&&p[2]===old[2])return;
      current.points.push(p);paint(ctx,current,current.points.length-1);
    });
    for(const type of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(type,event=>{if(pointer===event.pointerId){settle();render();}});
    $('#author-tab-text').onclick=()=>show('text');
    $('#author-tab-sketch').onclick=()=>show('sketch');
    $('#author-sheet-prev').onclick=()=>switchPage(active-1);
    $('#author-sheet-next').onclick=()=>switchPage(active+1);
    $('#author-sheet-add').onclick=()=>{if(pages.length<MAX_PAGES){settle();pages.push(blank());switchPage(pages.length-1);}};
    $('#author-sketch-undo').onclick=()=>{settle();const last=page().strokes.pop();if(last)redo.push(last);render();};
    $('#author-sketch-redo').onclick=()=>{const last=redo.pop();if(last)page().strokes.push(last);render();};
    const setTool=kind=>{tool=kind;$('#author-tool-ink').setAttribute('aria-pressed',String(tool==='ink'));$('#author-tool-erase').setAttribute('aria-pressed',String(tool==='erase'));};
    $('#author-tool-ink').onclick=()=>setTool('ink');
    $('#author-tool-erase').onclick=()=>setTool('erase');
    $('#author-sketch-color').onchange=event=>{color=event.target.value;setTool('ink');};
    $('#author-sketch-width').onchange=event=>{width=Number(event.target.value);setTool('ink');};
    $('#author-sketch-download').onclick=()=>{
      settle();render();const copy=document.createElement('canvas');copy.width=WIDTH;copy.height=HEIGHT;
      const target=copy.getContext('2d');target.fillStyle='#fff';target.fillRect(0,0,WIDTH,HEIGHT);target.drawImage(canvas,0,0);
      const sheet=active+1;copy.toBlob(blob=>{if(blob)downloadPage(blob,sheet);},'image/png');
    };
    return {load(input){pages=normalize(input);if(!pages.length)pages=[blank()];active=0;current=null;pointer=null;redo=[];setTool('ink');show('text');},value(){settle();return normalize(pages.some(p=>p.strokes.length)?pages:[]);}};
  }
  return {WIDTH,HEIGHT,MAX_PAGES,MAX_POINTS,MAX_STROKES,COLORS,normalize,hasInk,count,strokeWidth,create};
});
