(() => {
  const root=document.querySelector('#episode-calendar');
  if(!root)return;
  const jokes=`La mandarina estaba a precio de aguacate.|Mandarins cost as much as avocados.
Morita se comió el guion. Otra vez.|Morita ate the script. Again.
Mando dijo «ahora mismo». Se acabó el mes.|Mando said “any minute now.” The month ended.
Mandy corrigió el guion. Mando dice que se lo cambió entero.|Mandy edited the script. Mando says she rewrote the whole thing.
El mueble pidió vacaciones.|The couch asked for vacation.
La impresora no aceptó la pulpa.|The printer wouldn’t take the pulp.
Nos quedamos esperando el remate.|We were still waiting for the punch line.
La idea estaba verde. Literalmente.|The idea wasn't ripe. Literally.
El chiste se fue sin avisar.|The joke left without saying goodbye.
Morita se sentó encima del boceto.|Morita sat on the sketch.
El lápiz salió a comprar lápices.|The pencil went out to buy pencils.
Grabamos el silencio en alta definición.|We recorded the silence in high definition.
Mando confundió el guion con la lista del súper.|Mando mistook the script for the shopping list.
Se nos pinchó una goma. Y eso que íbamos a pie.|We got a flat tire. We were on foot.
La última viñeta no quiso ser la última.|The last panel refused to go last.
Mandy dijo «eso se arregla ahorita».|Mandy said, “I'll fix it in a bit.”
Greg vendió el final por separado.|The ending was sold separately.
El chiste se quedó cogiendo aire.|The joke took a breather.
Se acabó el papel. De ideas había dos.|We ran out of paper. We still had two ideas.
Hasta el borrador se borró.|Even the draft erased itself.
La mosca llegó, pero no trajo el guion.|The fly showed up without the script.
Teníamos un plan. Morita tenía otro.|We had a plan. Morita had another.
Se cayó el internet. El mueble no.|The internet went down. The couch didn't.
El remate estaba en la otra gaveta. La que no abre.|The punch line was in the other drawer. The one that’s stuck.
Este mes se coló entre dos viñetas.|This month slipped between two panels.
La mandarina salió agria y hubo que explicarle.|The mandarin came out sour. We had to talk.
Espérate, que falta ponerle los ojos.|Hang on, we still need to draw the eyes.
El capítulo se quedó pegado en la nevera.|The episode got stuck to the fridge.
Nuestro calendario tenía un gajo de menos.|Our calendar was one segment short.
Morita pidió su pago en croquetas.|Morita asked to be paid in kibble.
El final se cayó detrás del mueble. Nadie quiso moverlo.|The ending fell behind the couch. Nobody wanted to move it.
Pusimos el lápiz a cargar. Era de madera.|We tried charging the pencil. It was wooden.
El chiste se contó solo. Nadie lo oyó.|The joke told itself. Nobody heard it.
La tinta cogió un día libre. Se quedó el mes.|The ink took a day off. It stayed out all month.
Mando abrió la boca para hablar y le salió un bostezo.|Mando opened his mouth to speak and yawned instead.
Se fue la luz justo en el «había una vez».|The lights went out right at “once upon a time.”
El episodio cogió la guagua equivocada.|The episode got on the wrong bus.
Estábamos buscando una silla para el invitado.|We were looking for a chair for our guest.
La punta del lápiz se fue en protesta.|The pencil tip walked out in protest.
Se nos fue la mano haciendo la siesta.|We got a little carried away with our nap.
Este mes venía sin instrucciones.|This month came with no instructions.
Aguacatelo dijo que necesitaba madurar.|Aguacatelo said he needed more time to ripen.
Contamos el chiste tantas veces que Morita nos mandó a callar.|We told the joke so many times Morita told us to hush.
Ese globo de diálogo se nos voló.|That speech bubble flew away.
La portada quedó chula. El episodio… ¿cuál episodio?|The cover looked great. The episode… what episode?
Mando buscó el final debajo del cojín.|Mando looked for the ending under the cushion.
La historia salió por un juguito.|The story stepped out for juice.
El calendario nos cogió fuera de base.|The calendar caught us off guard.
Mando gritó «¡Acción!». Morita siguió durmiendo.|Mando yelled “Action!” Morita went right on sleeping.
La excusa también se quedó en borrador.|Even the excuse stayed in drafts.
Mandy encontró la idea. Ahora falta el papel.|Mandy found the idea. Now we need paper.
El guion estaba en un audio de doce minutos.|The script was in a twelve-minute voice note.
Mando se tomó literal lo de hacer una pausa.|Mando took “take a break” a little too literally.
Morita pidió que la escena fuera después de comer.|Morita asked to shoot the scene after lunch.
Se nos quedó la mandarina en el carrito.|We left the mandarin in the cart.
Le dimos demasiado protagonismo a la merienda.|The snack stole the show.
Fuimos a buscar un final y trajimos pan.|We went out for an ending and came back with bread.
Se nos enfrió el café y el argumento.|The coffee and the plot both went cold.
Había una idea buenísima. No la anotamos.|We had a great idea. We didn't write it down.
La página en blanco salió más blanca de lo previsto.|The blank page came out blanker than expected.`.split('\n').map(line=>line.split('|'));
  const n=(tag,cls,text)=>{const el=document.createElement(tag);if(cls)el.className=cls;if(text!=null)el.textContent=text;return el;};
  const dated=entry=>/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(entry.publishedAt||'');
  const sort=(a,b)=>a.publishedAt.localeCompare(b.publishedAt)||a.episodeNumber-b.episodeNumber;
  const reduced=matchMedia('(prefers-reduced-motion:reduce)');
  let ready=false,visible=false,entries=[],launcher,langOf,titleOf;
  let motion=null;
  let jokeOrder=null;
  function shuffledJokes(){
    if(jokeOrder)return jokeOrder;
    const key='mandarinita-calendar-jokes-v1';
    let previous=[];
    try {
      const stored=JSON.parse(localStorage.getItem(key)||'[]');
      if(Array.isArray(stored)&&stored.length===jokes.length)previous=stored;
    } catch { /* Storage is optional. */ }
    jokeOrder=Array.from({length:jokes.length},(_,i)=>i);
    for(let i=jokeOrder.length-1;i>0;i--){
      const j=Math.floor(Math.random()*(i+1));
      [jokeOrder[i],jokeOrder[j]]=[jokeOrder[j],jokeOrder[i]];
    }
    // Because the order is a permutation, swapping each match with a
    // different slot leaves neither slot repeating its previous joke.
    if(jokeOrder.length>1){
      for(let i=0;i<jokeOrder.length;i++){
        if(jokeOrder[i]!==previous[i])continue;
        let j=Math.floor(Math.random()*(jokeOrder.length-1));
        if(j>=i)j++;
        [jokeOrder[i],jokeOrder[j]]=[jokeOrder[j],jokeOrder[i]];
      }
    }
    try { localStorage.setItem(key,JSON.stringify(jokeOrder)); } catch { /* No prior visit when storage is off. */ }
    return jokeOrder;
  }
  function cancelMotion(){
    if(!motion)return;
    cancelAnimationFrame(motion.frame);
    motion=null;
    root.classList.remove('is-moving-year');
  }
  function stopFollowing(){
    if(motion)motion.follow=false;
  }
  // User scrolling wins over automatic positioning; height transitions can finish.
  window.addEventListener('wheel',stopFollowing,{passive:true});
  window.addEventListener('touchstart',stopFollowing,{passive:true});
  window.addEventListener('keydown',event=>{
    if(['PageUp','PageDown','Home','End','ArrowUp','ArrowDown','Tab'].includes(event.key))stopFollowing();
  });
  function yearTop(heading){
    const header=document.querySelector('.site-header');
    const stickyEdge=header?.getBoundingClientRect().bottom||0;
    return Math.max(0,scrollY+heading.getBoundingClientRect().top-Math.max(0,stickyEdge)-10);
  }
  let openYear=new URLSearchParams(location.search).get('year');
  const choose=document.querySelector('#archive-view');
  const grid=document.querySelector('.episode-archive-layout');
  function cover(entry,small=false){
    const frame=n('span','ma-calendar-cover');const img=n('img');
    img.alt=''; img.loading=small?'lazy':'auto';img.decoding='async';img.width=104;img.height=130;
    const data=entry.panels[0]; frame.append(img);
    window.mandarinitaSetEpisodeThumbnail(img,data.src,small?'72px':'104px',()=>img.remove());
    window.mandarinitaMatchCoverBackground(frame,img,entry.colors);
    return frame;
  }
  function episode(entry,lang){
    const link=n('a','ma-calendar-episode');
    const url=new URL(location.href);url.searchParams.set('episode',entry.id);
    link.href=url.pathname+url.search;
    const label=n('span','ma-calendar-episode-label');label.append(n('b','',titleOf(entry,lang)),n('small','', (lang==='en'?'Episode ':'Episodio ')+entry.episodeNumber));
    link.append(cover(entry),label);
    link.addEventListener('click',event=>{
      if(event.button||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
      event.preventDefault();launcher(entry.id,link);
    });
    return link;
  }
  function remember(){
    const url=new URL(location.href);
    if(visible){url.searchParams.set('view','calendario');if(openYear)url.searchParams.set('year',openYear);else url.searchParams.delete('year');}
    else{url.searchParams.delete('view');url.searchParams.delete('year');}
    history.replaceState(history.state,'',url.pathname+url.search+url.hash);
  }
  function paint(){
    cancelMotion();
    const lang=langOf(),en=lang==='en';
    const nowParts=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Santo_Domingo',year:'numeric',month:'numeric'}).formatToParts(new Date());
    const thisYear=Number(nowParts.find(x=>x.type==='year').value),thisMonth=Number(nowParts.find(x=>x.type==='month').value);
    const years=new Map(),without=[],allDated=entries.filter(dated).sort(sort);
    const begin=allDated[0]?.publishedAt||'2019-01';
    const firstYear=2019,lastYear=Math.max(2026,Number(allDated.at(-1)?.publishedAt.slice(0,4)||0));
    for(let y=firstYear;y<=lastYear;y++)years.set(y,new Map());
    entries.forEach(x=>{
      if(!dated(x)){without.push(x);return;}
      const y=Number(x.publishedAt.slice(0,4)),m=Number(x.publishedAt.slice(5,7));
      if(!years.has(y))years.set(y,new Map());
      const months=years.get(y);if(!months.has(m))months.set(m,[]);months.get(m).push(x);
    });
    const intro=n('p','ma-calendar-note',en?'Seven years, one month at a time. Open a year to see the stories.':'Siete años, mes a mes. Abre un año para ver sus historias.');
    const list=n('div','ma-calendar-years');
    const yearNav=n('nav','ma-calendar-jump');yearNav.setAttribute('aria-label',en?'Jump to a year':'Saltar a un año');
    const yearsSorted=[...years.keys()].sort((a,b)=>a-b);
    const monthName=new Intl.DateTimeFormat(en?'en-US':'es-DO',{month:'long',timeZone:'UTC'});
    let empty=0;
    const order=shuffledJokes();
    const rows=[];
    function chooseYear(row,forceOpen){
      const wantsOpen=forceOpen||openYear!==row.year;
      if(forceOpen&&openYear===row.year&&!motion){
        row.heading.focus({preventScroll:true});
        window.scrollTo({top:yearTop(row.heading),behavior:reduced.matches?'instant':'smooth'});
        return;
      }
      const fromScroll=scrollY;
      cancelMotion();
      openYear=wantsOpen?row.year:null;
      row.heading.focus({preventScroll:true});
      const changes=[];
      for(const card of rows){
        const show=card.year===openYear;
        const changed=card.item.open!==show||card.wrap.style.height!=='';
        card.item.dataset.expanded=String(show);
        card.wrap.inert=!show;
        if(card.jump){
          if(show)card.jump.setAttribute('aria-current','true');
          else card.jump.removeAttribute('aria-current');
        }
        if(!changed)continue;
        const start=card.item.open?card.wrap.getBoundingClientRect().height:0;
        if(show){card.populate();card.item.open=true;}
        const end=show?card.detail.getBoundingClientRect().height:0;
        card.wrap.style.height=start+'px';
        changes.push({card,start,end,show});
      }
      remember();
      function finish(){
        for(const {card,show} of changes){
          card.item.open=show;
          card.wrap.style.height='';
        }
      }
      if(reduced.matches||!changes.length){
        finish();
        if(wantsOpen)window.scrollTo({top:yearTop(row.heading),behavior:'instant'});
        return;
      }
      const state={frame:0,follow:wantsOpen};
      root.classList.add('is-moving-year');
      motion=state;
      const start=performance.now(), duration=wantsOpen?330:240;
      function frame(now){
        if(motion!==state)return;
        const t=Math.min(1,Math.max(0,(now-start)/duration));
        const eased=t<0.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2;
        for(const {card,start,end} of changes){
          card.wrap.style.height=Math.max(0,start+(end-start)*eased)+'px';
        }
        if(t===1)finish();
        // A previous open year can change this title's position as it closes.
        if(state.follow)window.scrollTo({top:fromScroll+(yearTop(row.heading)-fromScroll)*eased,behavior:'instant'});
        if(t===1)cancelMotion();
        else state.frame=requestAnimationFrame(frame);
      }
      state.frame=requestAnimationFrame(frame);
    }
    for(const year of yearsSorted){
      const months=years.get(year);
      const samples=[...months.values()].map(month=>[...month].sort(sort)[0]).sort(sort);
      const total=[...months.values()].reduce((count,items)=>count+items.length,0);
      const start=year===Number(begin.slice(0,4))?Number(begin.slice(5,7)):1;
      const end=year===thisYear?thisMonth:year>thisYear?0:12;
      const item=n('details','ma-calendar-year');item.dataset.year=year;
      item.open=openYear===String(year);
      item.dataset.expanded=String(item.open);
      const heading=n('summary','ma-calendar-year-toggle');
      const meta=n('span','ma-calendar-year-meta');
      const plural=total===1?(en?'episode':'episodio'):(en?'episodes':'episodios');
      meta.append(n('strong','ma-calendar-year-number',String(year)),n('span','ma-calendar-year-count',total?total+' '+plural:(en?'No dated episodes':'Sin episodios con fecha')));
      const strip=n('span','ma-calendar-covers');
      strip.setAttribute('aria-hidden','true');
      samples.slice(0,5).forEach(entry=>strip.append(cover(entry,true)));
      if(total>Math.min(5,samples.length))strip.append(n('span','ma-calendar-more','+'+(total-Math.min(5,samples.length))));
      if(!samples.length){const mark=n('img','ma-calendar-isotipo');mark.src='assets/favicon.svg';mark.alt='';mark.width=38;mark.height=45;strip.append(mark);}
      const arrow=n('span','ma-calendar-arrow');arrow.setAttribute('aria-hidden','true');
      heading.append(meta,strip,arrow);item.append(heading);
      // Build the twelve cells only when the year is opened; closed years load just the covers.
      const pending=[];
      for(let m=start;m<=end;m++){
        const items=months.get(m)||[];
        const joke=!items.length?jokes[order[empty++%order.length]][en?1:0]:null;
        pending.push({m,items,joke});
      }
      const wrap=n('div','ma-calendar-expand');
      const detail=n('div','ma-calendar-months');
      wrap.inert=!item.open;
      wrap.append(detail);
      let populated=false;
      function populate(){
        if(populated)return;populated=true;
        pending.forEach(({m,items,joke})=>{
          const month=n('section',items.length?'ma-calendar-month':'ma-calendar-month ma-calendar-month-empty');
          month.append(n('h3','',monthName.format(new Date(Date.UTC(year,m-1,1)))));
          if(joke)month.append(n('p','ma-calendar-joke',joke));
          else items.sort(sort).forEach(entry=>month.append(episode(entry,lang)));
          detail.append(month);
        });
      }
      item.append(wrap);list.append(item);
      if(item.open)populate();
      const jump=n('button','ma-calendar-year-jump',String(year));jump.type='button';
      if(openYear===String(year))jump.setAttribute('aria-current','true');
      const row={year:String(year),item,heading,wrap,detail,populate,jump};
      rows.push(row);
      heading.addEventListener('click',event=>{event.preventDefault();chooseYear(row,false);});
      jump.addEventListener('click',()=>chooseYear(row,true));
      yearNav.append(jump);
    }
    root.replaceChildren(intro,yearNav,list);
    if(without.length){
      const rest=n('details','ma-calendar-undated');
      rest.append(n('summary','',en?'Episodes without an exact date':'Episodios sin fecha confirmada'));
      const links=n('div','ma-calendar-undated-links');
      without.sort((a,b)=>a.episodeNumber-b.episodeNumber).forEach(entry=>links.append(episode(entry,lang)));
      rest.append(links);root.append(rest);
    }
  }
  function switchTo(next){
    if(!ready)return;
    if(!next)cancelMotion();
    visible=next;grid.hidden=visible;root.hidden=!visible;
    for(const button of choose.querySelectorAll('button'))button.setAttribute('aria-pressed',String((button.dataset.view==='calendar')===visible));
    if(visible)paint();
    remember();
  }
  for(const button of choose.querySelectorAll('button'))button.onclick=()=>switchTo(button.dataset.view==='calendar');
  window.MandarinitaCalendar={
    init(items,options){
      entries=items;launcher=options.open;langOf=options.language;titleOf=options.title;ready=true;choose.hidden=false;
      if(new URLSearchParams(location.search).get('view')==='calendario')switchTo(true);
    },
    sync(){if(visible)paint();}
  };
})();
