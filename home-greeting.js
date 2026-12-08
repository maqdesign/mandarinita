(() => {
  const svgNS = 'http://www.w3.org/2000/svg';
  const seenKey = 'mandarinita-home-greeting';
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const source = document.querySelector('.site-header .brand img');
  const footer = document.querySelector('.site-footer');
  const script = document.currentScript;
  if (!source || !footer || !script || !Element.prototype.animate) return;

  const url = relative => new URL(relative, script.src);
  let svgPromise;
  let active;
  let backdrop;
  let userEngaged = false;
  let playAttempt = 0;
  const interaction = ['pointerdown', 'keydown', 'wheel', 'scroll', 'resize', 'pagehide'];
  const clean = () => {
    if (!active) return;
    active.getAnimations({ subtree: true }).forEach(animation => animation.cancel());
    active.remove();
    backdrop?.getAnimations().forEach(animation=>animation.cancel());
    backdrop?.remove();
    backdrop = active = null;
  };
  const interrupt = () => { userEngaged = true; playAttempt++; clean(); };
  const listen = () => interaction.forEach(event => window.addEventListener(event, interrupt, {passive:true, capture:true}));
  const unlisten = () => interaction.forEach(event => window.removeEventListener(event, interrupt, {capture:true}));
  function hasSeen() {
    try { return Boolean(localStorage.getItem(seenKey)); }
    catch { return true; } // No storage means no automatic replay on every load.
  }
  function markSeen() {
    try { localStorage.setItem(seenKey, '1'); return true; }
    catch { return false; }
  }
  function loadIsotipo() {
    if (!svgPromise) {
      svgPromise = fetch(url('assets/favicon.svg'), { priority:'low' })
        .then(response => response.ok ? response.text() : Promise.reject(new Error('Isotipo unavailable')))
        .then(text => {
          const svg = new DOMParser().parseFromString(text, 'image/svg+xml').documentElement;
          if (svg.namespaceURI !== svgNS || svg.getAttribute('viewBox') !== '0 0 120 151') throw new Error('Unexpected isotipo');
          // Load the unchanged official paths; refuse unexpected SVG nodes or attributes.
          const tags = new Set(['svg','path','g','mask','defs','clipPath','rect']);
          const attributes = new Set(['width','height','viewBox','fill','d','clip-path','id','mask','stroke','stroke-width','stroke-linecap','transform','x','y']);
          if ([svg,...svg.querySelectorAll('*')].some(node =>
            node.namespaceURI !== svgNS || !tags.has(node.localName) ||
            [...node.attributes].some(({name,value}) =>
              name !== 'xmlns' && (!attributes.has(name) || /url\(/i.test(value) && !/^url\(#[\w-]+\)$/.test(value))))) {
            throw new Error('Unexpected isotipo markup');
          }
          return svg;
        })
        .catch(error => { svgPromise = undefined; throw error; });
    }
    return svgPromise;
  }
  function winkGroup(svg) {
    const eye = svg.querySelector('g > path[mask="url(#path-4-inside-2_48_0)"]');
    const mask = svg.querySelector('[id="path-4-inside-2_48_0"]');
    if (!eye || !mask) return null;
    const group = document.createElementNS(svgNS,'g');
    group.style.transformBox = 'fill-box';
    group.style.transformOrigin = 'center bottom';
    eye.before(group);
    group.append(mask,eye);
    return group;
  }
  const eagerStyle = () => {
    const stylesheet=document.createElement('link');
    stylesheet.rel='stylesheet';
    stylesheet.href=url('home-greeting.css?v=1');
    const loaded = new Promise((resolve,reject)=>{
      stylesheet.onload=resolve;
      stylesheet.onerror=reject;
    });
    document.head.append(stylesheet);
    return loaded;
  };
  const styleReady = eagerStyle();
  const autoplayDeadline = performance.now() + 1100;
  async function play(manual=false) {
    const attempt = ++playAttempt;
    const okay = () => !reduced.matches && !document.hidden && source.getClientRects().length
      && (manual || !userEngaged && !window.scrollY && performance.now() < autoplayDeadline && !hasSeen());
    if (!okay()) return;
    clean();
    let template;
    try { [template] = await Promise.all([loadIsotipo(),styleReady]); }
    catch { return; }
    if (attempt !== playAttempt || !okay()) return;

    const dock = source.getBoundingClientRect();
    const scale = Math.min(dock.width/405,dock.height/151);
    const dockX = dock.left + (dock.width - 405*scale)/2;
    const dockY = dock.top + (dock.height - 151*scale)/2;
    if (!scale || dockY < -30 || dockX + 120*scale > window.innerWidth) return;
    if (!markSeen() && !manual) return;

    const greeting = document.createElement('div');
    greeting.className = 'home-greeting';
    greeting.setAttribute('aria-hidden','true');
    const plate = document.createElement('div');
    plate.className = 'home-greeting-backdrop';
    plate.setAttribute('aria-hidden','true');
    const svg = document.importNode(template,true);
    svg.setAttribute('focusable','false');
    const eye=winkGroup(svg);
    greeting.append(svg);

    const big = Math.min(1.7, window.innerWidth/218,window.innerHeight/247);
    const startX = (window.innerWidth-120*big)*.5;
    const startY = window.innerHeight*.5-101*big;
    const transform = (x,y,size) => 'translate3d('+x+'px,'+y+'px,0) scale('+size+')';
    const start = transform(startX,startY,big);
    const end = transform(dockX,dockY,scale);
    greeting.style.transform = start;
    active = greeting;backdrop=plate;
    document.body.append(plate,greeting);
    const duration=725;
    const settled = greeting.animate([
      {transform:start,opacity:0,offset:0},
      {transform:start,opacity:1,offset:.12},
      {transform:start,opacity:1,offset:.43,easing:'cubic-bezier(.22,.74,.27,1)'},
      {transform:end,opacity:1,offset:.91},
      {transform:end,opacity:0,offset:1}
    ],{duration,fill:'both'});
    // The background begins at full viewport, then contracts to the orange
    // body of the official mark. All motion is compositor-friendly transform/opacity.
    const compact = 'translate3d('+(dockX+10.5*scale)+'px,'+(dockY+60.45*scale)+'px,0) scale('+(100*scale/window.innerWidth)+','+(80*scale/window.innerHeight)+')';
    const full = 'translate3d(0,0,0) scale(1,1)';
    const plateAnimation = plate.animate([
      {transform:full,opacity:0,borderRadius:'0%',offset:0},
      {transform:full,opacity:1,borderRadius:'0%',offset:.12},
      {transform:full,opacity:1,borderRadius:'0%',offset:.42,easing:'cubic-bezier(.22,.74,.27,1)'},
      {transform:compact,opacity:1,borderRadius:'30%',offset:.89},
      {transform:compact,opacity:0,borderRadius:'30%',offset:1}
    ],{duration,fill:'both'});
    const leaf=svg.querySelector('path[fill="#607D3B"]')?.animate([
      {opacity:0,offset:0},{opacity:0,offset:.48},{opacity:1,offset:.77},{opacity:1,offset:1}
    ],{duration,fill:'both'});
    const wink=eye?.animate([
      {transform:'scaleY(1)',offset:0},
      {transform:'scaleY(1)',offset:.19},
      {transform:'scaleY(.14)',offset:.31},
      {transform:'scaleY(1)',offset:.47},
      {transform:'scaleY(1)',offset:1}
    ],{duration});
    void Promise.allSettled([settled.finished,plateAnimation.finished,wink?.finished,leaf?.finished]).then(() => {
      if(active===greeting)clean();
    });
  }
  listen();
  document.addEventListener('visibilitychange',()=>{ if(document.hidden)interrupt(); });
  // No load gate, artificial delay, sound, or wait on the artwork in <main>.
  if (!location.hash && !document.body.classList.contains('hero-only-preview')) void play();

  const replay = document.createElement('button');
  replay.type = 'button';
  replay.className = 'home-greeting-replay';
  replay.hidden = true;
  replay.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 10a9 9 0 1 1 2 8m-2-8V4m0 6h6"/></svg><span></span>';
  replay.onclick = () => play(true);
  const update = () => {
    replay.hidden = reduced.matches;
    replay.querySelector('span').textContent = document.documentElement.lang.startsWith('en') ? 'Replay the wink' : 'Ver el guiño otra vez';
    if (reduced.matches) { playAttempt++; clean(); }
  };
  void styleReady.then(() => {
    footer.append(replay);
    update();
    reduced.addEventListener('change',update);
    new MutationObserver(update).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
  }).catch(unlisten);
})();
