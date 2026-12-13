(() => {
  'use strict';
  const side=504, fps=12, outline='#433329', peel='#f68e24', light='#ffb33d', leaf='#738845', leafLight='#a5ae58';
  const plate='#ffdf91';
  const poses=[
    {id:'frente',name:'Frente',deg:'0°',shadow:[253,387,116],
      limbs:['M169 279 Q145 276 127 243 m0 0 -9 -1 m9 1 -4 -9 m4 9 4 -7','M333 274 Q360 271 380 254 m0 0 1 -10 m-1 10 9 -4 m-9 4 8 5','M227 351q7 16 1 31l-9 3 M282 350q1 18 10 33l9 1'],
      body:'M253 151 C206 150 178 188 161 228 C140 269 152 316 184 339 C219 363 281 369 322 343 C360 319 368 274 348 233 C328 193 300 151 253 151Z',
      gleam:'M174 239 C188 199 220 166 251 166 C218 171 197 196 186 229 Q179 245 174 239Z',
      stem:'M254 154 Q246 114 282 95',
      leaf:'M249 129 C237 101 206 85 165 96 C181 59 225 49 257 67 C276 78 283 95 266 113 Q257 123 249 129Z',
      vein:'M182 90 Q226 65 254 103',
      cheeks:[[185,278,15],[322,274,16]],
      brows:['M204 217q5 -12 16 -13','M276 204q10 1 15 10'],
      moustache:'M254 268 C237 250 222 256 209 274 Q195 289 181 281 C184 303 212 321 233 311 Q245 307 254 301 Q266 310 280 312 C308 319 325 298 329 282 Q312 288 300 274 C286 257 269 251 254 268Z',
      eyes:[[218,246,13,20],[284,244,14,21]]},
    {id:'tres-cuartos',name:'Tres cuartos',deg:'45°',shadow:[253,387,107],
      limbs:['M169 277 Q143 270 137 244 m0 0 -7 -3 m7 3 1 -8','M321 272 Q344 268 358 251 m0 0 1 -8 m-1 8 8 -4 m-8 4 6 5','M220 352q2 17 -4 31l-9 0 M275 353q5 18 13 30l9 1'],
      body:'M249 151 C208 148 178 176 160 216 C139 262 151 308 184 337 C218 364 272 369 312 343 C345 322 358 286 345 249 C336 225 320 210 306 188 C292 165 272 153 249 151Z',
      gleam:'M169 239 C181 196 211 166 241 164 C209 176 191 198 182 224 Q177 244 169 239Z',
      stem:'M249 153 Q250 119 279 101',
      leaf:'M252 130 C235 104 210 93 166 100 C180 67 224 53 254 72 C273 83 281 96 268 112 Q260 125 252 130Z',
      vein:'M186 94 Q225 73 251 103',
      cheeks:[[212,279,17],[326,274,11]],
      brows:['M232 217q6 -12 16 -13','M295 207q8 0 12 7'],
      moustache:'M281 267 C263 252 249 256 234 273 Q222 289 204 281 C206 304 232 319 253 309 Q271 304 283 297 Q295 310 308 305 C324 303 336 294 337 279 Q326 284 317 269 C307 252 294 255 281 267Z',
      eyes:[[247,246,13,20],[303,243,9,17]]},
    {id:'perfil',name:'Perfil',deg:'90°',shadow:[252,387,99],
      limbs:['M165 274 Q147 272 142 254 m0 0 -8 -2 m8 2 1 -7','M226 278 Q249 278 268 264 m0 0 0 -9 m0 9 9 -5 m-9 5 8 4','M212 349q0 20 -6 30l-9 3 M267 352q7 18 15 30l10 -1'],
      body:'M245 151 C205 148 176 174 156 214 C137 255 149 302 175 329 C202 357 251 368 288 348 C318 332 336 305 338 275 Q353 258 338 240 C326 227 314 222 300 196 C287 168 267 153 245 151Z',
      gleam:'M162 240 C174 194 205 163 234 163 C208 175 184 204 175 228 Q168 245 162 240Z',
      stem:'M243 153 Q247 124 276 103',
      leaf:'M249 128 C229 108 198 101 160 108 C174 77 208 62 240 72 C259 80 276 96 264 113 Q256 123 249 128Z',
      vein:'M177 101 Q217 80 247 104',
      cheeks:[[240,275,16]],
      brows:['M265 215q7 -11 17 -11'],
      moustache:'M309 268 C288 252 278 260 264 274 Q250 288 233 281 C237 302 259 316 281 311 Q299 307 313 296 Q329 304 342 290 Q349 281 348 270 Q335 282 325 269 Q316 261 309 268Z',
      eyes:[[280,246,13,20]]}
  ];
  const drawPath=(ctx,d,fill=null,color=outline,width=6)=>{
    const path=new Path2D(d);
    ctx.lineCap='round';ctx.lineJoin='round';
    if(fill){ctx.fillStyle=fill;ctx.fill(path);}
    if(color){ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke(path);}
  };
  const ellipse=(ctx,x,y,rx,ry,color)=>{
    ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();
  };
  function bodyPose(p){
    const canvas=document.createElement('canvas');canvas.width=canvas.height=side;
    const ctx=canvas.getContext('2d'),[x,y,w]=p.shadow;
    ctx.fillStyle=plate;ctx.fillRect(0,0,side,side);
    ellipse(ctx,x,y+7,w,10,'#eeac54');
    for(const limb of p.limbs.slice(0,2))drawPath(ctx,limb,null,outline,8);
    drawPath(ctx,p.limbs[2],null,outline,8);
    drawPath(ctx,p.body,peel);
    drawPath(ctx,p.gleam,light,null);
    for(const [cx,cy,r] of p.cheeks){ellipse(ctx,cx,cy,r,9,'#df7924');ellipse(ctx,cx-4,cy-2,3,2,'#eb9a34');}
    drawPath(ctx,p.stem,null,outline,9);
    drawPath(ctx,p.leaf,leaf);
    drawPath(ctx,p.vein,null,leafLight,4);
    for(const brow of p.brows)drawPath(ctx,brow,null,outline,6);
    drawPath(ctx,p.moustache,outline,null);
    return canvas;
  }
  const stroke=(cx,cy,rx,ry,state)=>{
    const arc=state==='open'?[[-1,0],[-.96,-.4],[-.69,-.79],[-.31,-.97],[.11,-1],[.55,-.87],[.86,-.55],[1,-.06]]
      :state==='half'?[[-1,-.13],[-.65,-.47],[-.28,-.59],[.12,-.6],[.55,-.51],[.86,-.31],[1,-.17]]
      :[[-1,-.2],[-.68,-.04],[-.25,.05],[.16,.06],[.59,-.01],[1,-.22]];
    return {color:outline,size:6/side,erase:false,
      points:arc.map(([dx,dy],index)=>[(cx+dx*rx-side/2)/side,(cy+dy*ry-side/2)/side,(index===0||index===arc.length-1)?.45:.6])};
  };
  const cel=(p,state,hold)=>({hold,strokes:p.eyes.map(eye=>stroke(...eye,state))});
  const bodies=poses.map(bodyPose);
  // The blink straddles the first angle change. Each pose supplies its own eye drawing.
  const tracks=[
    [cel(poses[0],'open',11),cel(poses[0],'half',1)],
    [cel(poses[1],'shut',2),cel(poses[1],'half',1),cel(poses[1],'open',9)],
    [cel(poses[2],'open',12)]
  ].map((frames,i)=>({id:poses[i].id,name:'Ojos · '+poses[i].name,fps,frames}));
  const paper=document.querySelector('#pose'), ctx=paper.getContext('2d'), angle=document.querySelector('#angle');
  const view=document.querySelector('#view'), play=document.querySelector('#play-turn'), blink=document.querySelector('#blink'), edit=document.querySelector('#open-edit');
  const points=[...document.querySelectorAll('[data-angle]')], tools=window.MandarinitaAnimationCels, painter=tools.makePainter();
  let selected=-1, raf=0, mode='';
  const setMode=value=>{
    mode=value;
    play.querySelector('span').textContent=mode==='turn'?'Detener': 'Ver giro y parpadeo';
    blink.textContent=mode==='blink'?'Detener':'Solo parpadear';
  };
  function paint(i,expression='open',frame=null){
    if(i!==selected){
      selected=i;angle.value=i;
      const p=poses[i];angle.setAttribute('aria-valuetext',p.name);
      points.forEach((b,k)=>b.setAttribute('aria-pressed',String(k===i)));
      view.textContent=p.name+' · '+p.deg;
    }
    ctx.drawImage(bodies[i],0,0);
    painter(ctx,side,side,frame||cel(poses[i],expression,1));
  }
  const stop=()=>{cancelAnimationFrame(raf);raf=0;setMode('');};
  const pick=i=>{stop();paint(i);};
  angle.addEventListener('input',()=>pick(Number(angle.value)));
  points.forEach((b,i)=>b.onclick=()=>pick(i));
  function animate(next){
    if(mode===next){stop();paint(selected);return;}
    stop();setMode(next);
    const start=performance.now(), origin=selected;
    const length=next==='turn'?3:.54;
    function advance(now){
      const t=(now-start)/1000;
      if(t>=length){stop();paint(next==='turn'?2:origin);return;}
      if(next==='turn'){
        const i=Math.max(0,Math.min(poses.length-1,Math.floor(t)));
        paint(i,'open',tools.frameAt(tracks[i],t-i));
      }else paint(origin,t<.11||t>.45?'open':t<.20||t>.36?'half':'shut');
      raf=requestAnimationFrame(advance);
    }
    raf=requestAnimationFrame(advance);
  }
  play.onclick=()=>animate('turn');blink.onclick=()=>animate('blink');
  edit.onclick=()=>{
    stop();paint(selected);
    void window.MandarinitaAnimation.open({
      key:'demo:mando-giro-v1',title:'El giro de Mando',initialSilentSpan:3,initialCelTracks:tracks,
      panels:poses.map(({id,name})=>({id,label:name})),
      renderPanel(panel){
        const out=document.createElement('canvas');out.width=out.height=side;
        out.getContext('2d').drawImage(bodies[poses.findIndex(p=>p.id===panel.id)],0,0);return out;
      }
    });
  };
  document.querySelector('#open-single').onclick=()=>{
    stop();
    const views=poses.map((p,i)=>({id:p.id,label:p.name,yaw:i*45}));
    void window.MandarinitaAnimation.open({
      key:'demo:mando-una-vineta-v1',title:'Mando en una sola viñeta',
      panels:[{id:'mando',label:'Viñeta 1',turnOptions:[{id:'mando',label:'Mando',from:poses[0].id,views}]}],
      renderPanel(scene){
        const out=document.createElement('canvas');out.width=out.height=side;
        const i=Math.max(0,poses.findIndex(p=>p.id===scene.turnPose?.view)), c=out.getContext('2d');
        c.drawImage(bodies[i],0,0);painter(c,side,side,cel(poses[i],'open',1));return out;
      }
    });
  };
  paint(0);
})();
