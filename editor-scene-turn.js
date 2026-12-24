(() => {
  'use strict';

  // These ids in order correspond exactly to the eight authored horizontal views.
  // Tilts are intentionally excluded from this tool, which never guesses views.
  const yawViews=['front','three-right','right','rear-right','back','rear-left','left','three-left'];

  function planTurn(entries,steps) {
    const changes=[];
    let unchanged=0;
    for(const entry of entries){
      const start=yawViews.indexOf(entry.angle);
      const angle=start<0 ? null : yawViews[((start+steps)%8+8)%8];
      if(!steps||entry.blocked||!angle||angle===entry.angle||!entry.views?.has(angle)){
        unchanged++;
        continue;
      }
      changes.push({entry,angle,view:entry.views.get(angle)});
    }
    return {changes,unchanged};
  }

  function mount({getContext,available,isCurrent,prepare,paint,commit}) {
    const toggle=document.getElementById('scene-turn-toggle');
    const tool=document.getElementById('scene-turn-tool');
    const pad=document.getElementById('scene-turn-pad');
    const status=document.getElementById('scene-turn-status');
    if(!toggle||!tool||!pad||!status)return null;
    const idle='Arrastra a los lados, o usa las flechas y Enter.';
    let ctx=null,pointer=null,open=false,session=null,generation=0,steps=0,finishing=false;
    const modeEvent='mandarinita:turn-mode-open';

    function setMeter(value){
      steps=value;
      const degrees=value*45;
      pad.style.setProperty('--scene-thumb-offset',((value/4)*40)+'%');
      pad.setAttribute('aria-valuenow',String(degrees));
      const label=degrees===0?'Sin giro':Math.abs(degrees)+'° a la '+(degrees<0?'izquierda':'derecha');
      pad.setAttribute('aria-valuetext',label);
      pad.querySelector('output').value=degrees===0?'0°':(degrees>0?'+':'−')+Math.abs(degrees)+'°';
    }
    function release(){
      const id=pointer?.id;
      pointer=null;
      if(id!=null&&pad.hasPointerCapture(id))pad.releasePointerCapture(id);
      pad.classList.remove('is-dragging');
    }
    function reset(message=idle){
      generation++;
      release();
      if(session)for(const entry of session.entries)paint(entry,null);
      session=null;
      finishing=false;
      setMeter(0);
      status.textContent=message;
    }
    function close(focus=false){
      reset();
      open=false;
      tool.hidden=true;
      toggle.setAttribute('aria-expanded','false');
      if(focus&&!toggle.hidden)toggle.focus({preventScroll:true});
    }
    function refresh(){
      const next=getContext();
      const canTurn=Boolean(next&&available(next));
      toggle.hidden=!canTurn;
      if(!canTurn||ctx?.panel!==next?.panel||ctx?.project!==next?.project)close();
      else if(session)reset();
      ctx=next;
    }
    function getSession(){
      if(!open||finishing)return null;
      if(!session){
        const next=getContext();
        if(!next||!available(next))return null;
        session=next;
        session.sources=new Map();
      }
      return session;
    }
    function say(result,completed){
      const n=result.changes.length,r=result.unchanged;
      return completed
        ? (n?n+(n===1?' personaje giró.':' personajes giraron.'):'No hay vistas para ese giro.')+
          (r?' '+r+(r===1?' quedó igual.':' quedaron igual.'):'')
        : n+(n===1?' gira':' giran')+
          (r?' · '+r+(r===1?' queda igual':' quedan igual'):'');
    }
    async function queue(value,finish=false){
      const active=finish ? session : getSession();
      if(!active)return;
      const request=++generation;
      setMeter(value);
      if(finish)finishing=true;
      const plan=planTurn(active.entries,value);
      const list=await Promise.all(plan.changes.map(async change=>{
        const key=change.entry.id+'\0'+change.angle;
        if(!active.sources.has(key))
          active.sources.set(key,Promise.resolve().then(()=>prepare(change.view)).catch(()=>null));
        const art=await active.sources.get(key);
        return art?{...change,art}:null;
      }));
      if(request!==generation||session!==active)return;
      if(!isCurrent(active)){reset();return;}
      const changes=list.filter(Boolean);
      const result={changes,unchanged:plan.unchanged+list.length-changes.length};
      if(finish){
        // Model/undo only changes here, after every target image is decoded.
        const landed=changes.length&&commit(active,changes);
        reset(value ? say(landed ? result : {changes:[],unchanged:active.entries.length},true):idle);
        return;
      }
      const byId=new Map(changes.map(change=>[change.entry.id,change.art]));
      for(const entry of active.entries)paint(entry,byId.get(entry.id)||null);
      status.textContent=value?say(result,false):idle;
    }
    function openTool(){
      ctx=getContext();
      if(!ctx||!available(ctx))return;
      document.dispatchEvent(new CustomEvent(modeEvent,{detail:'scene'}));
      open=true;
      tool.hidden=false;
      toggle.setAttribute('aria-expanded','true');
      pad.focus({preventScroll:true});
    }
    toggle.addEventListener('click',()=>open?close(true):openTool());
    tool.querySelector('.scene-turn-close').addEventListener('click',()=>close(true));
    pad.addEventListener('pointerdown',e=>{
      if(pointer||finishing||e.button!==0)return;
      if(session)reset();
      if(!getSession())return;
      e.preventDefault();
      pad.focus({preventScroll:true});
      pointer={id:e.pointerId,start:e.clientX,span:Math.max(15,Math.min(30,pad.clientWidth/10))};
      pad.setPointerCapture(e.pointerId);
      pad.classList.add('is-dragging');
    });
    const scrub=e=>{
      const delta=e.clientX-pointer.start;
      return Math.sign(delta)*Math.min(4,Math.round(Math.abs(delta)/pointer.span));
    };
    pad.addEventListener('pointermove',e=>{
      if(pointer?.id!==e.pointerId)return;
      const next=scrub(e);
      if(next!==steps)void queue(next);
    });
    pad.addEventListener('pointerup',e=>{
      if(pointer?.id!==e.pointerId)return;
      const next=scrub(e);
      release();
      if(!next){reset();return;}
      void queue(next,true);
    });
    for(const event of ['pointercancel','lostpointercapture'])pad.addEventListener(event,e=>{
      if(pointer?.id===e.pointerId)reset();
    });
    pad.addEventListener('keydown',e=>{
      const movement={ArrowLeft:-1,ArrowDown:-1,ArrowRight:1,ArrowUp:1}[e.key];
      const accept=['Enter',' '].includes(e.key);
      if(!movement&&!accept)return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if(pointer||finishing)return;
      if(movement&&getSession())void queue(Math.max(-4,Math.min(4,steps+movement)));
      if(accept&&session){if(steps)void queue(steps,true);else reset();}
    });
    document.addEventListener('keydown',e=>{
      if(open&&e.key==='Escape'){
        e.preventDefault();e.stopImmediatePropagation();
        close(true);
      }
    },true);
    document.addEventListener(modeEvent,e=>{if(e.detail==='character'&&open)close();});
    window.addEventListener('blur',()=>{if(session)reset();});
    return {refresh,close};
  }

  window.MandarinitaSceneTurn={mount,planTurn};
})();
