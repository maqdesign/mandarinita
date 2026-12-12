(() => {
  'use strict';
  // This demo borrows Mandarinita's existing public drawing, separating only the eye ink.
  const side=504, trigger=document.querySelector('#demo-open'), status=document.querySelector('#load-status');
  const image=new Image();
  image.onload=()=>{
    const plate=document.createElement('canvas');plate.width=plate.height=side;
    const ctx=plate.getContext('2d');
    const ox=(side-image.naturalWidth)/2,oy=(side-image.naturalHeight)/2;
    const sky='#ffdf91';
    ctx.fillStyle=sky;ctx.fillRect(0,0,side,side);ctx.drawImage(image,ox,oy);
    const eye=points=>({
      color:'#403631',size:6.3/side,erase:false,
      points:points.map(([x,y,pressure=.6])=>[(x+ox-side/2)/side,(y+oy-side/2)/side,pressure])
    });
    const open=[
      [[173,204,.45],[172,195],[174,183],[179,175],[186,171],[194,174],[200,185],[204,201,.4]],
      [[223,199,.45],[222,190],[225,178],[231,168],[240,165],[248,168],[255,179],[258,199,.43]]
    ];
    const half=[
      [[173,202,.5],[175,195],[181,190],[188,188],[195,191],[202,199,.5]],
      [[223,199,.5],[226,192],[232,187],[240,185],[249,188],[256,197,.5]]
    ];
    const shut=[
      [[173,199,.4],[180,202],[188,203],[195,201],[201,196,.45]],
      [[223,196,.45],[230,200],[240,201],[249,198],[255,193,.45]]
    ];
    const cel=(eyes,hold)=>({hold,strokes:eyes.map(eye)});
    const initialCelTracks=[{id:'mando',name:'Ojos',fps:12,frames:[cel(open,11),cel(half,1),cel(shut,2),cel(half,1),cel(open,12)]}];
    trigger.onclick=()=>{
      status.textContent='';
      void window.MandarinitaAnimation.open({
        key:'demo:mando-parpadeo-v1',title:'El parpadeo de Mando',initialCelTracks,
        panels:[{id:'mando',label:'Mando'}],renderPanel:copyPlate
      });
    };
    function copyPlate(){
      const out=document.createElement('canvas'); out.width=out.height=side;
      out.getContext('2d').drawImage(plate,0,0);return out;
    }
    trigger.disabled=false;trigger.click();
  };
  image.onerror=()=>{status.textContent='No se pudo cargar el dibujo. Actualiza la página para intentarlo otra vez.';};
  image.src='/prototypes/animatic/mando-base.webp';
})();
