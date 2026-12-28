(() => {
  const PROJECTS_KEY = 'mandarinita-editor-projects-v1';
  const PROJECT_KEY = id => `mandarinita-editor-project-v1:${id}`;
  const LEGACY_KEY = 'mandarinita-editor-project';
  const LOGICAL_WIDTH = 600;
  let exportPreviewUrls = [];
  const DEFAULT_EXPORT_STYLE = 'bleed';
  const PUBLICATION_GUIDE_KEY='mandarinita-publication-guide-v1';
  let publicationGuide=false,publicationGuideFontTask=false;
  try{publicationGuide=localStorage.getItem(PUBLICATION_GUIDE_KEY)==='1';}catch{}
  // One geometry source for the displayed guide and the real export.
  function bleedSignatureLayout(ctx,width,height,logoAspect,year){
    const unit=width/1080,inset=22*unit,pad=9*unit;
    const logoH=logoAspect?34*unit:0,logoW=logoH*logoAspect;
    const signature=logoAspect?`© ${year} · mandarinita.art`:`© ${year} Mandarinita® · mandarinita.art`;
    ctx.font=`600 ${20*unit}px "Work Sans", sans-serif`;
    const textW=ctx.measureText(signature).width,w=logoW+textW+pad*(logoW?3:2),h=49*unit;
    return {x:width-inset-w,y:height-inset-h,w,h,unit,pad,logoH,logoW,signature};
  }
  function signatureOnArtboard(rect,width,height,logicalWidth,logicalHeight){
    const scale=Math.min(width/logicalWidth,height/logicalHeight);
    const offsetX=(width-logicalWidth*scale)/2,offsetY=(height-logicalHeight*scale)/2;
    const left=Math.max(0,(rect.x-offsetX)/scale),top=Math.max(0,(rect.y-offsetY)/scale);
    const right=Math.min(logicalWidth,(rect.x+rect.w-offsetX)/scale),bottom=Math.min(logicalHeight,(rect.y+rect.h-offsetY)/scale);
    return right>left&&bottom>top?{x:left,y:top,w:right-left,h:bottom-top}:null;
  }
  function isBrandedOutputClosing(panel){return panel?.closing?.version===2&&panel.items.some(item=>item.name==='Cierre · logotipo oficial'&&item.src===brandAssets[0].src);}
  function guideIntersects(a,b){
    return a&&b&&a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y;
  }

  const FORMAT = {
    web: { width: 1200, height: 800, logicalHeight: 400, label: 'Web 3:2' },
    square: { width: 1080, height: 1080, logicalHeight: 600, label: 'Instagram 1:1' },
    portrait: { width: 1080, height: 1350, logicalHeight: 750, label: 'Instagram 4:5' },
    story: { width: 1080, height: 1920, logicalHeight: LOGICAL_WIDTH * 16 / 9, label: 'Historia / Estado 9:16' },
    landscape: { width: 1920, height: 1080, logicalHeight: LOGICAL_WIDTH * 9 / 16, label: 'YouTube 16:9' }
  };
  const EPISODE_TEMPLATES = {
    carousel: { format: 'portrait', panels: 4 },
    strip: { format: 'web', panels: 3 },
    square: { format: 'square', panels: 4 },
    story: { format: 'story', panels: 1 },
    youtube: { format: 'landscape', panels: 1 },
    blank: { format: 'web', panels: 2 }
  };
  // Dark contour stroke used in the official assets/mandarinita-logo.svg isotipo.
  const ISOTYPE_INK = '#55504D';
  const brandAssets = [
    {name:'Logotipo oficial',src:'/assets/mandarinita-logo.svg',aspect:405/151,aliases:['logo','marca','mandarinita']},
    {name:'Isotipo oficial',src:'/assets/favicon.svg',aspect:120/151,aliases:['ícono','icono','símbolo','marca','mandarinita']},
    {name:'Logotipo oficial · blanco',src:'/assets/mandarinita-logo-white.svg',aspect:405/151,aliases:['logo','marca','monocromático','mandarinita']}
  ].map(asset=>({...asset,category:'brand',approvedCutout:true}));
  // QA-only palette assets are selected from the enumerated master variants;
  // do not recolor the registered mark or allow arbitrary HEX overrides.
  let qaBrandState='idle';
  function loadQaBrandVariants(){
    if(!['mandarinita-taller-qa.pages.dev','mandarinita.art'].includes(location.hostname)||qaBrandState!=='idle')return;
    qaBrandState='loading';
    import('/assets/brand/brand-palette.mjs').then(({BRAND_PALETTE,getBrandVariant})=>{
      for(const swatch of BRAND_PALETTE)for(const lockup of ['imagotipo','simbolo']){
        const variant=getBrandVariant(swatch.id,lockup);
        if(!variant)continue;
        const title=(lockup==='imagotipo'?'Imagotipo':'Símbolo')+' · '+swatch.label;
        brandAssets.push({id:variant.id,name:title,src:variant.path,aspect:(lockup==='imagotipo'?405:120)/151,aliases:['marca','logo','monocromático',swatch.label,swatch.id],category:'brand',approvedCutout:true,qaBrandVariant:true,ink:variant.ink,recommendedBackground:variant.recommendedBackground});
      }
      qaBrandState='ready';if(document.querySelector('#asset-grid'))renderResources();
    }).catch(error=>{qaBrandState='unavailable';console.warn('QA brand palette unavailable',error?.name||'Error');});
  }
  const people = [
    { name: 'Mando Mandarinita', aliases: ['mando', 'mandarino', 'señor mandarino', 'sr. mandarino'], variants: [
      { name: 'Pose completa · episodio 46.3', src: 'assets/characters/mando-transparent.webp' },
      { name: 'Ojos entrecerrados · episodio 82.3', src: 'assets/characters/mando-episodio-82-3.png' }
    ] },
    { name: 'Mandy Mandarinita', aliases: ['mandy', 'mandarinita'], variants: [
      { name: 'Pose completa aislada', src: 'assets/characters/mandy-transparent.webp' }
    ] },
    { name: 'Greg el Zanahorio', aliases: ['greg', 'zanahorio', 'zanahoria'], variants: [
      { name: 'Pose del catálogo', src: 'assets/characters/greg-transparent.webp' },
      { name: 'De pie · episodio 14.1', src: 'assets/characters/greg-episodio-14-1.png' },
      { name: 'Gesto de hablar · episodio 82.1', src: 'assets/characters/greg-episodio-82-1.png' }
    ] },
    { name: 'Limón Agrio', aliases: ['limón', 'limon agrio'], variants: [{ name: 'Recorte transparente', src: 'assets/characters/limon-agrio-transparent.webp' }] },
    { name: 'Aguacatelo', aliases: ['aguacate'], variants: [{ name: 'Recorte transparente', src: 'assets/characters/aguacatelo-transparent.png' }] },
    { name: 'Morita', aliases: ['mora'], variants: [
      { name: 'Pose del catálogo', src: 'assets/characters/morita.png' },
      { name: 'Corriendo · episodio 59.3', src: 'assets/characters/morita-carrera-episodio-59-3.png' },
      { name: 'Corriendo · episodio 59.4', src: 'assets/characters/morita-carrera-episodio-59-4.png' }
    ] },
    { name: 'Sra. Pera', aliases: ['pera', 'señora pera'], variants: [{ name: 'Recorte transparente', src: 'assets/characters/sra-pera-transparent.webp' }] },
    { name: 'Champi Ñón', aliases: ['champi', 'champiñón', 'champi ñon', 'hongo'], variants: [{ name: 'Pose aprobada', src: 'assets/characters/champi-transparent.webp' }] },
    { name: 'Los Cherrys', aliases: ['cherry', 'cherrys', 'cereza', 'cerezas'], variants: [{ name: 'Pose aprobada', src: 'assets/characters/cherrys-transparent.webp' }] },
    { name: 'Don Guineo', aliases: ['guineo', 'banana', 'banano'], variants: [{ name: 'Pose aprobada', src: 'assets/characters/don-guineo-transparent.webp' }] },
    { name: 'Don Pepino', aliases: ['pepino'], variants: [{ name: 'Pose aprobada', src: 'assets/characters/don-pepino-transparent.webp' }] },
    { name: 'Don Manzanillo', aliases: ['manzanillo', 'manzana'], variants: [{ name: 'Pose aprobada', src: 'assets/characters/manzanillo-transparent.webp' }] },
    { name: 'Sandy la Sandía', aliases: ['sandy', 'sandía', 'sandia'], variants: [{ name: 'Pose aprobada', src: 'assets/characters/sandy-transparent.webp' }] },
    { name: 'Superfreso', aliases: ['superfreso', 'freso', 'fresa'], variants: [{ name: 'Pose aprobada', src: 'assets/characters/superfreso-transparent.webp' }] }
  ].map(x => ({ ...x, category: 'character', approvedCutout: true }));
  const stickers = [
    { name: 'Sticker frutal · 02', aliases: ['sticker 2', 'pack 2'], variants: [{ name: 'Sticker aprobado', src: 'assets/stickers/sticker-pack-02.webp' }], category: 'sticker', approvedCutout: true },
    { name: 'Sticker zanahoria · 03', aliases: ['sticker 3', 'pack 3'], variants: [{ name: 'Sticker aprobado', src: 'assets/stickers/sticker-pack-03.webp' }], category: 'sticker', approvedCutout: true },
    { name: 'Sticker frutal · 04', aliases: ['sticker 4', 'pack 4'], variants: [{ name: 'Sticker aprobado', src: 'assets/stickers/sticker-pack-04.webp' }], category: 'sticker', approvedCutout: true },
    { name: 'Sticker frutal · 06', aliases: ['sticker 6', 'pack 6', 'expresión frutal'], variants: [{ name: 'Sticker existente', src: 'assets/stickers/sticker-pack-06.webp' }], category: 'sticker', approvedCutout: true },
    { name: 'Sticker frutal · 07', aliases: ['sticker 7', 'pack 7'], variants: [{ name: 'Sticker aprobado', src: 'assets/stickers/sticker-pack-07.webp' }], category: 'sticker', approvedCutout: true }
  ];
  const objects = [
    { name: 'Sobre personificado · episodio 85.1', aliases: ['sobre', 'carta', 'episodio 85'], src: 'assets/objects/review/envelope-episode-85-1-review.png', category: 'object', approvedCutout: true },
    { name: 'Clip de papel · episodio 85.3', aliases: ['clip', 'paperclip', 'sujetapapeles', 'episodio 85'], src: 'assets/objects/review/paperclip-episode-85-3-review.png', category: 'object', approvedCutout: true },
    { name: 'Inodoro y portarrollos · episodio 77.3', aliases: ['inodoro', 'baño', 'toilet', 'rollo de papel', 'episodio 77'], src: 'assets/objects/review/toilet-episode-77-3-review.png', category: 'object', approvedCutout: true }
  ];
  const backgrounds = [
    { name: 'Cielo y nubes · episodio 85.1', aliases: ['cielo', 'nubes', 'fondo celeste', 'episodio 85'], src: 'assets/backgrounds/review/sky-clouds-episode-85-1.png', category: 'background', approvedCutout: true }
  ];
  const reviewCharacterCutouts = [
    { name: 'Mando · expresión de calor · episodio 87.1', aliases: ['mando', 'mandarino', 'episodio 87', 'calor'], src: 'assets/characters/review/mando-episode-87-1-review.png', source: 'assets/episodes/ep-087-eso-es-mental-decian-nada-facil-la-temperatura-en-la-cap/87.1.png', note: 'Pose completa recortada de una etapa anterior del dibujo. Conserva el óvalo amarillo de suelo del panel; revisar si debe permanecer.' },
    { name: 'Mando · expresión del episodio 1.1', aliases: ['mando', 'mandarino', 'mandarín', 'sonriente', 'episodio 1'], src: 'docs/art-review/cutouts/mando-episodio-01-1-borrador.png', source: 'assets/episodes/ep-001-la-mosca/01.1.png', note: 'Recorte piloto con sombra en los pies; revisar el borde antes de aprobar.' },
    { name: 'Mandy · gesto del episodio 1.1', aliases: ['mandy', 'mandarinita', 'episodio 1'], src: 'docs/art-review/cutouts/mandy-episodio-01-1-borrador.png', source: 'assets/episodes/ep-001-la-mosca/01.1.png', note: 'Recorte piloto con sombra en los pies; revisar la pose y el borde antes de aprobar.' },
    { name: 'Mando · sorprendido · episodio 1.3', aliases: ['mando', 'mandarino', 'sorprendido', 'episodio 1'], src: 'docs/art-review/cutouts/mando-episodio-01-3-borrador.png', source: 'assets/episodes/ep-001-la-mosca/01.3.png', note: 'Recorte piloto con sombra; confirmar el contorno antes de aprobar.' },
    { name: 'Mando · episodio 14.1', aliases: ['mando', 'mandarino', 'episodio 14'], src: 'docs/art-review/cutouts/mando-episodio-14-1-borrador.png', source: 'assets/episodes/ep-014-un-dia-malo/14.1.png', note: 'Borrador de recorte con retoque de las puntas de los pies; requiere revisión.' },
    { name: 'Greg · episodio 14.1', aliases: ['greg', 'zanahorio', 'episodio 14'], src: 'docs/art-review/cutouts/greg-episodio-14-1-borrador.png', source: 'assets/episodes/ep-014-un-dia-malo/14.1.png', note: 'Borrador de recorte con retoque de las puntas de los pies; requiere revisión.' },
    { name: 'Morita · pose de pie · episodio 59.1', aliases: ['morita', 'episodio 59', 'pose de pie'], src: 'assets/characters/review/morita-episode-59-1-review.png', source: 'assets/episodes/ep-059-no-juegues-asi/59.1.png', note: 'Borrador basado en los píxeles originales. Queda algo de sombra de la escena; revisar contorno y patas.' },
    { name: 'Morita · lengua afuera · episodio 59.2', aliases: ['morita', 'episodio 59', 'lengua', 'sorprendida'], src: 'assets/characters/review/morita-episode-59-2-review.png', source: 'assets/episodes/ep-059-no-juegues-asi/59.2.png', note: 'Borrador basado en los píxeles originales. Conserva el efecto turquesa visible en esta pose; confirmar si debe formar parte del componente.' },
    { name: 'Morita · pose horizontal · episodio 59.3', aliases: ['morita', 'episodio 59', 'horizontal'], src: 'assets/characters/review/morita-episode-59-3-review.png', source: 'assets/episodes/ep-059-no-juegues-asi/59.3.png', note: 'Recorte de píxeles originales en pose horizontal. Revisa la silueta y decide si se conserva sin los efectos de polvo del panel.' },
    { name: 'Morita · pose horizontal · episodio 59.4', aliases: ['morita', 'episodio 59', 'horizontal'], src: 'assets/characters/review/morita-episode-59-4-review.png', source: 'assets/episodes/ep-059-no-juegues-asi/59.4.png', note: 'Recorte de píxeles originales en pose horizontal. El polvo independiente del panel no se incluyó; revisar la separación.' }
  ].map(resource => ({ ...resource, category: 'character', approvedCutout: false, reviewOnly: true }));
  const stickerReviewAssets = [
    { name: 'Sticker existente · pack 01', aliases: ['sticker 1', 'pack 1'], src: 'assets/stickers/sticker-pack-01.webp', source: 'assets/stickers/sticker-pack-01.webp', note: 'Asset cuadrado opaco del pack existente. Se conserva como referencia; no se le quitó el fondo ni se asignó a un personaje.', reviewKind: 'existing-sticker' },
    { name: 'Sticker existente · pack 05', aliases: ['sticker 5', 'pack 5', 'logo'], src: 'assets/stickers/sticker-pack-05.webp', source: 'assets/stickers/sticker-pack-05.webp', note: 'Asset cuadrado opaco del pack existente. Contiene el logotipo sobre un círculo amarillo; se conserva como referencia, no como recorte de personaje.', reviewKind: 'existing-sticker' }
  ].map(resource => ({ ...resource, category: 'sticker', approvedCutout: false, reviewOnly: true }));
  const reviewObjectCutouts = [
    { name: 'Clip de papel · episodio 85.3', aliases: ['clip', 'paperclip', 'sujetapapeles', 'episodio 85'], src: 'assets/objects/review/paperclip-episode-85-3-review.png', source: 'assets/episodes/ep-085-lo-que-siempre-te-pasa/85.3.png', note: 'Recorte en líneas grises de un clip personificado con brazos y piernas. No se le asignó nombre ni se decidió si debe catalogarse como objeto o personaje.', reviewKind: 'object-cutout' },
    { name: 'Sobre personificado · episodio 85.1', aliases: ['sobre', 'carta', 'episodio 85'], src: 'assets/objects/review/envelope-episode-85-1-review.png', source: 'assets/episodes/ep-085-lo-que-siempre-te-pasa/85.1.png', note: 'Recorte de la figura de sobre con cara y extremidades. Sigue en revisión para confirmar si la biblioteca debe clasificarlo como objeto o personaje.', reviewKind: 'object-cutout' },
    { name: 'Inodoro y portarrollos · episodio 77.3', aliases: ['inodoro', 'baño', 'toilet', 'rollo de papel', 'episodio 77'], src: 'assets/objects/review/toilet-episode-77-3-review.png', source: 'assets/episodes/ep-077-no-arrojar-papeles/77.3.jpg', note: 'Recorte del inodoro y su portarrollos. Se quitó el campo turquesa por color; queda algo de sombra gris del panel en el borde inferior.', reviewKind: 'object-cutout' }
  ].map(resource => ({ ...resource, category: 'object', approvedCutout: false, reviewOnly: true }));
  const backgroundColors = [
    { name: 'Blanco limpio', color: '#FFFFFF', source: 'Base' },
    { name: 'Crema Mandarinita', color: '#FFF8EC', source: 'Marca' },
    { name: 'Naranja Mandarinita', color: '#F87209', source: 'Marca' },
    { name: 'Verde Mandarinita', color: '#607D38', source: 'Marca' },
    { name: 'Amarillo Mandarinita', color: '#FAC421', source: 'Marca' },
    { name: 'Morado Mandarinita', color: '#68387D', source: 'Marca' },
    { name: 'Miel cálida', color: '#FFDB9F', source: 'Episodio 5 · 05.1' },
    { name: 'Arena dorada', color: '#EBD79B', source: 'Episodio 14 · 14.1' },
    { name: 'Amarillo sol', color: '#FFC551', source: 'Episodio 31 · 31.1' },
    { name: 'Lila vivo', color: '#B490FF', source: 'Episodio 36 · 36.1' },
    { name: 'Cian tropical', color: '#36F0FF', source: 'Episodio 37 · 37.1' },
    { name: 'Verde lima', color: '#B7FF48', source: 'Episodio 42 · 42.1' },
    { name: 'Azul cielo', color: '#87DEFA', source: 'Episodio 52 · 52.1' },
    { name: 'Azul claro', color: '#93CCFF', source: 'Episodio 70 · 70.1' }
  ];
  // Compile-time review manifest: see editor-art-review-assets.json and its rebuild recipe.
  const archiveCutouts = [
    {"id":"mando-espaldas-71-1","name":"Mando · sentado de espaldas · 71.1","category":"character","aliases":["mando","mandarino","espaldas","sentado","episodio 71","71.1"],"tags":["pose","baño"],"src":"assets/taller-revision/mando-espaldas-71-1.webp","source":"assets/episodes/ep-071-chuaaaaaaa/71.1.png","episodeNumber":71,"panelOrder":1,"width":504,"height":728,"note":"La vista trasera conserva el asiento, integrado en el dibujo. No son partes separadas.","reviewKind":"character-cutout","originKind":"episode-crop","characterId":"mando","variantName":"Sentado de espaldas","catalogStatus":"original","approvedCutout":true},
    {"id":"aguacatelo-funda-pan-80-1","name":"Aguacatelo · con una funda de pan · 80.1","category":"character","aliases":["aguacatelo","aguacate","pan","funda","episodio 80","80.1"],"tags":["pose","de pie","sosteniendo","expresión"],"src":"assets/taller-revision/aguacatelo-funda-pan-80-1.webp","source":"assets/episodes/ep-080-siempre-se-pierde-seguro-que-eso-no-le-pasa-a-ustedes-o-/80.1.png","episodeNumber":80,"panelOrder":1,"width":502,"height":593,"note":"La funda está unida a la mano en el original. La pose se conserva completa.","reviewKind":"character-cutout","originKind":"episode-crop","characterId":"aguacatelo","variantName":"Con una funda de pan","catalogStatus":"original","approvedCutout":true},
    {"id":"regalo-lazo-22-5","name":"Regalo con lazo · 22.5","category":"object","aliases":["regalo","lazo","caja","envoltorio","episodio 22","22.5"],"tags":["utilería","sorpresa"],"src":"assets/taller-revision/regalo-lazo-22-5.webp","source":"assets/episodes/ep-022-el-fregao/22.5.png","episodeNumber":22,"panelOrder":5,"width":667,"height":728,"note":"El regalo sale de la tarjeta intermedia del especial; se excluyó el título y la línea del suelo fuera de la caja.","reviewKind":"object-cutout","originKind":"episode-crop","catalogStatus":"original","approvedCutout":true},
    {"id":"cucaracha-vuelo-35-4","name":"Cucaracha en vuelo · 35.4","category":"object","aliases":["cucaracha","insecto","bicho","vuelo","episodio 35","35.4"],"tags":["utilería","alas","volando"],"src":"assets/taller-revision/cucaracha-vuelo-35-4.webp","source":"assets/episodes/ep-035-la-cucaracha/35.4.png","episodeNumber":35,"panelOrder":4,"width":343,"height":228,"note":"El insecto y las líneas de las alas son del original. Se excluyó la onomatopeya y la trayectoria.","reviewKind":"object-cutout","originKind":"episode-crop","catalogStatus":"original","approvedCutout":true},
    {"id":"sol-30-2","name":"Sol dibujado · 30.2","category":"object","aliases":["sol","día","verano","clima","episodio 30","30.2"],"tags":["utilería","cielo"],"src":"assets/taller-revision/sol-30-2.webp","source":"assets/episodes/ep-030-el-gran-lava-o/30.2.png","episodeNumber":30,"panelOrder":2,"width":608,"height":563,"note":"Sol original con sus rayos, sin escena ni texto.","reviewKind":"object-cutout","originKind":"episode-crop","catalogStatus":"original","approvedCutout":true},
    {"id":"cielo-turquesa-nube-30-2","name":"Cielo turquesa con nube · 30.2","category":"background","aliases":["cielo","fondo","nube","turquesa","episodio 30","30.2"],"tags":["fondo","exterior","día"],"src":"assets/taller-revision/cielo-turquesa-nube-30-2.webp","source":"assets/episodes/ep-030-el-gran-lava-o/30.2.png","episodeNumber":30,"panelOrder":2,"width":720,"height":458,"note":"Franja original de cielo sin personajes, texto ni marcas. No se amplió ni reconstruyó el paisaje.","reviewKind":"background-extract","originKind":"episode-crop","catalogStatus":"original","approvedCutout":true},
    {"id":"mesa-cuencos-59-4","name":"Mesa con dos cuencos · 59.4","category":"object","aliases":["mesa","mesita","comedor","plato","cuenco","episodio 59","59.4"],"tags":["utilería","mueble"],"src":"assets/taller-revision/mesa-cuencos-59-4.webp","source":"assets/episodes/ep-059-no-juegues-asi/59.3.png","episodeNumber":59,"panelOrder":4,"width":728,"height":408,"note":"Mesa con sus cuencos tal como se dibujó. No incluye a los personajes ni el suelo.","reviewKind":"object-cutout","originKind":"episode-crop","catalogStatus":"original","approvedCutout":true},
    {"id":"escritorio-volcado-35-4","name":"Escritorio volcado · 35.4","category":"object","aliases":["escritorio","mesa","mesita","mueble","episodio 35","35.4"],"tags":["oficina","utilería","volcado"],"src":"assets/taller-revision/escritorio-volcado-35-4.webp","source":"assets/episodes/ep-035-la-cucaracha/35.4.png","episodeNumber":35,"panelOrder":4,"width":728,"height":512,"note":"Se conserva la vista lateral visible. La silla, el crédito lateral y las sombras del suelo no forman parte del recorte.","reviewKind":"object-cutout","originKind":"episode-crop","catalogStatus":"original","approvedCutout":true},
    {"id":"auto-mando-100-3","name":"Auto con Mando al volante · 100.3","category":"object","aliases":["auto","carro","automóvil","coche","vehículo","transporte","mando","episodio 100","100.3"],"tags":["utilería","carro en marcha"],"src":"assets/taller-revision/auto-mando-100-3.webp","source":"assets/episodes/ep-100-cada-vez-que-lavo-el-auto-seguro-que-tambien-te-pasa-cue/100.3.png","episodeNumber":100,"panelOrder":3,"width":370,"height":310,"note":"Auto original con Mando dentro y su sombra dibujada. No es un auto vacío; se separaron las letras y la nube de polvo.","reviewKind":"object-cutout","originKind":"episode-crop","catalogStatus":"original","approvedCutout":true},
    {"id":"mando-silla-22-7","name":"Mando · en silla plegable · 22.7","category":"character","aliases":["mando","mandarino","silla","silla azul","silla plegable","sentado","episodio 22","22.7"],"tags":["pose","cocina"],"src":"assets/taller-revision/mando-silla-22-7.webp","source":"assets/episodes/ep-022-el-fregao/22.7.png","episodeNumber":22,"panelOrder":7,"width":561,"height":728,"note":"Pose sentada con la silla azul y el vaso del dibujo original, unidos a la escena del personaje. No es una silla vacía.","reviewKind":"character-cutout","originKind":"episode-crop","characterId":"mando","variantName":"En silla plegable","catalogStatus":"original","approvedCutout":true},
    {"id":"aguacatelo-brazo-sujeta-80-2","name":"Aguacatelo · brazo sujetando · 80.2","category":"character","aliases":["aguacatelo","aguacate","brazo","extremidad","mano","sujetar","episodio 80","80.2"],"tags":["pieza","brazo"],"src":"assets/taller-revision/aguacatelo-brazo-sujeta-80-2.webp","source":"assets/episodes/ep-080-siempre-se-pierde-seguro-que-eso-no-le-pasa-a-ustedes-o-/80.2.png","episodeNumber":80,"panelOrder":2,"width":197,"height":229,"note":"Brazo derecho del encuadre, ya dibujado separado del cuerpo. Se conserva la forma visible, no se dibujó la unión oculta.","reviewKind":"character-cutout","originKind":"episode-crop","characterId":"aguacatelo","partKey":"arm","variantName":"Brazo sujetando","partSide":"right","catalogStatus":"original","approvedCutout":true},
    {"id":"aguacatelo-brazo-pinza-80-2","name":"Aguacatelo · brazo en pinza · 80.2","category":"character","aliases":["aguacatelo","aguacate","brazo","extremidad","mano","pinza","episodio 80","80.2"],"tags":["pieza","brazo"],"src":"assets/taller-revision/aguacatelo-brazo-pinza-80-2.webp","source":"assets/episodes/ep-080-siempre-se-pierde-seguro-que-eso-no-le-pasa-a-ustedes-o-/80.2.png","episodeNumber":80,"panelOrder":2,"width":199,"height":252,"note":"Brazo izquierdo del encuadre, aislado del cuerpo en el dibujo. Se ha dejado fuera el cierre de la funda.","reviewKind":"character-cutout","originKind":"episode-crop","characterId":"aguacatelo","partKey":"arm","variantName":"Brazo en pinza","partSide":"left","catalogStatus":"original","approvedCutout":true},
    {"id":"mando-hoja-angular-92-2","name":"Mando · hoja angulosa · 92.2","category":"character","aliases":["mando","mandarino","hoja","hojita","episodio 92","92.2"],"tags":["pieza","hoja"],"src":"assets/taller-revision/mando-hoja-angular-92-2.webp","source":"assets/episodes/ep-092-cada-vez-menos/92.2.png","episodeNumber":92,"panelOrder":2,"width":116,"height":82,"note":"Hoja del diseño angular, dibujada separada del cuerpo en este panel. Recorte directo sin prolongar la unión.","reviewKind":"character-cutout","originKind":"episode-crop","characterId":"mando","partKey":"leaf","variantName":"Hoja angulosa","catalogStatus":"original","approvedCutout":true},
    {"id":"mando-bigote-82-3","name":"Mando · bigote del gesto de duda · 82.3","category":"character","aliases":["mando","mandarino","bigote","expresión","cara","episodio 82","82.3"],"tags":["pieza","rasgos"],"src":"assets/taller-revision/mando-bigote-82-3.webp","source":"assets/episodes/ep-082-yo-como-que-te-he-visto/82.3.png","episodeNumber":82,"panelOrder":3,"width":164,"height":86,"note":"Rasgo aislado de la cara. Solo contiene el bigote original, no la boca ni una expresión completa.","reviewKind":"character-cutout","originKind":"episode-crop","characterId":"mando","partKey":"accessory","variantName":"Bigote · gesto de duda","catalogStatus":"original","approvedCutout":true},
    {"id":"mando-ojos-mirada-lateral-92-2","name":"Mando · ojos mirando al lado · 92.2","category":"character","aliases":["mando","mandarino","ojos","mirada","expresión","cara","episodio 92","92.2"],"tags":["pieza","rasgos"],"src":"assets/taller-revision/mando-ojos-mirada-lateral-92-2.webp","source":"assets/episodes/ep-092-cada-vez-menos/92.2.png","episodeNumber":92,"panelOrder":2,"width":62,"height":61,"note":"Solo los dos trazos originales de los ojos sobre piel naranja. Se conservó su color; no incluye cejas ni rostro completo.","reviewKind":"character-cutout","originKind":"episode-crop","characterId":"mando","partKey":"eyes","variantName":"Ojos mirando al lado","catalogStatus":"original","approvedCutout":true},
    {"id":"tablas-madera-28-3","name":"Tablas de madera","category":"object","aliases":["tablas","madera","tablones","muebles","armar","episodio 28","28.3"],"tags":["utilería","recorte original"],"src":"assets/taller-revision/tablas-madera-28-3.webp","source":"assets/episodes/ep-028-trukea/28.3.png","episodeNumber":28,"panelOrder":3,"width":601,"height":473,"note":"Recorte de la forma visible en la viñeta 28.3. No se completaron partes ocultas ni se modificó la viñeta.","reviewKind":"object-cutout","originKind":"episode-crop","catalogStatus":"original","approvedCutout":true},
    {"id":"caja-carton-abierta-28-3","name":"Caja de cartón abierta","category":"object","aliases":["caja","cartón","empaque","mudanza","episodio 28","28.3"],"tags":["utilería","recorte original"],"src":"assets/taller-revision/caja-carton-abierta-28-3.webp","source":"assets/episodes/ep-028-trukea/28.3.png","episodeNumber":28,"panelOrder":3,"width":430,"height":282,"note":"Recorte de la forma visible en la viñeta 28.3. No se completaron partes ocultas ni se modificó la viñeta.","reviewKind":"object-cutout","originKind":"episode-crop","catalogStatus":"original","approvedCutout":true},
    {"id":"caja-piezas-28-3","name":"Caja con piezas","category":"object","aliases":["caja","piezas","madera","cartón","muebles","episodio 28","28.3"],"tags":["utilería","recorte original"],"src":"assets/taller-revision/caja-piezas-28-3.webp","source":"assets/episodes/ep-028-trukea/28.3.png","episodeNumber":28,"panelOrder":3,"width":330,"height":217,"note":"Recorte de la forma visible en la viñeta 28.3. No se completaron partes ocultas ni se modificó la viñeta.","reviewKind":"object-cutout","originKind":"episode-crop","catalogStatus":"original","approvedCutout":true},
    {"id":"altavoz-azul-32-4","name":"Bocina azul","category":"object","aliases":["bocina","altavoz","música","radio","parlante","episodio 32","32.4"],"tags":["utilería","recorte original"],"src":"assets/taller-revision/altavoz-azul-32-4.webp","source":"assets/episodes/ep-032-frutify/32.4.png","episodeNumber":32,"panelOrder":4,"width":366,"height":372,"note":"Recorte de la forma visible en la viñeta 32.4. No se completaron partes ocultas ni se modificó la viñeta.","reviewKind":"object-cutout","originKind":"episode-crop","catalogStatus":"original","approvedCutout":true},
    {"id":"espejo-pie-53-3","name":"Espejo de pie","category":"object","aliases":["espejo","tocador","vestidor","mueble","episodio 53","53.3"],"tags":["utilería","recorte original"],"src":"assets/taller-revision/espejo-pie-53-3.webp","source":"assets/episodes/ep-053-ellas-vs-ellos/53.3.png","episodeNumber":53,"panelOrder":3,"width":203,"height":614,"note":"Recorte de la forma visible en la viñeta 53.3. No se completaron partes ocultas ni se modificó la viñeta.","reviewKind":"object-cutout","originKind":"episode-crop","catalogStatus":"original","approvedCutout":true},
    {"id":"vaso-turquesa-43-4","name":"Vaso turquesa","category":"object","aliases":["vaso","cristal","taza","agua","turquesa","episodio 43","43.4"],"tags":["utilería","recorte original"],"src":"assets/taller-revision/vaso-turquesa-43-4.webp","source":"assets/episodes/ep-043-otro-vaso/43.4.png","episodeNumber":43,"panelOrder":4,"width":222,"height":231,"note":"Recorte de la forma visible en la viñeta 43.4. No se completaron partes ocultas ni se modificó la viñeta.","reviewKind":"object-cutout","originKind":"episode-crop","catalogStatus":"original","approvedCutout":true},
    {"id":"morita-lengua-40-3","name":"Morita · lengua afuera","category":"character","aliases":["morita","perro","mascota","lengua","sentada","episodio 40","40.3"],"tags":["pose"],"src":"assets/taller-revision/morita-lengua-40-3.webp","source":"assets/episodes/ep-040-quiero-una-mascota-parte-2/40.3.png","episodeNumber":40,"panelOrder":3,"width":236,"height":177,"note":"Recorte de la forma visible en la viñeta 40.3. No se completaron partes ocultas ni se modificó la viñeta.","reviewKind":"character-cutout","originKind":"episode-crop","characterId":"morita","variantName":"Lengua afuera","catalogStatus":"original","approvedCutout":true},
    {"id":"mando-gesticulando-01-2","name":"Mando · gesticulando · 1.2","category":"character","aliases":["mando","mandarino","manos","sonrisa","gesticulando","episodio 1","1.2"],"tags":["pose"],"src":"assets/taller-revision/mando-gesticulando-01-2.webp","source":"assets/comic-focus-2019.webp","episodeNumber":1,"panelOrder":2,"width":628,"height":588,"note":"Pose completa de 2019. Se excluyó la otra figura y la sombra integrada.","reviewKind":"character-cutout","originKind":"episode-crop","characterId":"mando","variantName":"Gesticulando · trazo de 2019","catalogStatus":"original","approvedCutout":true},
    {"id":"mandy-disgustada-01-2","name":"Mandy · disgustada · 1.2","category":"character","aliases":["mandy","mandarinita","disgustada","molesta","enojada","de pie","episodio 1","1.2"],"tags":["pose"],"src":"assets/taller-revision/mandy-disgustada-01-2.webp","source":"assets/comic-focus-2019.webp","episodeNumber":1,"panelOrder":2,"width":597,"height":628,"note":"Pose completa de 2019; solo la figura de Mandy.","reviewKind":"character-cutout","originKind":"episode-crop","characterId":"mandy","variantName":"Disgustada · trazo de 2019","catalogStatus":"original","approvedCutout":true},
    {"id":"goma-suelta-14-3","name":"Goma suelta de vehículo · 14.3","category":"object","aliases":["goma","llanta","neumático","rueda","carro","auto","vehículo","episodio 14","14.3"],"tags":["utilería"],"src":"assets/taller-revision/goma-suelta-14-3.webp","source":"assets/episodes/ep-014-un-dia-malo/14.3.png","episodeNumber":14,"panelOrder":3,"width":112,"height":79,"note":"Goma en el suelo del panel original, sin la guagua ni la sombra.","reviewKind":"object-cutout","originKind":"episode-crop","catalogStatus":"original","approvedCutout":true},
    {"id":"llave-cruz-14-3","name":"Llave de ruedas en cruz · 14.3","category":"object","aliases":["llave","llave de cruz","vehículo","rueda","taller","carro","episodio 14","14.3"],"tags":["utilería"],"src":"assets/taller-revision/llave-cruz-14-3.webp","source":"assets/episodes/ep-014-un-dia-malo/14.3.png","episodeNumber":14,"panelOrder":3,"width":129,"height":77,"note":"Herramienta original junto a la goma, sin reconstrucción.","reviewKind":"object-cutout","originKind":"episode-crop","catalogStatus":"original","approvedCutout":true},
    {"id":"cesto-ropa-30-2","name":"Canasta de ropa · 30.2","category":"object","aliases":["cesto","canasta","ropa","lavandería","casa","laundry","episodio 30","30.2"],"tags":["utilería"],"src":"assets/taller-revision/cesto-ropa-30-2.webp","source":"assets/episodes/ep-030-el-gran-lava-o/30.2.png","episodeNumber":30,"panelOrder":2,"width":401,"height":370,"note":"Canasta con ropa tal como aparece; no incluye el área de suelo amarilla.","reviewKind":"object-cutout","originKind":"episode-crop","catalogStatus":"original","approvedCutout":true},
    {"id":"ventilador-pedestal-31-2","name":"Ventilador de pedestal · 31.2","category":"object","aliases":["ventilador","abanico","calor","pedestal","casa","episodio 31","31.2"],"tags":["utilería"],"src":"assets/taller-revision/ventilador-pedestal-31-2.webp","source":"assets/episodes/ep-031-que-calor/31.2.png","episodeNumber":31,"panelOrder":2,"width":226,"height":628,"note":"Conserva la silueta lateral y su base. Se excluyó el brazo ajeno y la sombra.","reviewKind":"object-cutout","originKind":"episode-crop","catalogStatus":"original","approvedCutout":true},
    {"id":"espejo-reflejo-33-1","name":"Espejo de pie con reflejo · 33.1","category":"object","aliases":["espejo","espejo de pie","reflejo","cuarto","dormitorio","vestidor","episodio 33","33.1"],"tags":["utilería"],"src":"assets/taller-revision/espejo-reflejo-33-1.webp","source":"assets/episodes/ep-033-repetir-ropa/33.1.png","episodeNumber":33,"panelOrder":1,"width":319,"height":628,"note":"Espejo con el reflejo naranja que ya aparece dibujado en el cristal. No es un espejo vacío.","reviewKind":"object-cutout","originKind":"episode-crop","catalogStatus":"original","approvedCutout":true},
    {"id":"mandy-vestido-azul-33-1","name":"Mandy · con vestido azul en las manos · 33.1","category":"character","aliases":["mandy","mandarinita","vestido","ropa","feliz","sonrisa","episodio 33","33.1"],"tags":["pose"],"src":"assets/taller-revision/mandy-vestido-azul-33-1.webp","source":"assets/episodes/ep-033-repetir-ropa/33.1.png","episodeNumber":33,"panelOrder":1,"width":514,"height":628,"note":"Pose completa sosteniendo el vestido. La prenda no está separada de las manos.","reviewKind":"character-cutout","originKind":"episode-crop","characterId":"mandy","variantName":"Sosteniendo un vestido azul","catalogStatus":"original","approvedCutout":true},
    {"id":"ducha-cabezal-39-2","name":"Cabezal de ducha · 39.2","category":"object","aliases":["ducha","regadera","baño","cabezal","agua","grifo","episodio 39","39.2"],"tags":["utilería"],"src":"assets/taller-revision/ducha-cabezal-39-2.webp","source":"assets/episodes/ep-039-quiero-una-mascota-parte-1/39.2.png","episodeNumber":39,"panelOrder":2,"width":481,"height":390,"note":"Cabezal y tramo visible de tubería; no incluye las gotas ni el texto de la escena.","reviewKind":"object-cutout","originKind":"episode-crop","catalogStatus":"original","approvedCutout":true},
    {"id":"maceta-pedestal-55-4","name":"Maceta sobre pedestal · 55.4","category":"object","aliases":["maceta","planta","vegetación","pedestal","decoración","mesa amarilla","episodio 55","55.4"],"tags":["utilería"],"src":"assets/taller-revision/maceta-pedestal-55-4.webp","source":"assets/episodes/ep-055-quiero-compania/55.4.png","episodeNumber":55,"panelOrder":4,"width":380,"height":614,"note":"La maceta y el pedestal amarillo se mantienen juntos, tal como aparecen en el fondo.","reviewKind":"object-cutout","originKind":"episode-crop","catalogStatus":"original","approvedCutout":true},
    {"id":"telefono-mesita-58-4","name":"Teléfono sobre mesita · 58.4","category":"object","aliases":["teléfono","telefono","teléfono fijo","mesita","mesa","mueble","sala","episodio 58","58.4"],"tags":["utilería"],"src":"assets/taller-revision/telefono-mesita-58-4.webp","source":"assets/episodes/ep-058-perdi-mi-celular/58.4.png","episodeNumber":58,"panelOrder":4,"width":397,"height":409,"note":"Teléfono rosa y mesa del episodio, sin los personajes de la escena.","reviewKind":"object-cutout","originKind":"episode-crop","catalogStatus":"original","approvedCutout":true},
    {"id":"dispensador-agua-71-4","name":"Dispensador de agua · 71.4","category":"object","aliases":["agua","dispensador","botellón","garrafón","jarra","botella","cocina","episodio 71","71.4"],"tags":["utilería"],"src":"assets/taller-revision/dispensador-agua-71-4.webp","source":"assets/episodes/ep-071-chuaaaaaaa/71.4.png","episodeNumber":71,"panelOrder":4,"width":386,"height":628,"note":"Se conserva el bidón, la bomba y el pedestal dibujados juntos.","reviewKind":"object-cutout","originKind":"episode-crop","catalogStatus":"original","approvedCutout":true},
    {"id":"mando-ojos-asustados-88-4","name":"Mando · mirada asustada · 88.4","category":"character","aliases":["mando","ojos","mirada","asustado","sorpresa","expresión","episodio 88","88.4"],"tags":["pieza","rasgos"],"src":"assets/taller-revision/mando-ojos-asustados-88-4.webp","source":"assets/episodes/ep-088-buena-organizacion-digital/88.4.png","episodeNumber":88,"panelOrder":4,"width":193,"height":86,"note":"Dos ojos completos del dibujo, con contorno y blanco originales; no es un rostro completo.","reviewKind":"character-cutout","originKind":"episode-crop","characterId":"mando","variantName":"Ojos asustados","partKey":"eyes","catalogStatus":"original","approvedCutout":true},
    {"id":"mando-aburrido-90-1","name":"Mando · gesto de tedio · 90.1","category":"character","aliases":["mando","tedio","aburrido","fastidio","expresión","juernes","episodio 90","90.1"],"tags":["pose"],"src":"assets/taller-revision/mando-aburrido-90-1.webp","source":"assets/episodes/ep-090-hoy-fue-juernes/90.1.png","episodeNumber":90,"panelOrder":1,"width":310,"height":361,"note":"Silueta expresiva de Mando tal como fue dibujada, sin extremidades en este original. No es un cuerpo neutro para rig.","reviewKind":"character-cutout","originKind":"episode-crop","characterId":"mando","variantName":"Gesto de tedio · silueta","catalogStatus":"original","approvedCutout":true},
    {"id":"cajas-pizza-92-2","name":"Dos cajas de pizza · 92.2","category":"object","aliases":["pizza","caja","comida","restaurante","pedido","episodio 92","92.2"],"tags":["utilería"],"src":"assets/taller-revision/cajas-pizza-92-2.webp","source":"assets/episodes/ep-092-cada-vez-menos/92.2.png","episodeNumber":92,"panelOrder":2,"width":198,"height":136,"note":"Dos cajas apiladas con el elemento dibujado sobre la tapa, sin el personaje de la escena.","reviewKind":"object-cutout","originKind":"episode-crop","catalogStatus":"original","approvedCutout":true},
    {"id":"mandy-boca-grito-102-1","name":"Mandy · boca de grito · 102.1","category":"character","aliases":["mandy","mandarinita","boca","gesto","grito","expresión","episodio 102","102.1"],"tags":["pieza","rasgos"],"src":"assets/taller-revision/mandy-boca-grito-102-1.webp","source":"assets/episodes/ep-102-hoy-se-siente-como-uno-de-esos-jueves-que-no-pidieron-in/102.1.png","episodeNumber":102,"panelOrder":1,"width":225,"height":195,"note":"Dientes, interior y lengua tal como aparecen en el gesto de Mandy. No se reconstruyó una cara.","reviewKind":"character-cutout","originKind":"episode-crop","characterId":"mandy","variantName":"Boca abierta de grito","partKey":"mouth","catalogStatus":"original","approvedCutout":true},
    {"id":"mando-con-sueno-24-4","name":"Mando · con sueño · 24.4","category":"character","aliases":["mando","mandarino","sueño","cansado","bostezo","somnoliento","episodio 24","24.4"],"tags":["pose"],"src":"assets/taller-revision/mando-con-sueno-24-4.webp","source":"assets/episodes/ep-024-como-me-queda/24.4.png","episodeNumber":24,"panelOrder":4,"width":478,"height":628,"note":"Pose original completa, separada de Mandy y del diálogo.","reviewKind":"character-cutout","originKind":"episode-crop","characterId":"mando","variantName":"Con sueño","catalogStatus":"original","approvedCutout":true},
    {"id":"mandy-traje-24-4","name":"Mandy · con traje · 24.4","category":"character","aliases":["mandy","mandarinita","traje","ropa","vestido","elegante","episodio 24","24.4"],"tags":["pose"],"src":"assets/taller-revision/mandy-traje-24-4.webp","source":"assets/episodes/ep-024-como-me-queda/24.4.png","episodeNumber":24,"panelOrder":4,"width":537,"height":628,"note":"Pose completa con el traje original. No se separó la ropa del cuerpo.","reviewKind":"character-cutout","originKind":"episode-crop","characterId":"mandy","variantName":"Con traje negro y rojo","catalogStatus":"original","approvedCutout":true},
    {"id":"morita-lengua-40-4","name":"Morita · sacando la lengua · 40.4","category":"character","aliases":["morita","mora","mascota","lengua","de pie","asomando","episodio 40","40.4"],"tags":["pose"],"src":"assets/taller-revision/morita-lengua-40-4.webp","source":"assets/episodes/ep-040-quiero-una-mascota-parte-2/40.4.png","episodeNumber":40,"panelOrder":4,"width":370,"height":311,"note":"Pose frontal de Morita, identificada en el atlas original del panel; se excluyeron letras y suelo.","reviewKind":"character-cutout","originKind":"episode-crop","characterId":"morita","variantName":"De frente con la lengua afuera","catalogStatus":"original","approvedCutout":true},
    {"id":"auto-sin-ocupantes-100-2","name":"Auto sin ocupantes","category":"object","aliases":["auto","carro","vehículo","coche","transporte","vacío","episodio 100","100.2"],"tags":["utilería","recorte original"],"src":"assets/taller-revision/auto-sin-ocupantes-100-2.webp","source":"assets/episodes/ep-100-cada-vez-que-lavo-el-auto-seguro-que-tambien-te-pasa-cue/100.2.png","episodeNumber":100,"panelOrder":2,"width":368,"height":309,"note":"Auto de la segunda viñeta, sin un personaje dentro. Conserva la sombra bajo las ruedas y el dibujo claro de la carrocería.","reviewKind":"object-cutout","originKind":"episode-crop","catalogStatus":"original","approvedCutout":true},
    {"id":"greg-con-mascarilla-82-4","name":"Greg con mascarilla","category":"character","aliases":["greg","zanahorio","mascarilla","lentes","de pie","episodio 82","82.4"],"tags":["pose"],"src":"assets/taller-revision/greg-con-mascarilla-82-4.webp","source":"assets/episodes/ep-082-yo-como-que-te-he-visto/82.4.png","episodeNumber":82,"panelOrder":4,"width":189,"height":435,"note":"La pose conserva los lentes y la mascarilla del dibujo.","reviewKind":"character-cutout","originKind":"episode-crop","characterId":"greg","variantName":"Con mascarilla y lentes azules","catalogStatus":"original","approvedCutout":true},
    {"id":"mando-aplastado-87-2","name":"Mando aplastado por el calor","category":"character","aliases":["mando","calor","agachado","aplastado","bajo","cansado","episodio 87","87.2"],"tags":["pose"],"src":"assets/taller-revision/mando-aplastado-87-2.webp","source":"assets/episodes/ep-087-eso-es-mental-decian-nada-facil-la-temperatura-en-la-cap/87.2.png","episodeNumber":87,"panelOrder":2,"width":463,"height":368,"note":"Dibujo deliberadamente bajo. Se mantiene el óvalo amarillo original bajo los pies.","reviewKind":"character-cutout","originKind":"episode-crop","characterId":"mando","variantName":"Aplastado por el calor","catalogStatus":"original","approvedCutout":true},
    {"id":"mando-derretido-87-3","name":"Mando derretido por el calor","category":"character","aliases":["mando","calor","derretido","charco","aplastado","episodio 87","87.3"],"tags":["pose"],"src":"assets/taller-revision/mando-derretido-87-3.webp","source":"assets/episodes/ep-087-eso-es-mental-decian-nada-facil-la-temperatura-en-la-cap/87.3.png","episodeNumber":87,"panelOrder":3,"width":608,"height":251,"note":"El color, la deformación y el charco amarillo se toman del original.","reviewKind":"character-cutout","originKind":"episode-crop","characterId":"mando","variantName":"Derretido por el calor","catalogStatus":"original","approvedCutout":true},
    {"id":"mandy-de-pie-22-9","name":"Mandy de pie junto al fregadero","category":"character","aliases":["mandy","mandarinita","de pie","cocina","fregadero","episodio 22","22.9"],"tags":["pose"],"src":"assets/taller-revision/mandy-de-pie-22-9.webp","source":"assets/episodes/ep-022-el-fregao/22.9.png","episodeNumber":22,"panelOrder":9,"width":632,"height":732,"note":"Solo la figura de Mandy. No incluye el otro personaje, el mueble ni el diálogo.","reviewKind":"character-cutout","originKind":"episode-crop","characterId":"mandy","variantName":"De pie, junto al fregadero","catalogStatus":"original","approvedCutout":true},
    {"id":"cielo-dos-nubes-85-4","name":"Cielo con dos nubes","category":"background","aliases":["cielo","nubes","turquesa","fondo","exterior","episodio 85","85.4"],"tags":["fondo","recorte original"],"src":"assets/taller-revision/cielo-dos-nubes-85-4.webp","source":"assets/episodes/ep-085-lo-que-siempre-te-pasa/85.4.png","episodeNumber":85,"panelOrder":4,"width":661,"height":169,"note":"Franja de la viñeta original. No incluye globos, personajes ni marcas; conserva los bordes rectos del recorte.","reviewKind":"background-extract","originKind":"episode-crop","catalogStatus":"original","approvedCutout":true},
    {"id":"franja-agua-100-4","name":"Franja de agua de lluvia","category":"background","aliases":["agua","lluvia","ondas","charco","inundación","fondo","episodio 100","100.4"],"tags":["fondo","recorte original"],"src":"assets/taller-revision/franja-agua-100-4.webp","source":"assets/episodes/ep-100-cada-vez-que-lavo-el-auto-seguro-que-tambien-te-pasa-cue/100.4.png","episodeNumber":100,"panelOrder":4,"width":728,"height":138,"note":"Franja de la viñeta original. No incluye globos, personajes ni marcas; conserva los bordes rectos del recorte.","reviewKind":"background-extract","originKind":"episode-crop","placementHint":"bottom","catalogStatus":"original","approvedCutout":true},
    {"id":"lavado-azul-86-2","name":"Mancha azul de fondo","category":"background","aliases":["mancha","azul","acuarela","textura","fondo","episodio 86","86.2"],"tags":["fondo","recorte original"],"src":"assets/taller-revision/lavado-azul-86-2.webp","source":"assets/episodes/ep-086-melon-musk/86.2.png","episodeNumber":86,"panelOrder":2,"width":206,"height":302,"note":"Franja de la viñeta original. No incluye globos, personajes ni marcas; conserva los bordes rectos del recorte.","reviewKind":"background-extract","originKind":"episode-crop","catalogStatus":"original","approvedCutout":true},
    {"id":"televisor-mueble-09-1","name":"Televisor sobre mueble","category":"object","aliases":["tv","televisor","televisión","pantalla","mueble","sala","episodio 9","9.1"],"tags":["utilería"],"src":"assets/taller-revision/televisor-mueble-09-1.webp","source":"assets/episodes/ep-009-la-cena/09.1.png","episodeNumber":9,"panelOrder":1,"width":243,"height":628,"note":"Televisor y mueble unidos como están en la escena; sin globos ni sombra del piso.","originKind":"episode-crop","catalogStatus":"original","approvedCutout":true},
    {"id":"cubeta-agua-45-1","name":"Cubeta con agua","category":"object","aliases":["cubo","balde","cubeta","agua","fregar","limpieza","casa","episodio 45","45.1"],"tags":["utilería"],"src":"assets/taller-revision/cubeta-agua-45-1.webp","source":"assets/episodes/ep-045-frustraciones-de-la-vida/45.1.png","episodeNumber":45,"panelOrder":1,"width":284,"height":222,"note":"Cubeta visible completa, con asa y agua del original.","originKind":"episode-crop","catalogStatus":"original","approvedCutout":true},
    {"id":"charco-45-1","name":"Charco pequeño","category":"object","aliases":["charco","agua","derrame","piso","mojado","puddle","episodio 45","45.1"],"tags":["utilería"],"src":"assets/taller-revision/charco-45-1.webp","source":"assets/episodes/ep-045-frustraciones-de-la-vida/45.1.png","episodeNumber":45,"panelOrder":1,"width":380,"height":150,"note":"Charco de agua pintado a mano. No contiene el calcetín ni la gota encima.","originKind":"episode-crop","catalogStatus":"original","approvedCutout":true},
    {"id":"mandy-celebra-43-1","name":"Mandy · celebrando de un salto","category":"character","aliases":["mandy","mandarinita","saltar","salta","celebra","alegre","feliz","brazos arriba","episodio 43","43.1"],"tags":["pose"],"src":"assets/taller-revision/mandy-celebra-43-1.webp","source":"assets/episodes/ep-043-otro-vaso/43.1.png","episodeNumber":43,"panelOrder":1,"width":628,"height":591,"note":"Pose completa con brazos y piernas abiertos; sin globo ni fregadero.","originKind":"episode-crop","characterId":"mandy","variantName":"Celebrando de un salto","catalogStatus":"original","approvedCutout":true},
    {"id":"greg-uniforme-pizza-92-4","name":"Greg · con uniforme de pizzería","category":"character","aliases":["greg","zanahorio","gafas","lentes","gorra","pizza","repartidor","uniforme","episodio 92","92.4"],"tags":["pose"],"src":"assets/taller-revision/greg-uniforme-pizza-92-4.webp","source":"assets/episodes/ep-092-cada-vez-menos/92.4.png","episodeNumber":92,"panelOrder":4,"width":206,"height":414,"note":"Pose completa con gorra y gafas verdes; se excluyeron las otras figuras y la sombra del piso.","originKind":"episode-crop","characterId":"greg","variantName":"Con uniforme de pizzería","catalogStatus":"original","approvedCutout":true},
    {"id":"mandy-confundida-18-3","name":"Mandy · confundida · 18.3","category":"character","aliases":["mandarinita","mandy","duda","extrañada","confundida","gesto","episodio 18","18.3"],"tags":["pose"],"src":"assets/taller-revision/mandy-confundida-18-3.webp","source":"assets/episodes/ep-018-coronavirus/18.3.jpg","episodeNumber":18,"panelOrder":3,"width":597,"height":668,"note":"Pose de Mandy con una mano levantada; se excluyeron el texto y la sombra.","reviewKind":"character-cutout","recipe":"scripts/build-taller-original-dec10.py","originKind":"episode-crop","characterId":"mandy","variantName":"Confundida","catalogStatus":"original","approvedCutout":true},
    {"id":"mando-mascara-respirador-18-3","name":"Mando · con respirador y gafas · 18.3","category":"character","aliases":["mando","mandarino","mascara","respirador","gafas","antiparras","bandana","episodio 18","18.3"],"tags":["pose"],"src":"assets/taller-revision/mando-mascara-respirador-18-3.webp","source":"assets/episodes/ep-018-coronavirus/18.3.jpg","episodeNumber":18,"panelOrder":3,"width":668,"height":623,"note":"Pose completa con el equipo que aparece en la escena; sin globo ni sombra.","reviewKind":"character-cutout","recipe":"scripts/build-taller-original-dec10.py","originKind":"episode-crop","characterId":"mando","variantName":"Con respirador y gafas","catalogStatus":"original","approvedCutout":true},
    {"id":"fogata-15-3","name":"Fogata con leña · 15.3","category":"object","aliases":["fuego","fogata","leña","llamas","campamento","campfire","hoguera","episodio 15","15.3"],"tags":["utilería","exterior"],"src":"assets/taller-revision/fogata-15-3.webp","source":"assets/episodes/ep-015-salon-de-la-es-pera/15.3.png","episodeNumber":15,"panelOrder":3,"width":384,"height":618,"note":"Fogata original con su leña y la punta de la ramita visible entre las llamas; sin personaje ni resplandor de fondo.","reviewKind":"object-cutout","recipe":"scripts/build-taller-original-dec10.py","originKind":"episode-crop","catalogStatus":"original","approvedCutout":true},
    {"id":"mandy-fregando-45-1","name":"Mandy · fregando con un suape","category":"character","aliases":["mandy","fregando","trapear","limpieza","suape","trapeador","escoba","45.1","episodio 45"],"tags":["recorte original","limpieza"],"src":"assets/taller-revision/mandy-fregando-45-1.webp","source":"assets/episodes/ep-045-frustraciones-de-la-vida/45.1.png","episodeNumber":45,"panelOrder":1,"width":478,"height":728,"note":"Variante original de Mandy con el suape en la mano, inseparable de la pose. Sin cubeta ni sombra del piso.","reviewKind":"character-cutout","originKind":"episode-crop","catalogStatus":"original","approvedCutout":true,"characterId":"mandy","variantName":"Fregando con un suape"},
    {"id":"portarrollos-vacio-45-4","name":"Portarrollos vacío","category":"object","aliases":["portarrollos","papel higiénico","papel de baño","baño","rollo agotado","45.4","episodio 45"],"tags":["recorte original","limpieza"],"src":"assets/taller-revision/portarrollos-vacio-45-4.webp","source":"assets/episodes/ep-045-frustraciones-de-la-vida/45.4.png","episodeNumber":45,"panelOrder":4,"width":311,"height":254,"note":"Portarrollos del remate, sin líneas de énfasis ni fondo. Se conservó el dibujo original.","reviewKind":"object-cutout","originKind":"episode-crop","catalogStatus":"original","approvedCutout":true}
  ];
  const resources = [...people, ...stickers, ...objects, ...backgrounds, ...archiveCutouts].filter(resource => resource.approvedCutout);
  const archiveBySource = new Map(archiveCutouts.map(entry => [entry.src, entry]));
  const $ = selector => document.querySelector(selector);
  const $$ = selector => [...document.querySelectorAll(selector)];
  let state = null;
  const isArchiveProject = idValue => /^archive-[A-Za-z0-9_-]{1,96}$/.test(idValue || '');
  const isSettledArchive = value => value === 'baseline' || value === 'published';
  // Exclude only navigation/sync bookkeeping. Hidden layers, editable components,
  // names, formats and other non-rendered edits still count as work.
  function archiveEditableContent(project) {
    const { active, selected, updatedAt, archiveArtBase, archiveWorkspace, ...editable } = project;
    return JSON.stringify(editable);
  }
  let archiveCleanSnapshot = null;
  function setArchiveCleanSnapshot() {
    archiveCleanSnapshot = isArchiveProject(state?.projectId) && isSettledArchive(state.archiveWorkspace)
      ? {id:state.projectId,content:archiveEditableContent(state),kind:state.archiveWorkspace} : null;
  }
  function updateArchiveWorkspace() {
    if (!isArchiveProject(state?.projectId)) return;
    const baseline = archiveCleanSnapshot;
    state.archiveWorkspace = baseline?.id === state.projectId && baseline.content === archiveEditableContent(state)
      ? baseline.kind : 'pending';
  }
  let characterGyroscope=null;
  let sceneTurnController = null;
  let undoStack = [];
  let redoStack = [];
  let resourceFilter = 'all';
  let referenceRecords = null;
  let referenceLoad = null;
  let referenceLoadFailed = false;
  let selectedColor = ISOTYPE_INK;
  const DRAW_TOUCH_KEY = 'mandarinita-editor-touch-draw';
  const SNAP_RELEASED_LINE_KEY = 'mandarinita-editor-snap-released-line';
  let snapReleasedLine = false;
  try { snapReleasedLine = localStorage.getItem(SNAP_RELEASED_LINE_KEY) === '1'; } catch {}
  let drawWithFinger = false;
  try { drawWithFinger = localStorage.getItem(DRAW_TOUCH_KEY) === '1'; } catch { /* Keep Pencil as the default. */ }
  let brushMode = 'calligraphy';
  let lastInkBrush = 'calligraphy';
  let eraserMode = 'segment';
  const tipSizes = {pen:5,pencil:5,felt:8,marker:9,calligraphy:6,liveink:5,eraser:12,airbrush:70,glaze:44};
  const effectStrength={airbrush:60,glaze:60};
  let effectInside=false;
  let drawing = null;
  let drawingObjectId = null;
  let erasing = null;
  let componentDraft = null;
  let componentLayerId = null;
  let componentStroke = null;
  let componentUndo = [];
  let componentRedo = [];
  let componentPointers = new Map();
  let componentGesture = null;
  let componentTapCandidate = null;
  let componentView = {scale:1,x:0,y:0,angle:0};
  let episodeView = {x:0,y:0,angle:0};
  let componentFeedbackTimer = null;
  let componentFocusMode = false;
  let autoFillContours = false;
  let pendingDeleteId = null;
  let panelDrag = null;
  let layerDrag = null, lastLayerNameClick = null;
  const layerAnimations = new WeakMap();
  const assetClickSuppression = new WeakMap();
  let pinchZoom = null;
  let episodeLayerGesture=null;
  let stageIgnoreClickUntil=0;
  const beginEpisodeLayerMove=new WeakMap();
  function cancelEpisodeLayerGesture(touchOnly=false,pointerId) {
    const gesture=episodeLayerGesture;
    if(gesture&&(!touchOnly||gesture.pointerType==='touch')&&(pointerId===undefined||pointerId===gesture.pointerId))gesture.cancel();
  }
  let backgroundPickerItemId = null;
  let cloudUser = null;
  let cloudConfigured = false;
  let cloudReady = false;
  let qaLocalOnly=false,qaPrivateAuthorized=false;
  let cloudSyncInProgress = false;
  let cloudRefreshTimer = null;
  let cloudPollTimer = null;
  let cloudAuthExpired = false;
  let cloudBannerDismissed = false;
  let cloudBannerKey = '';
  const cloudTimers = new Map();
  const cloudBases = new Map();
  const cloudConflicts = new Set();
  let pendingCloudConflict = null;

  // Small inline subset of the open-source Lucide icon set (ISC) keeps controls crisp offline.
  const ICON = {
    magnet: '<path d="M6 4v7a6 6 0 0 0 12 0V4h-4v7a2 2 0 0 1-4 0V4ZM6 7h4m4 0h4"/>',
    more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/>',
    eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
    eyeOff: '<path d="m3 3 18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9.9 5.2A10.8 10.8 0 0 1 12 5c6.5 0 10 7 10 7a15 15 0 0 1-3.2 4.1M6.2 6.2C3.5 8 2 12 2 12s3.5 7 10 7a10 10 0 0 0 4-.8"/>',
    sparkles: '<path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Zm7 11 .9 2.1L22 17l-2.1.9L19 20l-.9-2.1L16 17l2.1-.9L19 14ZM5 2l.7 1.8L7.5 4.5l-1.8.7L5 7l-.7-1.8L2.5 4.5l1.8-.7L5 2Z"/>',
    bubbleThought: '<ellipse cx="11.5" cy="9.5" rx="8" ry="5.5"/><circle cx="8" cy="17.5" r="1.4"/><circle cx="4.5" cy="20.5" r=".7"/>',
    bubbleNarration: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 10h10M7 14h7"/>',
    bubbleShout: '<path d="m12 3 2 4 4-2-.5 4.2 4 1.8-4 2 .5 4-4-1.7L12 21l-2-4-4 2 .5-4-4-2 4-1.8L6 6l4 1z"/>',
    bubbleSound: '<path d="m13 3-8 10h6l-1 8 9-11h-7z"/>',
    bubble: '<path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8z"/>',
    up: '<path d="m18 15-6-6-6 6"/>', down: '<path d="m6 9 6 6 6-6"/>',
    layerFront: '<path d="M5 4h14m-7 16V8m-5 5 5-5 5 5"/>',
    layerBack: '<path d="M5 20h14M12 4v12m-5-5 5 5 5-5"/>',
    lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
    unlock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 9.5-2"/>',
    pen: '<path d="m12 19 7-7 3 3-7 7-3-3zM18 13l-1.5-1.5M2 22l6-1 12-12a2.1 2.1 0 0 0-3-3L5 18z"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    undo: '<path d="M3 7v6h6M21 17a9 9 0 0 0-15-6.7L3 13"/>', redo: '<path d="M21 7v6h-6M3 17a9 9 0 0 1 15-6.7l3 2.7"/>',
    grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
    zoomIn: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35M11 8v6M8 11h6"/>', zoomOut: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35M8 11h6"/>',
    layers: '<path d="m12 2 9 5-9 5-9-5 9-5zM3 12l9 5 9-5M3 17l9 5 9-5"/>',
    focus: '<path d="M8 3H5a2 2 0 0 0-2 2v3M16 3h3a2 2 0 0 1 2 2v3M21 16v3a2 2 0 0 1-2 2h-3M3 16v3a2 2 0 0 0 2 2h3"/>',
    board: '<rect x="3" y="4" width="8" height="16" rx="1"/><rect x="13" y="4" width="8" height="16" rx="1"/>',
    fit: '<path d="M8 3H5a2 2 0 0 0-2 2v3M16 3h3a2 2 0 0 1 2 2v3M21 16v3a2 2 0 0 1-2 2h-3M3 16v3a2 2 0 0 0 2 2h3"/><path d="M9 9h6v6H9z"/>',
    trash: '<path d="M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6m4 4v6m6-6v6"/>',
    clipboard: '<path d="M9 5H6a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-3"/><rect x="9" y="3" width="6" height="4" rx="1"/><path d="M8 12h8m-8 4h6"/>',
    scissors: '<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="m8.1 8.1 12 12M14 14l6-6M8.1 15.9 20 4"/>',
    copy: '<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>',
    grip: '<circle cx="9" cy="5" r="1"/><circle cx="9" cy="12" r="1"/><circle cx="9" cy="19" r="1"/><circle cx="15" cy="5" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="15" cy="19" r="1"/>',
    move: '<path d="M12 2v20M2 12h20M12 2l-3 3m3-3 3 3M12 22l-3-3m3 3 3-3M2 12l3-3m-3 3 3 3m16-3-3-3m3 3-3 3"/>',
    airbrush: '<circle cx="6" cy="12" r="2"/><circle cx="13" cy="8" r="1"/><circle cx="13" cy="16" r="1"/><path d="M19 5h.01M20 12h.01M19 19h.01" stroke-linecap="round"/>',
    glaze: '<path d="M12 3c2.4 4.1 6 7.1 6 11a6 6 0 0 1-12 0c0-3.9 3.6-6.9 6-11Z"/><path d="M9 15a3 3 0 0 0 3 2"/>',
    eraser: '<path d="m7 21-4.3-4.3a2.4 2.4 0 0 1 0-3.4L13.3 2.7a2.4 2.4 0 0 1 3.4 0l4.6 4.6a2.4 2.4 0 0 1 0 3.4L11 21H7zM5 14l5 5M12 21h9"/>'
    ,marker: '<path d="m15 4 5 5M4 20l4.5-1 11-11a2.1 2.1 0 0 0-3-3l-11 11L4 20zM3 21h18"/>',
    felt: '<path d="m14 5 5 5M3 21l2-7 11-11 5 5-11 11-7 2zm2-7 5 5M3 21l4-4"/>',
    nib: '<path d="m14 4 6 6-5 5-8 2 2-8 5-5zm-7 13-4 4m4-4 5-5"/><circle cx="12" cy="12" r=".5"/>',
    bucket: '<path d="M3 9V4m2 8 7-7 8 8-7 7a2 2 0 0 1-3 0l-5-5a2 2 0 0 1 0-3zm2-2 12 4m2 2c.9 1.1 1.5 1.9 1.5 2.7a1.5 1.5 0 1 1-3 0c0-.8.6-1.6 1.5-2.7z"/>',
    liveink: '<path d="M3 17c4-9 5-11 8-8s3 8 6 4l4-6"/>',
    pencil: '<path d="m15 5 4 4M4 20l4.5-1 11-11a2.1 2.1 0 0 0-3-3l-11 11L4 20z"/>',
    layersPlus: '<path d="m12 2 9 5-9 5-9-5 9-5zM3 12l9 5 9-5M3 17l9 5 9-5M19 3v6M16 6h6"/>',
    text: '<path d="M4 6V4h16v2M12 4v16M8 20h8"/>',
    close: '<path d="m6 6 12 12M18 6 6 18"/>',
    arrowLeft: '<path d="m15 18-6-6 6-6M9 12h12"/>',
    flipH: '<path d="M8 3 3 12l5 9V3Zm8 0 5 9-5 9V3ZM12 3v18"/>',
    flipV: '<path d="M3 8 12 3l9 5H3Zm0 8 9 5 9-5H3Zm9-4v8"/>',
    eyedropper: '<path d="m2 22 1-1h3l9-9m-6-6 8 8m-4-10 3-3 6 6-3 3M5 19l-2 2"/>',
    edit: '<path d="m18 2 4 4L8 20l-5 1 1-5L18 2zM15 5l4 4"/>',
    maximize: '<path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/>',
    minimize: '<path d="M8 3v5H3m18 0h-5V3m0 18v-5h5M3 16h5v5"/>',
    shape: '<path d="M3 17h7v5H3zM16.5 2l5 8h-10z"/><circle cx="16.5" cy="17.5" r="3.5"/>',
    panelPlus: '<rect x="3" y="4" width="13" height="16" rx="1"/><path d="M19 8v8m-4-4h8"/>',
    send: '<path d="m22 2-7 20-4-9-9-4 20-7ZM22 2 11 13"/>',
    logIn: '<path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4m-5-4 5-5-5-5m5 5H3"/>',
    logOut: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4m7 14 5-5-5-5m5 5H9"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2m10-10h-2M4 12H2m17.07 7.07-1.42-1.42M6.35 6.35 4.93 4.93m14.14 0-1.42 1.42M6.35 17.65l-1.42 1.42"/>',
    moon: '<path d="M20.985 12.486A9 9 0 1 1 11.514 3.015a7 7 0 0 0 9.471 9.471Z"/>',
    monitor: '<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8m-4-4v4"/>',
    save: '<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2Z"/><path d="M17 21v-8H7v8M7 3v5h8"/>',
    fileDown: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6m-8 3v7m0 0 3-3m-3 3-3-3"/>',
    upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4m4-5 5-5 5 5m-5-5v12"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4m4-5 5 5 5-5m-5 5V3"/>',
    cloud: '<path d="M20 16.2A4.5 4.5 0 0 0 18 7.5a6 6 0 0 0-11.6 1.8A4 4 0 0 0 7 17h3m2-4v9m-3-3 3 3 3-3"/>',
    cloudDownload: '<path d="M20 16.2A4.5 4.5 0 0 0 18 7.5a6 6 0 0 0-11.6 1.8A4 4 0 0 0 7 17h3m2-4v9m-3-3 3 3 3-3"/>',
    cloudUpload: '<path d="M20 16.2A4.5 4.5 0 0 0 18 7.5a6 6 0 0 0-11.6 1.8A4 4 0 0 0 7 17h3m2 5v-9m-3 3 3-3 3 3"/>',
    refresh: '<path d="M20 7v5h-5M4 17v-5h5"/><path d="M5.6 9A7 7 0 0 1 18 6l2 6M4 12l2 6a7 7 0 0 0 12.4-3"/>',
    replace: '<path d="M17 2l4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4m14-1v2a3 3 0 0 1-3 3H3"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2m16 0v-2a4 4 0 0 0-3-3.87M14 3.13a4 4 0 0 1 0 7.75"/><circle cx="10" cy="7" r="4"/>',
    box: '<path d="m21 8-9 5-9-5m9 13V13m8-5v10l-8 4-8-4V8l8-5z"/>',
    book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z"/>',
    panelLeft: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18"/>',
    sliders: '<path d="M4 21v-7m0-4V3m8 18v-9m0-4V3m8 18v-5m0-4V3M2 14h4m4-6h4m4 8h4"/>',
    frame: '<path d="M3 7V5a2 2 0 0 1 2-2h2m10 0h2a2 2 0 0 1 2 2v2m0 10v2a2 2 0 0 1-2 2h-2m-10 0H5a2 2 0 0 1-2-2v-2"/>',
    type: '<path d="M4 6V4h16v2M12 4v16m-4 0h8"/>',
    message: '<path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8z"/>',
    megaphone: '<path d="m3 11 18-5v12L3 13v-2zm0 2 2 7h4l-2-6m10-6v12"/>',
    joinedPanels: '<rect x="2.5" y="5" width="19" height="14" rx="2"/><path d="M12 5v3m0 8v3M6 13l3-2 3 2 3-2 3 2"/>',
    columns: '<rect x="3" y="4" width="8" height="16" rx="1"/><rect x="13" y="4" width="8" height="16" rx="1"/>',
    cloudSun: '<path d="M12 2v2m-7.1.9 1.4 1.4M2 12h2m15 0h3M5 19h12a4 4 0 0 0 0-8h-.5A6.5 6.5 0 0 0 5 13.5 3.5 3.5 0 0 0 5 19Z"/>'
  };
  const svgIcon = (name, cls = 'ui-icon') => `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${ICON[name] || ICON.image}</svg>`;

  const PROJECT_ID_PATTERN = /^[a-zA-Z0-9_-]{1,100}$/;
  function id() { return crypto.randomUUID?.() || Math.random().toString(36).slice(2, 12); }
  function validProjectId(value) { return typeof value === 'string' && PROJECT_ID_PATTERN.test(value); }
  function uniqueProjectId(used = new Set()) {
    let candidate;
    do { candidate = id(); } while (!validProjectId(candidate) || used.has(candidate) || localStorage.getItem(PROJECT_KEY(candidate))!==null);
    return candidate;
  }
  function makeProject(title = 'Episodio nuevo', contentType = 'episode') {
    return { schemaVersion: 1, projectId: id(), title, contentType, status: 'draft', format: 'web', exportStyle: DEFAULT_EXPORT_STYLE, pageHeight: 400, active: 0, selected: null, zoom: 1, grid: true, panels: [{ id: id(), items: [] }, { id: id(), items: [] }], customComponents: [], createdAt: Date.now(), updatedAt: Date.now() };
  }
  function listProjects() {
    try { return JSON.parse(localStorage.getItem(PROJECTS_KEY) || '[]'); } catch { return []; }
  }
  function migrateLegacyProject() {
    if (listProjects().length) return;
    try {
      const old = localStorage.getItem(LEGACY_KEY);
      if (!old) return;
      const project = normalizeProject(JSON.parse(old));
      saveProject(project);
      localStorage.removeItem(LEGACY_KEY);
    } catch { /* Ignore a corrupt older draft and let the owner import a saved file. */ }
  }
  // Optional metadata belongs to the editable draft, not a canvas layer or publication payload.
  const AUTHOR_NOTE_LIMITS = {origin:8000,intent:8000,direction:16000};
  function normalizeAuthorNotes(value) {
    return Object.fromEntries(Object.entries(AUTHOR_NOTE_LIMITS).map(([key,limit])=>[key, typeof value?.[key]==='string' ? value[key].slice(0,limit) : '']));
  }
  function refreshAuthorNotesButton() {
    const button=$('#open-author-notes');
    if(!button||!state)return;
    const hasNotes=Object.values(normalizeAuthorNotes(state.authorNotes)).some(value=>value.trim()) || window.MandarinitaAuthorSketchbook.hasInk(state.authorSketches);
    button.querySelector('.author-notes-indicator').hidden=!hasNotes;
    button.setAttribute('aria-label',hasNotes?'Notas del autor (con contenido)':'Notas del autor');
  }
  function installAuthorNotes() {
    const dialog=$('#author-notes-dialog'),form=$('#author-notes-form');
    let projectId=null;
    const sketches=window.MandarinitaAuthorSketchbook.create(dialog,(blob,index)=>{download(blob,`${slugify(state.title||'boceto')}-hoja-${index}.png`);});
    const fields=Object.keys(AUTHOR_NOTE_LIMITS);
    // Safari's virtual keyboard can shrink only the visual viewport, not dvh.
    const syncNotesViewport=()=>{
      if(!dialog.open)return;
      const view=window.visualViewport;
      dialog.style.setProperty('--notes-visible-height',Math.max(1,Math.floor(view?.height||window.innerHeight))+'px');
      dialog.style.setProperty('--notes-visible-top',Math.max(0,Math.round(view?.offsetTop||0))+'px');
      if(dialog.contains(document.activeElement)&&document.activeElement.matches('textarea')){
        requestAnimationFrame(()=>document.activeElement?.matches('textarea')&&dialog.contains(document.activeElement)&&document.activeElement.scrollIntoView({block:'nearest',inline:'nearest'}));
      }
    };
    window.visualViewport?.addEventListener('resize',syncNotesViewport);
    window.visualViewport?.addEventListener('scroll',syncNotesViewport);
    window.addEventListener('resize',syncNotesViewport);
    dialog.addEventListener('close',()=>{
      dialog.style.removeProperty('--notes-visible-height');
      dialog.style.removeProperty('--notes-visible-top');
      $('#open-author-notes').focus({preventScroll:true});
    });
    $('#open-author-notes').onclick=()=>{
      projectId=state.projectId;
      const notes=normalizeAuthorNotes(state.authorNotes);
      for(const key of fields)$('#author-notes-'+key).value=notes[key];
      $('#author-notes-project').textContent=draftProjectTitle(state);
      $('#author-notes-status').textContent='Tus notas se guardan en el borrador privado.';
      sketches.load(state.authorSketches);
      $('#author-legacy-tabs').hidden=!window.MandarinitaAuthorSketchbook.hasInk(state.authorSketches);
      dialog.showModal();
      syncNotesViewport();
      $('#author-text-panel').scrollTop=0;
      $('#author-notes-title').focus({preventScroll:true});
    };
    const saveAndClose=()=>{
      if(!state||state.projectId!==projectId){
        $('#author-notes-status').textContent='El borrador cambió. Copia tus notas antes de cerrar.';
        return;
      }
      const notes=normalizeAuthorNotes(Object.fromEntries(fields.map(key=>[key,$('#author-notes-'+key).value])));
      const before=normalizeAuthorNotes(state.authorNotes);
      const pages=sketches.value(), beforePages=window.MandarinitaAuthorSketchbook.normalize(state.authorSketches);
      if(JSON.stringify(notes)!==JSON.stringify(before)||JSON.stringify(pages)!==JSON.stringify(beforePages)){
        const previousUndo=[...undoStack], previousRedo=[...redoStack], previousUpdated=state.updatedAt;
        snapshot();
        const previous=state.authorNotes,previousSketches=state.authorSketches;
        state.authorNotes=notes;state.authorSketches=pages;
        if(!autosave({requireLocal:true})){
          state.authorNotes=previous;state.authorSketches=previousSketches;state.updatedAt=previousUpdated;
          undoStack=previousUndo;redoStack=previousRedo;refreshEpisodeHistory();
          $('#author-notes-status').textContent='No se pudieron guardar. Libera espacio y vuelve a intentarlo.';
          return;
        }
        refreshAuthorNotesButton();
      }
      dialog.close();
    };
    form.onsubmit=event=>{event.preventDefault();saveAndClose();};
    $('#author-notes-close').onclick=saveAndClose;
    dialog.addEventListener('cancel',event=>{event.preventDefault();saveAndClose();});
  }
  function normalizeProject(project) {
    const normalized = { ...makeProject(project.title || 'Episodio importado'), ...project };
    if (!validProjectId(normalized.projectId)) normalized.projectId = id();
    normalized.contentType ||= 'episode';
    normalized.authorNotes = normalizeAuthorNotes(normalized.authorNotes);
    normalized.authorSketches = window.MandarinitaAuthorSketchbook.normalize(normalized.authorSketches);
    normalized.format = FORMAT[normalized.format] ? normalized.format : 'web';
    normalized.exportStyle = ['classic','cream','footer','bleed'].includes(normalized.exportStyle) ? normalized.exportStyle : DEFAULT_EXPORT_STYLE;
    normalized.pageHeight = normalized.pageHeight || FORMAT[normalized.format].logicalHeight;
    normalized.panels = Array.isArray(normalized.panels) && normalized.panels.length ? normalized.panels : [{ id: id(), items: [] }, { id: id(), items: [] }];
    normalized.panels.forEach(p => { p.id ||= id(); p.items ||= []; });
    normalized.customComponents = Array.isArray(normalized.customComponents)
      ? normalized.customComponents.filter(component => component && typeof component.id === 'string' && typeof component.name === 'string' && Array.isArray(component.layers) && component.layers.every(layer => layer && typeof layer.id === 'string' && Array.isArray(layer.strokes) && layer.strokes.every(stroke => stroke && Array.isArray(stroke.points) && stroke.points.length && stroke.points.every(point => point && Number.isFinite(point.x) && Number.isFinite(point.y)))))
      : [];
    normalized.active = Math.max(0, Math.min(Number(normalized.active) || 0, normalized.panels.length - 1));
    normalized.selected = null;
    return normalized;
  }
  function saveProject(project = state, { sync = true } = {}) {
    if (!validProjectId(project.projectId)) project.projectId = id();
    project.updatedAt = Math.max(Date.now(), Number(project.updatedAt)||0);
    const projectKey = PROJECT_KEY(project.projectId);
    const previousIndex = localStorage.getItem(PROJECTS_KEY);
    const index = listProjects().filter(p => p.id !== project.projectId);
    index.push({ id: project.projectId, title: project.title || 'Contenido sin título', contentType: project.contentType || 'episode', status: project.status || 'draft', archiveWorkspace: project.archiveWorkspace, createdAt: project.createdAt || Date.now(), updatedAt: project.updatedAt });
    index.sort((a, b) => b.updatedAt - a.updatedAt);
    localStorage.setItem(PROJECTS_KEY, JSON.stringify(index));
    try { localStorage.setItem(projectKey, JSON.stringify(project)); }
    catch (error) {
      try { if (previousIndex === null) localStorage.removeItem(PROJECTS_KEY); else localStorage.setItem(PROJECTS_KEY, previousIndex); } catch { /* Keep the original storage error visible to the caller. */ }
      throw error;
    }
    if (sync) scheduleCloudSave(project);
  }
  function setCloudStatus(message = '', syncState = 'ready') {
    syncQaLibraryButton();
    const button = $('#github-sync');
    if (!button) return;
    const signedIn = Boolean(cloudUser);
    const buttonLabel = signedIn ? (cloudAuthExpired ? 'Reconectar GitHub' : `Salir · ${cloudUser.login}`) : cloudConfigured ? 'Conectar GitHub' : 'Nube pendiente';
    const buttonIcon = signedIn ? (cloudAuthExpired ? 'refresh' : 'logOut') : cloudConfigured ? 'logIn' : 'cloud';
    button.classList.add('has-icon');
    button.innerHTML = `${svgIcon(buttonIcon)}<span class="button-label">${escapeHTML(buttonLabel)}</span>`;
    button.classList.toggle('connected', signedIn);
    button.title = signedIn ? (cloudAuthExpired ? 'Volver a iniciar sesión con GitHub' : `Cerrar sesión de GitHub · ${cloudUser.login}`) : message || 'Conectar la cuenta privada de GitHub';
    button.setAttribute('aria-label', button.title);
    const text = message || (signedIn ? 'Sincronización al día' : 'Los borradores se guardan en este dispositivo.');
    ['#cloud-status','#editor-cloud-status'].forEach(selector => { const region=$(selector); if(region){region.textContent=text;region.dataset.state=syncState;} });
    ['#retry-cloud','#editor-retry-cloud'].forEach(selector => { const retry=$(selector); if(retry){retry.hidden=!(signedIn&&(syncState==='error'||cloudConflicts.size));const label=cloudConflicts.size?'Resolver conflicto':'Reintentar sincronización';retry.classList.add('has-icon');retry.innerHTML=`${svgIcon(cloudConflicts.size?'users':'refresh')}<span class="button-label">${label}</span>`;retry.title=label;retry.setAttribute('aria-label',label);} });
    const banner=$('#cloud-sync-banner');
    if(banner){
      const key=`${syncState}:${text}`;
      if(syncState==='busy')cloudBannerDismissed=false;
      if((syncState==='error'||syncState==='conflict')&&key!==cloudBannerKey){cloudBannerDismissed=false;cloudBannerKey=key;}
      if(syncState==='ready'){cloudBannerKey='';cloudBannerDismissed=false;}
      banner.dataset.state=syncState;
      banner.hidden=!signedIn||!['error','conflict'].includes(syncState)||cloudBannerDismissed;
    }
    const footnote = $('#home-footnote');
    const storageLabel = $('#project-storage-label');
    if (storageLabel) storageLabel.textContent = qaLocalOnly?'TALLER PRIVADO QA · BORRADORES LOCALES':signedIn ? syncState==='error'?'CENTRO DE CONTENIDO · SINCRONIZACIÓN PENDIENTE':syncState==='busy'?'CENTRO DE CONTENIDO · SINCRONIZANDO':syncState==='conflict'?'CENTRO DE CONTENIDO · CONFLICTO POR REVISAR':'CENTRO DE CONTENIDO · NUBE SINCRONIZADA' : 'CENTRO DE CONTENIDO · BORRADORES';
    if (footnote) footnote.textContent = qaLocalOnly?'En este entorno QA tus borradores se guardan solo en este navegador. Descarga el .mandarinita para conservar una copia.':signedIn
      ? syncState==='error'?'Los cambios recientes siguen guardados en este dispositivo. Revisa el mensaje de sincronización y vuelve a intentarlo.':'Tus borradores y lienzos se sincronizan en la nube privada. Inicia sesión con la misma cuenta autorizada en tus dispositivos para verlos allí.'
      : 'Tus borradores se guardan en este navegador. El archivo .mandarinita sirve para moverlos a otro dispositivo.';
  }
  async function cloudFetch(path, options = {}) {
    let response;
    try { response = await fetch(path, { cache:'no-store', ...options, credentials: 'same-origin', headers: { ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...(options.headers || {}) } }); }
    catch (cause) { const error = new Error('El navegador no logró completar la solicitud.'); error.code = 'cloud_network_error'; error.syncPath = path; error.cause = cause; throw error; }
    let body = {};
    try { body = await response.json(); } catch { /* Surface status when a proxy returned a non-JSON response. */ }
    if (!response.ok) { const error=new Error(body.error || `Sincronización: ${response.status}`);error.status=response.status;error.code=body.code||'';throw error; }
    return body;
  }
  function loadCloudBases() {
    try { for (const [key,value] of Object.entries(JSON.parse(localStorage.getItem('mandarinita-editor-sync-bases-v1')||'{}'))) cloudBases.set(key,value); }
    catch { /* A bad local sync index must not prevent local drafts from opening. */ }
  }
  function migrateInvalidLocalProjectIds() {
    const records = listProjects(); if(!Array.isArray(records))return false;
    let changed = false; const obsoleteKeys=[]; const usedIds = new Set(records.map(record=>record?.id).filter(validProjectId));
    const next = records.map(record => {
      try {
        if(!record||typeof record!=='object')return record;
        const oldId = record.id; const raw = localStorage.getItem(PROJECT_KEY(String(oldId??''))); if (!raw) return record;
        let project = JSON.parse(raw);
        if(!project||typeof project!=='object'||Array.isArray(project))return record;
        if(validProjectId(oldId)&&project.projectId===oldId){usedIds.add(oldId);return record;}
        let nextId;
        if(validProjectId(oldId))nextId=oldId;
        else if(validProjectId(project.projectId)&&!usedIds.has(project.projectId))nextId=project.projectId;
        else nextId=uniqueProjectId(usedIds);
        if(nextId!==oldId&&localStorage.getItem(PROJECT_KEY(nextId))!==null)nextId=uniqueProjectId(usedIds);
        const idMismatch=project.projectId!==nextId;
        project=normalizeProject({...project,projectId:nextId}); project.projectId=nextId;
        if(idMismatch)project.updatedAt=Math.max(Date.now(),(Number(project.updatedAt)||0)+1);
        localStorage.setItem(PROJECT_KEY(nextId),JSON.stringify(project));
        if(oldId!==nextId)obsoleteKeys.push(PROJECT_KEY(String(oldId??'')));
        if(oldId!==nextId)cloudBases.delete(oldId);
        usedIds.add(nextId); changed = true;
        return { ...record, id: nextId, title: project.title || record.title, updatedAt: project.updatedAt || record.updatedAt };
      } catch { return record; }
    });
    if (!changed) return false;
    next.sort((a,b)=>Number(b.updatedAt||0)-Number(a.updatedAt||0));
    try { localStorage.setItem(PROJECTS_KEY, JSON.stringify(next)); }
    catch { return false; }
    obsoleteKeys.forEach(key=>localStorage.removeItem(key));
    try { localStorage.setItem('mandarinita-editor-sync-bases-v1', JSON.stringify(Object.fromEntries(cloudBases))); } catch {}
    return true;
  }
  function saveCloudBase(projectId, etag, localUpdatedAt) {
    if (!etag) return;
    cloudBases.set(projectId,{etag,localUpdatedAt:Number(localUpdatedAt)||0});
    try { localStorage.setItem('mandarinita-editor-sync-bases-v1',JSON.stringify(Object.fromEntries(cloudBases))); }
    catch { /* The remote copy is still authoritative even if this tiny cache cannot persist. */ }
  }
  async function readRemoteProject(projectId) {
    const path=`/api/projects/${encodeURIComponent(projectId)}`;
    let response;
    try { response=await fetch(path,{credentials:'same-origin',cache:'no-store'}); }
    catch (cause) { const error=new Error('El navegador no logró descargar el borrador.');error.code='cloud_network_error';error.syncPath=path;error.cause=cause;throw error; }
    let project;try{project=await response.json();}catch{project=null;}
    if (!response.ok) { const error=new Error(project?.error||`No se pudo descargar la versión de la nube (error ${response.status}).`);error.status=response.status;error.code=project?.code||'';throw error; }
    if (!project || typeof project !== 'object' || Array.isArray(project)) { const error=new Error('La nube devolvió un archivo que no es un borrador editable.');error.status=422;error.code='incompatible_remote_project';throw error; }
    const storedId=project.projectId;
    project.projectId=projectId;
    try { validateEditableProject(project); }
    catch (cause) { const error=new Error(cause instanceof Error?cause.message:'El borrador de la nube usa un formato no compatible.');error.status=422;error.code='incompatible_remote_project';error.cause=cause;throw error; }
    if (storedId !== projectId) console.warn('Cloud project ID repaired from its storage key', { projectId, hadStoredId: Boolean(storedId) });
    return {project,etag:response.headers.get('ETag')};
  }
  function repairCloudProjectId(project) {
    const oldId=project.projectId;
    const records=listProjects();
    const used=new Set(records.map(record=>record?.id).filter(validProjectId));
    const newId=uniqueProjectId(used);
    const latest=state?.projectId===oldId?captureState():project;
    const repaired=normalizeProject({...latest,projectId:newId,updatedAt:Date.now()});
    repaired.projectId=newId;
    localStorage.setItem(PROJECT_KEY(newId),JSON.stringify(repaired));

    let oldRecordId=records.find(record=>record?.id===oldId)?.id;
    if(!oldRecordId) {
      oldRecordId=records.find(record=>{
        try { return JSON.parse(localStorage.getItem(PROJECT_KEY(record.id))||'null')?.projectId===oldId; }
        catch { return false; }
      })?.id;
    }
    const existing=records.find(record=>record?.id===oldRecordId)||{};
    const updatedRecord={id:newId,title:repaired.title||existing.title||'Contenido sin título',contentType:repaired.contentType||existing.contentType||'episode',status:repaired.status||existing.status||'draft',createdAt:repaired.createdAt||existing.createdAt||Date.now(),updatedAt:repaired.updatedAt};
    const next=records.filter(record=>record?.id!==oldRecordId&&record?.id!==oldId);
    next.push(updatedRecord); next.sort((a,b)=>Number(b.updatedAt||0)-Number(a.updatedAt||0));
    localStorage.setItem(PROJECTS_KEY,JSON.stringify(next));
    if(oldRecordId&&oldRecordId!==newId)localStorage.removeItem(PROJECT_KEY(oldRecordId));
    if(oldId&&oldId!==newId)localStorage.removeItem(PROJECT_KEY(oldId));
    if(oldRecordId)cloudBases.delete(oldRecordId);
    if(oldId)cloudBases.delete(oldId);
    try { localStorage.setItem('mandarinita-editor-sync-bases-v1',JSON.stringify(Object.fromEntries(cloudBases))); } catch {}
    if(state?.projectId===oldId){state.projectId=newId;state.updatedAt=repaired.updatedAt;}
    Object.assign(project,repaired);
    return repaired;
  }
  async function pushCloudProject(project) {
    let candidate=project;
    let repaired=false;
    while(true){
      if(!validProjectId(candidate.projectId)){candidate=repairCloudProjectId(candidate);repaired=true;}
      const base=cloudBases.get(candidate.projectId);
      const headers=base?.etag?{'If-Match':base.etag}:{'If-None-Match':'*'};
      if (isArchiveProject(candidate.projectId)) headers['X-Mandarinita-Archive-Workspace']='1';
      try {
        const result=await cloudFetch(`/api/projects/${encodeURIComponent(candidate.projectId)}`,{method:'PUT',body:JSON.stringify(candidate),headers});
        saveCloudBase(candidate.projectId,result.etag||'',candidate.updatedAt);
        return result;
      } catch(error) {
        if(error?.code==='invalid_project_id'&&!repaired){candidate=repairCloudProjectId(candidate);repaired=true;continue;}
        throw error;
      }
    }
  }
  function setSyncFailure(error, step = 'guardar el borrador') {
    if(error?.status===401)cloudAuthExpired=true;
    const message=error?.status===401?'La sesión venció. Vuelve a conectar GitHub para sincronizar.'
      :error?.status===403?'Cloudflare rechazó la solicitud (403). Abre el taller desde mandarinita.art y vuelve a intentar.'
      :error?.status===413?'El archivo supera el límite de 25 MB; descarga el .mandarinita como respaldo.'
      :error?.name==='QuotaExceededError'?'Este navegador se quedó sin espacio para la copia local. Tus archivos de la nube siguen intactos; libera espacio y vuelve a sincronizar.'
      :error?.status===428?'Esta versión del taller está desactualizada (428). Recarga la página para actualizarla; tu borrador local sigue guardado.'
      :error?.status>=500?`Cloudflare no pudo guardar el borrador (error ${error.status}). Sigue guardado en este dispositivo.`
      :error?.code==='invalid_project_id'?'La nube no aceptó el identificador de este borrador. Se conservó localmente; pulsa “Reintentar sincronización” para volver a intentarlo.'
      :error?.status===400?`La nube rechazó el borrador: ${(error.message||'la solicitud no es válida').replace(/[.!?]+$/,'')}. El borrador local sigue guardado.`
      :Number.isInteger(error?.status)?`No se pudo sincronizar (error ${error.status}). ${error.message&&error.message!==`Sincronización: ${error.status}`?`${error.message} `:''}El borrador sigue guardado en este dispositivo.`
      :error?.code==='cloud_network_error'?`El navegador no pudo conectar con Cloudflare${error.syncPath?` al solicitar ${error.syncPath.startsWith('/api/projects/')?'/api/projects/[id]':error.syncPath}`:''}. Comprueba la conexión y reintenta; el borrador sigue guardado en este dispositivo.`
      :`Falló ${step}${error?.message?`: ${String(error.message).slice(0,180)}`:''}. El borrador sigue guardado en este dispositivo.`;
    console.error('Cloud synchronization failed', { step, name: error?.name||'Error', code: error?.code||'', status: error?.status||0, endpoint: error?.syncPath||'', message: error?.message||'' });
    setCloudStatus(message,'error');
    if(state)$('#save-state').textContent='Guardado local · sincronización pendiente';
  }
  function localProject(projectId) {
    if (state?.projectId===projectId) return captureState();
    try { return JSON.parse(localStorage.getItem(PROJECT_KEY(projectId))||'null'); } catch { return null; }
  }
  function markCloudConflict(projectId) {
    cloudConflicts.add(projectId);
    const local=localProject(projectId);
    const title=local?.title||'este proyecto';
    const message=`“${title}” también cambió en otro dispositivo. Tu copia local está segura; la nube no se sobrescribió.`;
    setCloudStatus(message,'conflict');
    if(state?.projectId===projectId)$('#save-state').textContent='Conflicto · copia local segura';
    toast(message);
  }
  function scheduleCloudSave(project) {
    if (qaLocalOnly || !cloudUser || !project?.projectId || cloudConflicts.has(project.projectId) || (!cloudReady&&!cloudSyncInProgress)) return;
    const scheduledId=project.projectId;
    clearTimeout(cloudTimers.get(scheduledId));
    const snapshot = JSON.stringify(project);
    let timer;
    const sync = async () => {
      if(!cloudUser||cloudConflicts.has(scheduledId)||cloudConflicts.has(project.projectId)){cloudTimers.delete(scheduledId);return;}
      if(cloudSyncInProgress){timer=setTimeout(sync,750);cloudTimers.set(scheduledId,timer);return;}
      if(!cloudReady){cloudTimers.delete(scheduledId);return;}
      try {
        await pushCloudProject(JSON.parse(snapshot));
        if (state?.projectId === project.projectId) $('#save-state').textContent = 'Sincronizado con GitHub';
        setCloudStatus('Sincronización al día','ready');
      } catch (error) {
        if(error.status===412){markCloudConflict(project.projectId);return;}
        setSyncFailure(error);
      } finally {
        if(cloudTimers.get(scheduledId)===timer)cloudTimers.delete(scheduledId);
        if(project.projectId!==scheduledId&&cloudTimers.get(project.projectId)===timer)cloudTimers.delete(project.projectId);
      }
    };
    timer = setTimeout(sync,900);
    cloudTimers.set(scheduledId, timer);
  }
  function storeRemoteProject(project,etag,{persistLocal=false}={}) {
    validateEditableProject(project);
    const record = { id: project.projectId, title: draftProjectTitle(project), etag, contentType: project.contentType || 'episode', status: project.status || 'draft', archiveWorkspace: project.archiveWorkspace, createdAt: project.createdAt || Date.now(), updatedAt: Number(project.updatedAt) || Date.now(), panels: project.panels.length };
    const index = listProjects().filter(entry => entry.id !== project.projectId);
    const hasLocal=localStorage.getItem(PROJECT_KEY(project.projectId))!==null;
    index.push({...record,cloudOnly:!persistLocal&&!hasLocal}); index.sort((a, b) => b.updatedAt - a.updatedAt);
    if(persistLocal)localStorage.setItem(PROJECT_KEY(project.projectId), JSON.stringify(project));
    localStorage.setItem(PROJECTS_KEY, JSON.stringify(index));
    saveCloudBase(project.projectId,etag,project.updatedAt);
  }
  async function syncCloudProjects() {
    if (qaLocalOnly || !cloudUser || cloudReady || cloudSyncInProgress) return;
    cloudSyncInProgress = true;
    setCloudStatus('Sincronizando borradores…','busy');
    let syncStep='preparar borradores locales';
    try {
      migrateInvalidLocalProjectIds();
      syncStep='consultar la lista de la nube';
      const { projects: remoteProjects } = await cloudFetch('/api/projects');
      if(!Array.isArray(remoteProjects)){const error=new Error('La respuesta del servidor no contiene una lista de borradores válida.');error.code='invalid_cloud_project_list';throw error;}
      const localProjects = listProjects().filter(record=>record&&typeof record==='object'&&!Array.isArray(record));
      const remoteById = new Map(remoteProjects.map(project => [project.id, project]));
      const skippedRemoteProjects = [];
      const nextIndex=localProjects.filter(record=>!record.cloudOnly||remoteById.has(record.id));
      for (const remote of remoteProjects) {
        try {
          let local=localProject(remote.id);
          const priorRecord=localProjects.find(record=>record.id===remote.id);
          const remoteTitle=remote.title&&remote.title!=='Episodio sin título'?remote.title:(local?.title||priorRecord?.title||'Episodio sin título');
          const metadata={id:remote.id,title:remoteTitle,etag:remote.etag,contentType:remote.contentType||'episode',status:remote.status||'draft',archiveWorkspace:remote.archiveWorkspace,createdAt:Number(remote.createdAt)||Number(remote.updatedAt)||Date.now(),updatedAt:Number(remote.updatedAt)||Date.now(),panels:Number(remote.panels)||0,cloudOnly:!local};
          const indexPos=nextIndex.findIndex(record=>record.id===remote.id);
          if(indexPos>=0)nextIndex[indexPos]=metadata;else nextIndex.push(metadata);
          if(!remote.etag){syncStep=`actualizar el índice de «${String(remote.title||remote.id||'borrador').slice(0,80)}»`;continue;}
          if(!local){saveCloudBase(remote.id,remote.etag,0);continue;}
          const base=cloudBases.get(remote.id);
          if(!base){
            if(Number(local.updatedAt)===Number(remote.updatedAt))saveCloudBase(remote.id,remote.etag,local.updatedAt);
            else if(Number(local.updatedAt)>Number(remote.updatedAt)){
              saveCloudBase(remote.id,remote.etag,local.updatedAt);
              syncStep=`guardar «${String(local.title||remote.id||'borrador').slice(0,80)}» en la nube`;
              try{await pushCloudProject(local);}catch(error){if(error.status===412)markCloudConflict(remote.id);else throw error;}
            } else markCloudConflict(remote.id);
          }else if(base.etag!==remote.etag){
            if(Number(local.updatedAt)>Number(base.localUpdatedAt)||state?.projectId===remote.id)markCloudConflict(remote.id);
            else{
              localStorage.removeItem(PROJECT_KEY(remote.id));
              metadata.cloudOnly=true;
              saveCloudBase(remote.id,remote.etag,0);
            }
          }else if(Number(local.updatedAt)>Number(base.localUpdatedAt)){
            syncStep=`guardar «${String(local.title||remote.id||'borrador').slice(0,80)}» en la nube`;
            cloudBases.set(remote.id,{etag:remote.etag,localUpdatedAt:Number(base.localUpdatedAt)||0});
            try{await pushCloudProject(local);}catch(error){if(error.status===412)markCloudConflict(remote.id);else throw error;}
          }else saveCloudBase(remote.id,remote.etag,local.updatedAt);
        } catch (error) {
          if(error?.code==='incompatible_remote_project'||error?.status===404){skippedRemoteProjects.push(remote);console.warn('A remote draft could not be imported', { id: remote.id, code: error.code||'project_not_found' });continue;}
          throw error;
        }
      }
      for (const record of localProjects) {
        if (!record.cloudOnly&&!remoteById.has(record.id)) {
          syncStep=`subir «${String(record.title||record.id||'borrador').slice(0,80)}» a la nube`;
          const local=localProject(record.id);
          if(local)try{await pushCloudProject(local);}catch(error){if(error.status===412)markCloudConflict(record.id);else throw error;}
        }
      }
      for (const entry of nextIndex) {
        // The manifest index was read before pending local PUTs and conflict handling.
        // Prefer the still-present local copy, not the earlier remote metadata.
        const local = !entry.cloudOnly && isArchiveProject(entry.id) && localProject(entry.id);
        if (local) entry.archiveWorkspace = local.archiveWorkspace;
      }
      cloudReady = true;
      nextIndex.sort((a,b)=>Number(b.updatedAt||0)-Number(a.updatedAt||0));
      try{localStorage.setItem(PROJECTS_KEY,JSON.stringify(nextIndex));}catch(error){console.warn('Could not save the small project index locally',error);}
      const skippedMessage=skippedRemoteProjects.length?`${skippedRemoteProjects.length} borrador${skippedRemoteProjects.length===1?'':'es'} de la nube tiene${skippedRemoteProjects.length===1?'':'n'} un formato que esta versión no puede abrir. El resto sí se sincronizó; esos archivos no se modificaron.`:'';
      setCloudStatus(cloudConflicts.size?'Hay versiones en conflicto. Revísalas antes de seguir.':skippedMessage||'Sincronización al día',cloudConflicts.size?'conflict':skippedMessage?'error':'ready');
      renderProjectList();
    } catch (error) {
      cloudReady=false;setSyncFailure(error,syncStep);
    } finally { cloudSyncInProgress = false; }
  }
  function openCloudConflictDialog() {
    if(!cloudConflicts.size)return;
    pendingCloudConflict=cloudConflicts.values().next().value;
    const project=localProject(pendingCloudConflict);
    $('#cloud-conflict-title').textContent=`“${project?.title||'Este proyecto'}” cambió en otro dispositivo`;
    $('#cloud-conflict-dialog').showModal();
  }
  async function resolveCloudConflict(action) {
    const projectId=pendingCloudConflict;if(!projectId)return;
    const local=localProject(projectId);
    if(!local){toast('No encontré la copia local de este proyecto.');return;}
    if(action==='download'){downloadEditableProject(local);return;}
    try{
      const latest=await readRemoteProject(projectId);
      if(action==='cloud'){
        localStorage.removeItem(PROJECT_KEY(projectId));
        storeRemoteProject(latest.project,latest.etag);
        cloudConflicts.delete(projectId);pendingCloudConflict=null;$('#cloud-conflict-dialog').close();
        if(state?.projectId===projectId){state=normalizeProject(latest.project);showEditor();}else renderProjectList();
        setCloudStatus(cloudConflicts.size?'Hay otros proyectos en conflicto. Revísalos antes de seguir.':'Sincronización al día',cloudConflicts.size?'conflict':'ready');
        if(cloudConflicts.size)openCloudConflictDialog();
        return;
      }
      if(action==='overwrite'){
        if(!latest.etag)throw new Error('No recibí la versión actual de la nube; vuelve a sincronizar.');
        clearTimeout(cloudTimers.get(projectId));cloudBases.set(projectId,{etag:latest.etag,localUpdatedAt:cloudBases.get(projectId)?.localUpdatedAt||0});
        await pushCloudProject(local);
        cloudConflicts.delete(projectId);pendingCloudConflict=null;$('#cloud-conflict-dialog').close();
        if(state?.projectId===projectId)$('#save-state').textContent='Sincronizado con GitHub';
        setCloudStatus(cloudConflicts.size?'Hay otros proyectos en conflicto. Revísalos antes de seguir.':'Sincronización al día',cloudConflicts.size?'conflict':'ready');
        if(cloudConflicts.size)openCloudConflictDialog();
      }
    }catch(error){
      if(error.status===412){markCloudConflict(projectId);return;}
      setSyncFailure(error);
    }
  }
  async function retryCloudSync() {
    if(qaLocalOnly){setCloudStatus('QA privado · borradores solo en este dispositivo.','ready');return;}
    if (cloudSyncInProgress) return;
    if(cloudConflicts.size){openCloudConflictDialog();return;}
    cloudReady=false;setCloudStatus('Revisando cambios…','busy');await syncCloudProjects();
  }
  function scheduleCloudRefresh() {
    if (qaLocalOnly || !cloudUser || document.hidden) return;
    clearTimeout(cloudRefreshTimer);
    cloudRefreshTimer = setTimeout(() => {
      if (qaLocalOnly || !cloudUser || document.hidden || cloudSyncInProgress) return;
      if (cloudTimers.size) { scheduleCloudRefresh(); return; }
      retryCloudSync();
    }, 1400);
  }
  function startCloudPolling() {
    if(qaLocalOnly||cloudPollTimer)return;
    cloudPollTimer=setInterval(()=>{
      if(!cloudUser||cloudAuthExpired||document.hidden||!cloudReady||cloudSyncInProgress||cloudTimers.size||cloudConflicts.size)return;
      retryCloudSync();
    },30000);
  }
  async function clearEditorOfflineCache() {
    const worker=navigator.serviceWorker?.controller;
    if(!worker||!window.MessageChannel)return;
    await new Promise(resolve=>{
      const channel=new MessageChannel(); const timeout=setTimeout(resolve,900);
      channel.port1.onmessage=()=>{clearTimeout(timeout);resolve();};
      worker.postMessage({type:'CLEAR_EDITOR_CACHE'},[channel.port2]);
    });
  }
  async function setupCloudSync() {
    const button = $('#github-sync');
    $('#dismiss-cloud-banner').onclick=()=>{cloudBannerDismissed=true;$('#cloud-sync-banner').hidden=true;};
    button.onclick = async () => {
      if (cloudAuthExpired) { window.location.assign('/login.html?area=editor'); return; }
      if (cloudUser) {
        try {
          await cloudFetch('/api/auth/logout', { method: 'POST' });
          await clearEditorOfflineCache();
          document.documentElement.classList.add('session-ended');
          window.location.replace('/');
        } catch {
          // A direct same-origin request clears the HttpOnly cookie if the POST failed.
          document.documentElement.classList.add('session-ended');
          window.location.replace('/api/auth/logout');
        }
        return;
      }
      if (!cloudConfigured) { toast('La sincronización requiere configurar OAuth de GitHub y almacenamiento R2 en Cloudflare.'); return; }
      window.location.assign('/login.html?area=editor');
    };
    $('#retry-cloud').onclick=retryCloudSync;$('#editor-retry-cloud').onclick=retryCloudSync;
    window.addEventListener('focus',scheduleCloudRefresh);
    window.addEventListener('online',scheduleCloudRefresh);
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)scheduleCloudRefresh();});
    $('#conflict-download-local').onclick=()=>resolveCloudConflict('download');
    $('#conflict-use-cloud').onclick=()=>resolveCloudConflict('cloud');
    $('#conflict-overwrite-cloud').onclick=()=>resolveCloudConflict('overwrite');
    $('#conflict-later').onclick=()=>{$('#cloud-conflict-dialog').close();pendingCloudConflict=null;};
    $('#cloud-conflict-dialog').addEventListener('close',()=>{pendingCloudConflict=null;});
    loadCloudBases();
    try {
      const session = await cloudFetch('/api/auth/session');
      cloudConfigured = session.configured;
      cloudUser = session.user;
      qaPrivateAuthorized=[QA_LIBRARY_HOST,'mandarinita.art'].includes(location.hostname)&&session.canUsePrivateTaller===true;
      qaLocalOnly=location.hostname===QA_LIBRARY_HOST&&qaPrivateAuthorized&&session.canEditEpisodes!==true;
      cloudAuthExpired=location.hostname===QA_LIBRARY_HOST&&Boolean(cloudUser)&&!qaPrivateAuthorized;
      if(qaLocalOnly){cloudReady=false;setCloudStatus('QA privado · borradores solo en este dispositivo.','ready');}
      else if (cloudUser&&!cloudAuthExpired) { await syncCloudProjects(); startCloudPolling(); }
      else if(cloudAuthExpired)setCloudStatus('Reconecta GitHub para acceder al Taller privado.','error');
      else setCloudStatus(cloudConfigured ? 'Conecta GitHub para sincronizar tus borradores.' : 'Sincronización sin configurar.','signed-out');
    } catch (error) {
      cloudConfigured = false;
      setCloudStatus(error.message||'No se pudo consultar la sesión.','error');
    }
    const result = new URLSearchParams(location.search).get('github');
    if (result === 'connected') toast(qaLocalOnly?'GitHub conectado al QA privado. Los borradores se guardan localmente.':'GitHub conectado. Los proyectos se están sincronizando.');
    else if (result === 'not-authorized') toast('La cuenta no tiene el correo autorizado para este taller.');
    else if (result === 'cancelled') toast('Se canceló el inicio de sesión.');
    if (result) history.replaceState({}, '', location.pathname + location.hash);
  }
  function autosave({requireLocal=false}={}) {
    try {
      state.format = $('#export-preset').value;
      state.exportStyle = $('#export-style')?.value || state.exportStyle || DEFAULT_EXPORT_STYLE;
      updateArchiveWorkspace();
      state.updatedAt = Math.max(Date.now(),(Number(state.updatedAt)||0)+1);
      saveProject();
      $('#save-state').textContent = `Guardado local · ${new Date(state.updatedAt).toLocaleTimeString('es-DO', { hour: '2-digit', minute: '2-digit' })}`;
      return true;
    } catch {
      if (!requireLocal && cloudUser && cloudReady) {
        scheduleCloudSave(state);
        $('#save-state').textContent = 'Almacenamiento local lleno · copia en la nube pendiente';
        toast('No cupo en este dispositivo. Intento conservar el borrador en tu nube privada.');
        return true;
      }
      $('#save-state').textContent = 'Espacio local lleno · descarga el .mandarinita';
      toast('No cupo en el almacenamiento local. Descarga el archivo editable para conservarlo.');
      return false;
    }
  }
  function snapshot() {
    undoStack.push(JSON.stringify(state));
    if (undoStack.length > 80) undoStack.shift();
    redoStack = [];
    refreshEpisodeHistory();
  }
  function commit() { autosave(); render(); }
  function toast(message) {
    const box = $('#toast'); box.textContent = message; box.classList.add('show');
    clearTimeout(toast.timer); toast.timer = setTimeout(() => box.classList.remove('show'), 3000);
  }
  function currentPanel() { return state.panels[state.active]; }
  function setInspectorOpen(open,focusTarget=null){
    const drawer=matchMedia('(max-width:1100px)').matches,shell=$('#app-shell');
    if(drawer&&open){$('#library-panel').classList.remove('open');$('#mobile-library').setAttribute('aria-expanded','false');shell.classList.remove('library-collapsed');}
    $('#inspector-panel').classList.toggle('open',open);
    if(!drawer)shell.classList.toggle('inspector-collapsed',!open);else shell.classList.remove('inspector-collapsed');
    $('#mobile-properties').setAttribute('aria-expanded',String(open));
    (focusTarget||(open?$('#close-inspector'):$('#mobile-properties'))).focus({preventScroll:true});
  }
  function currentItem() { return currentPanel()?.items.find(item => item.id === state.selected); }
  function activeCanvas() { return $('#stage .artboard-canvas[data-panel-index="' + state.active + '"]'); }
  const degrees = radians => radians * 180 / Math.PI;
  const wrapAngle = angle => ((angle + 180) % 360 + 360) % 360 - 180;
  function rotateViewPoint(x, y, angle) {
    const radians=angle*Math.PI/180, c=Math.cos(radians), d=Math.sin(radians);
    return {x:x*c-y*d,y:x*d+y*c};
  }
  function canvasScale(target = activeCanvas()) {
    return target ? parseFloat($('#stage').style.getPropertyValue('--artboard-scale')) || 1 : 1;
  }
  // A rotated element's bounding box is not its coordinate system. The center
  // remains correct; convert around it using the workspace rotation and scale.
  function episodeCanvasPose(target) {
    const rect=target.getBoundingClientRect();
    return {cx:rect.left+rect.width/2,cy:rect.top+rect.height/2,scale:canvasScale(target),angle:episodeView.angle,visible:rect.width>0&&rect.height>0};
  }
  function episodeCanvasPoint(event,target,pose=episodeCanvasPose(target)) {
    const local=rotateViewPoint(event.clientX-pose.cx,event.clientY-pose.cy,-pose.angle);
    return {x:LOGICAL_WIDTH/2+local.x/pose.scale,y:state.pageHeight/2+local.y/pose.scale};
  }
  function episodeClientPoint(point,pose) {
    const delta=rotateViewPoint((point.x-LOGICAL_WIDTH/2)*pose.scale,(point.y-state.pageHeight/2)*pose.scale,pose.angle);
    return {x:pose.cx+delta.x,y:pose.cy+delta.y};
  }
  function withinEpisodeCanvas(target,event) {
    const pose=episodeCanvasPose(target);
    if(!pose.visible)return false;
    const p=episodeCanvasPoint(event,target,pose);
    return p.x>=0&&p.x<=LOGICAL_WIDTH&&p.y>=0&&p.y<=state.pageHeight;
  }
  function isFullyOffstage(item) { return item.x + item.w <= 0 || item.y + item.h <= 0 || item.x >= LOGICAL_WIDTH || item.y >= state.pageHeight; }
  function setActivePanel(index, clearSelection = false, ensureVisible = true) {
    if (index < 0 || index >= state.panels.length) return;
    const changed=index!==state.active;
    if (changed && drawingObjectId) finishDrawingObject();
    state.active = index; if (clearSelection) state.selected = null;
    characterGyroscope?.schedule();
    $('#current-panel-label').textContent = `VIÑETA ${index + 1}`;
    $$('.artboard-wrap').forEach((element, i) => element.classList.toggle('active', i === index));
    $$('.viewport-badge').forEach((element,i)=>element.hidden=i!==index);
    if(changed&&ensureVisible)requestAnimationFrame(()=>{
      const wrapper=$(`.artboard-wrap[data-panel-index="${index}"]`);
      if(!wrapper)return;
      if(!episodeView.x&&!episodeView.y&&!episodeView.angle){
        wrapper.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'nearest',inline:'center'});
        return;
      }
      const viewport=$('#stage-wrap').getBoundingClientRect(),rect=wrapper.getBoundingClientRect();
      // Keep the artist's rotation, just reveal the newly-selected board.
      if(rect.right<=viewport.left||rect.left>=viewport.right||rect.bottom<=viewport.top||rect.top>=viewport.bottom){
        episodeView={...episodeView,x:episodeView.x+(viewport.left+viewport.right-rect.left-rect.right)/2,y:episodeView.y+(viewport.top+viewport.bottom-rect.top-rect.bottom)/2};
        applyEpisodeView();
      }
    });
    renderPanels(); renderInspector(); renderLayers(); renderOffstage(); syncPanelBackgroundControls();
    sceneTurnController?.refresh();
  }
  let backgroundColorScope = { projectId:null, value:'one' };
  const panelBackgroundColor = panel => {
    const color = panel?.backgroundColor;
    return typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color) ? color.toUpperCase() : '#FFFFFF';
  };
  function syncPanelBackgroundControls() {
    const palette = $('.background-palette-library');
    if (!state || !palette) return;
    const scope = palette.querySelector('select');
    const multiple = state.panels.length > 1;
    if (backgroundColorScope.projectId !== state.projectId || !multiple)
      backgroundColorScope = { projectId:state.projectId, value:'one' };
    scope.value = backgroundColorScope.value;
    scope.closest('label').hidden = !multiple;
    const all = scope.value === 'all', targets = all ? state.panels : [currentPanel()];
    const destination = all ? `las ${targets.length} viñetas` : `la viñeta ${state.active + 1}`;
    palette.querySelectorAll('.background-color-card').forEach(button => {
      button.setAttribute('aria-pressed', String(targets.every(panel => panelBackgroundColor(panel) === button.dataset.color)));
      button.setAttribute('aria-label', `Aplicar ${button.dataset.name}, ${button.dataset.color}, a ${destination}`);
    });
    const picker = palette.querySelector('input[type="color"]');
    picker.value = panelBackgroundColor(currentPanel());
    picker.setAttribute('aria-label', `Elegir fondo personalizado para ${destination}`);
  }
  function applyPanelBackground(color, name = color, scope = 'one') {
    if (!state || !currentPanel() || !/^#[0-9a-f]{6}$/i.test(color)) return;
    color = color.toUpperCase();
    const all = scope === 'all' && state.panels.length > 1;
    const targets = all ? state.panels : [currentPanel()];
    if (targets.every(panel => panelBackgroundColor(panel) === color)) return;
    snapshot();
    targets.forEach(panel => panel.backgroundColor = color);
    commit();
    toast(all ? `${name}: fondo de las ${targets.length} viñetas.` : `Fondo de la viñeta ${state.active + 1}: ${name}.`);
  }
  function isOffstage(item) { return item.x < 0 || item.y < 0 || item.x + item.w > LOGICAL_WIDTH || item.y + item.h > state.pageHeight; }
  function formatBounds(format = state.format) { return { width: LOGICAL_WIDTH, height: FORMAT[format].logicalHeight }; }
  function escapeHTML(value) { return String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char])); }
  const atlasSearchTranslations = new Map([
    ['mueble azul', ['sofa', 'couch']], ['sillon', ['sofa', 'couch']], ['sofa', ['sofa', 'couch']], ['sala', ['living room', 'sofa']],
    ['televisor', ['television', 'tv']], ['vehiculo', ['vehicle', 'bus', 'car']], ['autobus', ['bus']], ['carro', ['car', 'vehicle']],
    ['olla', ['pot']], ['fondo', ['background', 'scene']], ['muebles', ['furniture', 'sofa']],
    ['de pie', ['standing']], ['sentado', ['seated']], ['sentada', ['seated']], ['sentados', ['seated']], ['sentadas', ['seated']],
    ['corriendo', ['running']], ['corre', ['running']], ['caminando', ['walking']], ['cayendo', ['falling', 'tilting']], ['acostado', ['lying']], ['acostada', ['lying']],
    ['hablando', ['speaking', 'talking']], ['gritando', ['shouting']], ['sonrisa', ['smiling', 'smile']], ['sonriendo', ['smiling', 'smile']], ['feliz', ['smiling', 'smile']], ['alegre', ['smiling', 'smile']], ['contento', ['smiling', 'smile']],
    ['muy feliz', ['smiling', 'smile']], ['muy alegre', ['smiling', 'smile']], ['sorprendido', ['surprised', 'startled', 'wide eyes', 'wide-eyed']], ['sorprendida', ['surprised', 'startled', 'wide eyes', 'wide-eyed']], ['sorpresa', ['surprised', 'startled', 'wide eyes', 'wide-eyed']], ['asustado', ['startled', 'wide eyes']], ['asustada', ['startled', 'wide eyes']],
    ['enojado', ['furrowed brows', 'brows lowered', 'narrowed brows']], ['enojada', ['furrowed brows', 'brows lowered', 'narrowed brows']], ['enfadado', ['furrowed brows', 'brows lowered', 'narrowed brows']], ['enfadada', ['furrowed brows', 'brows lowered', 'narrowed brows']], ['ceño fruncido', ['furrowed brows', 'brows lowered', 'narrowed brows']],
    ['ojos cerrados', ['eyes closed']], ['ojos abiertos', ['eyes open', 'wide eyes']], ['boca abierta', ['open mouth', 'mouth open']], ['bigote', ['moustache']], ['hoja', ['leaf']]
  ]);
  function normalizeAtlasSearch(value) { return String(value).toLocaleLowerCase('es').normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
  function matchesReferenceSearch(reference, query) {
    const text = normalizeAtlasSearch(`${reference.characterName} ${reference.aliases.join(' ')} ${reference.episodeNumber} ${reference.panelName} ${reference.pose} ${reference.expression} ${reference.searchDescription || ''}`);
    if (!query) return true;
    const normalized = normalizeAtlasSearch(query);
    if (text.includes(normalized)) return true;
    const groups = [];
    let remainder = normalized;
    for (const [phrase, translations] of [...atlasSearchTranslations].sort((a, b) => b[0].length - a[0].length)) {
      const key = normalizeAtlasSearch(phrase);
      if (!remainder.includes(key)) continue;
      groups.push(translations.map(normalizeAtlasSearch));
      remainder = remainder.replace(key, ' ');
    }
    const stopWords = new Set(['de', 'del', 'el', 'la', 'las', 'los', 'en', 'con', 'y', 'a', 'al', 'un', 'una', 'unos', 'unas', 'por']);
    for (const word of remainder.split(/[^\p{L}\p{N}]+/u).filter(token => token && !stopWords.has(token))) groups.push([word]);
    return groups.length > 0 && groups.every(group => group.some(term => text.includes(term)));
  }
  let lastHomeSection = 'drafts';
  function showHome() {
    sceneTurnController?.close();
    stopEpisodeRotation();
    settleInk();
    if (panelFocusActive()) setPanelFocus(false, { refresh: false });
    episodeView={x:0,y:0,angle:0};applyEpisodeView();
    $('#editor-view').hidden = true; $('#project-home').hidden = false; renderProjectList(); showHomeSection(lastHomeSection);
  }
  function showEditor() {
    setArchiveCleanSnapshot();
    $('#project-home').hidden = true; $('#editor-view').hidden = false;
    $('#export-preset').value = state.format;
    $('#export-style').value = state.exportStyle || DEFAULT_EXPORT_STYLE;
    renderResources();
    render();
  }
  // Published manifests are authoritative even if the local/cloud draft index
  // has not yet caught up with a successful web publication.
  let webPublicationByProject = new Map();
  let draftCatalogRequest = null;
  const isReleased = status => status === 'published' || status === 'scheduled';
  const draftProjects = () => listProjects().filter(record => isArchiveProject(record.id)
    ? cloudConflicts.has(record.id) || !isSettledArchive(state?.projectId === record.id && !$('#editor-view').hidden
      ? state.archiveWorkspace : record.archiveWorkspace)
    : !isReleased(webPublicationByProject.get(record.id)?.status || record.status));
  function refreshDraftPublicationIndex(records) {
    const before = draftProjects().map(record => record.id).join('|');
    webPublicationByProject = new Map(records.filter(entry => entry?.sourceType === 'editor' && validProjectId(entry.projectId))
      .map(entry => [entry.projectId,entry]));
    if (!$('#project-list').hidden && !$('#project-home').hidden && before !== draftProjects().map(record => record.id).join('|')) renderProjectList();
  }
  function checkDraftPublications() {
    if (draftCatalogRequest) return draftCatalogRequest;
    draftCatalogRequest = (async () => {
      try {
        const response = await fetch('/api/editor/episodes', {credentials:'same-origin',cache:'no-store'});
        if (!response.ok) return;
        const data = await response.json();
        if (Array.isArray(data.episodes)) refreshDraftPublicationIndex(data.episodes);
      } catch { /* Keep the most recent known publication state if offline. */ }
    })().finally(() => { draftCatalogRequest = null; });
    return draftCatalogRequest;
  }
  const draftPreviewCache = new Map();
  const draftPreviewJobs = [];
  let activeDraftPreviews = 0;
  let draftPreviewObserver = null;
  function draftPreviewPlaceholder(preview, label, icon = 'image') {
    const container = document.createElement('div');
    container.className = 'draft-preview-placeholder';
    container.innerHTML = svgIcon(icon);
    const text = document.createElement('span');
    text.textContent = label;
    container.append(text);
    preview.replaceChildren(container);
  }
  function draftPreviewPanel(project) {
    const panels = Array.isArray(project?.panels) ? project.panels : [];
    const firstArt = panels.findIndex(panel => Array.isArray(panel?.items) && panel.items.some(item => item && !item.draftSketch && !item.hidden && item.visible !== false));
    return firstArt >= 0 ? firstArt : panels.findIndex(panel => panel?.backgroundColor && !/^#(?:fff|ffffff)$/i.test(panel.backgroundColor));
  }
  function paintDraftPreview(preview, canvas) {
    const display = document.createElement('canvas');
    display.width = canvas.width;
    display.height = canvas.height;
    display.getContext('2d').drawImage(canvas,0,0);
    preview.replaceChildren(display);
    preview.classList.remove('project-card-cloud-only');
    preview.dataset.thumbnail = 'art';
  }
  function draftProjectTitle(project) {
    return (typeof project.title === 'string' && project.title.trim()) ||
      ((!project.contentType || project.contentType === 'episode') ? 'Episodio sin título' : 'Contenido sin título');
  }
  function draftPreviewKey(record) {
    return JSON.stringify([record.id, record.updatedAt, record.cloudOnly ? record.etag || 'cloud' : 'local']);
  }
  function updateDraftCardTitle(card, title) {
    card.querySelector('.project-card-main strong').textContent = title;
    card.querySelector('.project-card-open').setAttribute('aria-label', `Abrir ${title}`);
    card.querySelector('.project-card-menu summary').setAttribute('aria-label', `Más opciones para ${title}`);
  }
  function queueDraftPreview(task) {
    draftPreviewJobs.push(task);
    drainDraftPreviews();
  }
  function drainDraftPreviews() {
    while (activeDraftPreviews < 2 && draftPreviewJobs.length) {
      const {preview, project, record} = draftPreviewJobs.shift();
      if (!preview.isConnected) continue;
      const key = draftPreviewKey(record);
      const cached = draftPreviewCache.get(key);
      if (cached) {
        if (cached.title) updateDraftCardTitle(preview.closest('.project-card'), cached.title);
        if (cached.canvas) paintDraftPreview(preview,cached.canvas);
        else draftPreviewPlaceholder(preview,'Sin arte todavía');
        continue;
      }
      activeDraftPreviews++;
      (async () => {
        let source = project, title = null, cacheable = true;
        if (record.cloudOnly) {
          if (!cloudUser) return;
          const latest = await readRemoteProject(record.id);
          source = latest.project;
          title = draftProjectTitle(source);
          cacheable = !record.etag || !latest.etag || record.etag === latest.etag;
        }
        if (!preview.isConnected) return;
        if (title) updateDraftCardTitle(preview.closest('.project-card'), title);
        const index = draftPreviewPanel(source);
        const canvas = index < 0 ? null : await renderPanelPng(source.panels[index],index,'image/png',{project:source,thumbnail:true});
        if (!preview.isConnected) return;
        if (cacheable) {
          draftPreviewCache.set(key,{canvas,title});
          if (draftPreviewCache.size > 24) draftPreviewCache.delete(draftPreviewCache.keys().next().value);
        }
        if (canvas) paintDraftPreview(preview,canvas);
        else draftPreviewPlaceholder(preview,'Sin arte todavía');
      })().catch(() => {
        if (preview.isConnected) draftPreviewPlaceholder(preview,'Vista previa no disponible');
      }).finally(() => { activeDraftPreviews--; drainDraftPreviews(); });
    }
  }
  function renderProjectList() {
    const list = $('#project-list');
    const projects = draftProjects();
    list.innerHTML = '';
    draftPreviewObserver?.disconnect();
    draftPreviewJobs.length = 0;
    const pending = new WeakMap();
    draftPreviewObserver = typeof IntersectionObserver === 'function' ? new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting || !pending.has(entry.target)) continue;
        const task = pending.get(entry.target);
        pending.delete(entry.target);
        draftPreviewObserver?.unobserve(entry.target);
        queueDraftPreview(task);
      }
    },{rootMargin:'120px'}) : null;
    if (!projects.length) {
      list.innerHTML = `<div class="home-empty">${svgIcon('image','home-empty-icon')}<b>Aquí aparecerán tus borradores</b><p>Crea un episodio, copy, banner o sección web. Todo queda editable en este dispositivo.</p></div>`;
      return;
    }
    projects.forEach(record => {
      let project; try { project = JSON.parse(localStorage.getItem(PROJECT_KEY(record.id)) || '{}'); } catch { project = {}; }
      const card = document.createElement('article'); card.className = 'project-card';
      const preview = document.createElement('div'); preview.className = 'project-card-preview'; preview.setAttribute('aria-hidden','true');
      if (record.cloudOnly) preview.classList.add('project-card-cloud-only');
      const hasLocalArt = !record.cloudOnly && draftPreviewPanel(project) >= 0;
      draftPreviewPlaceholder(preview, record.cloudOnly ? 'Borrador en la nube' : hasLocalArt ? '' : 'Sin arte todavía', record.cloudOnly ? 'cloud' : 'image');
      const main = document.createElement('div'); main.className = 'project-card-main';
      const listedStatus = webPublicationByProject.get(record.id)?.status || record.status;
      const reviewState = listedStatus === 'review';
      const publicationLabel = listedStatus === 'published' ? 'Publicado en la web' : listedStatus === 'scheduled' ? `Programado · ${project.publishedAt || ''}` : reviewState ? 'En revisión' : listedStatus === 'unpublished' ? 'No publicado' : 'Borrador';
      const publicationClass = listedStatus === 'published' ? 'published' : listedStatus === 'scheduled' ? 'scheduled' : reviewState ? 'ready' : '';
      const kindLabels = {episode:'Episodio',copy:'Texto / copy',banner:'Banner',section:'Sección web',design:'Diseño gráfico',mockup:'Diseño de producto'};
      const isEpisode = (project.contentType || record.contentType || 'episode') === 'episode';
      const displayTitle = record.cloudOnly
        ? draftPreviewCache.get(draftPreviewKey(record))?.title || draftProjectTitle(record)
        : draftProjectTitle(project.projectId === record.id ? project : record);
      const panelCount = project.panels?.length || Number(record.panels) || 0;
      const panelLabel = isEpisode && panelCount ? panelCount + ' ' + (panelCount === 1 ? 'viñeta' : 'viñetas') + ' · ' : '';
      main.innerHTML = `<strong>${escapeHTML(displayTitle)}</strong><span class="status-pill ${publicationClass}">${publicationLabel}</span><small>${kindLabels[project.contentType || record.contentType || 'episode'] || 'Contenido'} · ${panelLabel}Modificado ${new Date(record.updatedAt).toLocaleString('es-DO', { dateStyle: 'medium', timeStyle: 'short' })}</small>`;
      const open = document.createElement('button'); open.type = 'button'; open.className = 'project-card-open'; open.setAttribute('aria-label',`Abrir ${displayTitle}`); open.append(preview,main); open.onclick = () => openProject(record.id);
      const menu = document.createElement('details'); menu.className = 'project-card-menu';
      menu.innerHTML = `<summary aria-label="Más opciones para ${escapeHTML(displayTitle)}">${svgIcon('more')}</summary><div class="project-menu-popover"><button type="button" data-action="history">${svgIcon('clock')}<span>Historial de versiones</span></button><button type="button" data-action="duplicate">${svgIcon('copy')}<span>Duplicar archivo</span></button><button type="button" data-action="delete" class="danger">${svgIcon('trash')}<span>Borrar archivo</span></button></div>`;
      menu.addEventListener('click', event => event.stopPropagation());
      menu.querySelector('[data-action="history"]').onclick = () => { menu.open = false; openVersionHistory(record.id); };
      menu.querySelector('[data-action="duplicate"]').onclick = () => { menu.open = false; duplicateProject(record.id); };
      menu.querySelector('[data-action="delete"]').onclick = () => { menu.open = false; requestDeleteProject(record.id); };
      card.append(open,menu);
      list.append(card);
      if (record.cloudOnly || hasLocalArt) {
        const task = {preview,project,record};
        if (draftPreviewObserver) { pending.set(preview,task); draftPreviewObserver.observe(preview); }
        else queueDraftPreview(task);
      }
    });
  }
  let historyProjectId = null, historyEtag = '';
  async function openVersionHistory(projectId) {
    historyProjectId = projectId; historyEtag = '';
    $('#version-history-list').replaceChildren();
    $('#version-history-status').textContent = 'Cargando versiones…';
    $('#version-history-dialog').showModal();
    await refreshVersionHistory();
  }
  async function refreshVersionHistory() {
    const status = $('#version-history-status'), list = $('#version-history-list');
    if (!historyProjectId) return;
    status.textContent = 'Consultando el historial privado…'; list.replaceChildren();
    try {
      const result = await cloudFetch(`/api/projects/${encodeURIComponent(historyProjectId)}/versions`);
      historyEtag = result.etag || '';
      const versions = Array.isArray(result.versions) ? result.versions : [];
      if (!versions.length) { status.textContent = 'Aún no hay puntos de recuperación. Se crearán automáticamente cuando el borrador cambie.'; return; }
      status.textContent = `${versions.length} punto${versions.length === 1 ? '' : 's'} de recuperación · Se conservan hasta 30 versiones recientes.`;
      versions.forEach(version => {
        const row = document.createElement('li'); row.className = 'version-history-item';
        const copy = document.createElement('div');
        const title = document.createElement('strong'); title.textContent = version.title || 'Versión anterior';
        const date = document.createElement('small'); date.textContent = version.snapshotAt ? new Date(version.snapshotAt).toLocaleString('es-DO', { dateStyle: 'medium', timeStyle: 'short' }) : 'Fecha no disponible';
        copy.append(title, date);
        const restore = document.createElement('button'); restore.type = 'button'; restore.className = 'button'; restore.textContent = 'Restaurar'; restore.setAttribute('aria-label', `Restaurar ${title.textContent}, ${date.textContent}`);
        restore.onclick = () => restoreProjectVersion(version.id, restore);
        row.append(copy, restore); list.append(row);
      });
    } catch (error) { status.textContent = error.message || 'No se pudo cargar el historial.'; }
  }
  async function restoreProjectVersion(versionId, button) {
    const id = historyProjectId;
    if (!id || !historyEtag) { toast('Actualiza el historial antes de restaurar.'); return; }
    if (cloudConflicts.has(id)) { toast('Resuelve primero el conflicto de sincronización de este borrador.'); return; }
    const local = localProject(id), base = cloudBases.get(id);
    if (local && (!base || Number(local.updatedAt) > Number(base.localUpdatedAt || 0))) {
      toast('Hay cambios locales pendientes. Sincronízalos antes de restaurar una versión.'); return;
    }
    if (!window.confirm('¿Restaurar esta versión? La versión actual se guardará primero en el historial para que puedas recuperarla.')) return;
    button.disabled = true; $('#version-history-status').textContent = 'Restaurando…';
    try {
      await cloudFetch(`/api/projects/${encodeURIComponent(id)}/versions/${encodeURIComponent(versionId)}`, { method: 'POST', headers: { 'If-Match': historyEtag } });
      const latest = await readRemoteProject(id);
      storeRemoteProject(latest.project, latest.etag, { persistLocal: true });
      if (state?.projectId === id) { state = normalizeProject(latest.project); undoStack = []; redoStack = []; showEditor(); }
      else renderProjectList();
      toast('Versión restaurada. La versión anterior también quedó guardada en el historial.');
      await refreshVersionHistory();
    } catch (error) {
      $('#version-history-status').textContent = error.message || 'No se pudo restaurar esa versión.';
      if (error.status === 412) await refreshVersionHistory();
    } finally { button.disabled = false; }
  }
  async function openProject(projectId, publication = webPublicationByProject.get(projectId)) {
    try {
      let project=null;
      try{project=JSON.parse(localStorage.getItem(PROJECT_KEY(projectId))||'null');}catch{}
      if(!project){
        if(!cloudUser)throw new Error('Este proyecto solo está en la nube. Conéctate a internet para abrirlo.');
        setCloudStatus('Cargando el proyecto desde la nube…','busy');
        const latest=await readRemoteProject(projectId);
        storeRemoteProject(latest.project,latest.etag);
        project=latest.project;
        setCloudStatus(cloudConflicts.size?'Hay versiones en conflicto. Revísalas antes de seguir.':'Sincronización al día',cloudConflicts.size?'conflict':'ready');
      }
      state = normalizeProject(project);
      if (publication?.sourceType === 'editor' && publication.projectId === projectId) {
        // Use the existing public identity on the next explicit update; opening
        // the project alone does not save, publish or change any files.
        state.publishedEpisodeId = publication.id;
        state.episodeNumber = publication.episodeNumber;
        state.publicationKind = publication.type === 'publication' ? 'publication' : 'episode';
        state.publishedAt = publication.publishedAt;
        state.unpublishAt = publication.unpublishAt;
        state.publishTime = publication.publishTime;
        state.unpublishTime = publication.unpublishTime;
        state.episodeTitleEn = publication.title?.en || state.episodeTitleEn;
        state.status = publication.status;
      }
      undoStack = []; redoStack = []; showEditor();
      return true;
    } catch (error) { setCloudStatus(error.message||'No pude abrir ese proyecto.','error');toast(error.message||'No pude abrir ese proyecto.'); }
  }
  async function openEpisodeFromReader(episodeId) {
    if (!/^ep-[A-Za-z0-9_-]{1,96}$/.test(episodeId)) return;
    const loading = 'Abriendo el episodio del lector…';
    setCloudStatus(loading, 'busy');
    try {
      const { episodes } = await cloudFetch('/api/editor/episodes?id=' + encodeURIComponent(episodeId));
      const entry = episodes?.find(record => record.id === episodeId && record.status === 'published' && !record.archiveListHidden);
      if (!entry) throw new Error('El episodio ya no está publicado o no está disponible.');
      if (!$('#editor-view').hidden || document.querySelector('dialog[open]')) return;
      if (entry.sourceType === 'editor' && validProjectId(entry.projectId)) {
        if (cloudAuthExpired || !cloudUser) throw new Error('Vuelve a iniciar sesión para editar el original.');
        setCloudStatus('Sincronización al día', 'ready');
        await openProject(entry.projectId, entry);
        return;
      }
      // An animation has no layered episode source. Keep the film intact and
      // offer the existing metadata editor (titles, credits, and links).
      if (entry.type !== 'comic') {
        setCloudStatus('Sincronización al día', 'ready');
        await openManagePublishedEpisode(entry);
        return;
      }
      const projectId = 'archive-' + episodeId.slice(3);
      if (!validProjectId(projectId)) throw new Error('No se pudo identificar el borrador del archivo.');
      if (localProject(projectId)) {
        setCloudStatus('Sincronización al día', 'ready');
        await openProject(projectId);
        return;
      }
      try {
        const existing = await readRemoteProject(projectId);
        storeRemoteProject(existing.project, existing.etag);
        setCloudStatus('Sincronización al día', 'ready');
        await openProject(projectId);
        return;
      } catch (error) {
        if (error.status !== 404) throw error;
      }
      const response = await fetch('/episodes.json', { credentials:'same-origin', cache:'no-store' });
      if (!response.ok) throw new Error('No pude cargar las viñetas del archivo.');
      const catalog = await response.json();
      const original = catalog.episodes?.find(record => record.id === episodeId && record.type === 'comic' && record.complete === true);
      const ordered = [...(original?.panels || [])].sort((a,b) => a.order - b.order);
      if (!ordered.length || ordered.length > 20) throw new Error('Este episodio no tiene viñetas que se puedan abrir en el Taller.');
      const sources = await Promise.all(ordered.map(async (panel, index) => {
        const path = String(panel.sourceSrc || panel.src || '').replace(/^\//,'');
        if (panel.order !== index + 1 || !/^assets\/(?:episodes\/[a-zA-Z0-9/_.-]+\.(?:png|jpe?g|webp)|comic-(?:focus|rage)-2019\.webp)$/i.test(path) || path.split('/').includes('..')) {
          throw new Error('No pude identificar una de las viñetas originales.');
        }
        const src = '/' + path;
        const image = await loadImage(src);
        if (!image.naturalWidth || !image.naturalHeight) throw new Error('Una de las viñetas originales no se pudo abrir.');
        return { src, ratio:image.naturalWidth/image.naturalHeight };
      }));
      if (!$('#editor-view').hidden || document.querySelector('dialog[open]')) return;
      const format = Object.entries(FORMAT).sort((a,b) => {
        const distance = preset => sources.reduce((sum, item) => sum + Math.abs(Math.log((preset.width / preset.height) / item.ratio)), 0);
        return distance(a[1]) - distance(b[1]);
      })[0][0];
      const pageHeight = FORMAT[format].logicalHeight;
      const draft = {
        ...makeProject('Borrador · ' + (entry.title?.es || episodeId)), projectId, format, pageHeight, grid:false, archiveWorkspace:'baseline',
        // No published ID: this copy must never overwrite an archived comic.
        panels: sources.map(({src,ratio},index) => {
          const w = Math.min(LOGICAL_WIDTH, pageHeight * ratio), h = Math.min(pageHeight, LOGICAL_WIDTH / ratio);
          return { id:id(), archiveOrder:index+1, archiveSource:src, items:[{ id:id(), type:'image', name:'Viñeta original ' + (index + 1), src,
            x:(LOGICAL_WIDTH-w)/2, y:(pageHeight-h)/2, w, h, rotation:0, locked:true }] };
        })
      };
      validateEditableProject(draft);
      try {
        const result = await cloudFetch('/api/projects/' + encodeURIComponent(projectId), {
          method:'PUT', body:JSON.stringify(draft), headers:{'If-None-Match':'*','X-Mandarinita-Archive-Workspace':'1'}
        });
        try { storeRemoteProject(draft,result.etag,{persistLocal:true}); }
        catch { storeRemoteProject(draft,result.etag); }
      } catch (error) {
        if (error.status !== 412) throw error;
        const existing = await readRemoteProject(projectId);
        storeRemoteProject(existing.project,existing.etag);
      }
      setCloudStatus('Sincronización al día', 'ready');
      if ($('#editor-view').hidden && !document.querySelector('dialog[open]')) {
        await openProject(projectId);
        toast('Copia privada abierta. El episodio publicado no cambió.');
      }
    } catch (error) {
      const message = error instanceof Error && error.message ? error.message : 'No pude abrir el episodio. Puedes volver a intentarlo desde el lector.';
      setCloudStatus(message, 'error');
      toast(message);
    }
  }
  function newProject() {
    $('#new-content-dialog').showModal();
  }
  function updateEpisodeTemplateSummary() {
    const format = FORMAT[$('#episode-template-format').value];
    $('#episode-template-size').textContent = format ? `${format.width} × ${format.height} px` : '';
  }
  function createProjectFromTemplate({ format, count }) {
    state = makeProject('Episodio nuevo', 'episode');
    state.format = format;
    state.pageHeight = FORMAT[format].logicalHeight;
    state.panels = Array.from({length:count}, () => ({id:id(),items:[]}));
    undoStack = []; redoStack = [];
    try { saveProject(); showEditor(); } catch { showEditor(); toast('Este navegador no permitió guardar automáticamente. Descarga el .mandarinita.'); }
  }
  let pendingDesignType = 'design', changingMockup = false;
  function createContentDraft(type) {
    if(type==='episode'){
      $('#episode-template-form').reset();
      updateEpisodeTemplateSummary();
      $('#template-dialog').showModal();
      return;
    }
    if(type==='design'||type==='mockup') { changingMockup=false;pendingDesignType=type; describeDesignPicker(type==='mockup'); $$('.product-template-choice').forEach(button=>button.hidden=type!=='mockup'); $$('.design-template-card:not(.product-template-choice)').forEach(button=>button.hidden=type==='mockup'); $('#design-template-dialog').showModal(); return; }
    const presets={copy:{title:'Texto o copy nuevo',label:'Escribe el texto o copy aquí…'},banner:{title:'Banner nuevo',label:'Escribe el titular del banner…'},section:{title:'Sección web nueva',label:'Escribe el título de la sección…'}};
    const preset=presets[type]||presets.copy; state=makeProject(preset.title,type); state.panels=[{id:id(),items:[]}]; undoStack=[];redoStack=[];
    const item={id:id(),type:'text',name:preset.title,text:preset.label,x:80,y:105,w:440,h:150,fontSize:32,fontWeight:600,align:'center',color:'#292725',rotation:0,locked:false};state.panels[0].items.push(item);state.selected=item.id;
    try{saveProject();showEditor();}catch{showEditor();toast('Este navegador no permitió guardar automáticamente. Descarga el archivo editable.');}
  }
  async function duplicateProject(projectId) {
    try {
      let source=null;try{source=JSON.parse(localStorage.getItem(PROJECT_KEY(projectId))||'null');}catch{}
      if(!source){const latest=await readRemoteProject(projectId);source=latest.project;}
      const copy = normalizeProject({ ...source, projectId: id(), title: source.title + ' · copia', status:'draft', createdAt: Date.now(), updatedAt: Date.now() });
      ['publishedEpisodeId','episodeNumber','publicationKind','publishedAt','unpublishAt','publishTime','unpublishTime','archiveListHidden'].forEach(key => delete copy[key]);
      saveProject(copy); renderProjectList();
    } catch { toast('No pude duplicar ese proyecto.'); }
  }
  function requestDeleteProject(projectId) {
    const record = listProjects().find(p => p.id === projectId); if (!record) return;
    pendingDeleteId = projectId; $('#delete-title').textContent = `¿Borrar “${record.title}”?`; $('#delete-project-dialog').showModal();
  }
  function deleteProject(projectId) {
    localStorage.removeItem(PROJECT_KEY(projectId));
    localStorage.setItem(PROJECTS_KEY, JSON.stringify(listProjects().filter(p => p.id !== projectId)));
    if (cloudUser) cloudFetch(`/api/projects/${encodeURIComponent(projectId)}`, { method: 'DELETE' }).catch(() => toast('Se borró en este dispositivo; no pude borrar la copia en la nube.'));
    renderProjectList();
  }
  function captureState() { return JSON.parse(JSON.stringify(state)); }

  function overlaps(a, b, gap = 12) {
    return a.x < b.x + b.w + gap && a.x + a.w + gap > b.x && a.y < b.y + b.h + gap && a.y + a.h + gap > b.y;
  }
  function placeWithoutOverlap(width, height) {
    const columns = [24, 222, 420];
    const rows = [24, 204, 384, 564];
    const candidates = [];
    rows.forEach(y => columns.forEach(x => candidates.push({ x, y })));
    const fits = candidates.find(point => point.x + width <= LOGICAL_WIDTH && point.y + height <= state.pageHeight && currentPanel().items.every(item => !overlaps({ ...point, w: width, h: height }, item)));
    if (fits) return fits;
    const step = 22;
    for (let y = 22; y + height <= state.pageHeight; y += step) {
      for (let x = 22; x + width <= LOGICAL_WIDTH; x += step) {
        const point = { x, y };
        if (currentPanel().items.every(item => !overlaps({ ...point, w: width, h: height }, item))) return point;
      }
    }
    return { x: Math.max(0, (LOGICAL_WIDTH - width) / 2), y: Math.max(0, (state.pageHeight - height) / 2) };
  }
  const characterIdentity = {
    'Mando Mandarinita':'mando','Mandy Mandarinita':'mandy','Greg el Zanahorio':'greg','Limón Agrio':'limon-agrio',
    Aguacatelo:'aguacatelo',Morita:'morita','Sra. Pera':'sra-pera','Champi Ñón':'champi-ñon',
    'Los Cherrys':'los-cherrys','Don Guineo':'don-guineo','Don Pepino':'don-pepino',
    'Don Manzanillo':'don-manzanillo','Sandy la Sandía':'sandy','Superfreso':'superfreso'
  };
  const oldCharacterReviewIds = {'mando-espaldas-71-1':'mando','aguacatelo-funda-pan-80-1':'aguacatelo'};
  function characterFamilyOptions() {
    const result = new Map();
    for (const resource of people) {
      const name=resource.name,familyId=resource.characterId||characterIdentity[name]||name;
      const variants=(resource.variants||[resource]).map((variant,variantIndex)=>({
        name:variant.name||name,src:variant.src,resource,variantIndex,review:false
      }));
      result.set(familyId,{id:familyId,name,aliases:resource.aliases||[],category:'character',variants});
    }
    for (const resource of archiveCutouts) {
      if(resource.category!=='character'||!resource.approvedCutout||resource.partKey)continue;
      const familyId=resource.characterId||oldCharacterReviewIds[resource.id];
      if(!familyId)continue;
      const name=resource.characterName||resource.name.split(' · ')[0];
      const family=result.get(familyId)||{id:familyId,name,aliases:resource.aliases||[],category:'character',variants:[]};
      if(!family.variants.some(variant=>variant.src===resource.src)) family.variants.push({
        name:resource.variantName||resource.name.split(' · ').slice(1,-1).join(' · ')||resource.name,
        src:resource.src,resource,variantIndex:0,fromArchive:true
      });
      result.set(familyId,family);
    }
    return [...result.values()];
  }
  function resolveCharacterFamily(item) {
    if(item?.type!=='image'||item.partKey||item.characterTurn) return null;
    const source=String(item.originalSrc||item.src||'').replace(/^\//,'');
    const family=characterFamilyOptions().find(family=>
      family.id===item.characterFamilyId ||
      family.variants.some(variant=>variant.src.replace(/^\//,'')===source || variant.resource.name===item.resourceId) ||
      family.name===item.resourceId
    );
    if(!family)return null;
    return {...family,variants:[...family.variants,...savedCharacterVariants(item,family)]};
  }
  function savedCharacterVariants(item,family) {
    const known=new Set(family.variants.filter(variant=>!variant.saved).map(variant=>variant.src.replace(/^\//,'')));
    const saved=[];
    for (const variant of [...(Array.isArray(item.savedCharacterVariants)?item.savedCharacterVariants:[]),...(Array.isArray(item.variants)?item.variants:[])]) {
      const src=variant?.src;
      if(typeof src!=='string'||src.length>2_000_000||!(/^\/?assets\/[a-zA-Z0-9/_.-]+$/.test(src)&&!src.split('/').includes('..')||/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(src)))continue;
      const key=src.replace(/^\//,'');
      if(known.has(key))continue;
      known.add(key);
      saved.push({name:String(variant.name||'Pose guardada').slice(0,140),src,saved:true,variantIndex:0});
      if(saved.length>=24)break;
    }
    return saved;
  }
  // Private QA library: choose an approved original and explicitly insert one independent layer.
  const QA_LIBRARY_HOST='mandarinita-taller-qa.pages.dev';
  let qaLibraryAnchor=null,qaLibrarySession=0;
  function qaLibraryEligible(){
    return [QA_LIBRARY_HOST,'mandarinita.art'].includes(location.hostname)&&qaPrivateAuthorized&&Boolean(cloudUser)&&!cloudAuthExpired&&Boolean(state)&&!$('#editor-view').hidden&&state.status==='draft'&&!isClosingPanel(currentPanel());
  }
  function syncQaLibraryButton(){
    const button=$('#open-approved-library');if(button)button.hidden=!qaLibraryEligible();
    if(!qaLibraryEligible()&&$('#approved-library-dialog')?.open){qaLibrarySession++;$('#approved-library-dialog').close();}
  }
  async function openApprovedLibrary(){
    if(!qaLibraryEligible())return;
    settleInk();
    const panel=currentPanel(),anchor={projectId:state.projectId,panelId:panel.id};
    qaLibraryAnchor=anchor;const token=++qaLibrarySession;
    const dialog=$('#approved-library-dialog'),grid=$('#approved-library-results'),status=$('#approved-library-status'),search=$('#approved-library-search'),collection=$('#approved-library-category');
    $('#approved-library-destination').textContent='Añadir una capa independiente a la viñeta '+(state.active+1)+'.';
    grid.replaceChildren();status.textContent='Cargando biblioteca privada…';search.value='';collection.value='all';search.disabled=true;collection.disabled=true;dialog.showModal();
    try{
      const [bridge,response]=await Promise.all([import('/prototypes/character-library-bridge.mjs?v=1'),fetch('/prototypes/character-library-preview.json',{credentials:'same-origin',cache:'no-store'})]);
      if(!response.ok)throw Error('No hay acceso a la biblioteca privada.');
      const rows=bridge.buildApprovedLibrary(await response.json(),people,archiveCutouts);
      if(token!==qaLibrarySession||!dialog.open||!qaLibraryEligible()||qaLibraryAnchor!==anchor||!bridge.targetMatches(anchor,state,currentPanel()))return;
      search.disabled=false;collection.disabled=false;
      const renderRows=()=>{
        if(token!==qaLibrarySession||!dialog.open)return;
        const matches=bridge.filterLibrary(rows,collection.value,search.value);grid.replaceChildren();status.textContent=matches.length+' de '+rows.length+' recursos originales.';
        for(const row of matches){
          const card=document.createElement('article');card.className='approved-library-card';
          const thumb=document.createElement('div');thumb.className='approved-library-thumb';
          const image=document.createElement('img');image.src=row.src;image.alt='';image.loading='lazy';image.decoding='async';thumb.append(image);
          const name=document.createElement('strong');name.textContent=[row.masterName,row.label].filter(Boolean).join(' · ');
          const note=document.createElement('small');note.textContent=[row.kind==='pieza'?'Pieza aislada · no es pose':row.category==='object'?'Objeto':row.category==='background'?'Fondo':'Variante',row.sourceLabel||'Origen del episodio no documentado'].join(' · ');
          const button=document.createElement('button');button.type='button';button.className='button primary';button.textContent='Añadir a viñeta '+(state.active+1);button.setAttribute('aria-label','Añadir '+name.textContent+' a viñeta '+(state.active+1));
          button.onclick=async()=>{
            if(token!==qaLibrarySession||!dialog.open||!qaLibraryEligible()||qaLibraryAnchor!==anchor||!bridge.targetMatches(anchor,state,currentPanel())){status.textContent='Cambió la viñeta o la sesión. Cierra y vuelve a abrir la biblioteca.';return;}
            const expectedOwner={login:cloudUser.login,email:cloudUser.email};button.disabled=true;
            // Revalidate the server-side owner session, not merely the cached login.
            try{
              const session=await cloudFetch('/api/auth/session');
              if(session.canUsePrivateTaller!==true||session.user?.login!==expectedOwner.login||session.user?.email!==expectedOwner.email)throw Error('Sesión no autorizada');
            }catch{if(dialog.open&&token===qaLibrarySession){status.textContent='La sesión no pudo verificarse. Reconecta GitHub y vuelve a intentar.';button.disabled=false;}return;}
            if(token!==qaLibrarySession||!dialog.open||!qaLibraryEligible()||qaLibraryAnchor!==anchor||!bridge.targetMatches(anchor,state,currentPanel())||cloudUser.login!==expectedOwner.login||cloudUser.email!==expectedOwner.email)return;
            // The exact existing resource object is passed through the normal editor path.
            let familyChoice=null;
            if(row.category==='character'&&row.kind!=='pieza'){
              const family=characterFamilyOptions().find(x=>x.variants.some(v=>v.resource===row.resource&&v.variantIndex===row.variantIndex&&v.src.replace(/^\//,'')===row.metadata.sourcePath));
              const option=family?.variants.find(v=>v.resource===row.resource&&v.variantIndex===row.variantIndex&&v.src.replace(/^\//,'')===row.metadata.sourcePath);
              if(!family||!option){status.textContent='No se pudo confirmar esta variante aprobada.';button.disabled=false;return;}familyChoice={family,option};
            }
            dialog.close();qaLibrarySession++;qaLibraryAnchor=null;
            addResource(row.resource,row.variantIndex,null,familyChoice,row.metadata);
            toast('Recorte original añadido como capa independiente.');
          };
          card.append(thumb,name,note);
          if(row.note){const detail=document.createElement('small');detail.textContent=row.note;card.append(detail);}
          card.append(button);grid.append(card);
        }
      };
      search.oninput=renderRows;collection.onchange=renderRows;renderRows();search.focus();
    }catch(error){if(token===qaLibrarySession&&dialog.open)status.textContent='No se pudo verificar la biblioteca privada. Cierra y vuelve a intentar.';}
  }
  function preserveLibraryReference(item,nextSrc){
    if(item.libraryRef&&String(nextSrc||'').replace(/^\//,'')!==item.libraryRef.sourcePath)delete item.libraryRef;
  }
  function sourceFromArchive(resource) {
    return {kind:'episode-crop',panel:resource.source,episodeNumber:resource.episodeNumber,panelOrder:resource.panelOrder,assetId:resource.id};
  }
  function applyCharacterArtwork(item,family,option) {
    const wasName=item.name;
    const previous=resolveCharacterFamily(item);
    if(!wasName||wasName===item.resourceId||wasName===previous?.name) item.name=family.name;
    if(previous?.id===family.id) {
      const saved=savedCharacterVariants(item,family);
      if(saved.length) item.savedCharacterVariants=saved.map(({name,src})=>({name,src}));
    } else delete item.savedCharacterVariants;
    preserveLibraryReference(item,option.src);
    item.src=option.src;item.resourceId=family.name;item.characterFamilyId=family.id;
    item.category='character';item.aliases=family.aliases;item.variantName=option.name;
    item.variants=option.fromArchive||option.saved?null:option.resource.variants||null;
    item.variantIndex=option.variantIndex;
    // Background removal belongs to the old image, not the new artwork.
    if(backgroundPickerItemId===item.id)clearBackgroundPicker();
    delete item.originalSrc;delete item.backgroundSample;
    delete item.reviewSource;
    if(option.fromArchive) item.assetSource=sourceFromArchive(option.resource);else delete item.assetSource;
  }
  function addResource(resource, variantIndex = 0, position = null, familyChoice = null, librarySelection = null) {
    const fromArchive = archiveBySource.get(resource.src)===resource;
    if (!resource.approvedCutout) { toast(resource.note || 'Este archivo es una referencia de escena, no un componente aislado.'); return; }
    const variant = resource.variants?.[variantIndex] || resource;
    const isSticker = variant.src.includes('sticker-pack');
    const scenery = fromArchive && resource.category === 'background';
    let width = isSticker ? 130 : 150;
    let height = isSticker ? 130 : 160;
    if (resource.aspect) {
      width=Math.round(Math.min(215,150*resource.aspect));
      height=Math.round(width/resource.aspect);
    }
    if (fromArchive) {
      const fit = Math.min((scenery ? LOGICAL_WIDTH : 170) / resource.width, (scenery ? state.pageHeight : 175) / resource.height);
      width = Math.round(resource.width * fit);
      height = Math.round(resource.height * fit);
    }
    const pos = position ? {
      x:Math.max(0,Math.min(LOGICAL_WIDTH-width,position.x-width/2)),
      y:Math.max(0,Math.min(state.pageHeight-height,position.y-height/2))
    } : scenery ? {x:(LOGICAL_WIDTH-width)/2,y:resource.placementHint==='bottom'?state.pageHeight-height:0} : placeWithoutOverlap(width,height);
    snapshot();
    const item = { id: id(), type: 'image', name: resource.name, resourceId: resource.name, category: resource.category, aliases: resource.aliases || [], src: variant.src, variants: resource.variants || null, variantIndex, x: pos.x, y: pos.y, w: width, h: height, rotation: 0, locked: false };
    if(resource.qaBrandVariant){item.resourceId=resource.id;item.brandVariantId=resource.id;item.brandInk=resource.ink;}
    if (fromArchive) item.assetSource=sourceFromArchive(resource);
    if (fromArchive && resource.partKey) { item.partKey=resource.partKey; item.characterTarget=resource.characterId; item.templateVariant=resource.variantName; }
    if (familyChoice) applyCharacterArtwork(item,familyChoice.family,familyChoice.option);
    if(librarySelection&&String(item.src).replace(/^\//,'')===librarySelection.sourcePath)item.libraryRef=JSON.parse(JSON.stringify(librarySelection));
    const items = currentPanel().items;
    if (scenery) {
      const firstArtwork = items.findIndex(entry => !entry.mockupOnly && !entry.graphicTemplate && !entry.locked);
      items.splice(firstArtwork < 0 ? items.length : firstArtwork, 0, item);
    } else items.push(item);
    selectItem(item.id); commit();

  }
  function dropResourceAt(resource, panelIndex, boardCanvas, clientX, clientY) {
    const pose=episodeCanvasPose(boardCanvas);
    if(!pose.visible)return;
    const point=episodeCanvasPoint({clientX,clientY},boardCanvas,pose);
    setActivePanel(panelIndex, true);
    if (resource.customTemplate) insertCustomComponent(resource.component, point);
    else if(resource.characterFamily) {
      const option=resource.selectedOption;
      addResource(option.resource,option.variantIndex,point,{family:resource,option});
    } else addResource(resource,resource.searchVariant||0,point);
  }
  const SPEECH_COMPONENTS = {
    dialogue: ['Diálogo', 'bubble'],
    thought: ['Pensamiento', 'bubbleThought'],
    narration: ['Narración', 'bubbleNarration'],
    shout: ['Voz fuerte', 'bubbleShout'],
    sfx: ['Efecto', 'bubbleSound']
  };
  const SPEECH_DRAG_TYPE = 'application/x-mandarinita-speech';

  function addBubble(kind = 'dialogue', point = null) {
    if (!Object.hasOwn(SPEECH_COMPONENTS, kind)) return;
    const size = kind === 'sfx' ? { w: 210, h: 110 } : kind === 'narration' ? { w: 230, h: 105 } : { w: 210, h: 105 };
    const pos = point ? {
      x: Math.round(Math.min(Math.max(0, point.x - size.w / 2), LOGICAL_WIDTH - size.w)),
      y: Math.round(Math.min(Math.max(0, point.y - size.h / 2), state.pageHeight - size.h))
    } : placeWithoutOverlap(size.w, size.h);
    snapshot();
    const item = { id: id(), type: 'bubble', kind, name: kind === 'sfx' ? 'Efecto de sonido' : `Globo · ${SPEECH_COMPONENTS[kind][0]}`, text: kind === 'sfx' ? 'POW!' : '', ...pos, ...size, fontSize: kind === 'sfx' ? 42 : kind === 'shout' ? 24 : 17, align: 'center', shape:'auto', bubbleGeometry:'contour', tail: ['dialogue', 'shout', 'thought'].includes(kind), tailAngle: 90, tailLength: 34, actionStyle: 'raised', bubbleHeightFloor: size.h, locked: false };
    currentPanel().items.push(item); selectItem(item.id); commit();
  }
  const TEXT_STYLES={"comic":{"fontFamily":"Comic Neue","fontSize":34,"fontWeight":700,"color":"#302d2a"},"comic-light":{"fontFamily":"Comic Neue","fontSize":34,"fontWeight":400,"color":"#302d2a"},"bangers":{"fontFamily":"Bangers","fontSize":47,"fontWeight":400,"color":"#302d2a"},"lilita":{"fontFamily":"Lilita One","fontSize":42,"fontWeight":400,"color":"#607D3B"},"fredoka":{"fontFamily":"Fredoka","fontSize":32,"fontWeight":600,"color":"#282522"},"baloo":{"fontFamily":"Baloo 2","fontSize":38,"fontWeight":700,"color":"#282522"},"arc":{"fontFamily":"Comic Neue","fontSize":38,"fontWeight":700,"color":"#F87209","textCurve":34},"fredoka-light":{"fontFamily":"Fredoka","fontSize":30,"fontWeight":400,"color":"#282522"},"baloo-light":{"fontFamily":"Baloo 2","fontSize":32,"fontWeight":400,"color":"#282522"},"worksans":{"fontFamily":"Work Sans","fontSize":29,"fontWeight":400,"color":"#302d2a"},"worksans-bold":{"fontFamily":"Work Sans","fontSize":35,"fontWeight":700,"color":"#302d2a"}};
  function addTextBlock(text='Escribe aquí…',styleKey='fredoka') {
    const style=TEXT_STYLES[styleKey]||TEXT_STYLES.fredoka;const pos=placeWithoutOverlap(360,110);snapshot();const item={id:id(),type:'text',name:'Texto',text,x:pos.x,y:pos.y,w:360,h:110,...style,align:'center',rotation:0,locked:false};currentPanel().items.push(item);selectItem(item.id);commit();
  }
  function shapeColor(value,fallback) {
    return typeof value==='string' && /^#[a-f0-9]{6}$/i.test(value) ? value : fallback;
  }
  function shapeValue(value,fallback,min=0) {
    return Number.isFinite(value) && value>=min ? value : fallback;
  }
  function polygonSides(value) {
    return Number.isInteger(value)&&value>=3&&value<=12 ? value : 0;
  }
  function polygonShapeName(sides) {
    return ({3:'Triángulo',5:'Pentágono',6:'Hexágono'}[sides]||'Polígono de '+sides+' lados');
  }
  function shapePolygonPoints(sides,w,h) {
    const angle = sides===6 ? 0 : -Math.PI/2;
    const unit=Array.from({length:sides},(_,index)=>{
      const a=angle+2*Math.PI*index/sides;return [Math.cos(a),Math.sin(a)];
    });
    const xs=unit.map(([x])=>x),ys=unit.map(([,y])=>y);
    const left=Math.min(...xs),top=Math.min(...ys),dx=Math.max(...xs)-left,dy=Math.max(...ys)-top;
    return unit.map(([x,y])=>[(x-left)/dx*w,(y-top)/dy*h]);
  }
  function shapePolygonMarkupPoints(item,w,h) {
    return shapePolygonPoints(polygonSides(item.shapeSides)||3,w,h)
      .map(([x,y])=>x+','+y).join(' ');
  }
  function updateShapePolygon(element,item) {
    if(item.shapeKind!=='polygon')return;
    const node=element.querySelector('.shape-layer-art > polygon');
    if(!node)return;
    const {w,h}=shapeAppearance(item);
    const points=shapePolygonMarkupPoints(item,w,h);
    if(node.getAttribute('points')!==points)node.setAttribute('points',points);
  }
  function shapeAppearance(item) {
    const w=shapeValue(item.w,1,Number.EPSILON),h=shapeValue(item.h,1,Number.EPSILON);
    const line=item.shapeKind==='line';
    const radius=Math.min(shapeValue(item.cornerRadius,0),w/2,h/2);
    return { w,h,line,radius, fill:line||item.shapeFillEnabled===false?'none':shapeColor(item.fillColor,'#FFC928'),
      stroke:shapeColor(item.strokeColor,'#302D2A'), width:shapeValue(item.strokeWidth,line?5:2,line ? .1 : 0) };
  }
  function shapeMarkup(item,relative=false) {
    const {w,h,line,fill,stroke,width,radius}=shapeAppearance(item);
    const outline=`stroke="${stroke}" stroke-width="${width}"`;
    if (line) return `<line x1="0" y1="${relative?'50%':h/2}" x2="${relative?'100%':w}" y2="${relative?'50%':h/2}" ${outline} stroke-linecap="round"/>`;
    if(item.shapeKind==='polygon')return `<polygon points="${shapePolygonMarkupPoints(item,w,h)}" ${outline} stroke-linejoin="round" fill="${fill}"/>`;
    // SVG automatically limits rx to half the current display box while the user drags.
    const round=relative?shapeValue(item.cornerRadius,0):radius;
    return `<rect x="0" y="0" width="${relative?'100%':w}" height="${relative?'100%':h}" rx="${round}" ${outline} fill="${fill}"/>`;
  }
  function paintShape(ctx,item) {
    const {w,h,line,fill,stroke,width,radius}=shapeAppearance(item);
    ctx.strokeStyle=stroke;
    if(line){
      ctx.beginPath();ctx.moveTo(-w/2,0);ctx.lineTo(w/2,0);ctx.lineCap='round';ctx.lineWidth=width;ctx.stroke();
    }else{
      if(item.shapeKind==='polygon'){
        const points=shapePolygonPoints(polygonSides(item.shapeSides)||3,w,h);
        ctx.beginPath();
        points.forEach(([x,y],i)=>i===0?ctx.moveTo(x-w/2,y-h/2):ctx.lineTo(x-w/2,y-h/2));
        ctx.closePath();ctx.lineJoin='round';
      }else{
        roundedRect(ctx,-w/2,-h/2,w,h,radius);
      }
      if(fill!=='none'){ctx.fillStyle=fill;ctx.fill();}
      if(width>0){ctx.lineWidth=width;ctx.stroke();}
    }
  }
  function addShape(kind,radius=0,sides=0) {
    const polygon=kind==='polygon',line=kind==='line';
    if(!line&&kind!=='rect'&&(!polygon||!polygonSides(sides)))return;
    const [w,h]=line?[210,28]:polygon?(sides===5?[152,145]:[165,143]):[180,110];
    const pos=placeWithoutOverlap(w,h);
    const name=line?'Línea':polygon?polygonShapeName(sides):(radius?'Rectángulo redondeado':'Rectángulo');
    snapshot();
    const item={id:id(),type:'shape',shapeKind:kind,name,...pos,w,h,
      ...(polygon?{shapeSides:sides}:{cornerRadius:radius}),shapeFillEnabled:!line,
      fillColor:'#FFC928',strokeColor:'#302D2A',strokeWidth:line?5:2,rotation:0,locked:false};
    currentPanel().items.push(item);selectItem(item.id);commit();
  }
  function updateCurvedTextElement(item,element){
    let svg=element.querySelector('.curved-text-preview');
    if(!item.textCurve){svg?.remove();element.classList.remove('curved-text');return;}
    if(!svg){svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.classList.add('curved-text-preview');svg.setAttribute('aria-hidden','true');element.prepend(svg);}
    svg.setAttribute('viewBox',`0 0 ${item.w} ${item.h}`);svg.replaceChildren();
    const defs=document.createElementNS('http://www.w3.org/2000/svg','defs'),path=document.createElementNS('http://www.w3.org/2000/svg','path'),pathId=`curve-${item.id.replace(/[^a-zA-Z0-9_-]/g,'')}`;
    const baseline=item.h*.58,amount=(Number(item.textCurve)||0)*textBoxScale(item);path.id=pathId;path.setAttribute('d',`M 4 ${baseline} Q ${item.w/2} ${baseline-amount*1.8} ${item.w-4} ${baseline}`);defs.append(path);svg.append(defs);
    const text=document.createElementNS('http://www.w3.org/2000/svg','text'),textPath=document.createElementNS('http://www.w3.org/2000/svg','textPath');textPath.setAttribute('href',`#${pathId}`);textPath.setAttribute('startOffset','50%');textPath.setAttribute('text-anchor','middle');textPath.textContent=String(item.text||'');text.setAttribute('font-family',item.fontFamily||'Comic Neue');text.setAttribute('font-size',(item.fontSize||34)*textBoxScale(item));text.setAttribute('font-weight',item.fontWeight||700);text.setAttribute('fill',item.color||'#302d2a');text.append(textPath);svg.append(text);element.classList.add('curved-text');
  }
  const PRODUCT_NAMES = {shirt:'Camiseta',tote:'Tote bag',mug:'Taza',hoodie:'Hoodie',notebook:'Libreta',planner:'Agenda',calendar:'Calendario (portada)',pin:'Pin',sticker:'Sticker digital'};
  function activePrintProduct() {
    if (Object.hasOwn(PRODUCT_NAMES,state.printProduct)) return state.printProduct;
    return /taza/i.test(state.title) ? 'mug' : /tote/i.test(state.title) ? 'tote' : 'shirt';
  }
  function describeDesignPicker(product) {
    $('#design-template-title').textContent = product ? '¿En qué vas a imprimir?' : 'Empieza con una composición';
    $('#design-template-description').textContent = product
      ? 'Dibuja sobre el arte transparente. La simulación del producto se abre aparte.'
      : 'El texto, las imágenes y la composición quedan en capas editables.';
  }
  function createDesignProject(key){
    const product=Object.hasOwn(PRODUCT_NAMES,key);
    const names={post:'Post Mandarinita',story:'Post vertical',promo:'Anuncio de producto',quote:'Frase destacada'};
    const format=key==='mug'?'web':['shirt','story','hoodie','notebook','planner'].includes(key)?'portrait':'square';
    state=makeProject(product?`Arte para ${PRODUCT_NAMES[key].toLowerCase()}`:names[key]||'Diseño nuevo',product?'mockup':'design');
    state.format=format;state.pageHeight=FORMAT[format].logicalHeight;
    const background={post:'#FFF8EC',story:'#F4CB65',promo:'#FFF8EC',quote:'#F3EEE1'};
    state.panels=[{id:id(),...(product?{}:{backgroundColor:background[key]||'#FFF8EC'}),items:[]}];
    state.grid=false;undoStack=[];redoStack=[];
    if (product) { state.printProduct=key;state.mockupPreview=false; }
    const addImage=(name,src,x,y,w,h)=>currentPanel().items.push({id:id(),type:'image',name,src,x,y,w,h,rotation:0,locked:false});
    const logo=(x,y,w)=>addImage('Logotipo oficial','/assets/mandarinita-logo.svg',x,y,w,Math.round(w*.40));
    const addText=(name,text,x,y,w,h,fontSize,fontFamily,color='#302D2A',fontWeight=700,align='left')=>{
      const item={id:id(),type:'text',name,text,x,y,w,h,fontSize,fontFamily,color,fontWeight,align,rotation:0,locked:false};
      currentPanel().items.push(item); return item;
    };
    let selected;
    if (product) {
      const height=state.pageHeight;
      addImage('Mando Mandarinita','/assets/characters/mando-transparent.webp',154,Math.round(height*.17),292,Math.round(height*.54));
      logo(232,Math.round(height*.78),136);
    } else if (key==='quote') {
      logo(230,32,140);
      addText('Antetítulo','PARA LEER DESPACIO',90,104,420,32,18,'Work Sans','#38542E',600,'center');
      addText('Comillas','“',245,145,110,74,100,'Fredoka','#A8522B',600,'center');
      selected=addText('Frase · línea uno','Hay días que piden',40,231,520,70,49,'Fredoka','#302D2A',500,'center');
      addText('Frase · énfasis','una pausa.',40,304,520,108,80,'Fredoka','#38542E',600,'center');
      addText('Texto de apoyo','Y eso también está bien.',65,440,470,62,30,'Comic Neue','#302D2A',700,'center');
      addText('Firma','MANDARINITA.ART',100,548,400,28,17,'Work Sans','#38542E',600,'center');
    } else if (key==='story') {
      logo(40,32,135);
      addText('Antetítulo','GAJITOS · DÍA A DÍA',40,112,520,34,18,'Work Sans','#302D2A',700);
      selected=addText('Titular · línea uno','NO TODO',40,155,520,118,100,'Bangers','#302D2A',400);
      addText('Titular · línea dos','es urgente.',40,280,520,95,72,'Fredoka','#38542E',600);
      addText('Texto de apoyo','A veces basta\nrespirar.',45,410,270,123,34,'Comic Neue','#302D2A');
      addImage('Morita','/assets/characters/morita-carrera-episodio-59-3.png',300,454,270,204);
      addText('Firma','MANDARINITA.ART',45,692,510,30,19,'Work Sans','#302D2A',600);
    } else if (key==='promo') {
      logo(43,37,145);
      addImage('Mandy Mandarinita','/assets/characters/mandy-transparent.webp',306,210,258,280);
      selected=addText('Titular','Va para\ntu casa.',43,142,280,150,62,'Comic Neue');
      addText('Detalles','Nombre del producto\nRD$ 0.00',46,350,256,88,27,'Comic Neue','#55504D');
      addText('Llamada','Ver en la tienda',46,514,440,48,29,'Fredoka','#38542E',600);
    } else {
      logo(40,30,134);
      addText('Antetítulo','GAJITOS · HUMOR COTIDIANO',40,95,520,32,17,'Work Sans','#38542E',700);
      selected=addText('Titular','¡Ya casi!',40,129,520,108,91,'Fredoka','#302D2A',600);
      addText('Remate','DIJO NADIE.',40,245,520,110,94,'Bangers','#38542E',400);
      addText('Texto de apoyo','Cinco minutos\nmás.',43,392,255,100,36,'Comic Neue','#302D2A');
      addImage('Mando Mandarinita','/assets/characters/mando-transparent.webp',321,356,222,230);
      addText('Firma','MANDARINITA.ART',43,550,270,28,17,'Work Sans','#38542E',600);
    }
    state.selected=selected?.id||null;
    try{saveProject();showEditor();toast(product?'Arte editable listo. Abre la simulación para revisar el producto y preparar el archivo.':'Plantilla lista. Puedes cambiar el texto, las imágenes y las capas.');}
    catch{showEditor();toast('El borrador no se guardó automáticamente. Descarga el archivo editable.');}
  }
  function changeProductMockup(key){
    if(!Object.hasOwn(PRODUCT_NAMES,key))return;
    snapshot();state.printProduct=key;state.mockupPreview=false;commit();
    toast(`Simulación de ${PRODUCT_NAMES[key].toLowerCase()} seleccionada. El arte no cambió.`);
  }

  let productPreviewVersion=0;
  function setPrintFormSize() {
    const widthMm=Number($('#print-width').value)*10,heightMm=Number($('#print-height').value)*10,dpi=Number($('#print-dpi').value);
    const validInputs=['#print-width','#print-height','#print-dpi'].every(selector=>$(selector).validity.valid);
    const width=Math.round(widthMm*dpi/25.4),height=Math.round(heightMm*dpi/25.4);
    const valid=validInputs&&[widthMm,heightMm,width,height].every(value=>Number.isFinite(value)&&value>0)&&width<=8192&&height<=8192&&width*height<=25000000;
    const pixels=$('#print-resolution');
    const ratioDiff=valid&&Math.abs(width/height/(LOGICAL_WIDTH/state.pageHeight)-1)>.015;
    pixels.textContent=valid ? `${width} × ${height} px · ${dpi} ppp${ratioDiff?' · Se centrará sin estirar.':''}`
      : width>8192||height>8192||width*height>25000000 ? 'Tamaño demasiado grande para el navegador. Reduce el área o los ppp.' : 'Introduce el ancho y alto que te dio tu imprenta.';
    $('#print-png').disabled=$('#print-svg').disabled=!valid||$('#print-product-dialog').dataset.busy==='true';
    return valid ? {widthMm,heightMm,dpi,width,height} : null;
  }
  async function openPrintProduct(){
    const dialog=$('#print-product-dialog'),product=activePrintProduct(),version=++productPreviewVersion;
    const settings=state.printSettingsByProduct?.[product]||{};
    $('#print-product-title').textContent=PRODUCT_NAMES[product];
    const digital=product==='sticker';$('#print-sticker').hidden=!digital;$('#print-size-controls').hidden=digital;$('#print-note').hidden=digital;$('#print-settings-help').textContent=digital?'WebP estático y transparente de 512 × 512, preparado para importación manual en una herramienta de stickers.':'Usa las medidas exactas del área que te indique tu imprenta. La foto no se incluye en el archivo.';
    $('#print-product-scene').dataset.product=product;
    $('#print-toggle-art').hidden=!currentPanel().items.some(item=>item.mockupOnly);
    $('#print-toggle-art').textContent=state.mockupPreview===false?'Mostrar la guía antigua al cerrar':'Ocultar la guía antigua al cerrar';
    $('#print-width').value=settings.widthMm>0?settings.widthMm/10:'';
    $('#print-height').value=settings.heightMm>0?settings.heightMm/10:'';
    $('#print-dpi').value=[150,300,600].includes(settings.dpi)?settings.dpi:300;
    $('#print-product-status').textContent='Preparando la simulación…';
    $('#print-scene-art').replaceChildren();
    setPrintFormSize();
    if(digital)$('#print-sticker').disabled=false;
    dialog.showModal();
    try {
      const art=await renderPanelPng(currentPanel(),state.active,'image/png',{artwork:{width:480,height:Math.round(480*state.pageHeight/LOGICAL_WIDTH)}});
      const engine=await import('/merch-surface.js?v=2');const ready=engine.PHOTO[product]?await engine.photoAvailable(product):false;
      if(dialog.open&&version===productPreviewVersion){const root=engine.createScene();const color=Object.keys(engine.PRODUCTS[product].colors)[0],zone=engine.setupProduct(root,product,color,ready);root.querySelector('#drag-layer').remove();root.querySelector('#print-zone').style.display='none';engine.addArtwork(root,art.toDataURL('image/png'),zone);engine.applySurface(root,product,zone,color,ready);$('#print-scene-art').append(root);$('#print-product-status').textContent=ready?'Simulación de frente: fotografía base simulada.':digital?'Vista orientativa del sticker (se exporta únicamente el arte).':'Boceto de producto, pendiente de foto real de proveedor.';}
    } catch { if(dialog.open&&version===productPreviewVersion)$('#print-product-status').textContent='La simulación no pudo cargar algún recurso. Revisa las imágenes del arte.'; }
  }
  async function savePrintSticker(){
    const dialog=$('#print-product-dialog'),status=$('#print-product-status'),button=$('#print-sticker');if(activePrintProduct()!=='sticker'||dialog.dataset.busy==='true')return;
    dialog.dataset.busy='true';button.disabled=true;status.textContent='Preparando sticker…';
    try{const engine=await import('/merch-surface.js?v=2');const canvas=await renderPanelPng(currentPanel(),state.active,'image/png',{artwork:{width:512,height:512}});const blob=await engine.exportStickerCanvas(canvas);download(blob,`${slugify(state.title||'mandarinita')||'mandarinita'}-sticker.webp`);status.textContent='WebP 512 × 512 listo para importación manual. No se instaló en WhatsApp.';}
    catch(error){status.textContent=error.message||'No pude exportar el sticker.';}finally{delete dialog.dataset.busy;button.disabled=false;}
  }
  async function savePrintArtwork(type) {
    const size=setPrintFormSize();
    if(!size)return;
    const dialog=$('#print-product-dialog'),status=$('#print-product-status');
    dialog.dataset.busy='true';setPrintFormSize();status.textContent='Preparando el archivo…';
    try {
      const name=slugify(state.title||'mandarinita')||'mandarinita';
      if(type==='svg') {
        const svg=await renderPanelSvg(currentPanel(),size);
        download(new Blob([svg],{type:'image/svg+xml;charset=utf-8'}),`${name}-arte.svg`);
        status.textContent='SVG descargado sin la simulación. El texto se conserva editable; acuerda con la imprenta si lo necesita en curvas.';
      } else {
        const artwork={...size,lowResolution:0},canvas=await renderPanelPng(currentPanel(),state.active,'image/png',{artwork});
        const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
        if(!blob)throw new Error('No pude generar el PNG en este navegador.');
        const bytes=new Uint8Array(await blob.arrayBuffer());
        const chunk=new Uint8Array(21),view=new DataView(chunk.buffer);
        view.setUint32(0,9);chunk.set([112,72,89,115],4);
        const pixelsPerMeter=Math.round(size.dpi/.0254);
        view.setUint32(8,pixelsPerMeter);view.setUint32(12,pixelsPerMeter);chunk[16]=1;
        view.setUint32(17,crc32(chunk.subarray(4,17)));
        // Insert after IHDR, replacing any density already supplied by the browser.
        let phys=null;
        for(let offset=8;offset+12<=bytes.length;){
          const length=new DataView(bytes.buffer,offset,4).getUint32(0),end=offset+length+12;
          if(end>bytes.length)break;
          if(bytes[offset+4]===112&&bytes[offset+5]===72&&bytes[offset+6]===89&&bytes[offset+7]===115){phys=[offset,end];break;}
          offset=end;
        }
        const body=phys?[bytes.subarray(33,phys[0]),bytes.subarray(phys[1])]:[bytes.subarray(33)];
        download(new Blob([bytes.subarray(0,33),chunk,...body],{type:'image/png'}),`${name}-${size.dpi}ppp.png`);
        status.textContent=artwork.lowResolution
          ? `PNG descargado. ${artwork.lowResolution} imagen(es) de origen tienen menos resolución que la indicada: no ganan detalle al ampliar.`
          : 'PNG transparente descargado con las medidas indicadas.';
      }
      const settings={widthMm:size.widthMm,heightMm:size.heightMm,dpi:size.dpi};
      state.printSettingsByProduct={...state.printSettingsByProduct,[activePrintProduct()]:settings};
      autosave();
    } catch(error) { status.textContent=error.message||'No pude preparar el arte.'; }
    finally { delete dialog.dataset.busy;setPrintFormSize(); }
  }
  const bubbleTailStyles = new Set(['classic','straight','curved','serpentine']);
  const bubbleTailStyle = item => bubbleTailStyles.has(item.tailStyle) ? item.tailStyle : 'classic';
  const bubbleHasStrokeTail = item => ['dialogue','shout'].includes(item.kind);
  function bubbleTailLength(item) {
    const value=Number(item.tailLength??34);
    return Number.isFinite(value)?Math.max(0,Math.min(850,value)):34;
  }
  function bubbleTailCurveValue(item) {
    const value=Number(item.tailCurve??(bubbleTailStyle(item)==='serpentine'?72:48));
    return Number.isFinite(value)?Math.max(-100,Math.min(100,value)):0;
  }
  function bubbleTailCurveLabel(item) {
    const value=bubbleTailCurveValue(item);
    return value>0?'+'+value:String(value);
  }
  const maxBubbleTails=4;
  // Keep the first tail in the original fields so old files keep their shape.
  const extraBubbleTails=item=>Array.isArray(item.extraTails)
    ? item.extraTails.filter(tail=>tail&&Number.isFinite(tail.tailAngle)).slice(0,maxBubbleTails-1) : [];
  const bubbleTailSelection=new WeakMap();
  function bubbleTailControls(item) {
    if(!['dialogue','thought','shout'].includes(item.kind))return '';
    const wrap=(content)=>'<div class="field">'+content+'</div>';
    const solid=bubbleHasStrokeTail(item),tails=[item,...(solid?extraBubbleTails(item):[])];
    const index=Math.min(bubbleTailSelection.get(item)||0,tails.length-1), selected=tails[index];
    const style=bubbleTailStyle(selected),angle=Number(selected.tailAngle??90),length=bubbleTailLength(selected);
    const maxLength=Math.max(length,solid?(style==='serpentine'?600:style==='curved'?360:180):90);
    let html='<label class="check-field"><input id="p-tail" type="checkbox" '+(item.tail?'checked':'')+'> '+(solid?'Cola del globo':'Burbujas de pensamiento')+'</label>';
    if(!item.tail)return html;
    if(solid){
      html+=wrap(`<div class="bubble-tail-actions"><button id="p-tail-add" type="button" ${tails.length>=maxBubbleTails?'disabled':''}>${svgIcon('plus')} Añadir cola</button>${tails.length>1?'<button id="p-tail-remove" type="button">Quitar esta cola</button>':''}</div>`);
      if(tails.length>1)html+=wrap(`<label for="p-tail-select">Cola que estás editando</label><select id="p-tail-select">${tails.map((_,i)=>`<option value="${i}"${i===index?' selected':''}>Cola ${i+1}</option>`).join('')}</select>`);
      const labels=[['classic','Clásica'],['straight','Recta'],['curved','Curva'],['serpentine','Serpenteante']];
      const options=labels.map(([value,label])=>'<option value="'+value+'"'+(style===value?' selected':'')+'>'+label+'</option>').join('');
      html+=wrap('<label for="p-tail-style">Trazo de la cola</label><select id="p-tail-style">'+options+'</select>');
    }
    html+=wrap('<label for="p-tail-angle">Dirección de la cola</label><input id="p-tail-angle" type="range" min="-180" max="180" value="'+(Number.isFinite(angle)?angle:90)+'">');
    html+=wrap('<label for="p-tail-length">Largo de la cola</label><input id="p-tail-length" type="range" min="16" max="'+maxLength+'" value="'+length+'">');
    if(solid&&['curved','serpentine'].includes(style)){
      html+=wrap('<label for="p-tail-curve">Curvatura de la cola <output id="p-tail-curve-value" for="p-tail-curve">'+bubbleTailCurveLabel(selected)+'</output></label><input id="p-tail-curve" type="range" min="-100" max="100" value="'+bubbleTailCurveValue(selected)+'">');
    }
    return html;
  }
  function thoughtDots(item) {
    const angle=(item.tailAngle??90)*Math.PI/180, ux=Math.cos(angle), uy=Math.sin(angle);
    const start = item.bubbleGeometry === 'contour'
      ? 1 / Math.hypot(ux / (item.w*.48), uy / (item.h*.46))
      : Math.max(item.w,item.h)*.46;
    return [14,9,5].map((diameter,index) => {
      const distance=start+(item.tailLength??34)*textBoxScale(item)*[.32,.64,.91][index];
      return { x:ux*distance, y:uy*distance, radius:diameter/2*textBoxScale(item) };
    });
  }
  function updateBubbleAccessories(item, element) {
    element.style.setProperty('--manual-bubble-stroke',String(3*textBoxScale(item)));
    element.querySelectorAll('.bubble-tail-svg,.thought-dot').forEach(node => node.remove());
    if (item.kind === 'sfx') return;
    if(item.kind==='thought'&&item.tail)thoughtDots(item).forEach(({x,y,radius})=>{
      const dot=document.createElement('span'); dot.className='thought-dot';
      dot.style.borderWidth=`${1.5*textBoxScale(item)}px`;dot.style.width=`${radius*2}px`;dot.style.height=`${radius*2}px`;dot.style.left=`${item.w/2+x-radius}px`;dot.style.top=`${item.h/2+y-radius}px`;element.append(dot);
    });
    const svg = document.createElementNS('http://www.w3.org/2000/svg','svg'); svg.classList.add('bubble-tail-svg'); svg.setAttribute('viewBox',`0 0 ${item.w} ${item.h}`); svg.setAttribute('aria-hidden','true');
    const path=document.createElementNS('http://www.w3.org/2000/svg','path');path.setAttribute('d',organicBubblePath(item.w,item.h,item));path.setAttribute('fill',item.kind==='narration'?'#fff5df':'#fff');path.setAttribute('stroke','#302d2a');path.setAttribute('stroke-width',String(3*textBoxScale(item)));path.setAttribute('stroke-linejoin','round');path.setAttribute('stroke-linecap','round');svg.append(path);element.append(svg);
  }
  function organicBubblePath(width,height,item,{tailPointsOnly=false}={}) {
    const cx=width/2,cy=height/2,rx=width*.48,ry=height*.46;
    const newContour=item.bubbleGeometry==='contour';
    if(tailPointsOnly&&(!item.tail||!bubbleHasStrokeTail(item)))return [];
    if(newContour&&item.kind==='narration'){
      const left=width*.02,top=height*.045,right=width-left,bottom=height-top,r=Math.min(11,width*.1,height*.18);
      return `M${left+r} ${top} H${right-r} Q${right} ${top} ${right} ${top+r} V${bottom-r} Q${right} ${bottom} ${right-r} ${bottom} H${left+r} Q${left} ${bottom} ${left} ${bottom-r} V${top+r} Q${left} ${top} ${left+r} ${top} Z`;
    }
    const hasTail=item.tail&&bubbleHasStrokeTail(item),half=Math.max(7,Math.min(14,width*.045));
    const boxy=newContour&&item.kind==='dialogue'&&getBubbleForm(item)==='rounded';
    const power=t=>boxy?Math.sign(t)*Math.pow(Math.abs(t),.72):t;
    const wobble=t=>1+.018*Math.sin(3*t+.7)+.012*Math.sin(5*t+1.3)-(newContour&&item.kind==='shout'?.14*Math.pow((1-Math.cos(12*t))/2,2):0);
    const point=t=>({x:cx+rx*power(Math.cos(t))*wobble(t),y:cy+ry*power(Math.sin(t))*wobble(t)});
    const derivative=t=>{const d=.001,a=point(t-d),b=point(t+d);return{x:(b.x-a.x)/(2*d),y:(b.y-a.y)/(2*d)};};
    const circle=2*Math.PI,normalize=value=>((value%circle)+circle)%circle;
    const segments=(hasTail?[item,...extraBubbleTails(item)]:[item]).map(config=>{
      const angle=Number.isFinite(Number(config.tailAngle??90))?Number(config.tailAngle??90)*Math.PI/180:Math.PI/2;
      const param=newContour?Math.atan2(rx*Math.sin(angle),ry*Math.cos(angle)):angle;
      const tangentRadius=Math.hypot(rx*Math.sin(param),ry*Math.cos(param));
      return {config,angle,param,delta:hasTail?Math.min(.34,half/Math.max(1,tangentRadius)):0};
    });
    if(segments.length>1){
      segments.forEach(segment=>segment.param=normalize(segment.param));
      segments.sort((a,b)=>a.param-b.param);
      // If two tails point in precisely the same direction, separate their
      // roots just enough to keep the outline from drawing over itself.
      let split=0,biggest=0;
      for(let i=0;i<segments.length;i++){
        const gap=segments[(i+1)%segments.length].param+(i===segments.length-1?circle:0)-segments[i].param;
        if(gap>biggest){split=(i+1)%segments.length;biggest=gap;}
      }
      const earlier=segments.splice(0,split);
      earlier.forEach(segment=>segment.param+=circle);
      segments.push(...earlier);
      for(let i=1;i<segments.length;i++){
        segments[i].param=Math.max(segments[i].param,segments[i-1].param+.055);
      }
      for(let i=0;i<segments.length;i++){
        const current=segments[i],prev=segments[(i+segments.length-1)%segments.length],next=segments[(i+1)%segments.length];
        current.delta=Math.min(current.delta,(current.param-prev.param+(i===0?circle:0))*.42,(next.param-current.param+(i===segments.length-1?circle:0))*.42);
      }
    }
    const tailPoints=[];
    let d='';
    for(let i=0;i<segments.length;i++){
      const {config,param,delta,angle}=segments[i],start=param-delta,end=param+delta;
      const p0=point(start),p1=point(end);
      if(i===0)d=`M${p0.x} ${p0.y}`;
      if(hasTail){
      tailPoints.push(p0,p1);
      const length=bubbleTailLength(config)*textBoxScale(item), style=bubbleTailStyle(config);
      const base=newContour?point(param):{x:cx+Math.cos(angle)*Math.max(rx,ry),y:cy+Math.sin(angle)*Math.max(rx,ry)};
      const tip={x:base.x+Math.cos(angle)*length,y:base.y+Math.sin(angle)*length},tx=-Math.sin(angle),ty=Math.cos(angle);
      tailPoints.push(tip);
      if(style==='straight'){
        d+=` L${tip.x} ${tip.y} L${p1.x} ${p1.y}`;
      }else if(style==='curved'||style==='serpentine'){
        // Push both edges by the same signed bend and taper them into one
        // tip. Opposite handles make the S-shaped tail without extra marks.
        const strength=bubbleTailCurveValue(config)/100;
        const bend=Math.min(style==='serpentine'?92:68,length*.6)*strength;
        const head=style==='serpentine'?bend*1.8:bend;
        const endBend=style==='serpentine'?-bend*1.65:bend*.82;
        const control=(root,mix,lift)=>({
          x:root.x+(tip.x-root.x)*mix+tx*lift,
          y:root.y+(tip.y-root.y)*mix+ty*lift
        });
        const c1=control(p0,.22,head),c2=control(p0,.70,endBend),c3=control(p1,.70,endBend),c4=control(p1,.22,head);
        tailPoints.push(c1,c2,c3,c4);
        d+=` C${c1.x} ${c1.y} ${c2.x} ${c2.y} ${tip.x} ${tip.y} C${c3.x} ${c3.y} ${c4.x} ${c4.y} ${p1.x} ${p1.y}`;
      }else{
        // Exact historic contour for all drafts without tailStyle.
        const c1={x:p0.x+Math.cos(angle)*half,y:p0.y+Math.sin(angle)*half},c2={x:tip.x-tx*half*.35,y:tip.y-ty*half*.35},c3={x:tip.x+tx*half*.35,y:tip.y+ty*half*.35},c4={x:p1.x+Math.cos(angle)*half,y:p1.y+Math.sin(angle)*half};
        tailPoints.push(c1,c2,c3,c4);
        d+=` C${c1.x} ${c1.y} ${c2.x} ${c2.y} ${tip.x} ${tip.y} C${c3.x} ${c3.y} ${c4.x} ${c4.y} ${p1.x} ${p1.y}`;
      }
      }else d+=` L${p1.x} ${p1.y}`;
      if(tailPointsOnly)continue;
      const next=segments[(i+1)%segments.length];
      const turn=next.param-next.delta+(i===segments.length-1?circle:0)-end;
      const count=Math.max(1,Math.ceil((newContour?96:48)*(segments.length===1?1:turn/circle))),step=turn/count;
      for(let k=0;k<count;k++){const a=end+k*step,b=a+step,from=point(a),to=point(b),da=derivative(a),db=derivative(b),handle=step/3;d+=` C${from.x+da.x*handle} ${from.y+da.y*handle} ${to.x-db.x*handle} ${to.y-db.y*handle} ${to.x} ${to.y}`;}
    }
    if(tailPointsOnly)return tailPoints;
    return `${d} Z`;
  }
  function getBubbleForm(item) {
    if (item.shape === 'oval' || item.kind === 'thought') return 'oval';
    if (item.shape === 'rounded' || item.kind === 'narration') return 'rounded';
    const font = item.fontSize || 17; const estimate = Math.max(8,item.w/(font*.56));
    const lines = String(item.text||'').split('\n').reduce((sum,line)=>sum+Math.max(1,Math.ceil(line.length/estimate)),0);
    return lines <= 1 && item.w / Math.max(1,item.h) >= 1.35 ? 'oval' : 'rounded';
  }
  function applyBubbleShape(item, element) {
    element.classList.toggle('bubble-shape-oval',getBubbleForm(item)==='oval');
    element.classList.toggle('bubble-shape-rounded',getBubbleForm(item)==='rounded');
  }
  const bubbleMeasure = document.createElement('canvas').getContext('2d');
  const bubbleSegmenter = typeof Intl.Segmenter==='function' ? new Intl.Segmenter('es',{granularity:'grapheme'}) : null;
  function bubbleTypography(item) {
    const loud=item.kind==='sfx'||item.kind==='shout';
    const size=Math.max(item.kind==='shout'?24:item.kind==='sfx'?30:10,Number(item.fontSize)||(item.kind==='sfx'?42:17))*textBoxScale(item);
    return {size,width:item.manualTextBox?item.w*.78:Math.max(24,item.w*.78),align:item.align||'center',loud,leading:size*1.2,font:(loud?'700 ':'400 ')+size+'px "Comic Neue", sans-serif'};
  }
  function bubbleLines(item,metrics=bubbleTypography(item)) {
    bubbleMeasure.font=metrics.font;
    const text=String(item.text||''),lines=[];
    for(const paragraph of (metrics.loud?text.toLocaleUpperCase('es'):text).split('\n')){
      let line='';
      for(const word of paragraph.match(/[^\s]+|\s+/gu)||[]){
        if(bubbleMeasure.measureText(line+word).width<=metrics.width){line+=word;continue;}
        if(line.trim()){lines.push(line.trimEnd());line='';}
        if(!word.trim())continue;
        if(bubbleMeasure.measureText(word).width<=metrics.width){line=word;continue;}
        const units=bubbleSegmenter?[...bubbleSegmenter.segment(word)].map(entry=>entry.segment):Array.from(word);
        for(const unit of units){
          if(line&&bubbleMeasure.measureText(line+unit).width>metrics.width){lines.push(line);line='';}
          line+=unit;
        }
      }
      lines.push(line.trimEnd());
    }
    return lines;
  }
  const BUBBLE_MARKS=Object.freeze({bold:1,italic:2,underline:4});
  function bubbleMarkMask(item,text=String(item.text||'')) {
    const marks=new Uint8Array(text.length);
    for(const span of Array.isArray(item.textMarks)?item.textMarks.slice(0,1024):[]){
      const start=Math.max(0,Math.trunc(Number(span?.start)||0));
      const end=Math.min(text.length,Math.trunc(Number(span?.end)||0));
      const flags=Number(span?.flags)&7;
      if(flags&&end>start)for(let i=start;i<end;i++)marks[i]|=flags;
    }
    return marks;
  }
  function bubbleMarkSpans(marks) {
    const out=[];
    for(let start=0;start<marks.length;){
      const flags=marks[start];let end=start+1;
      while(end<marks.length&&marks[end]===flags)end++;
      if(flags)out.push({start,end,flags});
      start=end;
    }
    return out;
  }
  function rebaseBubbleMarks(before,after,marks) {
    if(before===after)return marks;
    let left=0,right=0;
    while(left<Math.min(before.length,after.length)&&before[left]===after[left])left++;
    while(right<Math.min(before.length,after.length)-left&&before[before.length-1-right]===after[after.length-1-right])right++;
    const next=new Uint8Array(after.length);
    next.set(marks.subarray(0,left));
    // Keep the styling of existing words; new plain edits do not spread marks
    // to adjacent text on either side of the edit.
    if(right)next.set(marks.subarray(before.length-right),after.length-right);
    return next;
  }
  function bubbleRichFont(metrics,flags) {
    return (flags&2?'italic ':'normal ')+(metrics.loud||flags&1?'700 ':'400 ')+metrics.size+'px "Comic Neue", sans-serif';
  }
  function bubbleRichLines(item,metrics) {
    if(!Array.isArray(item.textMarks)||!item.textMarks.length||item.kind==='sfx')return null;
    const text=String(item.text||''),marks=bubbleMarkMask(item,text);
    if(!marks.some(Boolean))return null;
    const lines=[];let row=[],width=0,offset=0;
    function pushLine(){
      while(row.length){
        const last=row.at(-1),trimmed=last.text.trimEnd();
        if(trimmed===last.text)break;
        width-=last.width;
        if(trimmed){bubbleMeasure.font=bubbleRichFont(metrics,last.flags);last.text=trimmed;last.width=bubbleMeasure.measureText(trimmed).width;width+=last.width;break;}
        row.pop();
      }
      lines.push({runs:row,width});row=[];width=0;
    }
    function group(raw,start){
      const entries=bubbleSegmenter?[...bubbleSegmenter.segment(raw)].map(e=>[e.segment,e.index]):(()=>{let pos=0;return Array.from(raw,x=>{const entry=[x,pos];pos+=x.length;return entry;});})();
      const out=[];
      for(const [chunk,local] of entries){
        const flags=marks[start+local]||0,value=metrics.loud?chunk.toLocaleUpperCase('es'):chunk;
        if(out.at(-1)?.flags===flags)out.at(-1).text+=value;else out.push({text:value,flags});
      }
      return out.map(run=>{bubbleMeasure.font=bubbleRichFont(metrics,run.flags);return {...run,width:bubbleMeasure.measureText(run.text).width};});
    }
    for(const paragraph of text.split('\n')){
      let current=offset;
      for(const word of paragraph.match(/[^\s]+|\s+/gu)||[]){
        const runs=group(word,current);current+=word.length;
        const wordWidth=runs.reduce((sum,run)=>sum+run.width,0);
        if(width+wordWidth>metrics.width&&row.length)pushLine();
        if(!word.trim()&&!row.length)continue;
        if(wordWidth<=metrics.width){row.push(...runs);width+=wordWidth;continue;}
        for(const run of runs){
          bubbleMeasure.font=bubbleRichFont(metrics,run.flags);
          const graphemes=bubbleSegmenter?[...bubbleSegmenter.segment(run.text)].map(x=>x.segment):Array.from(run.text);
          for(const chunk of graphemes){
            bubbleMeasure.font=bubbleRichFont(metrics,run.flags);
            const size=bubbleMeasure.measureText(chunk).width;
            if(width+size>metrics.width&&row.length)pushLine();
            row.push({text:chunk,flags:run.flags,width:size});width+=size;
          }
        }
      }
      pushLine();offset+=paragraph.length+1;
    }
    return lines;
  }
  function appendStyledBubbleSpan(parent,text,flags) {
    const node=document.createElement('span');node.textContent=text;
    if(flags&1)node.style.fontWeight='700';
    if(flags&2)node.style.fontStyle='italic';
    if(flags&4)node.style.textDecoration='underline';
    if(flags)node.className='bubble-mark-'+flags;
    parent.append(node);
  }
  function renderBubbleLettering(element,metrics,lines) {
    let rich=element.querySelector(':scope > .bubble-rich-lettering');
    element.classList.toggle('has-rich-lettering',Boolean(lines));
    if(!lines){rich?.remove();return;}
    if(!rich){rich=document.createElement('div');rich.className='bubble-rich-lettering';rich.setAttribute('aria-hidden','true');element.append(rich);}
    rich.style.font=metrics.font;rich.style.lineHeight=metrics.leading+'px';rich.style.width=metrics.width+'px';rich.style.textAlign=metrics.align;
    rich.replaceChildren();
    for(const line of lines){
      const row=document.createElement('div');row.className='bubble-rich-line';row.style.height=metrics.leading+'px';
      for(const run of line.runs)appendStyledBubbleSpan(row,run.text,run.flags);
      rich.append(row);
    }
  }
  function paintBubbleRichText(ctx,item,metrics) {
    const lines=bubbleRichLines(item,metrics);if(!lines)return false;
    ctx.textAlign='left';ctx.textBaseline='middle';
    lines.forEach(({runs,width},index)=>{
      const y=(index-(lines.length-1)/2)*metrics.leading;
      let x=metrics.align==='left'?-metrics.width/2:metrics.align==='right'?metrics.width/2-width:-width/2;
      for(const run of runs){
        ctx.font=bubbleRichFont(metrics,run.flags);ctx.fillText(run.text,x,y);
        if(run.flags&4)ctx.fillRect(x,y+metrics.size*.30,run.width,Math.max(1,metrics.size*.055));
        x+=run.width;
      }
    });
    return true;
  }
  function bubbleRichSvg(item,metrics) {
    const lines=bubbleRichLines(item,metrics);if(!lines)return '';
    return '<g class="bubble-rich-export" xml:space="preserve" font-family="Comic Neue, sans-serif" font-size="'+metrics.size+'" fill="'+svgEscape(item.color||'#302d2a')+'">'+lines.map(({runs,width},index)=>{
      const y=item.h/2+(index-(lines.length-1)/2)*metrics.leading;
      let x=item.w/2+(metrics.align==='left'?-metrics.width/2:metrics.align==='right'?metrics.width/2-width:-width/2);
      return runs.map(run=>{
        const current=x;x+=run.width;
        return '<text x="'+current+'" y="'+y+'" dominant-baseline="central" font-weight="'+(metrics.loud||run.flags&1?'700':'400')+'" font-style="'+(run.flags&2?'italic':'normal')+'">'+svgEscape(run.text)+'</text>'+
          (run.flags&4?'<rect x="'+current+'" y="'+(y+metrics.size*.30)+'" width="'+run.width+'" height="'+Math.max(1,metrics.size*.055)+'"/>':'');
      }).join('');
    }).join('')+'</g>';
  }
  function openBubbleLettering(item) {
    if(item.locked||item.kind==='sfx')return;
    const dialog=$('#bubble-lettering-dialog'), editor=$('#bubble-lettering-editor');
    const toolbar=$('#bubble-lettering-bar'),actions=[...toolbar.querySelectorAll('button[data-bubble-mark]')];
    const projectId=state.projectId,panelId=currentPanel().id,id=item.id;
    let text=String(item.text||''),marks=bubbleMarkMask(item,text),remembered=[0,0];
    function readSelection() {
      const selection=window.getSelection();
      if(!selection?.rangeCount)return null;
      const range=selection.getRangeAt(0);
      if(!editor.contains(range.startContainer)||!editor.contains(range.endContainer))return null;
      const before=range.cloneRange();before.selectNodeContents(editor);
      before.setEnd(range.startContainer,range.startOffset);
      const start=before.toString().length;
      before.setEnd(range.endContainer,range.endOffset);
      return [start,before.toString().length];
    }
    function restoreSelection([start,end]) {
      const walker=document.createTreeWalker(editor,NodeFilter.SHOW_TEXT),range=document.createRange();
      let node,offset=0,first=false;
      while((node=walker.nextNode())){
        const next=offset+node.length;
        if(!first&&start<=next){range.setStart(node,start-offset);first=true;}
        if(end<=next){range.setEnd(node,end-offset);break;}
        offset=next;
      }
      if(!first){range.selectNodeContents(editor);range.collapse(false);}
      if(start===end&&end===text.length&&text.endsWith('\n')){
        range.setStart(editor,Math.max(0,editor.childNodes.length-1));range.collapse(true);
      }
      const sel=window.getSelection();sel.removeAllRanges();sel.addRange(range);
    }
    function paint(range) {
      editor.replaceChildren();
      for(let start=0;start<text.length;){
        const flags=marks[start];let end=start+1;
        while(end<text.length&&marks[end]===flags)end++;
        appendStyledBubbleSpan(editor,text.slice(start,end),flags);
        start=end;
      }
      // A trailing break gives WebKit a stable caret on an empty last line.
      if(text.endsWith('\n'))editor.append(document.createElement('br'));
      if(range)restoreSelection(range);
    }
    function updateButtons() {
      const range=readSelection();
      if(range)remembered=range;
      const [a,b]=remembered;
      for(const button of actions){
        const flag=BUBBLE_MARKS[button.dataset.bubbleMark];
        button.setAttribute('aria-disabled',String(a===b));
        button.setAttribute('aria-pressed',String(a<b&&marks.subarray(a,b).every(mark=>mark&flag)));
      }
    }
    function editPlain() {
      const next=editor.textContent||'';
      marks=rebaseBubbleMarks(text,next,marks);text=next;
      updateButtons();
    }
    function apply(flag,savedRange) {
      const [a,b]=savedRange||readSelection()||remembered;
      if(!flag||a===b)return;
      const remove=marks.subarray(a,b).every(mark=>mark&flag);
      for(let i=a;i<b;i++)marks[i]=remove?marks[i]&~flag:marks[i]|flag;
      editor.focus({preventScroll:true});paint([a,b]);updateButtons();
    }
    function insertText(value) {
      const [a,b]=readSelection()||remembered;
      const insert=String(value).replace(/\r\n?/g,'\n').slice(0,4000);
      const next=text.slice(0,a)+insert+text.slice(b);
      marks=rebaseBubbleMarks(text,next,marks);text=next;
      paint([a+insert.length,a+insert.length]);updateButtons();
    }
    const controller=new AbortController(),options={signal:controller.signal};
    document.addEventListener('selectionchange',updateButtons,options);
    editor.addEventListener('input',editPlain,options);
    editor.addEventListener('paste',event=>{event.preventDefault();insertText(event.clipboardData?.getData('text/plain')||'');},options);
    editor.addEventListener('drop',event=>event.preventDefault(),options);
    editor.addEventListener('beforeinput',event=>{
      if(event.inputType==='insertParagraph'||event.inputType==='insertLineBreak'){event.preventDefault();insertText('\n');}
      if(event.inputType?.startsWith('format'))event.preventDefault();
    },options);
    editor.addEventListener('keydown',event=>{
      if(event.key==='Enter'&&!event.isComposing){event.preventDefault();insertText('\n');return;}
      const flag={b:1,i:2,u:4}[event.key.toLowerCase()];
      if(flag&&(event.ctrlKey||event.metaKey)){event.preventDefault();apply(flag);}
    },options);
    for(const button of actions){
      let pointerRange=null,touch=null,lastTouch=0;
      button.addEventListener('pointerdown',event=>{
        if(event.pointerType==='touch')return;
        pointerRange=readSelection()||remembered;event.preventDefault();
      },options);
      button.addEventListener('touchstart',event=>{
        if(event.touches.length!==1){touch=null;return;}
        const point=event.changedTouches[0];
        touch={id:point.identifier,x:point.clientX,y:point.clientY,range:readSelection()||remembered};
        event.preventDefault();
      },{...options,passive:false});
      button.addEventListener('touchcancel',()=>{touch=null;},options);
      button.addEventListener('touchend',event=>{
        const current=touch;touch=null;
        const point=[...event.changedTouches].find(entry=>entry.identifier===current?.id);
        if(!point||Math.hypot(point.clientX-current.x,point.clientY-current.y)>12)return;
        event.preventDefault();lastTouch=performance.now();
        apply(BUBBLE_MARKS[button.dataset.bubbleMark],current.range);
      },{...options,passive:false});
      button.addEventListener('click',event=>{
        if(event.detail&&lastTouch&&performance.now()-lastTouch<500)return;
        apply(BUBBLE_MARKS[button.dataset.bubbleMark],pointerRange);pointerRange=null;
      },options);
    }
    $('#bubble-lettering-save').addEventListener('click',()=>{
      editPlain();
      const panel=state?.projectId===projectId?state.panels.find(entry=>entry.id===panelId):null;
      const live=panel?.items.find(entry=>entry.id===id);
      if(!live||live.locked){dialog.close();return;}
      const spans=bubbleMarkSpans(marks);
      if(text!==String(live.text||'')||JSON.stringify(spans)!==JSON.stringify(live.textMarks||[])){
        snapshot();live.text=text;
        if(spans.length)live.textMarks=spans;else delete live.textMarks;
        commit();
      }
      dialog.close();
    },options);
    dialog.addEventListener('close',()=>{controller.abort();editor.replaceChildren();$('#p-bubble-lettering')?.focus({preventScroll:true});},{once:true});
    paint();updateButtons();dialog.showModal();editor.focus({preventScroll:true});
  }

  function styleBubbleText(item,textarea) {
    const metrics=bubbleTypography(item);
    textarea.style.font=metrics.font;
    textarea.style.lineHeight=metrics.leading+'px';
    textarea.style.width=metrics.width+'px';
    textarea.style.textAlign=metrics.align;
    textarea.style.textTransform=metrics.loud?'uppercase':'none';
    textarea.dataset.kind=item.kind;
    if(item.kind==='sfx')textarea.dataset.style=item.actionStyle||'raised';
    return metrics;
  }
  function fitBubbleText(item,element,updateHeight=false) {
    const textarea=element?.querySelector('textarea');
    if(!textarea?.isConnected)return;
    const metrics=styleBubbleText(item,textarea);
    textarea.style.height='0px';
    const lettering=bubbleRichLines(item,metrics);
    const contentHeight=Math.max(metrics.leading,textarea.scrollHeight,(lettering?.length||bubbleLines(item,metrics).length)*metrics.leading);
    textarea.style.height=Math.ceil(contentHeight)+2+'px';
    renderBubbleLettering(element,metrics,lettering);
    if(updateHeight&&!item.manualTextBox){
      const floor=Math.max(44,Number(item.bubbleHeightFloor)||item.h);
      item.bubbleHeightFloor=floor;
      // Width never scales height. Only wrapped text may need more room than the intended height.
      const padding=item.shape==='oval'||item.kind==='thought'?Math.ceil(contentHeight*.35)+18:22;
      item.h=Math.ceil(Math.max(floor,contentHeight+padding));
      element.style.height=item.h+'px';
    }
    applyBubbleShape(item,element);
    updateBubbleAccessories(item,element);
    element.syncContinuations?.(true);
  }
  // The panel clips the output, not the dimensions of an editable layer.
  const positiveDimension = (value, fallback) => {
    const size=Number(value);
    return Number.isFinite(size)&&size>0 ? size : fallback;
  };
  const textBoxScale = item => !item.manualTextBox ? 1 : Math.min(1,
    item.w/positiveDimension(item.manualTextBox.w,item.w),
    item.h/positiveDimension(item.manualTextBox.h,item.h));
  const displayTextSize = item => (item.fontSize||28)*textBoxScale(item);
  function setEpisodeLayerDimensions(item, start, width, height) {
    if(item.type==='drawing'&&!item.inkFrame)item.inkFrame={x:start.x,y:start.y,w:start.w,h:start.h};
    if(['text','bubble'].includes(item.type)&&!item.manualTextBox)item.manualTextBox={w:start.w,h:start.h};
    item.w=positiveDimension(width,start.w);
    item.h=positiveDimension(height,start.h);
  }
  function updateSizedTextBox(item,element) {
    if(item.type==='bubble')fitBubbleText(item,element,false);
    if(item.type==='text'){
      const input=element.querySelector('textarea');
      if(input)input.style.fontSize=displayTextSize(item)+'px';
      updateCurvedTextElement(item,element);
    }
  }
  function selectItem(itemId) {
    state.selected = itemId;
    if($('#toggle-draw').getAttribute('aria-pressed')==='true'){
      const target=currentItem();
      drawingObjectId=target?.type==='drawing'&&!target.locked&&!target.hidden?target.id:null;
      syncDrawingLayerControls();
    }
    characterGyroscope?.schedule();
    $$('.placed').forEach(element => {
      const active = element.dataset.id === itemId;
      element.classList.toggle('selected', active && !currentPanel().items.find(item => item.id === itemId)?.locked);
      element.querySelectorAll('.resize-handle').forEach(handle=>{
        handle.hidden=!active||Boolean(currentPanel().items.find(item=>item.id===itemId)?.locked);
      });
      const move = element.querySelector('.move-handle');
      if (move) move.hidden = !active || Boolean(currentPanel().items.find(item => item.id === itemId)?.locked);
    });
    renderInspector(); renderLayers();
  }
  let layerClipboard = null;
  const editableShortcutTarget = target => Boolean(target.closest?.('input, textarea, select, [contenteditable]:not([contenteditable="false"]), a[href]'));
  function layerShortcutScope(target) {
    return Boolean(!$('#editor-view').hidden && (target===document.body && (state?.selected || canPasteLayer()) ||
      target.closest?.('.workspace, #canvas-context-menu, #layers-panel, #layer-list')));
  }
  function layerDestination(panel = currentPanel()) {
    return Boolean(panel && !isClosingPanel(panel) && !$('#editor-view').hidden &&
      $('#toggle-draw').getAttribute('aria-pressed')!=='true');
  }
  function canPasteLayer(panel = currentPanel()) {
    return Boolean(layerClipboard?.projectId===state?.projectId && state?.projectId && layerDestination(panel));
  }
  function duplicateLayer(item, offset=24) {
    const copy=typeof structuredClone==='function' ? structuredClone(item) : JSON.parse(JSON.stringify(item));
    copy.id=id();copy.x+=offset;copy.y+=offset;copy.name=(copy.name||'Elemento')+' · copia';
    return copy;
  }
  function copyLayer(item) {
    if(!item || item.locked || !state?.projectId || !layerDestination())return false;
    const copy=typeof structuredClone==='function' ? structuredClone(item) : JSON.parse(JSON.stringify(item));
    layerClipboard={projectId:state.projectId,item:copy};
    toast('Elemento copiado');return true;
  }
  function cutLayer(item) {
    if(!copyLayer(item))return false;
    snapshot();
    currentPanel().items=currentPanel().items.filter(entry=>entry.id!==item.id);
    state.selected=null;commit();focusCanvasContextTarget(null);toast('Elemento cortado');
    return true;
  }
  function pasteLayer(panelIndex=state.active, point=null) {
    const panel=state.panels[panelIndex];
    if(!canPasteLayer(panel))return false;
    const copy=duplicateLayer(layerClipboard.item);
    if(copy.continuousInk){copy.continuousInk=false;copy.isolatedInk=true;}
    if(point && Number.isFinite(point.x) && Number.isFinite(point.y)){
      copy.x=point.x-copy.w/2;copy.y=point.y-copy.h/2;
    }
    copy.x=Math.min(Math.max(0,LOGICAL_WIDTH-copy.w),Math.max(0,copy.x));
    copy.y=Math.min(Math.max(0,state.pageHeight-copy.h),Math.max(0,copy.y));
    snapshot();
    if(state.active!==panelIndex)setActivePanel(panelIndex,false,false);
    panel.items.push(copy);state.selected=copy.id;commit();
    focusCanvasContextTarget({id:copy.id,panelIndex});
    toast('Elemento pegado');return true;
  }
  let canvasMenuAnchor=null;
  function fitCanvasContextMenu(menu) {
    if(menu.hidden||!canvasMenuAnchor)return;
    const viewport=window.visualViewport;
    const ox=viewport?.offsetLeft||0,oy=viewport?.offsetTop||0;
    const viewWidth=viewport?.width||window.innerWidth,viewHeight=viewport?.height||window.innerHeight;
    const gap=8, availableWidth=Math.max(1,viewWidth-gap*2),availableHeight=viewHeight-gap*2;
    const onlyOne=menu.querySelectorAll('button,select').length===1;
    const maxColumns=Math.min(5,Math.max(2,Math.floor(availableWidth/96)));
    function fit(columns,width,compact=false) {
      menu.style.setProperty('--context-columns',columns);
      menu.style.setProperty('--context-width',Math.min(availableWidth,width)+'px');
      menu.classList.toggle('context-compact',compact);
      return menu.offsetHeight<=availableHeight;
    }
    if(onlyOne)fit(1,222);
    else {
      let fits=fit(2,392);
      for(let count=3;count<=maxColumns&&!fits;count++) fits=fit(count,count*129+12);
      if(!fits)fit(maxColumns,availableWidth,true);
    }
    const {x,y}=canvasMenuAnchor;
    menu.style.left=Math.max(ox+gap,Math.min(x,ox+viewWidth-menu.offsetWidth-gap))+'px';
    menu.style.top=Math.max(oy+gap,Math.min(y,oy+viewHeight-menu.offsetHeight-gap))+'px';
  }
  function placeCanvasContextMenu(menu,x,y) {
    canvasMenuAnchor={x,y};
    menu.hidden=false;
    fitCanvasContextMenu(menu);
    menu.querySelector('button:not(:disabled)')?.focus({preventScroll:true});
  }
  function openBlankCanvasPasteMenu(event,panelIndex,boardCanvas) {
    if(event.defaultPrevented || event.target!==boardCanvas || !canPasteLayer(state.panels[panelIndex]))return;
    event.preventDefault();
    closeCanvasContextMenu();
    const menu=$('#canvas-context-menu');
    const button=document.createElement('button');button.type='button';
    button.setAttribute('role','menuitem');button.dataset.contextAction='paste';
    button.className='has-icon';button.innerHTML=svgIcon('clipboard');
    const label=document.createElement('span');label.textContent='Pegar elemento';button.append(label);
    const box=boardCanvas.getBoundingClientRect();
    const x=event.clientX||event.clientY?event.clientX:box.left+box.width/2;
    const y=event.clientX||event.clientY?event.clientY:box.top+box.height/2;
    const point=episodeCanvasPoint({clientX:x,clientY:y},boardCanvas);
    button.onclick=()=>{closeCanvasContextMenu();pasteLayer(panelIndex,point);};
    const group=document.createElement('div');group.className='canvas-context-group';
    group.setAttribute('role','group');group.setAttribute('aria-label','Portapapeles del lienzo');
    group.append(button);menu.replaceChildren(group);menu.setAttribute('aria-label','Acciones del lienzo');
    placeCanvasContextMenu(menu,x,y);
  }
  let canvasMenuTarget=null, canvasMenuPress=null, canvasMenuSuppressedUntil=0, canvasMenuChoice=null;
  function focusCanvasContextTarget(target) {
    if(target&&state.active===target.panelIndex&&state.selected===target.id){
      const item=$('.artboard-canvas[data-panel-index="'+target.panelIndex+'"] .placed[data-id="'+CSS.escape(target.id)+'"]');
      if(item){item.focus({preventScroll:true});return;}
    }
    $('#stage-wrap')?.focus({preventScroll:true});
  }
  function closeCanvasContextMenu(restoreFocus=false) {
    const menu=$('#canvas-context-menu');
    if(!menu||menu.hidden)return;
    const target=canvasMenuTarget;canvasMenuTarget=null;canvasMenuAnchor=null;menu.hidden=true;
    if(restoreFocus)focusCanvasContextTarget(target);
  }
  function clearCanvasMenuPress() {
    if(!canvasMenuPress)return;
    clearTimeout(canvasMenuPress.timer);canvasMenuPress=null;
  }
  function installCanvasContextControls() {
    const menu=$('#canvas-context-menu');
    document.addEventListener('pointerdown',event=>{
      canvasMenuSuppressedUntil=0;
      if(canvasMenuPress&&canvasMenuPress.pointerId!==event.pointerId)clearCanvasMenuPress();
      if(!menu.hidden&&!menu.contains(event.target))closeCanvasContextMenu();
    },true);
    document.addEventListener('pointermove',event=>{
      const hold=canvasMenuPress;
      if(hold?.pointerId===event.pointerId&&Math.hypot(event.clientX-hold.x,event.clientY-hold.y)>8)clearCanvasMenuPress();
    },true);
    for(const type of ['pointerup','pointercancel','lostpointercapture']){
      document.addEventListener(type,event=>{if(canvasMenuPress?.pointerId===event.pointerId)clearCanvasMenuPress();},true);
    }
    window.addEventListener('blur',()=>{clearCanvasMenuPress();closeCanvasContextMenu();});
    document.addEventListener('click',event=>{
      // Releasing the finger that opened the menu is not a choice, even when
      // its synthetic click lands on the item underneath.
      if(canvasMenuSuppressedUntil>performance.now()&&event.detail!==0){
        canvasMenuSuppressedUntil=0;event.preventDefault();event.stopImmediatePropagation();return;
      }
      if(!menu.contains(event.target))closeCanvasContextMenu();
    },true);
    document.addEventListener('keydown',event=>{
      if(menu.hidden)return;
      if(event.key==='Escape'){event.preventDefault();event.stopPropagation();closeCanvasContextMenu(true);}
      if(event.key==='Tab')closeCanvasContextMenu(false);
    },true);
    const refit=()=>fitCanvasContextMenu(menu);
    window.addEventListener('resize',refit,{passive:true});
    window.visualViewport?.addEventListener('resize',refit,{passive:true});
    window.visualViewport?.addEventListener('scroll',refit,{passive:true});
    menu.addEventListener('keydown',event=>{
      const keys=['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'];
      if(!keys.includes(event.key)||event.target.tagName==='SELECT')return;
      const choices=[...menu.querySelectorAll('button:not(:disabled),select')];
      if(!choices.length)return;
      const current=choices.indexOf(document.activeElement);
      const point=e=>{const r=e.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2};};
      let choice=event.key==='End'?choices.at(-1):choices[0];
      if(current>=0&&event.key.startsWith('Arrow')){
        const row=event.key==='ArrowLeft'||event.key==='ArrowRight',sign=event.key==='ArrowLeft'||event.key==='ArrowUp'?-1:1;
        const here=point(choices[current]);
        const matches=choices.flatMap(element=>{
          const next=point(element), primary=(row?next.x-here.x:next.y-here.y)*sign;
          const side=Math.abs(row?next.y-here.y:next.x-here.x);
          return primary>3&&(!row||side<8)?[{element,score:primary+2*side}]:[];
        });
        matches.sort((a,b)=>a.score-b.score);
        choice=matches[0]?.element||choices[current];
      }
      event.preventDefault();choice.focus({preventScroll:true});
    });
  }

  function clearBackgroundPicker() {
    backgroundPickerItemId = null;
    $$('.placed.sampling-background').forEach(element => element.classList.remove('sampling-background'));
    $('#stage-wrap')?.classList.remove('sampling-background-active');
  }
  async function sampleImageColorAt(item, clientX, clientY, element, boardCanvas) {
    const image=await loadImage(item.src), point=episodeCanvasPoint({clientX,clientY},boardCanvas);
    const dx=point.x-item.x-item.w/2, dy=point.y-item.y-item.h/2;
    const angle = (item.rotation || 0) * Math.PI / 180;
    let x = Math.cos(angle) * dx + Math.sin(angle) * dy, y = -Math.sin(angle) * dx + Math.cos(angle) * dy;
    if (item.flipX) x = -x;
    if (item.flipY) y = -y;
    x += item.w / 2; y += item.h / 2;
    const fit = Math.min(item.w / image.naturalWidth, item.h / image.naturalHeight);
    const px = Math.floor((x - (item.w - image.naturalWidth * fit) / 2) / fit);
    const py = Math.floor((y - (item.h - image.naturalHeight * fit) / 2) / fit);
    if (px < 0 || py < 0 || px >= image.naturalWidth || py >= image.naturalHeight) throw new Error('Toca dentro del fondo visible de la imagen.');
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = 1;
    const context = canvas.getContext('2d', { willReadFrequently: true }); context.drawImage(image, -px, -py);
    const [r, g, b, alpha] = context.getImageData(0, 0, 1, 1).data;
    if (alpha < 32) throw new Error('Ese píxel ya es transparente. Elige una zona opaca del fondo.');
    return { r, g, b, hex: `#${[r, g, b].map(value => value.toString(16).padStart(2, '0')).join('')}`.toUpperCase() };
  }
  function openCanvasContextMenu(item, panelIndex, x, y) {
    if ($('#toggle-draw').getAttribute('aria-pressed') === 'true') return;
    const panel=state.panels[panelIndex],selected=panel?.items.find(entry=>entry.id===item.id);
    if(!selected||selected.locked)return;
    closeCanvasContextMenu();
    if (state.active !== panelIndex) setActivePanel(panelIndex, true, false);
    selectItem(selected.id);
    canvasMenuTarget={id:selected.id,panelIndex};
    const menu=$('#canvas-context-menu');
    const overlapIds=[...new Set(document.elementsFromPoint(x,y).map(node=>node.closest?.('.placed')).filter(node=>node?.dataset.id&&node.dataset.id!==selected.id&&node.closest('.artboard-canvas')?.dataset.panelIndex===String(panelIndex)).map(node=>node.dataset.id))];
    menu.replaceChildren();
    menu.setAttribute('aria-label','Acciones de '+(selected.name||'elemento'));
    const makeGroup=label=>{
      const group=document.createElement('div');group.className='canvas-context-group';
      group.setAttribute('role','group');group.setAttribute('aria-label',label);
      menu.append(group);
      return group;
    };
    const add=(group,action,label,icon,callback,disabled=false)=>{
      const button=document.createElement('button');button.type='button';
      button.setAttribute('role','menuitem');button.dataset.contextAction=action;
      button.className='has-icon'+(action==='delete'?' danger':'');button.disabled=disabled;
      button.innerHTML=svgIcon(icon);
      const text=document.createElement('span');text.textContent=label;button.append(text);
      button.onclick=()=>{
        closeCanvasContextMenu();
        if(state.active!==panelIndex)setActivePanel(panelIndex,true,false);
        const live=state.panels[panelIndex]?.items.find(entry=>entry.id===selected.id);
        if(!live||live.locked)return;
        callback(live);
      };
      group.append(button);return button;
    };
    const position=panel.items.indexOf(selected),last=panel.items.length-1;
    const choose=overlapIds.map(id=>panel.items.find(candidate=>candidate.id===id)).filter(candidate=>candidate&&!candidate.locked);
    if(choose.length){
      const group=makeGroup('Elementos superpuestos');
      const pick=candidate=>{
        const next=currentPanel().items.find(entry=>entry.id===candidate.id);
        if(!next||next.locked)return;
        canvasMenuChoice={id:next.id,panelIndex};
        selectItem(next.id);
        focusCanvasContextTarget(canvasMenuChoice);
      };
      if(choose.length<=3){
        for(const candidate of choose)add(group,'choose:'+candidate.id,'Seleccionar '+(candidate.name||'elemento'),'layers',()=>pick(candidate));
      }else{
        // A large stack gets its own native picker, not an arbitrarily tall action menu.
        const select=document.createElement('select');
        select.className='canvas-context-stack';
        select.setAttribute('aria-label','Elegir una de las '+choose.length+' capas superpuestas');
        select.append(new Option('Capas debajo · '+choose.length,'',true,true));
        select.options[0].disabled=true;
        choose.forEach(candidate=>select.append(new Option(candidate.name||'Elemento',candidate.id)));
        select.onchange=()=>{
          const candidate=choose.find(entry=>entry.id===select.value);
          if(candidate){closeCanvasContextMenu();pick(candidate);}
        };
        group.append(select);
      }
    }
    const order=makeGroup('Orden de capas');
    const orders=[
      ['layer-front','Traer al frente','layerFront',last,position===last],
      ['layer-forward','Adelantar una capa','up',1,position===last],
      ['layer-backward','Atrasar una capa','down',-1,position===0],
      ['layer-back','Enviar al fondo','layerBack',-last,position===0]
    ];
    for(const [action,label,icon,delta,disabled] of orders)add(order,action,label,icon,live=>{
      if(state.selected!==live.id)selectItem(live.id);
      reorderLayer(live.id,delta);
      focusCanvasContextTarget({id:live.id,panelIndex});
    },disabled);
    const actions=makeGroup('Editar elemento');
    const characterResource=selected.type==='image'&&!selected.characterTurn&&!selected.partKey&&(selected.category==='character'||resources.some(resource=>resource.name===selected.resourceId&&resource.category==='character'));
    if(selected.characterTurn)add(actions,'character-turn','Cambiar vista del personaje','replace',live=>{
      if(state.selected!==live.id)selectItem(live.id);
      setInspectorOpen(true,$('#character-turn-angle'));
    });
    if(resolveCharacterFamily(selected))add(actions,'variant','Cambiar pose','replace',live=>{const family=resolveCharacterFamily(live);if(family)openCharacterVariantPicker(family,{itemId:live.id});});
    if(characterResource)add(actions,'replace','Sustituir personaje','replace',live=>openCharacterPicker(live.id));
    if(['image','drawing'].includes(selected.type))for(const [axis,label,icon] of [['x','Voltear horizontalmente','flipH'],['y','Voltear verticalmente','flipV']]){
      add(actions,'flip-'+axis,label,icon,live=>{snapshot();const key=axis==='x'?'flipX':'flipY';live[key]=!live[key];commit();});
    }
    if(isOffstage(selected))add(actions,'recover','Recuperar al lienzo','focus',live=>recoverItem(live.id));
    if(layerDestination(panel)){
      add(actions,'copy','Copiar elemento','copy',live=>{if(copyLayer(live))focusCanvasContextTarget({id:live.id,panelIndex});});
      add(actions,'cut','Cortar elemento','scissors',live=>cutLayer(live));
      add(actions,'paste','Pegar elemento','clipboard',()=>pasteLayer(panelIndex),!canPasteLayer(panel));
    }
    add(actions,'duplicate','Duplicar elemento','copy',live=>{
      snapshot();const copy=duplicateLayer(live);
      currentPanel().items.push(copy);selectItem(copy.id);commit();
    });
    add(actions,'delete','Borrar elemento','trash',live=>{
      snapshot();currentPanel().items=currentPanel().items.filter(entry=>entry.id!==live.id);state.selected=null;commit();
    });
    placeCanvasContextMenu(menu,x,y);
  }
  function setupCanvasContextTarget(element,item,panelIndex,boardCanvas) {
    function open(x,y,pointerId=null){
      clearCanvasMenuPress();
      if(!element.isConnected||item.locked||$('#toggle-draw').getAttribute('aria-pressed')==='true')return;
      if(pointerId!==null){
        canvasMenuSuppressedUntil=performance.now()+850;
        boardCanvas.dispatchEvent(new CustomEvent('taller:context-takeover',{bubbles:true,detail:{pointerId}}));
        // End the item's pending drag even on a browser that sends its
        // native contextmenu event before the timer has fired.
        element.onpointermove=null;element.onpointerup=null;
        try{if(element.hasPointerCapture(pointerId))element.releasePointerCapture(pointerId);}catch{}
      }
      // If the artist explicitly picked an overlapping layer, a subsequent
      // hold over that same visible layer acts on it, not the object on top.
      const chosen=pointerId!==null&&canvasMenuChoice?.panelIndex===panelIndex&&canvasMenuChoice.id===state.selected
        ?currentPanel().items.find(entry=>entry.id===canvasMenuChoice.id&&!entry.locked):null;
      const hits=chosen&&document.elementsFromPoint(x,y).some(node=>{
        const placed=node.closest?.('.placed');
        return placed?.dataset.id===chosen.id&&placed.closest('.artboard-canvas')===boardCanvas;
      });
      openCanvasContextMenu(hits?chosen:item,panelIndex,x,y);
    }
    element.addEventListener('contextmenu',event=>{
      if(event.target.closest('textarea,input,[contenteditable]'))return;
      event.preventDefault();event.stopPropagation();
      const hold=canvasMenuPress;
      if(!$('#canvas-context-menu').hidden&&canvasMenuSuppressedUntil>performance.now())return;
      const bounds=element.getBoundingClientRect();
      const x=event.clientX||event.clientY?event.clientX:bounds.left+bounds.width/2;
      const y=event.clientX||event.clientY?event.clientY:bounds.top+bounds.height/2;
      open(x,y,hold?.element===element?hold.pointerId:null);
    });
    element.addEventListener('pointerdown',event=>{
      if(event.pointerType!=='touch'||!event.isPrimary||item.locked||backgroundPickerItemId===item.id||
        event.target.closest('.resize-handle,.move-handle,textarea,input,[contenteditable]')||
        $('#toggle-draw').getAttribute('aria-pressed')==='true')return;
      clearCanvasMenuPress();
      const {pointerId,clientX:x,clientY:y}=event,ix=item.x,iy=item.y;
      const hold={element,pointerId,x,y,timer:null};
      hold.timer=setTimeout(()=>{
        if(canvasMenuPress!==hold)return;
        canvasMenuPress=null;
        if(item.x===ix&&item.y===iy)open(x,y,pointerId);
      },550);
      canvasMenuPress=hold;
    },true);
    element.addEventListener('keydown',event=>{
      if((event.key==='ContextMenu'||event.key==='F10'&&event.shiftKey)&&!event.target.closest('textarea,input,[contenteditable]')){
        const box=element.getBoundingClientRect();event.preventDefault();
        open(box.left+box.width/2,box.top+box.height/2);
      }
    });
  }
  function panelFocusActive() {
    return $('#app-shell').classList.contains('single-panel-mode');
  }
  function setPanelFocus(active, { refresh = true } = {}) {
    if (active === panelFocusActive()) return;
    stopEpisodeRotation();
    settleInk();
    const shell=$('#app-shell'), view=$('#editor-view'), button=$('#focus-mode');
    const viewport=$('#stage-wrap');
    if(active){
      setPanelFocus.overview={left:viewport.scrollLeft,top:viewport.scrollTop,view:episodeView};
      episodeView={x:0,y:0,angle:0};
    }
    if(!active)episodeView=setPanelFocus.overview?.view||{x:0,y:0,angle:0};
    applyEpisodeView();
    shell.classList.toggle('single-panel-mode',active);
    shell.classList.toggle('focus-mode',active);
    // Use viewport fullscreen rather than the optional native API, which is not available
    // for ordinary elements on iPhone Safari. Dialogs keep their normal top-layer behavior.
    view.classList.toggle('panel-fullscreen',active);
    button.setAttribute('aria-pressed',String(active));
    const label=active?'Volver a la tira':'Viñeta única';
    button.innerHTML=`${svgIcon(active?'minimize':'maximize')}<span class="button-label">${label}</span>`;
    button.title=active?'Volver a ver todas las viñetas':'Ver viñeta única a pantalla completa';
    button.setAttribute('aria-label',button.title);
    refreshSeamControl();
    if(!refresh)return;
    render();
    if(!active && setPanelFocus.overview){
      const {left,top}=setPanelFocus.overview;
      viewport.scrollLeft=left;viewport.scrollTop=top;
      setPanelFocus.overview=null;
    }else{
      viewport.scrollLeft=0;viewport.scrollTop=0;
    }
    button.focus({preventScroll:true});
  }
  function makeRotationCoast() {
    let frame = 0;
    return {
      stop() { if (frame) cancelAnimationFrame(frame); frame = 0; },
      play(gesture, releaseTime, paint, valid) {
        this.stop();
        const samples = gesture?.turnSamples || [];
        if (samples.length < 2 || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        const last = samples.at(-1), first = samples.find(sample => last.time - sample.time >= 12);
        if (!first || releaseTime - last.time > 85 || releaseTime < last.time) return;
        const velocity = Math.max(-.5,Math.min(.5,wrapAngle(last.angle-first.angle)/(last.time-first.time)));
        if (Math.abs(velocity) < .075) return;
        const travel = Math.max(-22,Math.min(22,velocity*115));
        let start;
        const tick = time => {
          frame = 0;
          if (!valid()) return;
          start ??= time;
          const transition = Math.min(1,(time-start)/260);
          paint(wrapAngle(last.angle+travel*(1-Math.pow(1-transition,3))));
          if (transition<1) frame=requestAnimationFrame(tick);
        };
        frame=requestAnimationFrame(tick);
      }
    };
  }
  function rememberViewTurn(gesture,angle,time) {
    if (!Number.isFinite(time)) return;
    const samples = (gesture.turnSamples ||= []);
    if (samples.length && time<=samples.at(-1).time) return;
    samples.push({angle,time});
    while (samples.length>6 || (samples.length>1 && time-samples[0].time>100)) samples.shift();
  }
  const episodeRotationMotion = makeRotationCoast();
  const componentRotationMotion = makeRotationCoast();
  const stopEpisodeRotation = () => episodeRotationMotion.stop();
  const stopComponentRotation = () => componentRotationMotion.stop();
  function coastEpisodeRotation(gesture,sample,releaseTime) {
    if (!sample||!gesture?.anchor?.board?.isConnected) return;
    episodeRotationMotion.play(gesture,releaseTime,angle=>{
      applyEpisodeViewport(gesture.stage,gesture.fitScale,gesture.anchor,sample.x,sample.y,state.zoom||1,angle);
    },()=>Boolean(gesture.anchor.board.isConnected&&gesture.projectId===state?.projectId&&!$('#editor-view').hidden&&!document.querySelector('dialog[open]')));
  }
  function enderezarEpisodeView(){
    stopEpisodeRotation();
    if (!state||!episodeView.angle) return;
    rotateEpisodeView(-episodeView.angle);
  }
  function applyEpisodeView(stage=$('#stage')){
    characterGyroscope?.schedule();
    const {x,y,angle}=episodeView;
    stage.style.transform=x||y||angle?`translate(${x}px,${y}px) rotate(${angle}deg)`:'';
    $('#episode-view-angle').value=`${Math.round(angle)}°`;
    ['#episode-reset-rotation','#episode-reset-rotation-phone'].forEach(selector=>{$(selector).disabled=Math.abs(angle)<.05;});
    inkLayoutRevision++;
  }
  function chooseEpisodeAnchor(stage,x,y){
    let nearest=null;
    for(const board of stage.querySelectorAll('.artboard-canvas')){
      const pose=episodeCanvasPose(board);
      if(!pose.visible)continue;
      const point=episodeCanvasPoint({clientX:x,clientY:y},board,pose);
      const distance=Math.hypot(Math.max(0,-point.x,point.x-LOGICAL_WIDTH),Math.max(0,-point.y,point.y-state.pageHeight));
      if(!nearest||distance<nearest.distance)nearest={board,point,distance};
    }
    return nearest;
  }
  function applyEpisodeViewport(stage,fitScale,anchor,x,y,zoom,angle){
    if(zoom!==state.zoom){state.zoom=zoom;showEpisodeScale(stage,fitScale,zoom);}
    episodeView={...episodeView,angle};
    applyEpisodeView(stage);
    if(anchor?.board.isConnected){
      const screen=episodeClientPoint(anchor.point,episodeCanvasPose(anchor.board));
      episodeView={...episodeView,x:episodeView.x+x-screen.x,y:episodeView.y+y-screen.y};
      applyEpisodeView(stage);
    }
  }
  function rotateEpisodeView(delta){
    stopEpisodeRotation();
    if(!state)return;
    settleInk();
    const viewport=$('#stage-wrap'),stage=$('#stage'),rect=viewport.getBoundingClientRect();
    const x=rect.left+rect.width/2,y=rect.top+rect.height/2;
    applyEpisodeViewport(stage,episodeFitScale(stage,viewport,viewport.classList.contains('drawing-active')),
      chooseEpisodeAnchor(stage,x,y),x,y,state.zoom||1,wrapAngle(episodeView.angle+delta));
  }
  function resetEpisodeView(){
    stopEpisodeRotation();
    if(!state)return;
    settleInk();
    const viewport=$('#stage-wrap'),stage=$('#stage');
    episodeView={x:0,y:0,angle:0};state.zoom=1;
    applyEpisodeView(stage);showEpisodeScale(stage,episodeFitScale(stage,viewport,viewport.classList.contains('drawing-active')),1);
    viewport.scrollTop=0;
    activeCanvas()?.closest('.artboard-wrap')?.scrollIntoView({behavior:'instant',block:'nearest',inline:'center'});
  }
  function episodeFitScale(stage, viewport, drawingMode) {
    const availableWidth = Math.max(280, viewport?.clientWidth || stage.parentElement.clientWidth || window.innerWidth - 32);
    const availableHeight = Math.max(220, viewport?.clientHeight || window.innerHeight - 250);
    const singlePanelView = panelFocusActive();
    const narrow = window.matchMedia('(max-width: 520px)').matches;
    const targetWidth = narrow&&!drawingMode&&!singlePanelView
      ? Math.min(availableWidth*.9,availableWidth-48)
      : availableWidth * (availableWidth < 640 && drawingMode ? singlePanelView ? .78 : .62 : singlePanelView ? .94 : .72);
    return Math.min(1, Math.max(.2, targetWidth / LOGICAL_WIDTH), Math.max(.2, (availableHeight - 86) / state.pageHeight));
  }
  function showEpisodeScale(stage, fitScale, zoom) {
    const scale = Math.max(.2, fitScale * zoom);
    stage.style.setProperty('--artboard-scale', scale);
    stage.style.setProperty('--episode-frame-width', LOGICAL_WIDTH * scale + 'px');
    stage.style.setProperty('--episode-frame-height', state.pageHeight * scale + 'px');
    $('#zoom-label').textContent = `${Math.round(scale * 100)}%`;
  }
  let episodeAnimationLoad=null, playingPanelCel=null;
  const celPlayIcon='<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>';
  const celStopIcon='<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>';

  function stopPanelCel(){
    const current=playingPanelCel;
    if(!current)return;
    playingPanelCel=null;current.stop();
    current.button.innerHTML=celPlayIcon;
    current.button.setAttribute('aria-label',current.label);
    current.button.title=current.label;
    current.button.setAttribute('aria-pressed','false');
  }
  function appendPanelCelControl(heading,board,panel,index){
    const engine=window.MandarinitaAnimation;
    if(!engine?.panelTracks||state.contentType!=='episode'||isClosingPanel(panel))return;
    const key='episode:'+state.projectId;
    if(episodeAnimationLoad?.key!==key){
      episodeAnimationLoad={key,tracks:engine.panelTracks(key).catch(()=>new Map())};
    }
    const load=episodeAnimationLoad;
    void load.tracks.then(tracks=>{
      if(episodeAnimationLoad!==load||'episode:'+state?.projectId!==key||!heading.isConnected)return;
      const entry=tracks.get(panel.id);if(!entry)return;
      const button=document.createElement('button');
      const label='Reproducir animación de la viñeta '+(index+1);
      button.type='button';button.className='panel-cel-play';
      button.innerHTML=celPlayIcon;button.title=label;
      button.setAttribute('aria-label',label);button.setAttribute('aria-pressed','false');
      button.onclick=()=>{
        if(playingPanelCel?.button===button){stopPanelCel();return;}
        stopPanelCel();
        const stop=engine.playPanelCels(board,entry,LOGICAL_WIDTH,state.pageHeight,stopPanelCel);
        if(!stop)return;
        playingPanelCel={button,label,stop};
        button.innerHTML=celStopIcon;button.title='Detener animación de la viñeta '+(index+1);
        button.setAttribute('aria-label',button.title);button.setAttribute('aria-pressed','true');
      };
      const badge=heading.querySelector('.viewport-badge');heading.insertBefore(button,badge);
    });
  }
  window.addEventListener('mandarinita:animation-closed',event=>{
    if(event.detail?.key!=='episode:'+state?.projectId||$('#editor-view').hidden)return;
    episodeAnimationLoad=null;render();
  });
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stopPanelCel();});

  function refreshPublicationGuide(){
    if(!state)return;
    const toggle=$('#toggle-publication-guide');
    const visible=state.contentType==='episode'&&!isArchiveProject(state.projectId);
    toggle.hidden=!visible;toggle.setAttribute('aria-pressed',String(publicationGuide));
    const boards=$$('#stage .artboard-canvas');
    for(const board of boards){
      board.querySelector(':scope > .publication-signature-guide')?.remove();
      board.closest('.artboard-wrap')?.querySelector('.artboard-heading')?.querySelector('.publication-guide-note')?.remove();
    }
    if(!visible||!publicationGuide)return;
    if(document.fonts?.status==='loading'&&!publicationGuideFontTask){
      publicationGuideFontTask=true;
      document.fonts.ready.then(()=>{publicationGuideFontTask=false;if(publicationGuide)refreshPublicationGuide();});
    }
    const style=state.exportStyle||DEFAULT_EXPORT_STYLE, preset=FORMAT[state.format]||FORMAT.web;
    const ctx=document.createElement('canvas').getContext('2d');
    if(!ctx)return;
    const year=new Date().getFullYear(),logo=405/151;
    const normal=signatureOnArtboard(bleedSignatureLayout(ctx,preset.width,preset.height,logo,year),preset.width,preset.height,LOGICAL_WIDTH,state.pageHeight);
    // If the logo is unavailable offline, the exporter uses a text-only
    // fallback. Reserve both possible extents without fetching any resource.
    const fallback=signatureOnArtboard(bleedSignatureLayout(ctx,preset.width,preset.height,0,year),preset.width,preset.height,LOGICAL_WIDTH,state.pageHeight);
    const rect=normal&&fallback?{x:Math.min(normal.x,fallback.x),y:Math.min(normal.y,fallback.y),w:Math.max(normal.x+normal.w,fallback.x+fallback.w)-Math.min(normal.x,fallback.x),h:Math.max(normal.y+normal.h,fallback.y+fallback.h)-Math.min(normal.y,fallback.y)}:normal||fallback;
    for(const board of boards){
      const heading=board.closest('.artboard-wrap')?.querySelector('.artboard-heading');
      const panelIndex=Number(board.dataset.panelIndex),panel=state.panels[panelIndex];
      if(!panel||isBrandedOutputClosing(panel))continue;
      const note=document.createElement('span');note.className='publication-guide-note';
      if(style!=='bleed'){note.textContent='Firma fuera del dibujo';heading?.append(note);continue;}
      if(!rect){note.textContent='Firma fuera del área visible';heading?.append(note);continue;}
      const alert=state.panels.some((source,sourceIndex)=>source.items.some(item=>{
        if(!item||item.hidden||item.visible===false||item.draftSketch||sourceIndex!==panelIndex&&(item.isolatedInk||isClosingPanel(source)))return false;
        const angle=(Number(item.rotation)||0)*Math.PI/180;
        const w=Math.abs(item.w*Math.cos(angle))+Math.abs(item.h*Math.sin(angle)),h=Math.abs(item.h*Math.cos(angle))+Math.abs(item.w*Math.sin(angle));
        return guideIntersects(rect,{x:item.x+(sourceIndex-panelIndex)*LOGICAL_WIDTH+(item.w-w)/2,y:item.y+(item.h-h)/2,w,h});
      }));
      const guide=document.createElement('div');guide.className='publication-signature-guide';
      guide.classList.toggle('guide-overlap',alert);guide.setAttribute('aria-hidden','true');
      for(const [key,value] of Object.entries({left:rect.x,top:rect.y,width:rect.w,height:rect.h}))guide.style[key]=value+'px';
      board.append(guide);
      note.textContent=alert?'Posible solape con firma':'Reserva · logo + ©';note.classList.toggle('guide-overlap',alert);
      heading?.append(note);
    }
  }
  function render() {
    syncQaLibraryButton();
    stopPanelCel();
    $('#open-animation').hidden=state?.contentType!=='episode'||!window.MandarinitaAnimation;
    characterGyroscope?.schedule();
    refreshEpisodeHistory();
    if(drawingObjectId && drawingObjectId!=='__new_drawing_object__' && !currentPanel()?.items.some(layer=>layer.id===drawingObjectId && !layer.locked && !layer.hidden)){
      drawingObjectId=null;syncDrawingLayerControls();
    }
    const stage = $('#stage'); const viewport = $('#stage-wrap');
    const savedScroll = viewport ? { left: viewport.scrollLeft, top: viewport.scrollTop } : null;
    stage.innerHTML = '';
    const drawingMode=$('#toggle-draw').getAttribute('aria-pressed')==='true';
    viewport?.classList.toggle('drawing-active',drawingMode);
    viewport?.setAttribute('aria-label',panelFocusActive()?'Viñeta en pantalla completa. El dibujo fuera del borde no se publica.':'Viñetas en tira horizontal');
    $('#draw-seam-mode').hidden=panelFocusActive();
    showEpisodeScale(stage, episodeFitScale(stage, viewport, drawingMode), state.zoom || 1);
    applyEpisodeView(stage);
    stage.style.setProperty('--artboard-gap', '0px');
    const drawToolbar=$('#draw-toolbar'), workspaceBar=$('.workspace-bar');
    if(drawToolbar&&workspaceBar){drawToolbar.style.top=`${workspaceBar.offsetHeight+8}px`;drawToolbar.style.setProperty('--workbench-top',`${workspaceBar.offsetHeight+8}px`);}
    $('#project-title').textContent = draftProjectTitle(state);
    refreshAuthorNotesButton();
    $('#export-preset').value = state.format;
    $('#export-style').value = state.exportStyle || DEFAULT_EXPORT_STYLE;
    const closing=getClosingPanel(),closingButton=$('#add-cta-panel');
    closingButton.hidden=state.contentType!=='episode';
    closingButton.querySelector('.button-label').textContent=closing?'Cierre · '+closingDestinationLabel(closing):'Añadir cierre';
    $('#publish-episode').hidden = false;
    $('#mockup-preview').hidden=state.contentType!=='mockup';
    $('#change-mockup').hidden=state.contentType!=='mockup';
    $('#export-vector').hidden=state.contentType!=='design';
    $('#episode-export-style').hidden=['design','mockup'].includes(state.contentType);
    renderPanels();
    const panelLayers=[];
    const syncContinuationCopies=(item,sourcePanelIndex,original,refreshContent=false)=>{
      if(item.isolatedInk)return;
      const {min,max}=panelLayerHorizontalBounds(item,(state.exportStyle||DEFAULT_EXPORT_STYLE)==='bleed');
      state.panels.forEach((_,targetIndex)=>{
        if(targetIndex===sourcePanelIndex||isClosingPanel(state.panels[targetIndex])||isClosingPanel(state.panels[sourcePanelIndex]))return;
        const target=panelLayers[targetIndex];if(!target)return;
        let copy=[...target.continuationLayer.children].find(node=>node.dataset.sourceId===item.id);
        const shift=(sourcePanelIndex-targetIndex)*LOGICAL_WIDTH,center=item.x+shift+item.w/2;
        if(center+max<=0||center+min>=LOGICAL_WIDTH){
          copy?.remove();
          if(!target.continuationLayer.childElementCount)target.wrapper.classList.remove('has-incoming-continuation');
          return;
        }
        if(!copy){copy=original.cloneNode(true);copy.classList.remove('selected','offstage','sampling-background');copy.classList.add('panel-continuation-copy');copy.dataset.id='';copy.dataset.sourceId=item.id;copy.querySelectorAll('.move-handle,.resize-handle').forEach(handle=>handle.remove());copy.querySelectorAll('textarea').forEach((textarea,index)=>{textarea.value=original.querySelectorAll('textarea')[index]?.value??textarea.value;textarea.readOnly=true;textarea.tabIndex=-1;});if(item.continuousInk&&!item.locked){
          copy.classList.add('continuous-ink-copy');copy.title='Seleccionar o mover el trazo completo';
          copy.onpointerdown=event=>original.onpointerdown?.(event);
          copy.onclick=event=>original.onclick?.(event);
        }
        target.wrapper.classList.add('has-incoming-continuation');target.continuationLayer.append(copy);}
        if(refreshContent&&copy){copy.innerHTML=original.innerHTML;copy.querySelectorAll('.move-handle,.resize-handle').forEach(handle=>handle.remove());copy.querySelectorAll('textarea').forEach((textarea,index)=>{textarea.value=original.querySelectorAll('textarea')[index]?.value??textarea.value;textarea.readOnly=true;textarea.tabIndex=-1;});}
        if(original.querySelector(':scope > canvas.placed-layer-blur')&&(refreshContent||!copy.querySelector(':scope > canvas.placed-layer-blur')?.dataset.painted)){
          copyLayerBlurPreview(original,copy);
          const effectCanvas=copy.querySelector(':scope > canvas.placed-layer-blur');if(effectCanvas)effectCanvas.dataset.painted='true';
        }
        updateShapePolygon(copy,item);
        copy.style.left=`${item.x+shift}px`;copy.style.top=`${item.y}px`;copy.style.width=`${item.w}px`;copy.style.height=`${item.h}px`;copy.style.transform=`rotate(${item.rotation||0}deg) scale(${item.flipX?-1:1},${item.flipY?-1:1})`;copy.style.zIndex=original.style.zIndex;copy.style.setProperty('--layer-alpha',original.style.getPropertyValue('--layer-alpha'));
      });
    };
    state.panels.forEach((panel, panelIndex) => {
      const wrapper = document.createElement('section'); wrapper.className = `artboard-wrap${panelIndex === state.active ? ' active' : ''}`; wrapper.dataset.panelIndex = panelIndex;
      const heading = document.createElement('div'); heading.className = 'artboard-heading';
      const activate = document.createElement('button'); activate.className = 'artboard-title'; activate.innerHTML = `<strong>Viñeta ${panelIndex + 1}</strong><span>${panel.items.length} capas</span>`; activate.onclick = () => setActivePanel(panelIndex, true);
      const viewportBadge=document.createElement('span');viewportBadge.className='viewport-badge';viewportBadge.textContent='ÁREA FINAL';viewportBadge.hidden=panelIndex!==state.active;
      heading.append(activate,viewportBadge); wrapper.append(heading);
      const artboard = document.createElement('div'); artboard.className = 'artboard-frame';
      artboard.style.width = 'var(--episode-frame-width)'; artboard.style.height = 'var(--episode-frame-height)';
      const boardCanvas = document.createElement('div'); boardCanvas.className = 'canvas artboard-canvas'; boardCanvas.dataset.panelIndex = panelIndex;
      if(state.contentType==='mockup'&&state.mockupPreview===false) boardCanvas.classList.add('print-artboard');
      else if(panel.backgroundColor) boardCanvas.style.backgroundColor=panel.backgroundColor;
      boardCanvas.setAttribute('role','application'); boardCanvas.setAttribute('aria-label',`Lienzo de viñeta ${panelIndex + 1}`);
      boardCanvas.style.width = `${LOGICAL_WIDTH}px`; boardCanvas.style.height = `${state.pageHeight}px`; boardCanvas.style.transform = 'scale(var(--artboard-scale))';
      boardCanvas.classList.toggle('grid-off', !state.grid); boardCanvas.classList.toggle('draw-active', $('#toggle-draw').getAttribute('aria-pressed') === 'true');
      boardCanvas.classList.toggle('eraser-active', brushMode === 'eraser' && drawingMode);
      if(!drawingMode)appendPanelCelControl(heading,boardCanvas,panel,panelIndex);
      boardCanvas.title=panelFocusActive()?'Límite de publicación. Puedes dibujar fuera sin afectar otras viñetas.':'Límite de publicación';
      boardCanvas.addEventListener('pointerdown', beginDrawing);
      boardCanvas.addEventListener('lostpointercapture', cancelDrawing);
      boardCanvas.addEventListener('dragover', event => {
        const types = event.dataTransfer?.types || [];
        if (!types.includes(SPEECH_DRAG_TYPE) && !types.includes('application/x-mandarinita-resource')) return;
        event.preventDefault(); event.dataTransfer.dropEffect = 'copy'; boardCanvas.classList.add('drop-target');
      });
      boardCanvas.addEventListener('dragleave', event => { if (!boardCanvas.contains(event.relatedTarget)) boardCanvas.classList.remove('drop-target'); });
      boardCanvas.addEventListener('drop', event => {
        const speechKind = event.dataTransfer?.getData(SPEECH_DRAG_TYPE);
        if (Object.hasOwn(SPEECH_COMPONENTS, speechKind)) {
          event.preventDefault(); boardCanvas.classList.remove('drop-target');
          const point=episodeCanvasPoint(event,boardCanvas);
          setActivePanel(panelIndex,false,false);
          addBubble(speechKind,point);
          return;
        }
        const resourceName = event.dataTransfer?.getData('application/x-mandarinita-resource');
        const resource = resources.find(entry => entry.name === resourceName && entry.approvedCutout);
        if (!resource) return;
        event.preventDefault(); boardCanvas.classList.remove('drop-target');
        dropResourceAt(resource,panelIndex,boardCanvas,event.clientX,event.clientY);
      });
      boardCanvas.addEventListener('contextmenu',event=>openBlankCanvasPasteMenu(event,panelIndex,boardCanvas));
      boardCanvas.addEventListener('click', event => { if (event.target === boardCanvas) { setActivePanel(panelIndex); if ($('#toggle-draw').getAttribute('aria-pressed') !== 'true') selectItem(null); } });
      const continuationLayer=document.createElement('div');continuationLayer.className='panel-continuation-layer';continuationLayer.setAttribute('aria-hidden','true');boardCanvas.append(continuationLayer);
      panelLayers[panelIndex]={canvas:boardCanvas,continuationLayer,wrapper};
      artboard.append(boardCanvas); wrapper.append(artboard); stage.append(wrapper);
      panel.items.forEach((item, index) => renderItem(item, index, panelIndex, boardCanvas,syncContinuationCopies));
    });
    state.panels.forEach((sourcePanel,sourcePanelIndex)=>sourcePanel.items.forEach(item=>{
      const sourceElement=panelLayers[sourcePanelIndex]?.canvas.querySelectorAll('.placed');
      if(!sourceElement)return;
      const original=[...sourceElement].find(element=>element.dataset.id===item.id);
      if(!original||item.isolatedInk)return;
      syncContinuationCopies(item,sourcePanelIndex,original);
    }));
    $('#current-panel-label').textContent = `VIÑETA ${state.active + 1}`;
    renderInspector(); renderLayers(); renderOffstage(); syncPanelBackgroundControls();
    refreshPublicationGuide();
    sceneTurnController?.refresh();
    if (savedScroll && viewport) { viewport.scrollLeft = savedScroll.left; viewport.scrollTop = savedScroll.top; }
  }
  function renderPanels() {
    const list = $('#panel-list'); list.innerHTML = '';
    state.panels.forEach((panel, index) => {
      const card = document.createElement('div'); card.className = 'panel-card';
      const button = document.createElement('button'); button.className = `panel-thumb${index === state.active ? ' active' : ''}`;
      button.innerHTML = `<span class="panel-number">${index + 1}</span>${isClosingPanel(panel)?'Cierre':'Viñeta'}<span class="mini-count">${panel.items.length} capas</span>`;
      button.onclick = () => setActivePanel(index, true);
      const drag = document.createElement('button'); drag.className = 'panel-drag-handle'; drag.type = 'button'; drag.innerHTML = svgIcon('grip'); drag.setAttribute('aria-label', `Arrastrar viñeta ${index + 1} para cambiar el orden`);
      drag.onpointerdown = event => { event.preventDefault(); panelDrag = { from: index, pointerId: event.pointerId }; drag.setPointerCapture(event.pointerId); card.classList.add('dragging'); };
      drag.onpointerup = event => {
        if (!panelDrag || panelDrag.pointerId !== event.pointerId) return;
        drag.releasePointerCapture(event.pointerId); card.classList.remove('dragging');
        const target = document.elementFromPoint(event.clientX, event.clientY)?.closest('.panel-card');
        const to = target ? Number(target.dataset.panelIndex) : panelDrag.from; const from = panelDrag.from; panelDrag = null;
        if (Number.isInteger(to) && to !== from) movePanel(from, to);
      };
      drag.onpointercancel = () => { panelDrag = null; card.classList.remove('dragging'); };
      const up = document.createElement('button'); const down = document.createElement('button');
      up.className = down.className = 'panel-move';
      up.innerHTML = svgIcon('up'); down.innerHTML = svgIcon('down');
      up.setAttribute('aria-label', `Mover viñeta ${index + 1} antes`); down.setAttribute('aria-label', `Mover viñeta ${index + 1} después`);
      const closing=isClosingPanel(panel);
      drag.disabled=closing;
      up.disabled = closing||index === 0||isClosingPanel(state.panels[index-1]);
      down.disabled = closing||index === state.panels.length - 1||isClosingPanel(state.panels[index+1]);
      up.onclick = () => movePanel(index, index - 1); down.onclick = () => movePanel(index, index + 1);
      card.dataset.panelIndex = index; card.append(drag, button, up, down); list.append(card);
    });
    const add=document.createElement('button');add.type='button';add.className='panel-add-ghost';add.setAttribute('aria-label','Añadir viñeta al final de la historia');add.title='Añadir una viñeta al final';add.innerHTML=`${svgIcon('plus')}<span>Añadir viñeta</span>`;add.onclick=addPanel;list.append(add);
  }
  const OBJECT_SHADOWS = { none:'Sin sombra', ground:'En el suelo', floating:'Flotando', wall:'Contra la pared' };
  const SHADOW_SIDE = 576;
  const objectShadowCache = new WeakMap();
  const objectShadowMode = item => ['image','drawing'].includes(item.type)
    && !item.mockupOnly && !item.hidden && item.visible!==false
    && Object.hasOwn(OBJECT_SHADOWS,item.objectShadow?.mode) ? item.objectShadow.mode : 'none';
  const objectShadowStrength = item => Math.min(1,Math.max(.15,(Number(item.objectShadow?.strength)||55)/100));
  const objectShadowDirection = item => item.objectShadow?.direction==='left'?-1:1;
  const clampShadowReach = value => Math.round(Math.min(200,Math.max(25,Number(value)||100)));
  const objectShadowReach = item => clampShadowReach(item.objectShadow?.reach);
  const objectShadowSize = item => Math.max(item.w,item.h)*(3+Math.max(0,objectShadowReach(item)/100-1)*1.5);
  const panelLayerReach = item => (objectShadowMode(item)==='none' ? Math.hypot(item.w,item.h)/2 : objectShadowSize(item)/2)+layerBlurMargin(item)*Math.SQRT2;
  function panelLayerHorizontalBounds(item,continuous=false) {
    const reach=panelLayerReach(item);
    const stroke=item.type==='shape'?shapeAppearance(item).width/2:0;
    let min=-reach-stroke,max=reach+stroke;
    if(!continuous||item.type!=='bubble'||!item.tail)return {min,max};
    const angle=(Number(item.rotation)||0)*Math.PI/180;
    const cos=Math.cos(angle)*(item.flipX?-1:1),sin=-Math.sin(angle)*(item.flipY?-1:1);
    const include=(x,y,pad)=>{
      const horizontal=x*cos+y*sin;
      if(Number.isFinite(horizontal)){min=Math.min(min,horizontal-pad);max=Math.max(max,horizontal+pad);}
    };
    if(bubbleHasStrokeTail(item)){
      // A cubic lies inside the hull of its endpoints and control points.
      // Use the very same points as the rendered path, including the stroke.
      for(const point of organicBubblePath(item.w,item.h,item,{tailPointsOnly:true}))
        include(point.x-item.w/2,point.y-item.h/2,1.5);
    }else if(item.kind==='thought'){
      for(const dot of thoughtDots(item))include(dot.x,dot.y,dot.radius+1);
    }
    return {min,max};
  }
  function newShadowCanvas() {
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=SHADOW_SIDE;
    return canvas;
  }
  function makeObjectShadow(item, image, mode, direction) {
    if(!(item.w>0&&item.h>0))return null;
    const mask=newShadowCanvas(), m=mask.getContext('2d',{willReadFrequently:true});
    const scale=SHADOW_SIDE/objectShadowSize(item);
    m.translate(SHADOW_SIDE/2,SHADOW_SIDE/2);
    m.scale(scale,scale);
    m.rotate((item.rotation||0)*Math.PI/180);
    m.scale(item.flipX?-1:1,item.flipY?-1:1);
    if(item.type==='image'){
      drawContained(m,image,item.w,item.h);
    }else{
      const frame=inkGeometry(item);
      m.translate(-item.w/2,-item.h/2);
      if(frame!==item)m.scale(item.w/frame.w,item.h/frame.h);
      for(const stroke of drawingStrokes(item))for(const part of paintInk({...stroke,color:stroke.color||item.color},frame.x,frame.y,item.fillEnabled?(item.fillColor||stroke.fillColor||'#F87209'):'none')){
        drawInkPart(m,part);
      }
    }
    // Fit to painted pixels after rotation/flip, not the transparent PNG box.
    const rgba=m.getImageData(0,0,SHADOW_SIDE,SHADOW_SIDE).data;
    let left=SHADOW_SIDE,right=-1,top=SHADOW_SIDE,base=-1;
    for(let y=0;y<SHADOW_SIDE;y++)for(let x=0;x<SHADOW_SIDE;x++)if(rgba[(y*SHADOW_SIDE+x)*4+3]>16){
      left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);base=Math.max(base,y);
    }
    if(base<0)return null;
    const height=Math.max(4,base-top), center=(left+right)/2, reach=objectShadowReach(item)/100;
    const projection=newShadowCanvas(), projected=projection.getContext('2d');
    const canvas=newShadowCanvas(), shadow=canvas.getContext('2d');
    const project=(matrix,blur,alpha)=>{
      projected.setTransform(1,0,0,1,0,0);
      projected.clearRect(0,0,SHADOW_SIDE,SHADOW_SIDE);
      projected.setTransform(...matrix);
      projected.drawImage(mask,0,0);
      // Render only the silhouette's softened alpha, not the colored source.
      // Canvas shadowBlur is in bitmap units, so every surface shares this image.
      shadow.shadowColor='#382D29';
      shadow.shadowBlur=blur;
      shadow.shadowOffsetY=-SHADOW_SIDE*2;
      shadow.globalAlpha=alpha;
      shadow.drawImage(projection,0,SHADOW_SIDE*2);
    };
    if(mode==='ground'){
      // Project around the actual alpha baseline: changing reach never moves the contact.
      const skew=-.52*direction, depth=.32*reach;
      project([1,0,skew*reach,depth,-skew*reach*base,(1-depth)*base],Math.max(1.2,height*.037),.62);
      project([1,0,skew*.24,.065,-skew*.24*base,.935*base+1],Math.max(.9,height*.014),.42);
    }else if(mode==='floating'){
      const shift=direction*Math.max(4,height*.12), gap=Math.max(5,height*.16)*reach;
      project([.82,0,-.1,.17,center*.18+shift+base*.1,base+gap-.17*top],Math.max(2,height*.072),.64);
    }else{
      const shift=direction*Math.max(4,height*.088)*reach;
      project([1,0,-.10*direction,1,shift+.10*direction*base,Math.max(2,height*.025)],Math.max(1.2,height*.038),.66);
    }
    return {canvas,url:canvas.toDataURL('image/png')};
  }
  function objectShadowArtwork(item,image=null){
    const mode=objectShadowMode(item);
    if(mode==='none')return Promise.resolve(null);
    const direction=objectShadowDirection(item);
    const art=item.type==='image'?item.src:JSON.stringify([item.x,item.y,item.inkFrame,item.strokes,item.path,item.fillEnabled,item.strokeWidth]);
    const key=JSON.stringify([mode,direction,objectShadowReach(item),item.w,item.h,item.rotation,item.flipX,item.flipY,art]);
    const cached=objectShadowCache.get(item);
    if(cached?.key===key)return cached.promise;
    const source=item.type==='image'?(image?Promise.resolve(image):loadImage(item.src)):Promise.resolve(null);
    // Imported external images may disallow pixel reads. Keep the original art.
    const promise=source.then(asset=>makeObjectShadow(item,asset,mode,direction)).catch(()=>null);
    objectShadowCache.set(item,{key,promise});
    return promise;
  }
  function updateObjectShadow(element,item,image=null){
    let shadow=element.querySelector(':scope > .object-shadow');
    if(objectShadowMode(item)==='none'){shadow?.remove();return;}
    if(!shadow){
      shadow=document.createElement('span');
      shadow.className='object-shadow';
      shadow.setAttribute('aria-hidden','true');
      element.prepend(shadow);
    }
    const size=objectShadowSize(item);
    shadow.style.setProperty('--object-shadow-strength',String(objectShadowStrength(item)));
    const promise=objectShadowArtwork(item,image);
    shadow.shadowArtwork=promise;
    promise.then(art=>{
      if(shadow.shadowArtwork!==promise||!shadow.isConnected)return;
      if(art){
        shadow.style.width=(size/item.w*100)+'%';
        shadow.style.height=(size/item.h*100)+'%';
        shadow.style.transform=`scale(${item.flipX?-1:1},${item.flipY?-1:1}) rotate(${-(item.rotation||0)}deg) translate(-50%,-50%)`;
        shadow.style.backgroundImage=`url("${art.url}")`;
      }
      else shadow.style.removeProperty('background-image');
      element.syncContinuations?.(true);
    });
  }
  function objectShadowInspector(item) {
    if(!['image','drawing'].includes(item.type)||item.mockupOnly||item.hidden||item.visible===false)return '';
    const mode=objectShadowMode(item),strength=Math.round(objectShadowStrength(item)*100),reach=objectShadowReach(item);
    const reachLabel=mode==='ground'?'Alcance':mode==='floating'?'Separación':'Distancia a la pared';
    return `<div class="field object-shadow-controls"><label for="p-object-shadow">Sombra del objeto</label>
      <select id="p-object-shadow">${Object.entries(OBJECT_SHADOWS).map(([id,label])=>`<option value="${id}" ${mode===id?'selected':''}>${label}</option>`).join('')}</select>
      ${mode==='none'?'':`<label for="p-object-shadow-strength">Intensidad · <output id="object-shadow-strength-label">${strength}%</output></label><input id="p-object-shadow-strength" type="range" min="15" max="100" value="${strength}"><label for="p-object-shadow-reach">${reachLabel} · <output id="object-shadow-reach-label">${reach}%</output></label><input id="p-object-shadow-reach" type="range" min="25" max="200" step="5" value="${reach}"><label for="p-object-shadow-direction">Dirección</label><select id="p-object-shadow-direction"><option value="right" ${objectShadowDirection(item)>0?'selected':''}>Hacia la derecha</option><option value="left" ${objectShadowDirection(item)<0?'selected':''}>Hacia la izquierda</option></select>`}</div>`;
  }
  function bindObjectShadowInspector(item){
    const change=(key,value)=>{snapshot();item.objectShadow={...item.objectShadow,[key]:value};commit();};
    $('#p-object-shadow')?.addEventListener('change',event=>change('mode',event.target.value));
    $('#p-object-shadow-direction')?.addEventListener('change',event=>change('direction',event.target.value));
    const strength=$('#p-object-shadow-strength');
    strength?.addEventListener('input',event=>{
      $('#object-shadow-strength-label').textContent=event.target.value+'%';
      $$('[data-id="'+CSS.escape(item.id)+'"] > .object-shadow, [data-source-id="'+CSS.escape(item.id)+'"] > .object-shadow').forEach(shadow=>shadow.style.setProperty('--object-shadow-strength',String(Number(event.target.value)/100)));
    });
    strength?.addEventListener('change',event=>change('strength',Number(event.target.value)));
    const reach=$('#p-object-shadow-reach');
    let queuedFrame=0;
    reach?.addEventListener('input',()=>{
      $('#object-shadow-reach-label').textContent=reach.value+'%';
      if(queuedFrame)return;
      queuedFrame=requestAnimationFrame(()=>{
        queuedFrame=0;
        if(!reach.isConnected)return;
        const element=activeCanvas()?.querySelector(`[data-id="${CSS.escape(item.id)}"]`);
        if(element)updateObjectShadow(element,{...item,objectShadow:{...item.objectShadow,reach:clampShadowReach(reach.value)}});
      });
    });
    reach?.addEventListener('change',()=>{
      if(queuedFrame)cancelAnimationFrame(queuedFrame);
      queuedFrame=0;
      const value=clampShadowReach(reach.value);
      if(value===objectShadowReach(item))return;
      const focused=document.activeElement===reach;
      change('reach',value);
      if(focused)$('#p-object-shadow-reach')?.focus({preventScroll:true});
    });
  }
  function clipIsolatedInk(element,item) {
    // The element rotates and flips around its center. Transform the artboard corners
    // back into its border box, so only this ink is clipped (not regular offstage objects).
    const centerX=item.x+item.w/2,centerY=item.y+item.h/2,angle=(item.rotation||0)*Math.PI/180;
    const cos=Math.cos(angle),sin=Math.sin(angle),flipX=item.flipX?-1:1,flipY=item.flipY?-1:1;
    const corners=[[0,0],[LOGICAL_WIDTH,0],[LOGICAL_WIDTH,state.pageHeight],[0,state.pageHeight]];
    element.style.clipPath='polygon('+corners.map(([x,y])=>{
      const dx=x-centerX,dy=y-centerY;
      return `${item.w/2+(dx*cos+dy*sin)*flipX}px ${item.h/2+(-dx*sin+dy*cos)*flipY}px`;
    }).join(',')+')';
  }
  const layerBlurModes={none:'Sin desenfoque',gaussian:'Gaussiano',motion:'Movimiento',zoom:'Zoom'};
  const layerBlurPreviewCache=new WeakMap();
  function layerBlur(item) {
    const legacy=item.type==='image'?Number(item.blur)||0:0;
    if(!['image','drawing'].includes(item.type)||item.mockupOnly)return {mode:'none',amount:0,angle:0};
    const value=item.blurEffect;
    const rawMode=value?.mode;
    const mode=typeof rawMode==='string'&&Object.hasOwn(layerBlurModes,rawMode)?rawMode:legacy>0?'gaussian':'none';
    const amount=Number(value?.amount??legacy),angle=Number(value?.angle)||0;
    return {mode,amount:Math.max(0,Math.min(36,Number.isFinite(amount)?amount:0)),angle:Math.max(-180,Math.min(180,angle))};
  }
  function layerBlurMargin(item,effect=layerBlur(item)) {
    if(effect.mode==='none'||!effect.amount)return 0;
    const a=effect.amount;
    return Math.ceil(effect.mode==='gaussian'?a*3+2:effect.mode==='motion'?a/2+2:Math.max(item.w,item.h)*a/200+2);
  }
  function makeBlurSurface(width,height) {
    const canvas=document.createElement('canvas');
    canvas.width=width;canvas.height=height;
    return canvas;
  }
  // Three separable box passes approximate a Gaussian without striped gaps
  // for thin Pencil lines at high strength, including WebKit without ctx.filter.
  function gaussianLayerPixels(source,out,sigmaX,sigmaY){
    const w=source.width,h=source.height,frame=source.getContext('2d').getImageData(0,0,w,h);
    const rgba=frame.data,scratch=new Uint8Array(rgba.length);
    for(let i=0;i<rgba.length;i+=4){
      const alpha=rgba[i+3]/255;
      rgba[i]=Math.round(rgba[i]*alpha);rgba[i+1]=Math.round(rgba[i+1]*alpha);rgba[i+2]=Math.round(rgba[i+2]*alpha);
    }
    const radii=sigma=>{
      let low=Math.max(1,Math.floor(Math.sqrt(4*sigma*sigma+1)));
      if(low%2===0)low--;
      const count=Math.max(0,Math.min(3,Math.round((12*sigma*sigma-3*low*low-12*low-9)/(-4*low-4))));
      return [0,1,2].map(index=>(index<count?low-1:low+1)/2);
    };
    const box=(read,write,radius,length,lines,stride,lineStep)=>{
      const span=radius*2+1,step=stride*4;
      for(let line=0;line<lines;line++){
        const start=line*lineStep*4;
        let red=0,green=0,blue=0,alpha=0;
        for(let i=0;i<=Math.min(radius,length-1);i++){
          const x=start+i*step;red+=read[x];green+=read[x+1];blue+=read[x+2];alpha+=read[x+3];
        }
        for(let i=0,pos=start;i<length;i++,pos+=step){
          write[pos]=Math.round(red/span);write[pos+1]=Math.round(green/span);
          write[pos+2]=Math.round(blue/span);write[pos+3]=Math.round(alpha/span);
          if(i>=radius){const x=pos-radius*step;red-=read[x];green-=read[x+1];blue-=read[x+2];alpha-=read[x+3];}
          if(i+radius+1<length){const x=pos+(radius+1)*step;red+=read[x];green+=read[x+1];blue+=read[x+2];alpha+=read[x+3];}
        }
      }
    };
    const xRadii=radii(sigmaX),yRadii=radii(sigmaY);
    for(let pass=0;pass<3;pass++){
      box(rgba,scratch,xRadii[pass],w,h,1,w);box(scratch,rgba,yRadii[pass],h,w,w,1);
    }
    for(let i=0;i<rgba.length;i+=4){
      const alpha=rgba[i+3];if(!alpha)continue;
      rgba[i]=Math.min(255,Math.round(rgba[i]*255/alpha));rgba[i+1]=Math.min(255,Math.round(rgba[i+1]*255/alpha));rgba[i+2]=Math.min(255,Math.round(rgba[i+2]*255/alpha));
    }
    out.putImageData(frame,0,0);
  }
  // Same bounded premultiplied sample accumulation in the editor and exports.
  function renderLayerBlurSurface(item,image=null,scale=1,preview=false) {
    const effect=layerBlur(item),pad=layerBlurMargin(item,effect);
    if(!pad||!(item.w>0&&item.h>0)||!Number.isFinite(item.w+item.h+pad))return null;
    const width=item.w+pad*2,height=item.h+pad*2,budget=preview?(effect.mode==='gaussian'?220000:360000):1800000;
    const density=Math.min(Math.max(.5,scale),1600/Math.max(width,height),Math.sqrt(budget/(width*height)));
    const w=Math.max(1,Math.ceil(width*density)),h=Math.max(1,Math.ceil(height*density));
    const source=makeBlurSurface(w,h),initial=source.getContext('2d');
    if(!initial)return null;
    initial.translate(w/2,h/2);initial.scale(w/width,h/height);
    if(item.type==='image'){
      if(!image?.naturalWidth)return null;
      drawContained(initial,image,item.w,item.h);
    }else drawLayerInk(initial,item);
    const target=makeBlurSurface(w,h),out=target.getContext('2d');
    if(!out)return null;
    const xRatio=w/width,yRatio=h/height;
    if(effect.mode==='gaussian'){
      try{gaussianLayerPixels(source,out,effect.amount*xRatio,effect.amount*yRatio);}
      catch(error){
        if(error?.name!=='SecurityError')throw error;
        // A linked foreign image remains usable as a preview without reading its pixels.
        const weights=Array.from({length:25},(_,i)=>Math.exp(-(((i-12)*.25)**2)/2));
        const weightSum=weights.reduce((sum,v)=>sum+v,0);
        const temp=makeBlurSurface(w,h),pass=temp.getContext('2d');
        if(!pass)return null;
        pass.globalCompositeOperation=out.globalCompositeOperation='lighter';
        for(const [i,weight] of weights.entries()){
          pass.globalAlpha=weight/weightSum;pass.drawImage(source,(i-12)*.25*effect.amount*xRatio,0);
        }
        for(const [i,weight] of weights.entries()){
          out.globalAlpha=weight/weightSum;out.drawImage(temp,0,(i-12)*.25*effect.amount*yRatio);
        }
        temp.width=temp.height=0;
      }
    }else{
      const samples=17;out.globalCompositeOperation='lighter';out.globalAlpha=1/samples;
      const radians=effect.angle*Math.PI/180;
      const dx=Math.cos(radians)*effect.amount*xRatio,dy=Math.sin(radians)*effect.amount*yRatio;
      for(let i=0;i<samples;i++){
        const t=i/(samples-1);
        if(effect.mode==='motion')out.drawImage(source,(t-.5)*dx,(t-.5)*dy);
        else{
          const zoom=1+t*effect.amount/100;
          out.drawImage(source,(1-zoom)*w/2,(1-zoom)*h/2,w*zoom,h*zoom);
        }
      }
    }
    source.width=source.height=0;
    return {canvas:target,pad,width,height};
  }
  function drawLayerInk(ctx,item) {
    const frame=inkGeometry(item);
    ctx.save();ctx.translate(-item.w/2,-item.h/2);
    if(frame!==item)ctx.scale(item.w/frame.w,item.h/frame.h);
    for(const stroke of drawingStrokes(item))for(const part of paintInk({...stroke,color:stroke.color||item.color},frame.x,frame.y,item.fillEnabled?(item.fillColor||stroke.fillColor||'#F87209'):'none')){
      drawInkPart(ctx,part);
    }
    ctx.restore();
  }
  function applyLayerBlurPreview(element,item,previewEffect=null) {
    const original=element?.querySelector(item.type==='image'?':scope > img':':scope > svg');
    if(!original)return;
    const activeEffect=previewEffect||layerBlur(item),key=JSON.stringify([activeEffect,item.src,item.w,item.h,item.color,item.fillEnabled,item.fillColor,item.path,item.strokeWidth]);
    let cache=layerBlurPreviewCache.get(item);
    const update=previewEffect?{...item,blurEffect:activeEffect}:item;
    if(!layerBlurMargin(item,activeEffect)){
      element.querySelector(':scope > .placed-layer-blur')?.remove();original.classList.remove('layer-blur-source-hidden');return;
    }
    if(item.type==='image'&&!original.naturalWidth)return;
    if(!cache||cache.key!==key||cache.strokes!==item.strokes||cache.source!==original.getAttribute('src')){
      cache={key,strokes:item.strokes,source:original.getAttribute('src'),surface:renderLayerBlurSurface(update,item.type==='image'?original:null,1.25,true)};
      layerBlurPreviewCache.set(item,cache);
    }
    const surface=cache.surface;
    if(!surface)return;
    let overlay=element.querySelector(':scope > canvas.placed-layer-blur');
    if(!overlay){
      overlay=document.createElement('canvas');overlay.className='placed-layer-blur';overlay.setAttribute('aria-hidden','true');original.after(overlay);
    }
    overlay.width=surface.canvas.width;overlay.height=surface.canvas.height;
    overlay.style.cssText=`--layer-blur-pad:${surface.pad}px`;
    overlay.getContext('2d')?.drawImage(surface.canvas,0,0);
    original.classList.add('layer-blur-source-hidden');
  }
  function copyLayerBlurPreview(original,copy) {
    const source=original.querySelector(':scope > canvas.placed-layer-blur'),target=copy.querySelector(':scope > canvas.placed-layer-blur');
    if(!source||!target)return;
    target.width=source.width;target.height=source.height;
    target.getContext('2d')?.drawImage(source,0,0);
  }
  function layerBlurInspector(item) {
    if(!['image','drawing'].includes(item.type)||item.mockupOnly)return '';
    const {mode,amount,angle}=layerBlur(item);
    return `<details class="layer-blur-inspector"${mode==='none'?'':' open'}><summary>Desenfoque</summary>
      <div class="field"><label for="p-blur-mode">Tipo de desenfoque</label><select id="p-blur-mode">${Object.entries(layerBlurModes).map(([key,label])=>`<option value="${key}"${mode===key?' selected':''}>${label}</option>`).join('')}</select></div>
      <div class="field" id="p-blur-strength-field"${mode==='none'?' hidden':''}><label for="p-blur">Intensidad: <output id="blur-value" for="p-blur">${amount}${mode==='zoom'?'%':' px'}</output></label><input id="p-blur" type="range" min="0" max="36" step="0.5" value="${amount}"></div>
      <div class="field" id="p-blur-angle-field"${mode==='motion'?'':' hidden'}><label for="p-blur-angle">Dirección: <output id="blur-angle-value" for="p-blur-angle">${angle}°</output></label><input id="p-blur-angle" type="range" min="-180" max="180" step="1" value="${angle}"><small>0° es horizontal.</small></div>
      <p class="layer-blur-help">Solo cambia esta capa. También se ve al exportar.</p>
    </details>`;
  }
  function bindLayerBlurInspector(item) {
    const mode=$('#p-blur-mode'),amount=$('#p-blur'),angle=$('#p-blur-angle');
    if(!mode||!amount||!angle)return;
    const read=()=>({mode:mode.value,amount:Number(amount.value),angle:Number(angle.value)});
    let frame=0;
    const refreshValues=()=>{
      $('#blur-value').value=amount.value+(mode.value==='zoom'?'%':' px');
      $('#blur-angle-value').value=angle.value+'°';
      $('#p-blur-strength-field').hidden=mode.value==='none';
      $('#p-blur-angle-field').hidden=mode.value!=='motion';
    };
    const preview=()=>{
      refreshValues();
      if(frame)return;
      frame=requestAnimationFrame(()=>{
        frame=0;if(!mode.isConnected)return;
        const element=activeCanvas()?.querySelector(`[data-id="${CSS.escape(item.id)}"]`);
        if(element){applyLayerBlurPreview(element,item,read());element.syncContinuations?.(true);}
      });
    };
    const change=event=>{
      cancelAnimationFrame(frame);frame=0;
      const next=read(),before=layerBlur(item);
      if(!Object.hasOwn(layerBlurModes,next.mode))return;
      if(event.target===mode&&next.mode!=='none'&&!next.amount)next.amount=next.mode==='gaussian'?3:16;
      if(JSON.stringify(next)===JSON.stringify(before))return;
      const focus=document.activeElement===event.target,eventId=event.target.id,oldScroll=$('#inspector-content').scrollTop;
      snapshot();item.blurEffect=next;delete item.blur;commit();
      $('#inspector-content').scrollTop=oldScroll;
      const control=$('#'+eventId);
      if(eventId==='p-blur-mode'&&control)control.closest('details').open=true;
      if(focus)control?.focus({preventScroll:true});
    };
    mode.addEventListener('change',change);
    for(const control of [amount,angle]){
      control.addEventListener('input',preview);control.addEventListener('change',change);
    }
  }
  function layerOpacity(item) {
    if(!['image','drawing','shape'].includes(item.type)||item.mockupOnly||!Number.isFinite(item.opacity))return 100;
    return Math.max(0,Math.min(100,Math.round(item.opacity)));
  }
  function bindLayerOpacity(item) {
    const slider=$('#p-opacity'),value=$('#p-opacity-value');
    if(!slider)return;
    const renderValue=()=>{
      const percent=slider.valueAsNumber;
      value.textContent=percent+' %';
      slider.setAttribute('aria-valuetext',percent+' %');
      const selector='[data-id="'+CSS.escape(item.id)+'"]';
      const element=activeCanvas()?.querySelector(selector);
      element?.style.setProperty('--layer-alpha',String(percent/100));
      element?.syncContinuations(false);
    };
    slider.addEventListener('input',renderValue);
    slider.addEventListener('change',()=>{
      const percent=slider.valueAsNumber;
      if(!Number.isFinite(percent)||percent===layerOpacity(item))return;
      const focus=document.activeElement===slider;
      const previousScroll=$('#inspector-content').scrollTop;
      snapshot();
      if(percent===100)delete item.opacity;
      else item.opacity=percent;
      commit();
      $('#inspector-content').scrollTop=previousScroll;
      if(focus)$('#p-opacity')?.focus({preventScroll:true});
    });
  }
  const EPISODE_ALIGNMENT_KEY='mandarinita-editor-smart-alignment';
  let episodeAlignment=true;
  try { episodeAlignment=localStorage.getItem(EPISODE_ALIGNMENT_KEY)!=='off'; } catch {}
  function makeEpisodeAlignmentOverlay(board) {
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.classList.add('episode-alignment-guides');
    svg.setAttribute('viewBox',`0 0 ${LOGICAL_WIDTH} ${state.pageHeight}`);
    svg.setAttribute('aria-hidden','true');
    const lines=Array.from({length:2},()=>['halo','ink'].map(tone=>{
      const line=document.createElementNS(svg.namespaceURI,'line');
      line.classList.add('guide-'+tone);
      line.setAttribute('vector-effect','non-scaling-stroke');
      svg.append(line);
      return line;
    }));
    return {
      show(guides) {
        if (!guides.length) { svg.remove();return; }
        for (let index=0;index<lines.length;index++) {
          const guide=guides[index];
          for(const line of lines[index]) {
            line.style.display=guide?'':'none';
            if(!guide)continue;
            const {axis,position,start,end}=guide;
            const limit=axis==='x'?state.pageHeight:LOGICAL_WIDTH;
            const lo=Math.max(0,start),hi=Math.min(limit,end);
            const coords = axis==='x'?[position,lo,position,hi]:[lo,position,hi,position];
            ['x1','y1','x2','y2'].forEach((name,n)=>line.setAttribute(name,coords[n]));
          }
        }
        if(!svg.isConnected)board.append(svg);
      },
      clear(){svg.remove();}
    };
  }
  function renderItem(item, index, panelIndex, boardCanvas, syncContinuationCopies) {
    if(item.draftSketch&&(item.hidden||item.visible===false))return;
    const element = document.createElement('div');
    element.syncContinuations=(refreshContent=true)=>{
      if(item.isolatedInk){
        if(!panelFocusActive())clipIsolatedInk(element,item);
        return;
      }
      syncContinuationCopies?.(item,panelIndex,element,refreshContent);
    };
    element.className = `placed${item.mockupOnly ? ' mockup-only' : ''}${state.selected === item.id && !item.locked ? ' selected' : ''}${item.locked ? ' locked' : ''}${backgroundPickerItemId === item.id ? ' sampling-background' : ''}${item.type === 'bubble' ? ` bubble bubble-${item.kind}${item.tail ? ' has-tail' : ''}` : ''}${item.type === 'drawing' ? ' drawing' : ''}${isFullyOffstage(item) ? ' offstage' : ''}`;
    element.dataset.id = item.id;
    element.classList.toggle('manual-text-box',Boolean(item.manualTextBox));
    element.style.cssText = `left:${item.x}px;top:${item.y}px;width:${item.w}px;height:${item.h}px;transform:rotate(${item.rotation || 0}deg) scale(${item.flipX ? -1 : 1},${item.flipY ? -1 : 1});--tail-x:${item.tailX ?? 28}%;z-index:${index + 1};`;
    if(layerOpacity(item)<100) element.style.setProperty('--layer-alpha',String(layerOpacity(item)/100));
    if (item.type === 'image') {
      const img = document.createElement('img'); img.src = item.src; img.alt = item.mockupOnly ? '' : item.name; if(item.mockupOnly&&state.mockupPreview===false)element.hidden=true;element.append(img);
      if(layerBlurMargin(item)){
        if(img.naturalWidth)applyLayerBlurPreview(element,item);
        else img.addEventListener('load',()=>{if(element.isConnected){applyLayerBlurPreview(element,item);element.syncContinuations(true);}},{once:true});
      }
    } else if (item.type === 'drawing') {
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('viewBox', `0 0 ${item.w} ${item.h}`); svg.setAttribute('aria-label', item.name);
      renderDrawingContents(svg,item);
      element.append(svg);
      applyLayerBlurPreview(element,item);
    } else if (item.type === 'shape') {
      const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
      svg.classList.add('shape-layer-art');
      svg.setAttribute('aria-hidden','true');
      svg.innerHTML=shapeMarkup(item,true);
      element.append(svg);
    } else if (item.type === 'text') {
      element.classList.add('text-layer');
      const textarea=document.createElement('textarea');textarea.setAttribute('aria-label',`Texto: ${item.name}`);textarea.value=item.text||'';textarea.readOnly=Boolean(item.locked);textarea.tabIndex=item.locked?-1:0;textarea.style.fontSize=`${displayTextSize(item)}px`;textarea.style.fontWeight=String(item.fontWeight||600);textarea.style.textAlign=item.align||'center';textarea.style.color=item.color||'#292725';textarea.style.fontFamily=`'${item.fontFamily||'Fredoka'}', sans-serif`;if(item.textEffect==='outline'){textarea.style.webkitTextStroke='1.2px #fff';textarea.style.paintOrder='stroke fill';}else if(item.textEffect==='shadow')textarea.style.textShadow='2px 3px 0 #0003';
      if(item.textCurve){textarea.classList.add('curved-text-input');updateCurvedTextElement(item,element);}
      textarea.onfocus=()=>{element.classList.add('editing-curved-text');if(!item._typingSnapshot){snapshot();item._typingSnapshot=true;}};textarea.onblur=()=>{element.classList.remove('editing-curved-text');delete item._typingSnapshot;autosave();};
      textarea.oninput=()=>{item.text=textarea.value;if(!item.manualTextBox){textarea.style.height='auto';item.h=Math.max(56,Math.min(state.pageHeight-item.y,textarea.scrollHeight+12));element.style.height=`${item.h}px`;}updateCurvedTextElement(item,element);element.syncContinuations(true);autosave();};element.append(textarea);
    } else {
      const textarea = document.createElement('textarea'); textarea.setAttribute('aria-label', `Texto: ${item.name}`); textarea.value = item.text || ''; textarea.readOnly=Boolean(item.locked); textarea.tabIndex=item.locked?-1:0;
      styleBubbleText(item, textarea);
      if(item.bubbleGeometry==='contour')textarea.placeholder='Escribe aquí…';
      textarea.onblur = () => { delete item._typingSnapshot; autosave(); };
      textarea.oninput = () => {
        if (!item._typingSnapshot) { snapshot(); item._typingSnapshot = true; }
        if(item.textMarks?.length){
          const before=String(item.text||'');
          const next=bubbleMarkSpans(rebaseBubbleMarks(before,textarea.value,bubbleMarkMask(item,before)));
          if(next.length)item.textMarks=next;else delete item.textMarks;
        }
        item.text=textarea.value;
        fitBubbleText(item,element,true);
        autosave();
      };
      element.append(textarea);
      requestAnimationFrame(()=>fitBubbleText(item,element,true));
    }
    const moveHandle=document.createElement('button');moveHandle.className='move-handle';moveHandle.type='button';moveHandle.innerHTML=svgIcon('move');moveHandle.hidden=item.id!==state.selected||item.locked;moveHandle.setAttribute('aria-label',`Mover capa ${item.name}`);moveHandle.title=`Arrastra para mover ${item.name}`;element.append(moveHandle);
    for(const [axis,label] of [['corner','tamaño'],['width','ancho'],['height','alto']]){
      const handle=document.createElement('button');
      handle.className='resize-handle';handle.type='button';handle.dataset.resizeAxis=axis;
      handle.setAttribute('aria-label',`Cambiar ${label} de ${item.name}`);
      handle.title=`Arrastra para cambiar el ${label}, incluso fuera de la viñeta`;
      handle.hidden=item.id!==state.selected||Boolean(item.locked);
      element.append(handle);
      attachResize(handle,element,item,boardCanvas,panelIndex,axis,()=>element.syncContinuations(false));
    }
    element.tabIndex=-1;
    setupCanvasContextTarget(element,item,panelIndex,boardCanvas);
    const beginMove=(event,fromHandle=false)=>{
      const drawMode=$('#toggle-draw').getAttribute('aria-pressed')==='true';
      const fingerHandle=drawMode&&!drawWithFinger&&event.pointerType==='touch'&&fromHandle;
      if(episodeLayerGesture||pinchZoom||item.locked||event.button!==0||(event.pointerType==='mouse'&&$('#stage-wrap').classList.contains('pan-ready'))||state.active!==panelIndex||state.selected!==item.id||(drawMode&&!fingerHandle))return;
      if(fingerHandle)event.stopPropagation();
      event.preventDefault();
      const start={point:episodeCanvasPoint(event,boardCanvas),ix:item.x,iy:item.y,moved:false};
      const alignment=globalThis.MandarinitaAlignment;
      let references, alignmentLocks=[], guideOverlay;
      const controller=new AbortController(),options={capture:true,signal:controller.signal};
      let previousUndo,previousRedo;
      try{element.setPointerCapture(event.pointerId);}catch{}
      function finish(cancelled=false){
        controller.abort();
        guideOverlay?.clear();
        if(episodeLayerGesture?.pointerId===event.pointerId)episodeLayerGesture=null;
        try{if(element.hasPointerCapture(event.pointerId))element.releasePointerCapture(event.pointerId);}catch{}
        $$('.transfer-target').forEach(target=>target.classList.remove('transfer-target'));
        if(!cancelled||!start.moved)return;
        item.x=start.ix;item.y=start.iy;
        element.style.left=`${item.x}px`;element.style.top=`${item.y}px`;
        element.classList.toggle('offstage',isFullyOffstage(item));
        syncContinuationCopies?.(item,panelIndex,element);
        undoStack=previousUndo;redoStack=previousRedo;refreshEpisodeHistory();
      }
      episodeLayerGesture={pointerId:event.pointerId,pointerType:event.pointerType,get moved(){return start.moved;},cancel:()=>finish(true)};
      window.addEventListener('pointermove',moveEvent=>{
        if(moveEvent.pointerId!==event.pointerId)return;
        if(state.active!==panelIndex||state.selected!==item.id){finish(true);return;}
        const point=episodeCanvasPoint(moveEvent,boardCanvas),dx=point.x-start.point.x,dy=point.y-start.point.y;
        if(!start.moved){
          const threshold=event.pointerType==='touch'?8:2;
          if(Math.hypot(moveEvent.clientX-event.clientX,moveEvent.clientY-event.clientY)<=threshold)return;
          previousUndo=[...undoStack];previousRedo=[...redoStack];snapshot();
          start.moved=true;
        }
        const raw={x:start.ix+dx,y:start.iy+dy,w:item.w,h:item.h,rotation:item.rotation};
        // Disable snapping once leaving this viñeta so neighboring-panel drags
        // retain their existing transfer behavior.
        if(alignment&&episodeAlignment&&point.x>=0&&point.x<=LOGICAL_WIDTH&&point.y>=0&&point.y<=state.pageHeight){
          references??=alignment.targets(state.panels[panelIndex].items,item,LOGICAL_WIDTH,state.pageHeight,state.mockupPreview!==false);
          const snapped=alignment.align(raw,references,canvasScale(boardCanvas),alignmentLocks);
          alignmentLocks=snapped.locks;item.x=snapped.x;item.y=snapped.y;
          if(snapped.guides.length)guideOverlay??=makeEpisodeAlignmentOverlay(boardCanvas);
          guideOverlay?.show(snapped.guides);
        }else{
          item.x=raw.x;item.y=raw.y;alignmentLocks=[];guideOverlay?.clear();
        }
        characterGyroscope?.schedule();
        element.style.left=`${item.x}px`;element.style.top=`${item.y}px`;
        syncContinuationCopies?.(item,panelIndex,element);
        element.classList.toggle('offstage',isFullyOffstage(item));
        $$('.transfer-target').forEach(target=>target.classList.remove('transfer-target'));
        const candidate=$$('.artboard-canvas').find(canvas=>canvas!==boardCanvas&&withinEpisodeCanvas(canvas,moveEvent))||$$('.panel-card').find(card=>{
          const rect=card.getBoundingClientRect();
          return Number(card.dataset.panelIndex)!==panelIndex&&moveEvent.clientX>=rect.left&&moveEvent.clientX<=rect.right&&moveEvent.clientY>=rect.top&&moveEvent.clientY<=rect.bottom;
        });
        if(candidate&&Number(candidate.dataset.panelIndex)!==panelIndex)candidate.classList.add('transfer-target');
      },options);
      const cancelMove=next=>{if(next.pointerId===event.pointerId)finish(true);};
      element.addEventListener('lostpointercapture',cancelMove,{signal:controller.signal});
      window.addEventListener('pointercancel',cancelMove,options);
      window.addEventListener('pointerup',upEvent=>{
        if(upEvent.pointerId!==event.pointerId)return;
        if(state.active!==panelIndex||state.selected!==item.id){finish(true);return;}
        finish();
        if(!start.moved)return;
        stageIgnoreClickUntil=performance.now()+240;
        const targetCanvas=$$('.artboard-canvas').find(canvas=>canvas!==boardCanvas&&withinEpisodeCanvas(canvas,upEvent));
        const targetCard=targetCanvas?null:$$('.panel-card').find(card=>{
          const rect=card.getBoundingClientRect();
          return Number(card.dataset.panelIndex)!==panelIndex&&upEvent.clientX>=rect.left&&upEvent.clientX<=rect.right&&upEvent.clientY>=rect.top&&upEvent.clientY<=rect.bottom;
        });
        const targetIndex=Number((targetCanvas||targetCard)?.dataset.panelIndex??panelIndex);
        if(targetIndex!==panelIndex&&state.panels[targetIndex]){
          const source=state.panels[panelIndex],target=state.panels[targetIndex],sourceIndex=source.items.indexOf(item);
          if(sourceIndex>=0){
            source.items.splice(sourceIndex,1);
            if(item.continuousInk&&!item.isolatedInk&&targetCanvas)item.x+=(panelIndex-targetIndex)*LOGICAL_WIDTH;
            else if(targetCanvas){
              const point=episodeCanvasPoint(upEvent,targetCanvas);
              item.x=Math.max(0,Math.min(LOGICAL_WIDTH-item.w,point.x-item.w/2));
              item.y=Math.max(0,Math.min(state.pageHeight-item.h,point.y-item.h/2));
            }else{
              item.x=Math.max(0,(LOGICAL_WIDTH-item.w)/2);item.y=Math.max(0,(state.pageHeight-item.h)/2);
            }
            target.items.push(item);state.active=targetIndex;state.selected=item.id;
            commit();return;
          }
        }
        autosave();renderOffstage();renderLayers();
      },options);
    };
    beginEpisodeLayerMove.set(element,beginMove);
    element.onpointerdown = event => {
      if(event.defaultPrevented)return;
      if (backgroundPickerItemId === item.id) {
        event.preventDefault(); event.stopPropagation();
        sampleImageColorAt(item, event.clientX, event.clientY, element, boardCanvas).then(color => {
          item.backgroundSample = [color.r, color.g, color.b]; clearBackgroundPicker(); autosave(); renderInspector();
          const status = $('#bg-remove-status');
          if (status) { status.hidden = false; status.textContent = `Color ${color.hex} seleccionado. Pulsa “Quitar fondo”.`; }
          toast(`Color de fondo seleccionado: ${color.hex}.`);
        }).catch(error => {
          const status = $('#bg-remove-status');
          if (status) { status.hidden = false; status.textContent = error instanceof Error ? error.message : 'No pude leer ese color.'; }
          toast(status?.textContent || 'No pude leer ese color.');
        });
        return;
      }
      if(event.altKey){
        const stack=[...new Set(document.elementsFromPoint(event.clientX,event.clientY).map(node=>node.closest?.('.placed')).filter(node=>node&&node.dataset.id&&node.closest('.artboard-canvas')===boardCanvas))];
        if(stack.length>1){const index=stack.findIndex(node=>node.dataset.id===item.id),next=stack[(index+1)%stack.length];if(next){event.preventDefault();selectItem(next.dataset.id);return;}}
      }
      if(event.target.closest('.resize-handle'))return;
      if(event.target.tagName==='TEXTAREA'){
        // Only open the keyboard after a confirmed tap, not on the first
        // contact of a pinch that happens to start over a text box.
        if(event.pointerType==='touch')event.preventDefault();
        return;
      }
      beginMove(event,Boolean(event.target.closest('.move-handle')));
    };
    element.onclick=event=>{
      event.stopPropagation();
      if(item.locked)return;
      if(state.active!==panelIndex)setActivePanel(panelIndex,true);
      selectItem(item.id);
      if(event.target.tagName==='TEXTAREA')event.target.focus({preventScroll:true});
    };
    if ($('#toggle-draw').getAttribute('aria-pressed') === 'true') element.style.pointerEvents = 'none';
    boardCanvas.append(element);
    if(item.isolatedInk&&!panelFocusActive())clipIsolatedInk(element,item);
    updateObjectShadow(element,item);
  }
  function attachResize(handle, element, item, boardCanvas, panelIndex,axis,syncContinuationCopies) {
    const resizeFrom = (start,dx,dy) => {
      const horizontal=axis!=='height',vertical=axis!=='width';
      const floor=.001; // Allows a handle to stop at zero without a singular transform.
      let width=horizontal?Math.max(floor,start.w+dx):start.w;
      let height=vertical?Math.max(floor,start.h+dy):start.h;
      if(item.type==='image'||item.type==='drawing'){
        const unit=Math.max(start.w,start.h),vx=start.w/unit,vy=start.h/unit;
        const delta=axis==='width'?dx/start.w:axis==='height'?dy/start.h:
          (dx*vx+dy*vy)/(vx*vx+vy*vy)/unit;
        const scale=Math.max(floor/unit,1+delta);
        width=start.w*scale;height=start.h*scale;
      }
      setEpisodeLayerDimensions(item,start,width,height);
      // Anchor the opposite corner in canvas coordinates, also for flipped/rotated layers.
      const dw=(item.w-start.w)/2,dh=(item.h-start.h)/2;
      const delta=rotateViewPoint(dw*(item.flipX?-1:1),dh*(item.flipY?-1:1),item.rotation||0);
      item.x=start.x+delta.x-dw;item.y=start.y+delta.y-dh;
      updateBox();
    };
    const updateBox=()=>{
      for(const [key,value] of Object.entries({left:item.x,top:item.y,width:item.w,height:item.h}))element.style[key]=value+'px';
      element.classList.toggle('offstage',isFullyOffstage(item));
      element.classList.toggle('manual-text-box',Boolean(item.manualTextBox));
      updateSizedTextBox(item,element);
      updateShapePolygon(element,item);
      syncContinuationCopies?.();
    };
    const size=()=>({x:item.x,y:item.y,w:positiveDimension(item.w,1),h:positiveDimension(item.h,1)});
    const finish=()=>{
      if(layerBlurMargin(item))applyLayerBlurPreview(element,item);
      updateObjectShadow(element,item);
      element.syncContinuations?.(true);
      autosave();renderInspector();renderOffstage();
    };
    handle.onpointerdown=event=>{
      if(episodeLayerGesture||pinchZoom||item.locked||state.active!==panelIndex||state.selected!==item.id||event.button!==0
        ||($('#toggle-draw').getAttribute('aria-pressed')==='true'&&(drawWithFinger||event.pointerType!=='touch')))return;
      event.preventDefault();event.stopPropagation();
      const start={...size(),point:episodeCanvasPoint(event,boardCanvas),scale:canvasScale(boardCanvas)};
      const angle=(item.rotation||0)*Math.PI/180,cos=Math.cos(angle),sin=Math.sin(angle);
      const flipX=item.flipX?-1:1,flipY=item.flipY?-1:1;
      const controller=new AbortController(),opts={capture:true,signal:controller.signal};
      let before=null,previousUndo,previousRedo;
      try{handle.setPointerCapture(event.pointerId);}catch{ /* Window listeners still track the finger. */ }
      const move=next=>{
        if(next.pointerId!==event.pointerId)return;
        if(state.active!==panelIndex||state.selected!==item.id){end(next,true);return;}
        const point=episodeCanvasPoint(next,boardCanvas);
        const rawX=point.x-start.point.x,rawY=point.y-start.point.y;
        const dx=(rawX*cos+rawY*sin)*flipX,dy=(-rawX*sin+rawY*cos)*flipY;
        const intent=axis==='width'?Math.abs(dx):axis==='height'?Math.abs(dy):Math.hypot(dx,dy);
        if(!before){
          if(intent*start.scale<(event.pointerType==='touch'?8:2))return;
          before=JSON.stringify(item);previousUndo=[...undoStack];previousRedo=[...redoStack];snapshot();
        }
        resizeFrom(start,dx,dy);
      };
      const end=(next,cancelled=next.type==='pointercancel')=>{
        if(next.pointerId!==event.pointerId)return;
        controller.abort();
        if(episodeLayerGesture?.pointerId===event.pointerId)episodeLayerGesture=null;
        try{if(handle.hasPointerCapture(event.pointerId))handle.releasePointerCapture(event.pointerId);}catch{}
        if(!before)return;
        if(cancelled){
          for(const key of Object.keys(item))delete item[key];
          Object.assign(item,JSON.parse(before));undoStack=previousUndo;redoStack=previousRedo;
          updateBox();refreshEpisodeHistory();
          return;
        }
        stageIgnoreClickUntil=performance.now()+240;
        finish();
      };
      episodeLayerGesture={pointerId:event.pointerId,pointerType:event.pointerType,get moved(){return Boolean(before);},cancel:()=>end(event,true)};
      window.addEventListener('pointermove',move,opts);
      window.addEventListener('pointerup',end,opts);
      window.addEventListener('pointercancel',end,opts);
    };
    handle.onkeydown=event=>{
      if(item.locked||state.active!==panelIndex||state.selected!==item.id||!/^Arrow(Left|Right|Up|Down)$/.test(event.key))return;
      const horizontal=event.key==='ArrowLeft'||event.key==='ArrowRight';
      if((axis==='height'&&horizontal)||(axis==='width'&&!horizontal))return;
      event.preventDefault();event.stopPropagation();
      const delta=(event.shiftKey?10:1)*(['ArrowLeft','ArrowUp'].includes(event.key)?-1:1);
      snapshot();resizeFrom(size(),horizontal?delta:0,horizontal?0:delta);finish();
    };
  }
  function renderInspector() {
    const item = currentItem(); const box = $('#inspector-content');
    if (!item) { box.innerHTML = `<div class="empty-state">${svgIcon('image')}<b>Selecciona un elemento</b><p>Su contorno y tirador naranja aparecerán en el lienzo.</p></div>`; return; }
    if (item.locked) { box.innerHTML = `<div class="empty-state">${svgIcon('lock')}<b>${escapeHTML(item.name)} está protegido</b><p>Desbloquéalo desde la pestaña Capas para volver a editarlo.</p></div>`; return; }
    const family = resolveCharacterFamily(item);
    // Resolve against the shipped catalogue; do not rely on URLs in imported draft metadata.
    const original = item.type==='image' ? archiveBySource.get((item.originalSrc||item.src||'').replace(/^\//,'')) : null;
    const originalLink = original ? `<a class="reference-preview-source layer-source-link" href="${escapeHTML(original.source)}" target="_blank" rel="noopener">Ver viñeta original · ${original.episodeNumber}.${original.panelOrder}</a>` : '';
    const savedLibraryRef=item.type==='image'&&item.libraryRef?.schemaVersion===1&&typeof item.libraryRef.ref==='string'&&/^(?:character:[a-z0-9-]+\/pose:[a-z0-9-]+|(?:object|background):[a-z0-9-]+)@1$/.test(item.libraryRef.ref)&&String(item.originalSrc||item.src||'').replace(/^\//,'')===item.libraryRef.sourcePath?item.libraryRef:null;
    const libraryReferenceControl=savedLibraryRef?`<div class="field"><label>Referencia de biblioteca guardada</label><code class="approved-library-ref">${escapeHTML(savedLibraryRef.ref)}</code><button id="copy-library-reference" class="button" type="button">Copiar referencia</button></div>`:'';
    const characterResource = item.type === 'image' && !item.characterTurn && !item.partKey && (item.category === 'character' || resources.some(resource => resource.name === item.resourceId && resource.category === 'character'));
    const replaceControl = characterResource ? `<button type="button" id="replace-character" class="button replace-character has-icon">${svgIcon('replace')}<span class="button-label">Sustituir personaje</span></button>` : '';
    const sampleHex = item.backgroundSample ? `#${item.backgroundSample.map(value => value.toString(16).padStart(2, '0')).join('')}`.toUpperCase() : '';
    const imageControls = item.type === 'image' ? `<div class="field bg-remove-tools"><label for="p-bg-tolerance">Quitar fondo blanco o plano</label><input id="p-bg-tolerance" aria-label="Tolerancia del recorte de fondo" type="range" min="8" max="100" step="2" value="36"><small>Elige el color directamente sobre el dibujo para quitar fondos blancos u otros tonos planos. Se conserva el original para poder restaurarlo.</small><button id="sample-background" type="button" class="button" aria-pressed="${backgroundPickerItemId === item.id}">${backgroundPickerItemId === item.id ? 'Cancelar selección' : sampleHex ? `Cambiar color · ${sampleHex}` : '1 · Elegir color en el dibujo'}</button><button id="remove-background" type="button" class="button">2 · Quitar fondo</button><p id="bg-remove-status" class="bg-remove-status" role="status" aria-live="polite" ${item.backgroundSample ? '' : 'hidden'}>${item.backgroundSample ? `Color ${sampleHex} seleccionado. Pulsa “2 · Quitar fondo”.` : ''}</p>${item.originalSrc ? '<button id="restore-background" type="button" class="button">Restaurar imagen original</button>' : ''}</div>` : '';
    const textControls = item.type === 'text' ? `<div class="field"><label>Contenido</label><textarea id="p-text" rows="4">${escapeHTML(item.text||'')}</textarea></div><div class="field"><label>Tamaño de letra</label><input id="p-text-font" type="range" min="10" max="100" value="${item.fontSize||28}"></div><div class="field"><label>Tipografía</label><select id="p-text-family">${['Comic Neue','Fredoka','Baloo 2','Lilita One','Bangers','Work Sans'].map(font=>`<option value="${font}" ${item.fontFamily===font?'selected':''}>${font}</option>`).join('')}</select></div><div class="field"><label>Arco · <span id="curve-value">${item.textCurve||0}px</span></label><input id="p-text-curve" type="range" min="-70" max="70" value="${item.textCurve||0}"><small>Curva el titular para sellos, títulos y anuncios.</small></div><div class="field"><label>Tratamiento</label><select id="p-text-effect"><option value="none">Limpio</option><option value="outline" ${item.textEffect==='outline'?'selected':''}>Contorno blanco</option><option value="shadow" ${item.textEffect==='shadow'?'selected':''}>Sombra suave</option></select></div><div class="field"><label>Alineación</label><select id="p-text-align"><option value="left">Izquierda</option><option value="center">Centrada</option><option value="right">Derecha</option></select></div><div class="field"><label>Color</label><input id="p-text-color" type="color" value="${item.color||'#292725'}"></div>` : '';
    const fallbackVariant = !family && item.variants?.length ? `<div class="field"><label for="p-variant">Variación del mismo personaje</label><select id="p-variant">${item.variants.map((variant, i) => `<option value="${i}" ${i === item.variantIndex ? 'selected' : ''}>${escapeHTML(variant.name)}</option>`).join('')}</select></div>` : '';
    const pose = family ? (item.variantName || family.variants.find(variant=>variant.src===(item.originalSrc||item.src))?.name || family.name) : '';
    const poseStatus=family?`<dl class="inspector-character-pose"><dt>Pose actual</dt><dd>${escapeHTML(pose)}</dd></dl>`:fallbackVariant;
    const poseButton=family?`<button id="change-character-variant" class="button" type="button">Cambiar pose</button>`:'';
    const characterControls=item.characterTurn ? characterTurnControls(item) : family||characterResource
      ? `<section class="inspector-character" aria-labelledby="inspector-character-title">
        <h3 id="inspector-character-title">Personaje</h3>${poseStatus}
        <div class="inspector-character-actions">${poseButton}${replaceControl}</div>${originalLink}
      </section>` : fallbackVariant+originalLink;


    const bubbleLetteringControl=item.type==='bubble'&&item.kind!=='sfx'?'<div class="field bubble-lettering-field"><button type="button" id="p-bubble-lettering" class="button">Editar texto con formato</button></div>':'';
    const bubbleControls = item.type === 'bubble' ? `<div class="field"><label>Tipo</label><select id="p-kind"><option value="dialogue">Diálogo</option><option value="thought">Pensamiento</option><option value="narration">Narración</option><option value="shout">Voz fuerte</option><option value="sfx">Efecto de sonido</option></select></div>${['dialogue','thought'].includes(item.kind) ? `<div class="field"><label>Forma</label><select id="p-shape"><option value="auto">Adaptar al texto</option><option value="oval">Óvalo</option><option value="rounded">Rectángulo redondeado</option></select></div>` : ''}${item.kind === 'sfx' ? `<div class="field"><label>Estilo de efecto</label><select id="p-action-style"><option value="raised">Naranja con sombra</option><option value="outline">Contorno blanco</option><option value="impact">Sombra dramática</option></select></div>` : ''}<div class="field"><label>Tamaño de letra</label><input id="p-font" type="range" min="10" max="56" value="${item.fontSize || 17}"></div><div class="field"><label>Alineación</label><select id="p-align"><option value="center">Centrada</option><option value="left">Izquierda</option><option value="right">Derecha</option></select></div>${bubbleTailControls(item)}<label class="check-field"><input id="p-autogrow" type="checkbox" ${item.manualTextBox ? '' : 'checked'}> Ajustar altura al texto</label>` : '';
    const drawingControls = item.type === 'drawing' ? `<div class="field"><label>Relleno del contorno cerrado</label><label class="check-field"><input id="p-fill" type="checkbox" ${item.fillEnabled ? 'checked' : ''}> Aplicar relleno</label><input id="p-fill-color" type="color" value="${item.fillColor || '#F87209'}"></div><div class="field"><label>Color del trazo</label><input id="p-color" type="color" value="${item.color || '#282522'}"></div><div class="field"><label>Grosor</label><input id="p-stroke-width" type="range" min="1" max="40" value="${item.strokeWidth || 5}"></div>` : '';
    const shapeControls = item.type==='shape' ? `${item.shapeKind==='line'?'':`${item.shapeKind==='polygon'? `<div class="field"><label for="p-polygon-sides">Lados del polígono</label><input id="p-polygon-sides" type="number" inputmode="numeric" min="3" max="12" step="1" value="${polygonSides(item.shapeSides)||3}"></div>` : `<div class="field"><label for="p-corner-radius">Radio de esquina</label><input id="p-corner-radius" type="number" inputmode="decimal" step="any" min="0" value="${shapeValue(item.cornerRadius,0)}"></div>`}<label class="check-field"><input id="p-shape-fill" type="checkbox" ${item.shapeFillEnabled===false?'':'checked'}> Mostrar relleno</label><div class="field"><label for="p-shape-fill-color">Color de relleno</label><input id="p-shape-fill-color" type="color" value="${shapeColor(item.fillColor,'#FFC928')}" ${item.shapeFillEnabled===false?'disabled':''}></div>`}<div class="field"><label for="p-shape-stroke-color">Color del trazo</label><input id="p-shape-stroke-color" type="color" value="${shapeAppearance(item).stroke}"></div><div class="field"><label for="p-shape-stroke-width">Grosor del trazo</label><input id="p-shape-stroke-width" type="number" inputmode="decimal" step="any" min="${item.shapeKind==='line' ? .1 : 0}" value="${shapeAppearance(item).width}"></div>` : '';
    const recoverControl = isOffstage(item) ? '<button id="bring-in" class="button recovery">Recuperar dentro del lienzo</button>' : '';
    const flipControls = ['image','drawing'].includes(item.type) ? `<div class="field"><label>Voltear</label><div class="inspector-buttons flip-buttons"><button id="flip-x" aria-pressed="${!!item.flipX}">Horizontal</button><button id="flip-y" aria-pressed="${!!item.flipY}">Vertical</button></div></div>` : '';
    const opacity=layerOpacity(item);
    const opacityControl=['image','drawing','shape'].includes(item.type)&&!item.mockupOnly
      ? `<div class="field"><label for="p-opacity">Opacidad · <span id="p-opacity-value">${opacity} %</span></label><input id="p-opacity" type="range" min="0" max="100" step="1" value="${opacity}" aria-valuetext="${opacity} %" aria-describedby="p-opacity-help"><small id="p-opacity-help">0 % invisible, 100 % sólido.</small></div>` : '';
    box.innerHTML = `<div class="field"><label>Nombre de capa</label><input id="p-name" value=""></div><p class="placement-help">Arrastra el tirador de cuatro flechas para mover. Usa las flechas del teclado para ajustes precisos. Con capas superpuestas: clic con Alt/Opción o mantén pulsado.</p>${characterControls}${libraryReferenceControl}${opacityControl}${objectShadowInspector(item)}${layerBlurInspector(item)}${imageControls}${bubbleLetteringControl}${bubbleControls}${textControls}${drawingControls}${shapeControls}<div class="field-row"><div class="field"><label>X</label><input id="p-x" type="number" value="${Math.round(item.x)}"></div><div class="field"><label>Y</label><input id="p-y" type="number" value="${Math.round(item.y)}"></div></div><div class="field-row"><div class="field"><label for="p-w">Ancho</label><input id="p-w" type="number" step="any" inputmode="decimal" value="${Number(item.w)}"></div><div class="field"><label for="p-h">Alto</label><input id="p-h" type="number" step="any" inputmode="decimal" value="${Number(item.h)}"></div></div><div class="field"><label for="p-rot">Giro de la capa · ${Math.round(item.rotation || 0)}°</label><input id="p-rot" type="range" min="-180" max="180" value="${item.rotation || 0}"></div>${flipControls}<div class="inspector-buttons"><button id="duplicate">Duplicar</button><button id="delete" class="danger">Borrar</button></div>${recoverControl}`;
    [['#sample-background','eyedropper'],['#remove-background','image'],['#restore-background','undo'],['#bring-in','focus'],['#flip-x','flipH'],['#flip-y','flipV']].forEach(([selector,icon])=>{const button=box.querySelector(selector);if(!button)return;const label=button.textContent.trim();button.classList.add('has-icon');button.innerHTML=`${svgIcon(icon)}<span class="button-label">${escapeHTML(label)}</span>`;button.setAttribute('aria-label',label);});
    const setInspectorButtonLabel=(button,label)=>{const text=button.querySelector('.button-label');if(text)text.textContent=label;else button.textContent=label;};
    $('#p-name').value = item.name;
    $('#copy-library-reference')?.addEventListener('click',async()=>{try{await navigator.clipboard.writeText(savedLibraryRef.ref);toast('Referencia de biblioteca copiada.');}catch{toast('No se pudo copiar; selecciona la referencia.');}});
    bindCharacterTurnControls(item);
    bindObjectShadowInspector(item);
    for (const name of ['kind', 'align']) { const input = $(`#p-${name}`); if (input) input.value = item[name] || (name === 'align' ? 'center' : 'dialogue'); }
    if ($('#p-action-style')) $('#p-action-style').value = item.actionStyle || 'raised';
    if ($('#p-shape')) $('#p-shape').value = item.shape || 'auto';
    if ($('#p-text-align')) $('#p-text-align').value=item.align||'center';
    const setProp = (selector, property, numeric = true) => $(`#p-${selector}`)?.addEventListener('change', event => { snapshot(); item[property] = numeric ? Number(event.target.value) : event.target.value; const keepFocus=property==='rotation'&&document.activeElement===event.target; commit(); if(keepFocus)$('#p-rot')?.focus({preventScroll:true}); });
    if(item.type==='shape'){
      for(const [selector,property] of [['p-corner-radius','cornerRadius'],['p-shape-stroke-width','strokeWidth']]){
        box.querySelector('#'+selector)?.addEventListener('change',event=>{
          const value=event.target.valueAsNumber;
          if(!Number.isFinite(value)||value<Number(event.target.min)){renderInspector();return;}
          snapshot();item[property]=value;commit();$('#'+selector)?.focus({preventScroll:true});
        });
      }
      $('#p-polygon-sides')?.addEventListener('change',event=>{
        const sides=polygonSides(event.target.valueAsNumber);
        if(!sides||item.shapeSides===sides){event.target.value=item.shapeSides;return;}
        snapshot();
        if(item.name===polygonShapeName(item.shapeSides))item.name=polygonShapeName(sides);
        item.shapeSides=sides;commit();$('#p-polygon-sides')?.focus({preventScroll:true});
      });
      setProp('shape-fill-color','fillColor',false);setProp('shape-stroke-color','strokeColor',false);
      $('#p-shape-fill')?.addEventListener('change',event=>{snapshot();item.shapeFillEnabled=event.target.checked;commit();});
    }
    setProp('name', 'name', false); setProp('x', 'x'); setProp('y', 'y'); setProp('rot', 'rotation');
    for(const axis of ['w','h']) $('#p-'+axis).addEventListener('change',event=>{
      const value=positiveDimension(event.target.valueAsNumber,item[axis]);
      if(value===item[axis]){event.target.value=item[axis];return;}
      snapshot();
      setEpisodeLayerDimensions(item,{x:item.x,y:item.y,w:item.w,h:item.h},axis==='w'?value:item.w,axis==='h'?value:item.h);
      commit();
    });
    bindLayerBlurInspector(item);
    bindLayerOpacity(item);
    $('#sample-background')?.addEventListener('click', event => {
      if (backgroundPickerItemId === item.id) {
        clearBackgroundPicker(); event.currentTarget.setAttribute('aria-pressed', 'false');
        setInspectorButtonLabel(event.currentTarget,item.backgroundSample ? `Cambiar color · ${sampleHex}` : '1 · Elegir color en el dibujo');
        const status = $('#bg-remove-status'); if (status) { status.hidden = false; status.textContent = 'Selección de color cancelada.'; }
        return;
      }
      clearBackgroundPicker(); backgroundPickerItemId = item.id;
      activeCanvas()?.querySelector(`[data-id="${item.id}"]`)?.classList.add('sampling-background');
      $('#stage-wrap')?.classList.add('sampling-background-active');
      event.currentTarget.setAttribute('aria-pressed', 'true'); setInspectorButtonLabel(event.currentTarget,'Cancelar selección');
      const status = $('#bg-remove-status'); if (status) { status.hidden = false; status.textContent = 'Toca una zona opaca del fondo en el dibujo. Después pulsa “2 · Quitar fondo”.'; }
      toast('Toca el fondo del dibujo para seleccionar su color.');
    });
    $('#remove-background')?.addEventListener('click', async event => {
      const button = event.currentTarget, status = $('#bg-remove-status');
      button.disabled = true; setInspectorButtonLabel(button,'Procesando imagen…');
      if (status) { status.hidden = false; status.textContent = 'Recortando el fondo conectado al borde; puede tardar unos segundos.'; }
      try {
        const removed = await removeFlatBackground(item.src, Number($('#p-bg-tolerance').value), item.backgroundSample);
        if (removed.alreadyTransparent) throw new Error('Esta imagen ya tiene transparencia en los bordes; no necesita recorte.');
        if (!removed.removed) throw new Error('No pude retirar suficiente fondo conectado al borde. Elige el color directamente sobre el fondo y vuelve a intentarlo.');
        snapshot(); item.originalSrc ||= item.src; item.src = removed.src; item.name ||= 'Dibujo con fondo recortado'; commit();
        toast(`Fondo retirado (${Math.round(removed.removed / removed.total * 100)}% de píxeles). Puedes restaurar la imagen original.`);
      } catch (error) {
        button.disabled = false; setInspectorButtonLabel(button,'2 · Quitar fondo');
        const message = error instanceof Error ? error.message : 'No se pudo recortar el fondo.';
        if (status) { status.hidden = false; status.textContent = message; }
        toast(message);
      }
    });
    $('#restore-background')?.addEventListener('click',()=>{snapshot();item.src=item.originalSrc;delete item.originalSrc;delete item.backgroundSample;commit();toast('Imagen original restaurada.');});
    for (const [axis, property] of [['x','flipX'],['y','flipY']]) $(`#flip-${axis}`)?.addEventListener('click', () => { snapshot(); item[property] = !item[property]; commit(); });
    $('#change-character-variant')?.addEventListener('click',()=>openCharacterVariantPicker(family,{itemId:item.id}));
    $('#p-variant')?.addEventListener('change', event => { snapshot(); item.variantIndex = Number(event.target.value); preserveLibraryReference(item,item.variants[item.variantIndex].src); item.src = item.variants[item.variantIndex].src; commit(); });
    $('#replace-character')?.addEventListener('click', () => openCharacterPicker(item.id));
    const textCanvasElement=()=>activeCanvas()?.querySelector(`[data-id="${item.id}"]`);
    $('#p-text')?.addEventListener('input',event=>{item.text=event.target.value;const el=textCanvasElement();if(el){const textarea=el.querySelector('textarea');if(textarea)textarea.value=item.text;updateCurvedTextElement(item,el);el.syncContinuations?.(true);}autosave();});
    $('#p-text-font')?.addEventListener('input',event=>{item.fontSize=Number(event.target.value);const el=textCanvasElement();if(el){const textarea=el.querySelector('textarea');if(textarea)textarea.style.fontSize=`${displayTextSize(item)}px`;updateCurvedTextElement(item,el);el.syncContinuations?.(true);}autosave();});
    $('#p-text-curve')?.addEventListener('input',event=>{item.textCurve=Number(event.target.value)||0;$('#curve-value').textContent=`${item.textCurve}px`;const el=textCanvasElement();if(el){const textarea=el.querySelector('textarea');textarea?.classList.toggle('curved-text-input',Boolean(item.textCurve));updateCurvedTextElement(item,el);el.syncContinuations?.(true);}autosave();});
    $('#p-text-align')?.addEventListener('change',event=>{item.align=event.target.value;const el=textCanvasElement();if(el){const textarea=el.querySelector('textarea');if(textarea)textarea.style.textAlign=item.align;el.syncContinuations?.(true);}autosave();});
    $('#p-text-color')?.addEventListener('input',event=>{item.color=event.target.value;const el=textCanvasElement();if(el){const textarea=el.querySelector('textarea');if(textarea)textarea.style.color=item.color;updateCurvedTextElement(item,el);el.syncContinuations?.(true);}autosave();});
    $('#p-text-family')?.addEventListener('change',event=>{item.fontFamily=event.target.value;const fixed=['Bangers','Lilita One'].includes(item.fontFamily);if(fixed)item.fontWeight=400;const el=textCanvasElement();if(el){const textarea=el.querySelector('textarea');if(textarea){textarea.style.fontFamily=`'${item.fontFamily}', sans-serif`;if(fixed)textarea.style.fontWeight='400';}updateCurvedTextElement(item,el);el.syncContinuations?.(true);}autosave();});
    $('#p-text-effect')?.addEventListener('change',event=>{item.textEffect=event.target.value;const el=textCanvasElement();if(el){const textarea=el.querySelector('textarea');if(textarea){textarea.style.webkitTextStroke=item.textEffect==='outline'?'1.2px #fff':'';textarea.style.textShadow=item.textEffect==='shadow'?'2px 3px 0 #0003':'';}el.syncContinuations?.(true);}autosave();});
    $('#p-bubble-lettering')?.addEventListener('click',()=>openBubbleLettering(item));
    $('#p-kind')?.addEventListener('change', event => { snapshot(); item.kind = event.target.value; item.name = item.kind === 'sfx' ? 'Efecto de sonido' : `Globo · ${({dialogue:'Diálogo',thought:'Pensamiento',narration:'Narración',shout:'Voz fuerte'})[item.kind]}`; item.tail = ['dialogue','thought','shout'].includes(item.kind); item.fontSize = item.kind === 'sfx' ? Math.max(item.fontSize,42) : item.kind === 'shout' ? Math.max(item.fontSize,24) : item.fontSize; commit(); });
    $('#p-action-style')?.addEventListener('change', event => { snapshot(); item.actionStyle = event.target.value; commit(); });
    $('#p-shape')?.addEventListener('change', event => { snapshot(); item.shape = event.target.value; commit(); });
    $('#p-align')?.addEventListener('change', event => { snapshot(); item.align = event.target.value; commit(); });
    const refreshBubble=(height=false)=>{
      const element=activeCanvas()?.querySelector('[data-id="'+item.id+'"]');
      if(element)fitBubbleText(item,element,height);
      const heightInput=$('#p-h');if(heightInput)heightInput.value=item.h;
      autosave();
    };
    $('#p-font')?.addEventListener('input',event=>{item.fontSize=Number(event.target.value);refreshBubble(true);});
    $('#p-tail')?.addEventListener('change',event=>{snapshot();item.tail=event.target.checked;commit();});
    const currentTail=()=>[item,...(bubbleHasStrokeTail(item)?extraBubbleTails(item):[])][bubbleTailSelection.get(item)||0]||item;
    $('#p-tail-select')?.addEventListener('change',event=>{
      bubbleTailSelection.set(item,Number(event.target.value));renderInspector();
      $('#p-tail-select')?.focus({preventScroll:true});
    });
    $('#p-tail-add')?.addEventListener('click',()=>{
      const extras=extraBubbleTails(item);if(extras.length>=maxBubbleTails-1)return;
      snapshot();
      const angle=Number(currentTail().tailAngle??90);
      item.extraTails=[...extras,{tailAngle:((angle+90+180)%360+360)%360-180,tailLength:48,tailStyle:'straight'}];
      bubbleTailSelection.set(item,item.extraTails.length);
      commit();$('#p-tail-select')?.focus({preventScroll:true});
    });
    $('#p-tail-remove')?.addEventListener('click',()=>{
      const extras=extraBubbleTails(item);if(!extras.length)return;
      snapshot();const index=bubbleTailSelection.get(item)||0;
      if(index===0){
        const promoted=extras.shift();
        for(const field of ['tailAngle','tailLength','tailStyle','tailCurve']){
          if(promoted[field]==null)delete item[field];else item[field]=promoted[field];
        }
      }else extras.splice(index-1,1);
      item.extraTails=extras;
      bubbleTailSelection.set(item,Math.min(index,extras.length));
      commit();($('#p-tail-select')||$('#p-tail-add'))?.focus({preventScroll:true});
    });
    $('#p-tail-style')?.addEventListener('change',event=>{
      const style=event.target.value,tail=currentTail();
      if(!bubbleTailStyles.has(style)||style===bubbleTailStyle(tail))return;
      snapshot();tail.tailStyle=style;
      // A short default tail cannot show an intelligible S. Keep any
      // previously lengthened tail rather than overwriting an artist's edit.
      if(style==='serpentine'&&bubbleTailLength(tail)<=34)tail.tailLength=112;
      if(style==='curved'&&bubbleTailLength(tail)<=34)tail.tailLength=52;
      commit();
      $('#p-tail-style')?.focus({preventScroll:true});
    });
    for(const [control,field] of [['#p-tail-angle','tailAngle'],['#p-tail-length','tailLength'],['#p-tail-curve','tailCurve']]){
      const slider=$(control);if(!slider)continue;
      let started=false;
      slider.addEventListener('input',event=>{
        const value=Number(event.target.value);
        if(!started){snapshot();started=true;}
        const tail=currentTail();tail[field]=value;
        if(field==='tailCurve')$('#p-tail-curve-value').value=bubbleTailCurveLabel(tail);
        refreshBubble();
      });
      for(const name of ['change','blur','pointercancel'])slider.addEventListener(name,()=>{started=false;});
    }
    $('#p-autogrow')?.addEventListener('change',event=>{
      snapshot();
      if(event.target.checked){delete item.manualTextBox;item.bubbleHeightFloor=Math.min(item.h,44);}
      else item.manualTextBox={w:item.w,h:item.h};
      commit();
    });
    const updateInkItem=()=>{
      const element=activeCanvas()?.querySelector(`[data-id="${item.id}"]`),svg=element?.querySelector('svg');
      if(svg){renderDrawingContents(svg,item);applyLayerBlurPreview(element,item);updateObjectShadow(element,item);element.syncContinuations?.(true);}
      autosave();
    };
    $('#p-color')?.addEventListener('input',event=>{
      item.color=event.target.value;
      if(item.strokes?.length)item.strokes=item.strokes.map(stroke=>({...stroke,color:item.color}));
      updateInkItem();
    });
    $('#p-stroke-width')?.addEventListener('input',event=>{
      const old=Number(item.strokeWidth)||5;
      item.strokeWidth=Number(event.target.value);
      if(item.strokes?.length)item.strokes=item.strokes.map(stroke=>({...stroke,strokeWidth:(Number(stroke.strokeWidth)||old)*item.strokeWidth/old}));
      updateInkItem();
    });
    $('#p-fill')?.addEventListener('change',event=>{snapshot();item.fillEnabled=event.target.checked;commit();});
    $('#p-fill-color')?.addEventListener('input',event=>{item.fillColor=event.target.value;updateInkItem();});
    $('#duplicate').onclick = () => { snapshot(); const copy = duplicateLayer(item); currentPanel().items.push(copy); selectItem(copy.id); commit(); };
    $('#delete').onclick = () => { snapshot(); currentPanel().items = currentPanel().items.filter(entry => entry.id !== item.id); state.selected = null; commit(); };
    $('#bring-in')?.addEventListener('click', () => recoverItem(item.id));
  }
  function layerRects(list) {
    return new Map([...list.querySelectorAll('.layer-row')].map(row=>[row.dataset.layerId,row.getBoundingClientRect().top]));
  }
  function animateLayerPositions(list,before,skip=null) {
    if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    for(const row of list.querySelectorAll('.layer-row')){
      layerAnimations.get(row)?.cancel();
      if(row===skip)continue;
      const from=before.get(row.dataset.layerId);
      if(!Number.isFinite(from))continue;
      const distance=from-row.getBoundingClientRect().top;
      if(Math.abs(distance)>1)layerAnimations.set(row,row.animate([
        {transform:`translateY(${distance}px)`},{transform:'translateY(0)'}
      ],{duration:165,easing:'cubic-bezier(.2,.75,.25,1)'}));
    }
  }
  function focusLayerRow(itemId,control='.layer-name') {
    $('#layer-list').querySelector(`.layer-row[data-layer-id="${CSS.escape(itemId)}"] ${control}`)?.focus({preventScroll:true});
  }
  function selectLayerRow(itemId,control='.layer-name') {
    selectItem(itemId);focusLayerRow(itemId,control);
  }
  function renderLayers() {
    const list=$('#layer-list');
    if(layerDrag)clearLayerDrag(layerDrag);
    const scroll=list.scrollTop;list.replaceChildren();
    $('#add-sketch-layer').disabled=isClosingPanel(currentPanel());
    const items=[...currentPanel().items].reverse(),activeIndex=items.findIndex(item=>item.id===state.selected),active=items[activeIndex];
    $('#layer-count').textContent=`${items.length} ${items.length===1?'capa':'capas'}`;
    $('#layer-count-tab').textContent=String(items.length);
    const commands=$('#layer-commands');
    commands.hidden=!items.length;
    const rename=$('#layer-command-rename'),up=$('#layer-command-up'),down=$('#layer-command-down');
    rename.innerHTML=svgIcon('edit');up.innerHTML=svgIcon('up');down.innerHTML=svgIcon('down');
    rename.disabled=!active;up.disabled=activeIndex<=0;down.disabled=activeIndex<0||activeIndex>=items.length-1;
    rename.onclick=()=>{if(active)startLayerRename(active,list.querySelector('.layer-row.active'));};
    up.onclick=()=>{if(active)reorderLayer(active.id,1,up);};
    down.onclick=()=>{if(active)reorderLayer(active.id,-1,down);};
    items.forEach(item=>{
      const row=document.createElement('div');
      row.className=`layer-row${item.id===state.selected?' active':''}${isOffstage(item)?' layer-offstage':''}${item.draftSketch?' draft-sketch-row':''}${item.draftSketch&&item.hidden?' sketch-hidden':''}`;
      row.dataset.layerId=item.id;row.setAttribute('role','listitem');
      const name=item.name||'Capa';
      row.innerHTML=`<button type="button" class="layer-grip" aria-label="Reordenar capa ${escapeHTML(name)}" title="Arrastrar para reordenar" aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown">${svgIcon('grip')}</button><button type="button" class="layer-name" aria-pressed="${item.id===state.selected}" title="${escapeHTML(name)}" aria-keyshortcuts="F2 Alt+ArrowUp Alt+ArrowDown"><span class="layer-icon" aria-hidden="true">${svgIcon(item.type==='bubble'?'bubble':item.type==='drawing'?'pen':item.type==='text'?'pen':item.type==='shape'?'shape':'image')}</span><span class="layer-label">${escapeHTML(name)}</span>${item.draftSketch?'<small class="sketch-private-label">Privado</small>':''}</button>${item.draftSketch?`<button type="button" class="sketch-visibility" aria-label="${item.hidden?'Mostrar':'Ocultar'} boceto ${escapeHTML(name)}" aria-pressed="${!item.hidden}" title="${item.hidden?'Mostrar':'Ocultar'} boceto">${svgIcon(item.hidden?'eyeOff':'eye')}</button>`:''}<button type="button" class="lock" aria-label="${item.locked?'Desbloquear':'Bloquear'} capa ${escapeHTML(name)}" title="${item.locked?'Desbloquear':'Bloquear'}">${svgIcon(item.locked?'lock':'unlock')}</button>`;
      row.querySelector('.layer-name').onclick=event=>{
        if(event.detail>0&&lastLayerNameClick?.id===item.id&&event.timeStamp-lastLayerNameClick.time<400){
          lastLayerNameClick=null;startLayerRename(item,row);return;
        }
        lastLayerNameClick=event.detail>0?{id:item.id,time:event.timeStamp}:null;
        if(state.selected!==item.id||$('#toggle-draw').getAttribute('aria-pressed')==='true')selectLayerRow(item.id);
      };
      const visibility=row.querySelector('.sketch-visibility');
      if(visibility)visibility.onclick=()=>{snapshot();item.hidden=!item.hidden;if(item.hidden&&drawingObjectId===item.id){drawingObjectId=null;syncDrawingLayerControls();}commit();focusLayerRow(item.id,'.sketch-visibility');};
      row.querySelector('.lock').onclick=()=>{
        snapshot();item.locked=!item.locked;
        if(item.locked&&state.selected===item.id)state.selected=null;
        commit();focusLayerRow(item.id,'.lock');
      };
      const grip=row.querySelector('.layer-grip');
      grip.onclick=event=>{if(event.detail===0)selectLayerRow(item.id,'.layer-grip');};
      grip.onpointerdown=event=>beginLayerDrag(list,row,grip,event);
      row.onkeydown=event=>{
        if(event.target.matches('input'))return;
        if(event.key==='F2'){event.preventDefault();startLayerRename(item,row);return;}
        if(event.altKey&&['ArrowUp','ArrowDown'].includes(event.key)){
          event.preventDefault();event.stopPropagation();
          reorderLayer(item.id,event.key==='ArrowUp'?1:-1,event.target.closest('.layer-grip')?'.layer-grip':'.layer-name');
        }
      };
      list.append(row);
    });
    list.scrollTop=scroll;
    list.onpointermove=moveLayerDrag;
    list.onpointerup=event=>endLayerDrag(event,true);
    list.onpointercancel=list.onlostpointercapture=event=>endLayerDrag(event,false);
  }
  function beginLayerDrag(list,row,grip,event) {
    if(layerDrag||!event.isPrimary||(event.button!==undefined&&event.button!==0))return;
    event.preventDefault();grip.focus({preventScroll:true});
    layerDrag={list,row,grip,source:row.dataset.layerId,pointerId:event.pointerId,
      panel:currentPanel().id,fromX:event.clientX,fromY:event.clientY,x:event.clientX,y:event.clientY,raf:0,ghost:null};
    try{list.setPointerCapture(event.pointerId);}catch{layerDrag=null;}
  }
  function moveLayerDrag(event) {
    const drag=layerDrag;
    if(!drag||drag.pointerId!==event.pointerId)return;
    drag.x=event.clientX;drag.y=event.clientY;
    if(!drag.ghost){
      if(Math.abs(drag.y-drag.fromY)<5)return;
      const rect=drag.row.getBoundingClientRect();
      drag.offsetY=drag.fromY-rect.top;
      const ghost=document.createElement('div');
      ghost.className='layer-drag-ghost';ghost.setAttribute('aria-hidden','true');
      ghost.textContent=drag.row.querySelector('.layer-label')?.textContent||'Capa';
      ghost.style.left=`${rect.left}px`;ghost.style.width=`${rect.width}px`;ghost.style.height=`${rect.height}px`;
      drag.row.classList.add('layer-drag-placeholder');
      drag.list.classList.add('layer-reordering');document.body.append(ghost);drag.ghost=ghost;
      document.addEventListener('keydown',cancelLayerDragFromKeyboard,true);
      drag.raf=requestAnimationFrame(stepLayerDrag);
    }
    event.preventDefault();
    drawLayerDrag(drag);
  }
  function cancelLayerDragFromKeyboard(event){
    if(event.key!=='Escape'||!layerDrag)return;
    event.preventDefault();event.stopImmediatePropagation();
    endLayerDrag({pointerId:layerDrag.pointerId},false);
  }
  function drawLayerDrag(drag) {
    const {list,row,ghost}=drag, bounds=list.getBoundingClientRect();
    if(!ghost||!list.isConnected)return;
    const top=Math.max(bounds.top,Math.min(drag.y-drag.offsetY,bounds.bottom-ghost.offsetHeight));
    ghost.style.transform=`translateY(${top}px)`;
    const center=top+ghost.offsetHeight/2-bounds.top+list.scrollTop;
    const siblings=[...list.children].filter(entry=>entry!==row);
    const next=siblings.find(entry=>center<entry.offsetTop+entry.offsetHeight/2)||null;
    if(row.nextElementSibling===next)return;
    const before=layerRects(list);
    list.insertBefore(row,next);
    animateLayerPositions(list,before,row);
  }
  function stepLayerDrag() {
    const drag=layerDrag;
    if(!drag?.ghost)return;
    const bounds=drag.list.getBoundingClientRect(),margin=Math.min(40,bounds.height/3);
    const speed=drag.y<bounds.top+margin?-Math.min(14,(bounds.top+margin-drag.y)/3)
      :drag.y>bounds.bottom-margin?Math.min(14,(drag.y-bounds.bottom+margin)/3):0;
    if(speed){
      const scroll=drag.list.scrollTop;drag.list.scrollTop+=speed;
      if(drag.list.scrollTop!==scroll)drawLayerDrag(drag);
    }
    drag.raf=requestAnimationFrame(stepLayerDrag);
  }
  function clearLayerDrag(drag){
    layerDrag=null;
    cancelAnimationFrame(drag.raf);drag.ghost?.remove();
    document.removeEventListener('keydown',cancelLayerDragFromKeyboard,true);
    drag.list.classList.remove('layer-reordering');
    drag.row.classList.remove('layer-drag-placeholder');
    try{if(drag.list.hasPointerCapture(drag.pointerId))drag.list.releasePointerCapture(drag.pointerId);}catch{}
  }
  function endLayerDrag(event,drop){
    const drag=layerDrag;
    if(!drag||event.pointerId!==drag.pointerId)return;
    const bounds=drag.list.getBoundingClientRect();
    const before=layerRects(drag.list);
    if(drag.ghost) before.set(drag.source,drag.ghost.getBoundingClientRect().top);
    const order=[...drag.list.children].map(row=>row.dataset.layerId);
    const position=order.indexOf(drag.source);
    const moved=Boolean(drag.ghost);
    clearLayerDrag(drag);
    if(currentPanel().id!==drag.panel)return;
    if(!moved){if(drop)selectLayerRow(drag.source,'.layer-grip');return;}
    const inBounds=drag.x>=bounds.left-32&&drag.x<=bounds.right+32&&drag.y>=bounds.top-44&&drag.y<=bounds.bottom+44;
    if(drop&&inBounds&&reorderLayerAt(drag.source,order.length-1-position,before,'.layer-grip'))return;
    renderLayers();animateLayerPositions(drag.list,before);focusLayerRow(drag.source,'.layer-grip');
  }
  function startLayerRename(item,row) {
    if(!row?.isConnected||row.querySelector('.layer-name-input'))return;
    const name=row.querySelector('.layer-name'),input=document.createElement('input');
    input.className='layer-name-input';input.value=item.name||'';input.setAttribute('aria-label','Nombre de capa');
    name.replaceWith(input);input.focus();input.select();let finished=false;
    const finish=(save,keepFocus)=>{
      if(finished)return;finished=true;const value=input.value.trim();
      if(save&&value&&value!==(item.name||'')){snapshot();item.name=value;commit();}
      else if(input.isConnected)input.replaceWith(name);
      if(keepFocus)focusLayerRow(item.id);
    };
    input.onkeydown=event=>{
      if(event.key==='Enter'||event.key==='Escape'){event.preventDefault();event.stopPropagation();finish(event.key==='Enter',true);}
    };
    input.onblur=()=>finish(true,false);
  }
  function reorderLayerAt(itemId,to,before,focus) {
    const items=currentPanel().items,from=items.findIndex(item=>item.id===itemId);
    to=Math.max(0,Math.min(items.length-1,to));
    if(from<0||from===to)return false;
    const list=$('#layer-list');before ||= layerRects(list);
    snapshot();const [moved]=items.splice(from,1);items.splice(to,0,moved);commit();
    animateLayerPositions(list,before);
    $('#layer-order-message').textContent=`${moved.name||'Capa'}, posición ${items.length-to} de ${items.length}.`;
    if(focus instanceof HTMLElement){if(focus.disabled)focusLayerRow(itemId);else focus.focus({preventScroll:true});}
    else if(focus)focusLayerRow(itemId,focus);
    return true;
  }
  function reorderLayerTo(sourceId,targetId) {
    const index=currentPanel().items.findIndex(item=>item.id===targetId);
    if(index>=0)return reorderLayerAt(sourceId,index);
    return false;
  }
  function reorderLayer(itemId,delta,focus) {
    const from=currentPanel().items.findIndex(item=>item.id===itemId);
    return reorderLayerAt(itemId,from+delta,null,focus);
  }
  function renderOffstage() {
    const entries = currentPanel().items.filter(isOffstage); const panel = $('#offstage-panel');
    panel.hidden = entries.length === 0; $('#offstage-count').textContent = String(entries.length); const list = $('#offstage-list'); list.innerHTML = '';
    entries.forEach(item => { const button = document.createElement('button'); button.className = 'offstage-item has-icon'; button.innerHTML = `${svgIcon('focus')}<span class="button-label">${escapeHTML(item.name)} · recuperar</span>`; button.onclick = () => selectItem(item.id); list.append(button); });
  }
  function recoverItem(itemId) {
    const item = currentPanel().items.find(entry => entry.id === itemId); if (!item) return;
    snapshot();
    const scale = Math.min(1, (LOGICAL_WIDTH - 16) / item.w, (state.pageHeight - 16) / item.h);
    if (scale < 1) { item.w *= scale; item.h *= scale; }
    item.x = Math.max(8, Math.min(LOGICAL_WIDTH - item.w - 8, item.x)); item.y = Math.max(8, Math.min(state.pageHeight - item.h - 8, item.y)); commit(); selectItem(item.id);
  }
  function movePanel(from, to) {
    if (from < 0 || from >= state.panels.length || to < 0 || to >= state.panels.length || from === to || isClosingPanel(state.panels[from]) || isClosingPanel(state.panels[to])) return;
    const activeId = currentPanel().id;
    snapshot(); const [moved] = state.panels.splice(from,1); state.panels.splice(to,0,moved);
    state.active = Math.max(0,state.panels.findIndex(panel => panel.id === activeId)); commit();
  }
  function addPanel() { snapshot(); const end=state.panels.findIndex(isClosingPanel); const index=end<0?state.panels.length:end; state.panels.splice(index,0,{id:id(),items:[]}); state.active=index; state.selected=null; commit(); }
  const legacyClosingNames=['Cierre · agradecimiento','Cierre · seguir','Cierre · compartir'];
  function isLegacyClosingPanel(panel) {
    return legacyClosingNames.every(name=>panel.items?.some(item=>item.name===name));
  }
  function isClosingPanel(panel) { return panel?.closing?.version===2 || Boolean(panel && isLegacyClosingPanel(panel)); }
  function getClosingPanel() { return state.panels.slice().reverse().find(isClosingPanel); }
  function closingDestinationLabel(panel) {
    const {web=false,instagram=true}=panel.closing||{};
    return web ? (instagram?'Web e Instagram':'Solo web') : (instagram?'Solo Instagram':'No incluir');
  }
  function panelsForDestination(destination) {
    const entries=state.panels.map((panel,index)=>({panel,index}));
    if(state.contentType!=='episode')return entries;
    return [...entries.filter(({panel})=>!isClosingPanel(panel)), ...entries.filter(({panel})=>
      isClosingPanel(panel) && (destination==='web'?panel.closing?.web===true:panel.closing?.instagram!==false))];
  }
  function buildClosingPanel() {
    const height=state.pageHeight, unit=Math.min(1,height/450);
    const panel={id:id(),backgroundColor:'#FFEBCF',items:[]};
    const text=(name,value,center,size,color,fontFamily='Fredoka',weight=600)=>({id:id(),type:'text',name,text:value,x:35,y:height*center-size*1.7*unit/2,w:530,h:size*1.7*unit,fontSize:Math.round(size*unit),fontFamily,fontWeight:weight,align:'center',color,rotation:0,locked:false});
    const w=Math.round(262*unit),h=Math.round(w/brandAssets[0].aspect);
    panel.items=[
      {id:id(),type:'image',category:'brand',name:'Cierre · logotipo oficial',src:brandAssets[0].src,x:(600-w)/2,y:height*.24-h/2,w,h,rotation:0,locked:false},
      text('Cierre · despedida','¡Hasta la próxima!',.48,55,'#30251F','Fredoka',700),
      text('Cierre · pregunta','¿A quién le mandarías esta viñeta?',.63,26,'#79401E','Work Sans'),
      text('Cierre · acción','Compártela.',.73,26,'#30251F','Work Sans',700),
      text('Cierre · firma','© Mandarinita® · mandarinita.art',.91,16,'#79401E','Work Sans')
    ];
    return panel;
  }
  function addClosingPanel() {
    const panel=getClosingPanel();
    $('#closing-web').checked=panel?.closing?.web===true;
    $('#closing-instagram').checked=panel?.closing?.instagram!==false;
    $('#closing-legacy').hidden=!panel||!isLegacyClosingPanel(panel);
    $('#closing-refresh-design').checked=false;
    $('#closing-save').textContent=panel?'Guardar cierre':'Añadir cierre';
    $('#closing-dialog').showModal();
  }
  function saveClosingPanel(event) {
    event.preventDefault();
    let panel=getClosingPanel();
    const placement={web:$('#closing-web').checked,instagram:$('#closing-instagram').checked};
    snapshot();
    if(!panel) {
      panel=buildClosingPanel();
      state.panels.push(panel);
    } else if(isLegacyClosingPanel(panel) && $('#closing-refresh-design').checked) {
      const replacement=buildClosingPanel();
      panel.backgroundColor=replacement.backgroundColor;
      panel.items=[...replacement.items,...panel.items.filter(item=>!legacyClosingNames.includes(item.name))];
    }
    panel.closing={version:2,...placement};
    state.active=state.panels.indexOf(panel);
    state.selected=null;
    $('#closing-dialog').close();
    commit();
    activeCanvas()?.scrollIntoView({block:'nearest',inline:'nearest'});
  }
  function changeFormat(format) {
    if (!FORMAT[format]) return;
    const previous = state.pageHeight; state.format = format; state.pageHeight = FORMAT[format].logicalHeight;
    const outside = currentPanel().items.filter(isOffstage).length;
    autosave(); render();
    if (outside) toast(`${outside} elemento(s) quedarán fuera al cambiar de ${previous}px a ${state.pageHeight}px de alto. Recupéralos en la lista de capas.`);
  }

  const componentPartLabels = {body:'Cuerpo / silueta',eyes:'Ojos',mouth:'Boca',expression:'Expresión completa',arm:'Brazo / mano',leg:'Pierna / pie',leaf:'Hoja',accessory:'Accesorio',form:'Forma',handle:'Asa / soporte',detail:'Detalle',accent:'Acento',base:'Base',environment:'Entorno',foreground:'Primer plano',texture:'Textura',lettering:'Letras',custom:'Otra parte'};
  const componentPartOptions = {
    character:[['body','Cuerpo / silueta'],['eyes','Ojos'],['mouth','Boca'],['expression','Expresión completa'],['arm','Brazo / mano'],['leg','Pierna / pie'],['leaf','Hoja'],['accessory','Accesorio'],['custom','Personalizada']],
    object:[['form','Forma principal'],['handle','Asa / soporte'],['detail','Detalle'],['accent','Acento'],['custom','Personalizada']],
    background:[['base','Base / cielo'],['environment','Entorno'],['foreground','Primer plano'],['texture','Textura'],['custom','Personalizada']],
    sticker:[['form','Forma'],['lettering','Letras / frase'],['accent','Acento'],['custom','Personalizada']]
  };
  function updateComponentCategoryUI(){
    const category=$('#component-studio-category').value,select=$('#component-studio-part-type'),previous=select.value,options=componentPartOptions[category]||componentPartOptions.character;
    select.replaceChildren(...options.map(([value,label])=>{const option=document.createElement('option');option.value=value;option.textContent=label;return option;}));
    select.value=options.some(([value])=>value===previous)?previous:options[0][0];
    $('#component-studio-character-field').hidden=category!=='character';
    $('#component-studio-side-field').hidden=category!=='character'||!['arm','leg','eyes','accessory'].includes(select.value);
    $('#component-studio-custom-part-field').hidden=select.value!=='custom';
    if(componentDraft)componentDraft.category=category;
  }
  const componentGuideFaces = new Set(['expression','eyes','mouth']);
  const componentGuideLimbs = new Set(['arm','leg','accessory']);
  // Reading order follows the visible map. Yaw and pitch are stable data, not display labels.
  const componentGuideViews = [
    ['three-left','Tres cuartos izq.',6,1,1,-45,0], ['high','Desde arriba',8,2,1,0,45], ['three-right','Tres cuartos der.',6,3,1,45,0],
    ['left','Perfil izquierdo',6,1,2,-90,0], ['front','De frente',6,2,2,0,0], ['right','Perfil derecho',6,3,2,90,0],
    ['rear-left','Diagonal trasera izq.',10,1,3,-135,0], ['low','Desde abajo',8,2,3,0,-45], ['rear-right','Diagonal trasera der.',10,3,3,135,0],
    ['back','De espalda',6,2,4,180,0]
  ];
  const isRearGuide=view=>view==='back'||view.startsWith('rear-');
  const componentInkStyles=new Set(['line','manual','auto']);
  function componentInkStyle(){return componentInkStyles.has(componentDraft?.inkStyle)?componentDraft.inkStyle:'manual';}
  function componentCanFill(){return componentInkStyle()!=='line';}
  const componentFruitGuides = {
    mandarin: {contour:'M200 72 C131 58 82 105 81 174 C81 238 132 273 200 273 C269 273 320 235 319 174 C318 105 269 58 200 72Z',anchor:'M188 70 Q207 59 212 48 Q229 44 239 54 Q225 66 201 72',hips:256},
    avocado: {contour:'M198 52 C153 51 147 100 132 131 C111 165 89 188 98 221 C105 256 145 277 199 277 C253 277 295 255 303 221 C313 186 290 161 269 129 C248 99 244 52 198 52Z',anchor:'M198 56L195 39',hips:259},
    berry: {contour:'M200 71 C215 53 241 59 253 78 C278 72 300 90 298 114 C321 127 324 153 307 171 C321 197 305 222 282 225 C286 250 259 270 239 258 C224 281 190 284 174 262 C150 275 125 258 126 235 C102 235 85 212 96 188 C72 174 73 143 95 130 C88 107 107 84 130 89 C140 65 171 61 185 78 Q193 68 200 71Z',anchor:'M184 74 Q193 58 200 45 Q206 64 214 72',hips:254},
    watermelon: {contour:'M199 91 C124 89 59 118 55 174 C51 230 113 263 200 263 C286 263 349 230 345 174 C341 118 275 88 199 91Z',anchor:'M181 92Q164 100 153 111 M221 92Q238 101 249 111',hips:248},
    free: {contour:'',anchor:'',hips:256}
  };
  let componentGuideView='none';
  let componentDrawSheet=false, componentSheetActive='front';
  function fruitForCharacter(target='') {
    const name=String(target).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
    return /aguacat/.test(name)?'avocado':/mora/.test(name)?'berry':/sandia/.test(name)?'watermelon':'mandarin';
  }
  function componentGuideEnabled() {
    return componentDraft?.category==='character' && componentGuideView!=='none';
  }
  function componentGuideOptions() {
    const part=$('#component-guide-part'),expression=$('#component-guide-expression');
    return {view:componentGuideView,viewLabel:componentGuideViews.find(([key])=>key===componentGuideView)?.[1]||'',
      fruit:$('#component-guide-fruit').value,count:Number($('#component-guide-count').value),part:part.value,partSide:componentGuideLimbs.has(part.value)?$('#component-guide-side').value:'center',
      expression:expression.value,expressionLabel:expression.selectedOptions[0].textContent};
  }
  function namedGuideVariant(viewLabel,options) {
    return componentGuideFaces.has(options.part)?viewLabel+' · '+options.expressionLabel:viewLabel;
  }
  function findGuideLayer(label,options) {
    return componentDraft?.layers.find(layer=>layer.partType===options.part&&layer.side===options.partSide&&(layer.guideAngle?layer.guideAngle.id===options.view&&layer.guideAngle.expression===(componentGuideFaces.has(options.part)?options.expression:null):layer.variantName===namedGuideVariant(label,options)));
  }
  function renderComponentGuideSheet(options) {
    const isFace=componentGuideFaces.has(options.part);
    let ready=0, available=0;
    const sheet=$('#component-guide-sheet');
    sheet.dataset.depth=String(options.count);
    for(const button of sheet.children){
      const view=button.dataset.view,label=button.dataset.label,preview=button.querySelector('svg');
      button.hidden=Number(button.dataset.depth)>options.count;
      if(button.hidden)continue;
      button.disabled=isFace&&isRearGuide(view);
      if(!button.disabled)available++;
      button.setAttribute('aria-pressed',String(options.view===view&&!button.disabled));
      const layer=findGuideLayer(label,{...options,view}), hasArt=Boolean(!button.disabled&&layer&&componentHasArt(layer));
      if(hasArt)ready++;
      button.querySelector('small').textContent=button.disabled?'No aplica':hasArt?'Dibujada':'Por dibujar';
      button.dataset.drawn=String(hasArt);
      preview.replaceChildren();
      drawComponentGuide(preview,{...options,view});
      if(hasArt&&layer.strokes.length){
        const art=document.createElementNS('http://www.w3.org/2000/svg','g');
        art.setAttribute('transform',componentLayerTransform(layer));
        renderComponentLayerInk(art,layer.strokes);preview.append(art);
      }
    }
    $('#component-guide-progress').value=ready+' de '+available+' dibujadas';
  }
  function setupComponentGuideSheet(){
    const sheet=$('#component-guide-sheet');
    for(const [view,label,depth,column,row] of componentGuideViews){
      const button=document.createElement('button');button.type='button';button.dataset.view=view;button.dataset.label=label;button.dataset.depth=depth;
      button.style.setProperty('--view-col',column);
      button.style.setProperty('--view-row',row);
      const preview=document.createElementNS('http://www.w3.org/2000/svg','svg');preview.setAttribute('viewBox','42 32 316 285');preview.setAttribute('aria-hidden','true');
      const name=document.createElement('span');name.textContent=label;
      const status=document.createElement('small');
      const hint=document.createElementNS('http://www.w3.org/2000/svg','svg');
      hint.setAttribute('viewBox','0 0 16 16');hint.setAttribute('aria-hidden','true');hint.classList.add('component-angle-hint');
      const icon=document.createElementNS('http://www.w3.org/2000/svg','path');
      icon.setAttribute('d',view==='front'?'M8 3v10M3 8h10M8 6l2 2-2 2-2-2z':view==='back'?'M12 7a4 4 0 1 0-1 4M12 3v4H8':'M8 13V3M4 7l4-4 4 4');
      hint.append(icon);
      button.append(preview,hint,name,status);sheet.append(button);
      button.onclick=()=>{componentGuideView=view;renderComponentGuide();syncComponentCharacterReference();};
    }
    $('#component-drawing-guide').addEventListener('toggle',event=>{
      if(event.currentTarget.open&&componentDraft)renderComponentGuideSheet(componentGuideOptions());
    });
  }
  const componentGuideInstructions = {
    body:'Dibuja solo la silueta de la fruta. Añade hoja, cara, brazos y piernas como piezas aparte.',
    arm:'Dibuja solo el brazo y la mano. Los puntos marcan hombro, codo y mano.',
    leg:'Dibuja solo la pierna y el pie. Los puntos marcan cadera, rodilla y pie.',
    expression:'Dibuja ojos y boca en esta vista, sin repetir el cuerpo.',
    eyes:'Dibuja solo los ojos. Usa la línea para mantener la altura entre vistas.',
    mouth:'Dibuja solo la boca, siguiendo el giro de la cara.',
    leaf:'Dibuja solo la hoja y su tallo. La punta puede salir de la línea punteada; el cuerpo es referencia.',
    accessory:'Dibuja solo el accesorio. Usa el cuerpo para colocarlo en cada vista.'
  };
  function renderComponentGuide() {
    const menu=$('#component-drawing-guide'),overlay=$('#component-guide-overlay');
    const options=componentGuideOptions(),face=componentGuideFaces.has(options.part),back=isRearGuide(options.view);
    menu.hidden=componentDraft?.category!=='character'||componentDrawSheet;if(menu.hidden)menu.open=false;
    const enabled=componentGuideEnabled();
    $('#component-guide-single').hidden=componentDrawSheet;
    $('#component-sheet-open').hidden=componentDrawSheet;
    if(menu.open&&!componentDrawSheet)renderComponentGuideSheet(options);
    menu.dataset.active=String(enabled);
    $('#component-guide-hide').hidden=!enabled;
    menu.querySelector('summary span').textContent=componentDrawSheet?'Guía de personaje':enabled?'Editar guía':'Dibujar con guía';
    $('#component-guide-expression-field').hidden=!face;
    $('#component-guide-side-field').hidden=!componentGuideLimbs.has(options.part);
    const button=$('#component-guide-prepare');
    button.disabled=!enabled||(back&&face);
    $('#component-guide-instruction').textContent=!enabled?'Elige una vista para mostrar sus líneas en el lienzo.'
      :back&&face?'De espalda no se ve la cara. Elige otra vista para dibujarla.'
      :componentGuideInstructions[options.part];
    overlay.replaceChildren();
    if(enabled&&!componentDrawSheet)drawComponentGuide(overlay,options);
    renderComponentDrawSheet(options);
  }
  const componentSheetNode=(name,attributes={})=>{
    const el=document.createElementNS('http://www.w3.org/2000/svg',name);
    Object.entries(attributes).forEach(([key,value])=>el.setAttribute(key,value));
    return el;
  };
  const componentSheetLayerTransform=layer=>typeof componentLayerTransform==='function'
    ?componentLayerTransform(layer):'translate('+(Number(layer?.offsetX)||0)+' '+(Number(layer?.offsetY)||0)+')';
  const componentSheetPositions={
    'three-left':[0,0],high:[1,0],'three-right':[2,0],
    left:[0,1],front:[1,1],right:[2,1],
    'rear-left':[0,2],low:[1,2],'rear-right':[2,2],back:[1,3]
  };
  const componentSheetNames={
    'three-left':'¾ izquierdo','three-right':'¾ derecho','rear-left':'¾ trasero izq.','rear-right':'¾ trasero der.'
  };
  function componentSheetArtwork(options) {
    const exact=findGuideLayer(options.viewLabel,options);
    // Untagged layers from old projects can use their old variant label. Never
    // guess the angle of a Principal/unnamed layer, or destroy that artwork.
    return (componentDraft?.layers||[]).filter(layer=>{
      if(!componentHasArt(layer))return false;
      if(layer===exact)return true;
      if(layer.guideAngle?.id!==options.view)return false;
      if(componentGuideFaces.has(layer.partType))return !isRearGuide(options.view)&&layer.guideAngle.expression===options.expression;
      return true;
    });
  }
  function componentSheetSelection(angle,includeEmpty=false){
    const view=componentGuideViews.find(([key])=>key===angle);
    if(!view)return null;
    const options={...componentGuideOptions(),view:angle,viewLabel:view[1],count:10};
    if(!includeEmpty&&componentGuideFaces.has(options.part)&&isRearGuide(angle))return null;
    return {...options,yaw:view[5],pitch:view[6]};
  }
  function placeComponentSheetTools() {
    const tools=$('#component-sheet-tools');
    const header=$('.component-studio-header-actions');
    const canvas=$('.component-studio-canvas-wrap');
    const anchor=componentFocusMode&&!tools.hidden?header:canvas;
    if(tools.parentElement!==anchor.parentElement)anchor.before(tools);
  }
  function renderComponentDrawSheet(options) {
    const sheet=$('#component-draw-sheet'),tools=$('#component-sheet-tools');
    const enabled=componentDrawSheet&&componentDraft?.category==='character';
    $('#component-studio-dialog').dataset.drawSheet=String(enabled);
    $('#component-studio-canvas').setAttribute('aria-label',enabled?'Hoja de giros del personaje':'Lienzo de la pieza');
    tools.hidden=!enabled;placeComponentSheetTools();sheet.style.display=enabled?'':'none';
    sheet.replaceChildren();
    if(!enabled)return;
    for(const control of ['fruit','part','side','expression']){
      $('#component-sheet-'+control).value=$('#component-guide-'+control).value;
    }
    const face=componentGuideFaces.has(options.part);
    $('#component-sheet-side-field').hidden=!componentGuideLimbs.has(options.part);
    $('#component-sheet-expression-field').hidden=!face;
    const instruction=$('#component-sheet-instruction'), guidance=componentGuideInstructions[options.part]||'';
    if(instruction.textContent!==guidance)instruction.textContent=guidance;
    const paper=componentSheetNode('rect',{x:0,y:0,width:400,height:360,fill:'var(--sheet-shadow)'});
    sheet.append(paper);
    for (const row of [0,1,2,3]){
      sheet.append(componentSheetNode('path',{d:'M13 '+(44+row*88)+'H387',class:'component-sheet-rule'}));
    }
    let drawn=0;
    for(const [angle,label] of componentGuideViews){
      const [col,row]=componentSheetPositions[angle],x=14+col*125,y=4+row*88;
      const config=componentSheetSelection(angle,true);
      const disabled=face&&isRearGuide(angle),layers=componentSheetArtwork(config);
      const hasPart=config&&componentHasArt(findGuideLayer(label,config));
      if(!disabled&&hasPart)drawn++;
      const tile=componentSheetNode('g',{class:'component-sheet-cell','data-sheet-angle':angle,'data-active':angle===componentSheetActive,'data-disabled':disabled,'aria-label':label,role:'group'});
      tile.append(componentSheetNode('rect',{x,y,width:122,height:84,rx:2,class:'component-sheet-card'}));
      const content=componentSheetNode('svg',{x,y,width:122,height:69,viewBox:'0 0 400 360',overflow:'hidden',class:'component-sheet-content'});
      // Same normalized drawing rectangle in every tile, independent from
      // viewBox size and outer canvas pan, zoom or rotation.
      const model=componentSheetNode('g',{'data-sheet-model':''});
      drawComponentGuide(model,disabled?{...config,part:'body'}:config);
      for(const layer of layers){
        const art=componentSheetNode('g',{'data-layer-id':layer.id,transform:componentSheetLayerTransform(layer)});
        const raster=componentRaster(layer);
        if(raster){const box=componentRasterBox(raster);art.append(componentSheetNode('image',{href:raster.src,x:box.x,y:box.y,width:box.w,height:box.h}));}
        const ink=componentSheetNode('g',{'data-component-ink':''});
        renderComponentLayerInk(ink,layer.strokes);art.append(ink);model.append(art);
      }
      model.append(componentSheetNode('g',{'data-sheet-temp':''}));
      content.append(model);tile.append(content);
      const pick=componentSheetNode('rect',{x:x+2,y:y+69,width:118,height:14,rx:1,'data-sheet-pick':'',tabindex:0,role:'button','aria-label':'Usar '+label,'aria-pressed':angle===componentSheetActive});
      const choose=()=>{
        componentSheetActive=angle;
        for(const item of sheet.querySelectorAll('[data-sheet-angle]')){
          const active=item.dataset.sheetAngle===angle;
          item.dataset.active=String(active);
          item.querySelector('[data-sheet-pick]').setAttribute('aria-pressed',String(active));
        }
        syncComponentSheetSave();
        renderComponentRotationControl(componentRotationLayer());
      };
      pick.addEventListener('click',choose);
      pick.addEventListener('keydown',event=>{
        if(event.key==='Enter'||event.key===' '){event.preventDefault();choose();}
      });
      tile.append(pick);
      const caption=componentSheetNode('text',{x:x+6,y:y+80,class:'component-sheet-label'});
      caption.textContent=componentSheetNames[angle]||label;
      tile.append(caption);
      if(hasPart&&!disabled)tile.append(componentSheetNode('circle',{cx:x+115,cy:y+78,r:2,class:'component-sheet-dot','aria-hidden':true}));
      sheet.append(tile);
    }
    $('#component-sheet-status').value=drawn+' de '+(face?7:10)+' vistas dibujadas';
    renderComponentRotationControl(componentRotationLayer());
  }
  const oppositeCharacterProfile={left:'right',right:'left'};
  function mirrorComponentProfile(source,target){
    if(source?.partType!=='body'||!source.strokes?.length||!oppositeCharacterProfile[source.guideAngle?.id]||
      oppositeCharacterProfile[source.guideAngle.id]!==target||componentRaster(source))return null;
    const view=componentGuideViews.find(entry=>entry[0]===target),layer=componentClone(source);
    layer.id=id();
    layer.guideAngle={id:target,yaw:view[5],pitch:view[6],expression:null};
    layer.variantName=view[1];
    layer.offsetX=-(Number(layer.offsetX)||0);
    layer.rotation=-componentLayerRotation(source);
    if(Number.isFinite(layer.pivotX))layer.pivotX=400-layer.pivotX;
    for (const stroke of layer.strokes) for (const point of stroke.points) {
      point.x=400-point.x;
      if(Number.isFinite(point.azimuth))point.azimuth=Math.PI-point.azimuth;
    }
    return layer;
  }
  function componentMirrorRequest(){
    if(!componentDrawSheet||componentDraft?.category!=='character'||$('#component-guide-part').value!=='body')return null;
    const target=oppositeCharacterProfile[componentSheetActive];
    if(!target)return null;
    const layers=componentDraft.layers,source=layers.find(layer=>layer.partType==='body'&&layer.guideAngle?.id===componentSheetActive&&layer.strokes?.length&&!componentRaster(layer));
    const opposite=layers.filter(layer=>layer.partType==='body'&&(layer.guideAngle?.id===target||
      (!layer.guideAngle&&layer.variantName===characterTurnLabel(target))));
    if(!source||opposite.some(componentHasArt))return null;
    return {source,target,opposite};
  }
  function copyComponentProfile(){
    settleComponentInk();
    const request=componentMirrorRequest();
    if(!request)return;
    const {source,target,opposite}=request,layer=mirrorComponentProfile(source,target);
    if(!layer)return;
    recordComponentHistory();
    const first=componentDraft.layers.indexOf(source);
    layer.visible=false;
    componentDraft.layers.splice(first+1,0,layer);
    componentDraft.layers=componentDraft.layers.filter(entry=>!opposite.includes(entry));
    componentSheetActive=target;componentLayerId=layer.id;
    renderComponentStudio();
    const status=$('#component-studio-status');status.classList.remove('is-error');
    status.textContent='Silueta copiada en espejo. Puedes editarla sin cambiar la original.';
    $('#component-sheet-status').value+=' · Silueta copiada';
    $('#component-draw-sheet [data-active="true"] [data-sheet-pick]')?.focus({preventScroll:true});
  }
  function syncComponentSheetSave(){
    $('#component-sheet-mirror').hidden=!componentMirrorRequest();
    const turn=$('#component-studio-save-turn');
    turn.hidden=!componentDrawSheet||!characterTurnViews(componentDraft,characterTurnExpression($('#component-guide-expression').value)).length;
    const save=$('#component-studio-save'),insert=$('#component-studio-save-insert');
    if(componentDrawSheet){
      save.textContent='Guardar hoja';
      insert.textContent='Guardar e insertar vista';
      const label=componentGuideViews.find(([angle])=>angle===componentSheetActive)?.[1];
      insert.title=label?'Inserta solo esta vista: '+label:'';
    }else{
      insert.textContent='Guardar e insertar';
      insert.removeAttribute('title');
    }
  }
  function setComponentDrawSheet(enabled){
    if(!componentDraft||componentDraft.category!=='character')return;
    settleComponentInk();
    componentDrawSheet=enabled;
    if(enabled){componentSheetActive='front';componentGuideView='none';}
    $('#component-drawing-guide').open=false;
    const reset=$('#component-studio-zoom-reset');reset.click();
    renderComponentStudio();
    $('#component-studio-canvas').focus({preventScroll:true});
  }
  function setupComponentDrawSheet(){
    for(const part of ['fruit','part','side','expression']){
      const control=$('#component-sheet-'+part),source=$('#component-guide-'+part);
      control.append(...[...source.options].map(option=>new Option(option.text,option.value)));
      control.onchange=()=>{
        settleComponentInk();
        source.value=control.value;
        source.dispatchEvent(new Event('change'));
      };
    }
    $('#component-sheet-open').onclick=()=>setComponentDrawSheet(true);
    $('#component-sheet-close').onclick=()=>setComponentDrawSheet(false);
    $('#component-sheet-mirror').onclick=copyComponentProfile;
  }
  function componentSheetPoint(model,event,layer=null,last=null,confine=false){
    const inverse=model.getScreenCTM()?.inverse();
    if(!inverse)return null;
    const {clientX,clientY}=event;
    let x=inverse.a*clientX+inverse.c*clientY+inverse.e;
    let y=inverse.b*clientX+inverse.d*clientY+inverse.f;
    if(confine){x=Math.max(0,Math.min(400,x));y=Math.max(0,Math.min(360,y));}
    const point=layer&&typeof componentLayerPoint==='function'?componentLayerPoint(layer,{x,y},true)
      :{x:x-(Number(layer?.offsetX)||0),y:y-(Number(layer?.offsetY)||0)};
    return {...point,...inkSample(event,last)};
  }
  function componentSheetContact(event,create=false){
    if(!componentDrawSheet||componentDraft?.category!=='character')return null;
    for(const tile of $('#component-draw-sheet').children){
      if(!tile.dataset.sheetAngle||tile.dataset.disabled==='true')continue;
      const model=tile.querySelector('[data-sheet-model]'),point=componentSheetPoint(model,event);
      if(!point||point.x<0||point.y<0||point.x>400||point.y>360)continue;
      const options=componentSheetSelection(tile.dataset.sheetAngle);
      if(!options)return null;
      const current=findGuideLayer(options.viewLabel,options);
      const part=options.part,side=options.partSide,guideAngle={id:options.view,yaw:options.yaw,pitch:options.pitch,expression:componentGuideFaces.has(part)?options.expression:null};
      const slotKey=componentSlotKey(part,side);
      const layer=current||(create?{
        id:id(),name:componentPartName(part,side),partType:part,partLabel:'',side,slotKey,
        variantName:namedGuideVariant(options.viewLabel,options),visible:!componentDraft.layers.some(entry=>entry.slotKey===slotKey&&entry.visible!==false&&componentHasArt(entry)),
        offsetX:0,offsetY:0,strokes:[],guideAngle
      }:null);
      if(!layer)return null;
      return {tile,model,layer,fresh:!current,options,guideAngle};
    }
    return null;
  }
  function commitComponentSheetContact(contact){
    const {layer,guideAngle,options}=contact;
    if(contact.fresh){
      componentDraft.layers=componentDraft.layers.filter(entry=>entry.slotKey!==layer.slotKey||componentHasArt(entry));
      if(layer.partType==='body')componentDraft.layers.unshift(layer);else componentDraft.layers.push(layer);
    }
    layer.guideAngle=guideAngle;
    componentLayerId=layer.id;
    componentSheetActive=options.view;
    componentDraft.guideFruit=options.fruit;componentDraft.guideViewCount=10;
  }
  function drawComponentGuide(overlay,options) {
    const face=componentGuideFaces.has(options.part),back=isRearGuide(options.view);
    const side=options.view==='left'||options.view==='right',quarter=options.view.startsWith('three')||options.view.startsWith('rear-');
    const elevated=options.view==='high'||options.view==='low',above=options.view==='high';
    const faceY=elevated?(above?194:129):165;
    const offset=side?36:quarter?25:0, cx=200-offset;
    const d={
      eyes:options.expression==='happy'?'M-42 -12q11 -18 22 0 M20 -12q11 -18 22 0':
        options.expression==='angry'?'M-44 -21l26 8 M18 -13l26 -8':
        options.expression==='sad'?'M-44 -12l23 -9 M21 -21l23 9':
        options.expression==='surprise'?'M-34 -24a7 10 0 1 0 0 20a7 10 0 1 0 0 -20 M34 -24a7 10 0 1 0 0 20a7 10 0 1 0 0 -20':
        'M-39 -18h13 M26 -18h13',
      mouth:options.expression==='happy'?'M-20 6q20 21 40 0':options.expression==='surprise'?'M0 5a9 13 0 1 0 0 26a9 13 0 1 0 0 -26':
        options.expression==='angry'?'M-17 20l9 -6 17 1 8 6':options.expression==='sad'?'M-19 21q19 -15 38 0':'M-13 16q13 4 26 0'
    };
    const node=(tag,attrs,tone='guide-reference',parent=overlay)=>{
      const el=document.createElementNS('http://www.w3.org/2000/svg',tag);
      for(const [key,val] of Object.entries(attrs))el.setAttribute(key,val);
      el.setAttribute('class',tone);parent.append(el);return el;
    };
    const mirrored=options.view.endsWith('right');
    const group=node('g',{transform:mirrored?'translate(400 0) scale(-1 1)':'translate(0 0)'},'');
    const path=(shape,highlight=false,parent=group)=>node('path',{d:shape},highlight?'guide-target':'guide-reference',parent);
    const joint=(x,y)=>node('circle',{cx:x,cy:y,r:7},'guide-joint',group);
    const fruit=componentFruitGuides[options.fruit]||componentFruitGuides.mandarin;
    const body=node('g',{transform:side?'translate(54 0) scale(.73 1)':quarter?'translate(19 0) scale(.90 1)':elevated?'translate(0 '+(above?39:52)+') scale(1 .73)':'translate(0 0)'},'',group);
    if(fruit.contour)path(fruit.contour,options.part==='body',body);
    if(options.part==='leaf'){
      // The leaf uses the same registration as the body, but has its own target.
      const leafY={mandarin:72,avocado:52,berry:71,watermelon:91,free:72}[options.fruit]||72;
      const leaf=node('g',{transform:'translate(199 '+leafY+')'},'',body);
      path('M0 0Q9 -13 13 -24 C21 -36 42 -41 60 -39 C54 -21 36 -10 13 -10',true,leaf);
    }else if(fruit.anchor&&(!elevated||above))path(fruit.anchor,false,body);
    if(elevated&&fruit.contour)path(above?'M133 108Q200 71 267 108':'M137 234Q200 269 263 234',false);
    path('M61 299H339 M'+cx+' 52V282');
    if(!back&&options.part==='body'){
      if(elevated){path('M107 '+(faceY-16)+'Q200 '+(faceY+(above?9:-28))+' 293 '+(faceY-16));}
      else if(side){path('M126 146Q151 154 197 148');path('M'+(cx+14)+' 150h7');}
      else if(quarter){path('M99 145Q165 168 289 149');path('M'+(cx-28)+' 155h7 M'+(cx+30)+' 156h10');}
      else{path('M100 145H300');path('M166 145h10 M224 145h10');}
    }else if(!back)path('M95 145Q200 '+(quarter?171:150)+' 304 145');
    if(options.part==='arm'||options.part==='leg'){
      const arms=options.part==='arm',ends=arms
        ? [[87,179,65,214,76,246],[312,177,337,210,326,243]]
        : [[150,fruit.hips,141,287,122,307],[250,fruit.hips,259,287,279,307]];
      const index=(options.partSide==='right'?1:0)^(mirrored?1:0);
      const guides=side?[ends[1]]:options.partSide==='center'?ends:[ends[index]];
      for(const [x,y,mx,my,ex,ey] of guides){
        const shift=side?-35:0;
        path('M'+(x+shift)+' '+y+' L'+(mx+shift)+' '+my+' L'+(ex+shift)+' '+ey,true);
        joint(x+shift,y);joint(mx+shift,my);joint(ex+shift,ey);
      }
    }
    if(!back&&face){
      const features=node('g',{transform:'translate('+cx+' '+faceY+') scale('+(side?.78:quarter?.89:1)+' '+(elevated?.78:1)+')'},'',group);
      if(options.part!=='mouth'){
        const [left,right]=d.eyes.split(' M');
        if(!side)path(left,true,features);path('M'+right,true,features);
      }
      if(options.part!=='eyes')path(d.mouth,true,features);
    }
  }
  function prepareComponentGuideLayer() {
    if(!componentGuideEnabled())return;
    const options=componentGuideOptions(),{view,viewLabel,part,partSide}=options;
    if(isRearGuide(view)&&componentGuideFaces.has(part))return;
    settleComponentInk();
    const variant=namedGuideVariant(viewLabel,options);
    const same=findGuideLayer(viewLabel,options);
    const [, , , , , yaw,pitch]=componentGuideViews.find(([key])=>key===view);
    if(!same||!same.guideAngle||same.visible===false||(componentDraft.guideFruit!==options.fruit||componentDraft.guideViewCount!==options.count))recordComponentHistory();
    componentDraft.guideFruit=options.fruit;componentDraft.guideViewCount=options.count;
    if(same){
      if(same.visible===false)componentDraft.layers.forEach(layer=>{if(layer.slotKey===same.slotKey)layer.visible=layer.id===same.id;});
      componentLayerId=same.id;
    }else addComponentLayer(part,partSide,variant);
    const layer=componentDraft.layers.find(entry=>entry.id===componentLayerId);
    layer.guideAngle={id:view,yaw,pitch,expression:componentGuideFaces.has(part)?options.expression:null};
    $('#component-drawing-guide').open=false;
    renderComponentStudio();
    $('#component-studio-status').classList.remove('is-error');
    $('#component-studio-status').textContent='Dibuja en '+variant+'. La guía no forma parte del dibujo.';
    $('#component-studio-canvas').focus({preventScroll:true});
  }
  function syncComponentCharacterReference(){
    const target=$('#component-studio-character'),image=$('#component-studio-character-reference');if(!target||!image)return;
    const value=target.value;let src='';
    if(value.startsWith('asset:')) {
      const resource=people.find(entry=>entry.name===value.slice(6));
      src=resource?.src||resource?.variants?.[0]?.src||'';
    }
    else if(value.startsWith('template:')){const component=state.customComponents.find(entry=>entry.id===value.slice(9));if(component)src=componentThumbnail(component);}
    const reference=$('#component-studio-reference-field');
    reference.hidden=!src||componentGuideEnabled()||componentDraft?.category!=='character';
    if(src){image.setAttribute('href',src);image.style.display=reference.hidden||$('#component-studio-show-reference')?.checked===false?'none':'';}else{image.removeAttribute('href');image.style.display='none';}
  }
  function populateComponentCharacters(){
    const select=$('#component-studio-character');if(!select)return;const selected=componentDraft?.characterTarget||'new';select.replaceChildren();
    [['new','Personaje sin asignar'],['shared','Pieza común · cualquier personaje']].forEach(([value,label])=>{const option=document.createElement('option');option.value=value;option.textContent=label;select.append(option);});
    people.forEach(resource=>{const option=document.createElement('option');option.value=`asset:${resource.name}`;option.textContent=resource.name;select.append(option);});
    (state.customComponents||[]).filter(component=>component.category==='character'&&component.id!==componentDraft?.id).forEach(component=>{const option=document.createElement('option');option.value=`template:${component.id}`;option.textContent=`${component.name} · plantilla`;select.append(option);});
    select.value=[...select.options].some(option=>option.value===selected)?selected:'new';syncComponentCharacterReference();
  }
  function normalizeComponentLayer(layer) {
    layer.strokes ||= []; layer.offsetX=Number(layer.offsetX)||0; layer.offsetY=Number(layer.offsetY)||0;
    if(!layer.partType){const name=String(layer.name||'').toLocaleLowerCase('es');layer.partType=name.includes('ojo')?'eyes':name.includes('boca')?'mouth':name.includes('brazo')?'arm':name.includes('pierna')?'leg':name.includes('hoja')?'leaf':'body';}
    if(layer.partType==='head')layer.partType='body';
    layer.side ||= /izquierd/i.test(layer.name||'')?'left':/derech/i.test(layer.name||'')?'right':'center';
    layer.slotKey ||= `${layer.partType}:${layer.side}`; layer.variantName ||= 'Principal';
    return layer;
  }
  function componentPartName(type,side,custom='') { const label=type==='custom'?(custom.trim()||'Otra parte'):(componentPartLabels[type]||'Parte');return side==='left'?`${label} izquierdo`:side==='right'?`${label} derecho`:label; }
  function addComponentLayer(type,side,variantName,custom='') {
    const slotKey=componentSlotKey(type,side,custom);
    componentDraft.layers=componentDraft.layers.filter(layer=>normalizeComponentLayer(layer).slotKey!==slotKey||componentHasArt(layer));
    const siblings=componentDraft.layers.filter(layer=>layer.slotKey===slotKey);
    const label=componentPartName(type,side,custom),variant=(variantName||'').trim()||(siblings.length?`Alternativa ${siblings.length+1}`:'Principal');
    componentDraft.layers.forEach(layer=>{normalizeComponentLayer(layer);if(layer.slotKey===slotKey)layer.visible=false;});
    const layer={id:id(),name:label,partType:type,partLabel:type==='custom'?(custom.trim()||'Otra parte'):'',side,slotKey,variantName:variant,visible:true,offsetX:0,offsetY:0,strokes:[]};
    if(type==='body'&&!siblings.length)componentDraft.layers.unshift(layer);else componentDraft.layers.push(layer);
    componentLayerId=layer.id;return layer;
  }
  // A cropped part is a movable image layer, not a vector tracing. Resolve
  // by trusted catalog ID so a stored project cannot inject an image URL.
  const componentRasterIndex = new Map(archiveCutouts.filter(asset => asset.partKey && asset.characterId && asset.approvedCutout)
    .map(asset => [asset.id, asset]));
  const componentRaster = layer => componentRasterIndex.get(layer?.assetId);
  const componentHasArt = layer => Boolean(layer?.strokes?.length || componentRaster(layer));
  function componentRasterBox(asset) {
    const sideMax = asset.partKey === 'body' ? 215 : asset.partKey === 'expression' ? 120 : 92;
    const fit = sideMax / Math.max(asset.width, asset.height);
    const w = asset.width * fit, h = asset.height * fit;
    return { x: (400 - w) / 2, y: (360 - h) / 2, w, h };
  }
  // Component rotation is independent of the workspace and of a drawn camera angle.
  const componentLayerRotation = layer => {
    const value=Number(layer?.rotation);
    if(!Number.isFinite(value))return 0;
    const bounded=((value%360)+540)%360-180;
    return bounded===-180&&value>0?180:bounded;
  };
  const componentLayerPivot = layer => ({
    x:Number.isFinite(layer?.pivotX)?layer.pivotX:200,
    y:Number.isFinite(layer?.pivotY)?layer.pivotY:180
  });
  function componentLayerTransform(layer) {
    const tx=Number(layer?.offsetX)||0,ty=Number(layer?.offsetY)||0;
    const angle=componentLayerRotation(layer),p=componentLayerPivot(layer);
    return `translate(${tx} ${ty})`+(angle?` rotate(${angle} ${p.x} ${p.y})`:'');
  }
  function componentLayerPoint(layer,point,inverse=false) {
    const tx=Number(layer?.offsetX)||0, ty=Number(layer?.offsetY)||0;
    const angle=componentLayerRotation(layer)*Math.PI/180*(inverse?-1:1);
    if(!angle)return {x:point.x+(inverse?-tx:tx),y:point.y+(inverse?-ty:ty)};
    const p=componentLayerPivot(layer), x=point.x-p.x-(inverse?tx:0), y=point.y-p.y-(inverse?ty:0), c=Math.cos(angle),t=Math.sin(angle);
    return {x:p.x+x*c-y*t+(inverse?0:tx),y:p.y+x*t+y*c+(inverse?0:ty)};
  }
  function componentLayerArtPoints(layer) {
    const points=(layer.strokes||[]).flatMap(stroke=>(stroke.effectClip||stroke.points||[]).filter(point=>Number.isFinite(point?.x)&&Number.isFinite(point?.y)));
    const asset=componentRaster(layer);
    if(asset){
      const b=componentRasterBox(asset);
      points.push({x:b.x,y:b.y},{x:b.x+b.w,y:b.y},{x:b.x,y:b.y+b.h},{x:b.x+b.w,y:b.y+b.h});
    }
    return points;
  }
  function componentRotationLayer() {
    if(componentDrawSheet){
      const picked=componentSheetSelection(componentSheetActive);
      return picked?findGuideLayer(picked.viewLabel,picked):null;
    }
    return componentDraft?.layers.find(item=>item.id===componentLayerId);
  }
  function setComponentLayerRotation(value) {
    const layer=componentRotationLayer();
    if(!layer||!componentHasArt(layer)||!Number.isFinite(value))return;
    const angle=componentLayerRotation({rotation:value});
    if(componentLayerRotation(layer)===angle){renderComponentRotationControl(layer);return;}
    settleComponentInk();
    recordComponentHistory();
    if(!Number.isFinite(layer.pivotX)||!Number.isFinite(layer.pivotY)){
      const points=componentLayerArtPoints(layer);
      if(points.length){
        let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
        for(const {x,y} of points){minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);}
        layer.pivotX=(minX+maxX)/2;layer.pivotY=(minY+maxY)/2;
      }
    }
    layer.rotation=angle;
    renderComponentStudio();
  }
  function renderComponentRotationControl(layer) {
    const control=$('#component-layer-angle'),angle=componentLayerRotation(layer);
    control.value=angle;
    control.disabled=!componentHasArt(layer);
    $$('[data-layer-turn]').forEach(button=>button.disabled=control.disabled||(button.dataset.layerTurn==='reset'&&!angle));
  }
  const safeComponentColor = color => /^#[0-9a-f]{6}$/i.test(color) ? color : '#302d2a';
  function componentThumbnail(component,viewBox='0 0 400 360') {
    const paths=[];
    const raster = (component.layers || []).filter(layer => layer.visible !== false).map(componentRaster).find(Boolean);
    if (raster) return raster.src;
    for(const layer of component.layers||[]) if(layer.visible!==false) {
      const ink=(layer.strokes||[]).filter(stroke=>stroke.points?.length).map(stroke=>
        inkPathMarkup(paintInk(stroke,0,0,safeComponentColor(stroke.fillColor||stroke.color),'component'))).join('');
      if(ink)paths.push(`<g transform="${componentLayerTransform(layer)}">${ink}</g>`);
    }
    return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}">${paths.join('')}</svg>`)}`;
  }
  // Camera views are drawings on one registered sheet. This order is a turn
  // around the character, followed by the two separately drawn tilts.
  const characterTurnOrder=['front','three-right','right','rear-right','back','rear-left','left','three-left','high','low'];
  const characterTurnLabel=angle=>componentGuideViews.find(view=>view[0]===angle)?.[1]||'Vista guardada';
  const characterExpressionLabels={neutral:'Neutral',happy:'Alegría',surprise:'Sorpresa',angry:'Enojo',sad:'Tristeza'};
  const characterTurnExpression=value=>Object.hasOwn(characterExpressionLabels,value)?value:'neutral';
  function characterTurnFaces(component,views){
    const bodyAngles=new Set(views.map(view=>view.angle));
    const byExpression=new Map();
    for(const layer of component?.layers||[]){
      const angle=layer.guideAngle?.id;
      if(!bodyAngles.has(angle)||isRearGuide(angle)||!componentGuideFaces.has(layer.partType)||!componentHasArt(layer))continue;
      const value=characterTurnExpression(layer.guideAngle.expression);
      if(!byExpression.has(value))byExpression.set(value,new Set());
      byExpression.get(value).add(angle);
    }
    return byExpression;
  }
  function characterTurnViews(component,expression=characterTurnExpression(component?.turnExpression)){
    if(component?.category!=='character')return [];
    const byAngle=new Map();
    const layers=(component.layers||[]).filter(layer=>componentHasArt(layer)&&characterTurnOrder.includes(layer.guideAngle?.id));
    if(!layers.some(layer=>layer.partType==='body'))return [];
    for(const layer of layers){
      const angle=layer.guideAngle.id;
      // The sheet keeps alternate slots hidden in the ordinary parts canvas.
      // That flag is not "undrawn" on the sheet; only prefer visible when two
      // candidates compete for the same slot within one saved angle.
      if(componentGuideFaces.has(layer.partType)&&(isRearGuide(angle)||characterTurnExpression(layer.guideAngle.expression)!==expression))continue;
      if(!byAngle.has(angle))byAngle.set(angle,new Map());
      const slots=byAngle.get(angle),slot=layer.slotKey||componentSlotKey(layer.partType,layer.side||'center',layer.partLabel);
      if(!slots.has(slot)||layer.visible!==false)slots.set(slot,layer);
    }
    return characterTurnOrder.flatMap(angle=>{
      const candidates=byAngle.get(angle);
      if(!candidates?.size||![...candidates.values()].some(layer=>layer.partType==='body'))return [];
      const selection=new Set(candidates.values());
      // Preserve the artist's part stacking, not the order of slot names.
      return [{angle,layers:layers.filter(layer=>selection.has(layer))}];
    });
  }
  function characterTurnComponent(item){
    return item?.type==='image'&&item.characterTurn
      ? state.customComponents.find(component=>component.id===item.characterTurn.componentId)
      : null;
  }
  function installCharacterGyroscope(){
    characterGyroscope=window.MandarinitaCharacterGyro?.mount({
      getTarget(){
        if(!state?.selected||$('#editor-view').hidden||$('#toggle-draw').getAttribute('aria-pressed')==='true')return null;
        const item=currentItem();
        if(item?.type!=='image'||!item.characterTurn||item.locked||item.hidden||item.visible===false)return null;
        const views=characterTurnViews(characterTurnComponent(item),characterTurnExpression(item.characterTurn.expression));
        if(views.length<2)return null;
        const viewport=$('#stage-wrap'),element=activeCanvas()?.querySelector(`.placed[data-id="${CSS.escape(item.id)}"]`);
        if(!element)return null;
        return {item,element,viewport,views:views.map(view=>{
          const entry=componentGuideViews.find(candidate=>candidate[0]===view.angle);
          return {...view,label:characterTurnLabel(view.angle),yaw:entry[5],pitch:entry[6]};
        })};
      },
      source:characterTurnSource,
      showArtwork({item,element},src){
        const artwork=element.querySelector(':scope > img');
        if(!artwork||!element.isConnected||artwork.getAttribute('src')===src)return;
        artwork.src=src;
        const update=()=>{
          if(!element.isConnected||artwork.getAttribute('src')!==src)return;
          const temporary={...item,src};
          applyLayerBlurPreview(element,temporary);
          updateObjectShadow(element,temporary,artwork);
          element.syncContinuations?.(true);
        };
        if(artwork.complete&&artwork.naturalWidth)update();
        else artwork.addEventListener('load',update,{once:true});
      },
      saveAngle({item},view,src){
        if(currentItem()!==item||item.locked||view.angle===item.characterTurn.angle)return false;
        snapshot();
        item.src=src;item.characterTurn={...item.characterTurn,angle:view.angle};
        delete item.originalSrc;delete item.backgroundSample;
        commit();
        return true;
      },
      report:toast
    });
  }
  function characterTurnSvg(view,rasterSources=new Map()){
    const groups=view.layers.map(layer=>{
      const asset=componentRaster(layer),source=asset&&rasterSources.get(asset.id);
      const rect=source&&componentRasterBox(asset);
      const image=rect?`<image href="${svgEscape(source)}" x="${rect.x}" y="${rect.y}" width="${rect.w}" height="${rect.h}"/>`:'';
      const ink=(layer.strokes||[]).map(stroke=>inkPathMarkup(paintInk(stroke,0,0,stroke.fillColor||stroke.color,'component'))).join('');
      return `<g transform="${svgEscape(componentLayerTransform(layer))}">${image}${ink}</g>`;
    });
    // All angles share the same authored coordinates. Never crop each pose
    // independently around its art, which would stretch or re-center the turn.
    return 'data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="360" viewBox="0 0 400 360">'+groups.join('')+'</svg>');
  }
  const characterTurnRasterCache=new Map();
  async function characterTurnSource(view){
    const pairs=await Promise.all(view.layers.map(componentRaster).filter(Boolean).map(async asset=>{
      if(!characterTurnRasterCache.has(asset.id)){
        const fetch=base64Asset(asset.src).catch(error=>{characterTurnRasterCache.delete(asset.id);throw error;});
        characterTurnRasterCache.set(asset.id,fetch);
      }
      return [asset.id,await characterTurnRasterCache.get(asset.id)];
    }));
    return characterTurnSvg(view,new Map(pairs));
  }
  async function insertCharacterTurn(component,center=null,preferred='front',expression=characterTurnExpression(component?.turnExpression)){
    const views=characterTurnViews(component,expression),view=views.find(entry=>entry.angle===preferred)||views[0];
    if(!view)return false;
    const destination=state, panel=currentPanel();
    try{
      const src=await characterTurnSource(view);
      if(state!==destination||!state.panels.includes(panel))return false;
      if(currentPanel()!==panel)setActivePanel(state.panels.indexOf(panel),true,false);
      const width=190,height=171;
      const origin=Number.isFinite(center?.x)&&Number.isFinite(center?.y)
        ? {x:Math.max(0,Math.min(LOGICAL_WIDTH-width,center.x-width/2)),y:Math.max(0,Math.min(state.pageHeight-height,center.y-height/2))}
        : placeWithoutOverlap(width,height);
      snapshot();
      // An angle sheet borrowed from another episode travels with this draft.
      const source=state.customComponents.find(entry=>entry.id===component.id);
      if(!source)state.customComponents.push(componentClone(component));
      const item={id:id(),type:'image',name:component.name,resourceId:component.id,category:'character',
        characterTurn:{componentId:component.id,angle:view.angle,expression},
        src,x:origin.x,y:origin.y,w:width,h:height,rotation:0,locked:false};
      panel.items.push(item);state.selected=item.id;commit();renderResources();
      toast(views.length>1?'Personaje insertado. Cambia la vista en Propiedades.':'Personaje insertado. Añade más vistas en el Taller para poder girarlo.');
      return true;
    }catch{toast('No se pudo preparar esta vista. La hoja sigue guardada en el Taller.');return false;}
  }

  function sceneTurnContext(){
    const panel=state?.contentType==='episode'&&!$('#editor-view').hidden&&currentPanel();
    if(!panel||isClosingPanel(panel)||$('#toggle-draw').getAttribute('aria-pressed')==='true')return null;
    const canvas=activeCanvas();
    if(!canvas)return null;
    const entries=panel.items
      .filter(item=>(item.characterTurn||item.category==='character')&&!item.hidden&&item.visible!==false&&!isFullyOffstage(item))
      .map(item=>{
        const blocked=item.locked||!item.characterTurn||!characterTurnOrder.slice(0,8).includes(item.characterTurn.angle);
        const element=canvas.querySelector('.placed[data-id="'+CSS.escape(item.id)+'"]');
        const views=blocked ? new Map() : new Map(characterTurnViews(characterTurnComponent(item),characterTurnExpression(item.characterTurn.expression))
          .filter(view=>characterTurnOrder.slice(0,8).includes(view.angle)).map(view=>[view.angle,view]));
        return {id:item.id,item,angle:item.characterTurn?.angle,expression:item.characterTurn?.expression,src:item.src,
          blocked:blocked||!element,element,views};
      });
    return {project:state,panel,entries};
  }
  function sceneTurnCurrent(context){
    return state===context.project&&!$('#editor-view').hidden&&currentPanel()===context.panel
      && $('#toggle-draw').getAttribute('aria-pressed')!=='true'
      && context.entries.every(entry=>context.panel.items.includes(entry.item)
        && entry.item.src===entry.src&&entry.item.characterTurn?.angle===entry.angle
        && entry.item.characterTurn?.expression===entry.expression);
  }
  function paintSceneTurn(entry,art){
    if(!entry.element?.isConnected)return;
    const img=entry.element.querySelector(':scope > img');
    if(!img)return;
    const src=art?.src||entry.src;
    if(img.getAttribute('src')===src)return;
    const preview={...entry.item,src};
    // Drawing state is untouched while dragging, including every transform.
    // Repaint masks/effects only for the most recent preview source.
    img.src=src;
    const repaint=()=>{
      if(!entry.element.isConnected||img.getAttribute('src')!==src)return;
      applyLayerBlurPreview(entry.element,preview);
      entry.element.syncContinuations?.(true);
    };
    if(img.complete&&img.naturalWidth)repaint();else img.addEventListener('load',repaint,{once:true});
    updateObjectShadow(entry.element,preview,art?.image||null);
    entry.element.syncContinuations?.(true);
  }
  function applySceneTurn(context,changes){
    if(!sceneTurnCurrent(context)||changes.some(({entry})=>entry.item.locked||entry.item.hidden||entry.item.visible===false))return false;
    snapshot();
    for(const {entry,angle,art} of changes){
      characterTurnChanges.delete(entry.item);
      entry.item.characterTurn={...entry.item.characterTurn,angle};
      entry.item.src=art.src;
      delete entry.item.originalSrc;
      delete entry.item.backgroundSample;
    }
    commit();
    return true;
  }
  function installSceneTurn(){
    sceneTurnController=window.MandarinitaSceneTurn?.mount({
      getContext:sceneTurnContext,
      available:context=>context.entries.some(entry=>!entry.blocked&&[...entry.views.keys()].some(angle=>angle!==entry.angle)),
      isCurrent:sceneTurnCurrent,
      prepare:async view=>{const src=await characterTurnSource(view);return {src,image:await loadImage(src)};},
      paint:paintSceneTurn,
      commit:applySceneTurn
    });
  }

  function characterTurnControls(item){
    if(!item.characterTurn)return '';
    const component=characterTurnComponent(item),expression=characterTurnExpression(item.characterTurn.expression);
    const views=characterTurnViews(component,expression);
    const active=item.characterTurn.angle,current=views.find(view=>view.angle===active),hasActive=Boolean(current);
    const faces=characterTurnFaces(component,views),rear=hasActive&&isRearGuide(active);
    const faceHere=faces.get(expression)?.has(active);
    const needsFace=hasActive&&!rear&&!faceHere&&faces.size>0;
    const expressionKeys=Object.keys(characterExpressionLabels).filter(key=>key===expression||faces.has(key));
    const expressionOptions=expressionKeys.map(key=>{
      const detail=rear?'':faces.get(key)?.has(active)?'':faces.has(key)?' · sin dibujo aquí':' · sin dibujo';
      return `<option value="${key}" ${key===expression?'selected':''}>${characterExpressionLabels[key]}${detail}</option>`;
    }).join('');
    const expressionControl=hasActive?`<div class="character-expression">
      ${faces.size?`<label class="character-turn-label" for="character-turn-expression">Expresión</label>
      <select id="character-turn-expression" aria-describedby="character-expression-help" ${rear?'disabled':''}>${expressionOptions}</select>`:''}
      <small id="character-expression-help" role="status">${rear?'No se ve la cara desde este ángulo. La expresión se conserva al girar.':needsFace?'Falta dibujar esta expresión en esta vista.':faces.size?'Cambia la cara sin mover el personaje.':'Dibuja una expresión en la hoja para poder usarla aquí.'}</small>
    </div>`:'';
    const options=views.map(view=>`<option value="${view.angle}" ${view.angle===active?'selected':''}>${escapeHTML(characterTurnLabel(view.angle))}</option>`).join('');
    const disabled=views.length<2?'disabled':'';
    // Camera views saved by the editor are embedded SVGs. An imported item
    // cannot turn this second rendering surface into an external URL fetch.
    const src=typeof item.src==='string'&&item.src.startsWith('data:image/svg+xml,')?item.src:'';
    const panelColor=currentPanel()?.backgroundColor;
    const paper=/^#[0-9a-f]{6}$/i.test(panelColor||'')?panelColor:'#ffffff';
    const preview=src?`<img class="character-turn-preview" src="${escapeHTML(src)}" alt="" width="76" height="76" style="--character-turn-paper:${paper}" decoding="sync">`:'';
    return `<section class="inspector-character character-turn" aria-labelledby="character-turn-title">
      <h3 id="character-turn-title">Giro y expresión</h3>
      <label class="character-turn-label" for="character-turn-angle">Vista actual</label>
      <div class="character-turn-controls">
        <button id="character-turn-prev" type="button" class="button" aria-label="Vista anterior" ${disabled}><svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg></button>
        <select id="character-turn-angle" aria-describedby="character-turn-help" ${!views.length?'disabled':''}>
          ${hasActive?'':`<option selected value="">${escapeHTML(characterTurnLabel(active))} · guardada en la viñeta</option>`}${options}
        </select>
        <button id="character-turn-next" type="button" class="button" aria-label="Vista siguiente" ${disabled}><svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg></button>
      </div>
      ${expressionControl}
      <div class="character-turn-summary${preview?' has-preview':''}">${preview}<div class="character-turn-notes">
        <small id="character-turn-help" role="status">${views.length>1?views.length+' vistas dibujadas. El giro de la capa se ajusta aparte.':views.length?'Dibuja otra vista en el Taller para poder girar al personaje.':'La hoja original no está disponible. Se conserva el dibujo de la viñeta.'}</small>
        ${component?'<button class="button" id="character-turn-edit" type="button">Editar hoja en el Taller</button>':''}
      </div></div>
    </section>`;
  }
  const characterTurnChanges=new WeakMap();
  function bindCharacterTurnControls(item){
    const select=$('#character-turn-angle');
    if(!select)return;
    const expressionControl=$('#character-turn-expression');
    const stored=()=>({angle:item.characterTurn.angle,expression:characterTurnExpression(item.characterTurn.expression)});
    const desired=()=>characterTurnChanges.get(item)?.target||stored();
    const apply=async (target,control)=>{
      if(!target.angle||item.locked)return;
      const view=characterTurnViews(characterTurnComponent(item),target.expression).find(entry=>entry.angle===target.angle);
      if(!view)return;
      const origin=item.characterTurn,before=stored(),ticket={target};
      characterTurnChanges.set(item,ticket);
      try{
        if(target.angle===before.angle&&target.expression===before.expression)return;
        const src=await characterTurnSource(view);
        if(characterTurnChanges.get(item)!==ticket||currentItem()!==item||item.locked||item.characterTurn!==origin)return;
        const keepFocus=document.activeElement?.id===control;
        snapshot();
        item.src=src;item.characterTurn={...origin,...target};
        delete item.originalSrc;delete item.backgroundSample;commit();
        if(keepFocus)$('#'+control)?.focus({preventScroll:true});
      }catch{
        if(characterTurnChanges.get(item)!==ticket||currentItem()!==item||item.characterTurn!==origin)return;
        select.value=before.angle;
        if(expressionControl)expressionControl.value=before.expression;
        toast('No pude mostrar el cambio. Se conservó el dibujo anterior.');
      }finally{
        if(characterTurnChanges.get(item)===ticket)characterTurnChanges.delete(item);
      }
    };
    select.onchange=()=>apply({...desired(),angle:select.value},select.id);
    if(expressionControl)expressionControl.onchange=()=>apply({...desired(),expression:characterTurnExpression(expressionControl.value)},expressionControl.id);
    for(const [key,direction] of [['prev',-1],['next',1]]){
      const button=$('#character-turn-'+key);
      button.onclick=()=>{
        const target=desired(),drawn=characterTurnViews(characterTurnComponent(item),target.expression);
        if(drawn.length<2)return;
        const from=drawn.findIndex(view=>view.angle===target.angle);
        const next=from<0?(direction>0?0:drawn.length-1):(from+direction+drawn.length)%drawn.length;
        apply({...target,angle:drawn[next].angle},button.id);
      };
    }
    const edit=$('#character-turn-edit');
    if(edit)edit.onclick=()=>{
      const component=characterTurnComponent(item);
      if(!component)return;
      openComponentStudio(component.id);
      if(componentDraft?.id===component.id){setComponentDrawSheet(true);componentSheetActive=item.characterTurn.angle;$('#component-guide-expression').value=characterTurnExpression(item.characterTurn.expression);renderComponentStudio();}
    };
  }
  function componentAsResource(component) {
    const category=['character','object','background','sticker'].includes(component.category)?component.category:'sticker';
    const turnViews=characterTurnViews(component),hero=turnViews[0];
    const src=hero ? componentThumbnail({layers:hero.layers.map(layer=>({...layer,visible:true}))}) : componentThumbnail(component);
    return {name:component.name,turnViews:turnViews.length,aliases:[...(component.aliases||[]),...(component.layers||[]).map(layer=>layer.name)],category,approvedCutout:true,customTemplate:true,templateId:component.id,src,variants:[{name:'Plantilla por capas',src}]};
  }
  function openComponentStudio(templateId='',characterTarget='new') {
    if($('#component-studio-dialog').open){
      if(templateId&&componentDraft?.id===templateId)return;
      requestComponentExit(()=>loadComponentStudio(templateId,characterTarget),true);
      return;
    }
    loadComponentStudio(templateId,characterTarget);
  }
  function loadComponentStudio(templateId,characterTarget) {
    const existing=state.customComponents.find(component=>component.id===templateId);
    componentDraft=existing?JSON.parse(JSON.stringify(existing)):{id:id(),name:'',category:'character',characterTarget,width:400,height:360,layers:[{id:id(),name:'Cuerpo / silueta',partType:'body',side:'center',slotKey:'body:center',variantName:'Principal',visible:true,offsetX:0,offsetY:0,strokes:[]}],createdAt:Date.now()};
    componentDraft.layers.forEach(normalizeComponentLayer);componentLayerId=componentDraft.layers.find(layer=>layer.visible!==false&&componentHasArt(layer))?.id||componentDraft.layers[0]?.id||null;componentStroke=null;componentUndo=[];componentRedo=[];componentPointers.clear();componentGesture=null;componentTapCandidate=null;componentView={scale:1,x:0,y:0,angle:0};componentFocusMode=false;
    $('#component-studio-dialog').classList.remove('focus-drawing');$('#component-studio-focus').setAttribute('aria-pressed','false');$('#component-studio-focus').textContent='Solo lienzo';
    clearComponentInkPreview();
    $('#component-studio-name').value=componentDraft.name||'';$('#component-studio-category').value=componentDraft.category||'character';
    $('#component-studio-ink-style').value=componentInkStyle();$('#component-studio-width').value=$('#brush-size').value;$('#component-studio-width-value').value=$('#brush-size').value;updateComponentCategoryUI();populateComponentCharacters();
    const dialog = $('#component-studio-dialog');
    const status = $('#component-studio-status');
    status.textContent = 'Las piezas se guardan en privado con el proyecto.';
    status.classList.remove('is-error');
    componentLibraryRecords=null;
    componentDrawSheet=false;componentSheetActive='front';
    componentGuideView='none';$('#component-guide-fruit').value=Object.hasOwn(componentFruitGuides,componentDraft.guideFruit)?componentDraft.guideFruit:fruitForCharacter(componentDraft.characterTarget);$('#component-guide-count').value=[6,8,10].includes(componentDraft.guideViewCount)?String(componentDraft.guideViewCount):'6';$('#component-guide-part').value='body';$('#component-guide-side').value='center';$('#component-guide-expression').value=characterTurnExpression(componentDraft.turnExpression);
    componentShowPanel('layers');
    $('#component-studio-new-part').open=false;
    dialog.querySelectorAll('.ink-options').forEach(option=>option.open=false);
    renderComponentStudio();
    componentSavedFingerprint=componentFingerprint();
    if (!dialog.open) dialog.showModal();
    window.addEventListener('beforeunload',componentBeforeUnload);
  }
  const componentClone = value => JSON.parse(JSON.stringify(value));
  let componentLibraryRecords=null;
  function componentSlotKey(type,side,label='') {
    return [type,side,type==='custom'?String(label).trim().toLocaleLowerCase('es'):''].filter(Boolean).join(':');
  }
  function componentCharacterLabel(key) {
    if (key?.startsWith('asset:')) return key.slice(6);
    if (key?.startsWith('template:')) return state.customComponents.find(item=>item.id===key.slice(9))?.name||'Personaje del proyecto';
    return key==='shared'?'Compartida':'Sin personaje';
  }
  function updateComponentSummary() {
    const key=componentDraft.category==='character' ? componentDraft.characterTarget : null;
    $('#component-studio-character-context').textContent=key&&key!=='new' ? componentCharacterLabel(key)+' / ' : '';
    const activePainted=componentDraft.layers.filter(layer=>layer.visible!==false&&componentHasArt(layer));
    $('#component-studio-save').textContent=new Set(activePainted.map(layer=>layer.slotKey)).size>1?'Guardar pose':'Guardar pieza';
    syncComponentSheetSave();
  }
  function studioLibrarySources() {
    const projects=new Map([[state.projectId,state]]);
    for (const record of listProjects()) {
      if (!record || projects.has(record.id) || record.cloudOnly) continue;
      try {
        const project=JSON.parse(localStorage.getItem(PROJECT_KEY(record.id))||'null');
        if (project?.projectId===record.id) projects.set(record.id,project);
      } catch { /* A damaged local draft should not block the library. */ }
    }
    const collection=[];
    for (const [projectId,project] of projects) {
      for (const component of Array.isArray(project.customComponents)?project.customComponents:[]) {
        if (!component || typeof component.id!=='string' || typeof component.name!=='string' || !Array.isArray(component.layers) || !component.layers.some(componentHasArt)) continue;
        collection.push({component,projectId,projectTitle:project.title||'Otro borrador'});
      }
    }
    return collection;
  }
  function componentShowPanel(name,focus=false) {
    const library=name==='library';
    $('#component-studio-layers').hidden=library;
    $('#component-studio-library').hidden=!library;
    $('#component-studio-layers-tab').setAttribute('aria-pressed',String(!library));
    $('#component-studio-library-tab').setAttribute('aria-pressed',String(library));
    if(library) updateComponentLibrary();
    if(focus) $(library?'#component-studio-library-tab':'#component-studio-layers-tab').focus();
  }
  function componentLibraryEntries() {
    const records=[];
    for (const item of studioLibrarySources()) {
      const target=item.component.characterTarget||'new';
      // Template IDs are only meaningful in their original project.
      const character=target.startsWith('template:')&&item.projectId!==state.projectId?'new':target;
      const layers=item.component.layers.filter(componentHasArt);
      const parts=layers.map(layer=>normalizeComponentLayer(componentClone(layer)));
      const visible=parts.filter(layer=>layer.visible!==false);
      if (new Set(visible.map(layer=>layer.slotKey)).size>1) records.push({...item,character,label:item.component.name,type:'pose',layers:parts});
      for(const layer of parts) records.push({...item,character,label:layer.name,type:layer.partType,layers:[layer]});
    }
    for (const asset of componentRasterIndex.values()) {
      const person=people.find(item=>(item.characterId||characterIdentity[item.name])===asset.characterId);
      if (!person || !Object.hasOwn(componentPartLabels,asset.partKey)) continue;
      const side=['left','right'].includes(asset.partSide)?asset.partSide:'center';
      const label=componentPartName(asset.partKey,side);
      const layer={id:asset.id,assetId:asset.id,name:label,partType:asset.partKey,side,visible:true,offsetX:0,offsetY:0,strokes:[],variantName:asset.variantName||asset.name};
      normalizeComponentLayer(layer);
      records.push({projectId:'archive',projectTitle:`Episodio ${asset.episodeNumber}.${asset.panelOrder}`,component:{id:asset.id,category:'character'},character:`asset:${person.name}`,type:asset.partKey,label,layers:[layer]});
    }
    return records;
  }
  function componentLibraryViewBox(layers) {
    let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity,margin=12;
    for (const layer of layers) {
      if (layer.visible===false) continue;
      for (const stroke of layer.strokes) {
        margin=Math.max(margin,Math.min(80,(Number(stroke.strokeWidth)||0)*2));
        for (const point of stroke.points||[]) {
          if(!point)continue;
          const {x,y}=componentLayerPoint(layer,point);
          if (!Number.isFinite(x)||!Number.isFinite(y)) continue;
          left=Math.min(left,x); top=Math.min(top,y); right=Math.max(right,x); bottom=Math.max(bottom,y);
        }
      }
    }
    return Number.isFinite(left)?[left-margin,top-margin,Math.max(1,right-left)+margin*2,Math.max(1,bottom-top)+margin*2].join(' '):'0 0 400 360';
  }
  function updateComponentLibrary() {
    if (!componentDraft) return;
    const character=$('#component-library-character'),part=$('#component-library-part');
    const first=!componentLibraryRecords;
    componentLibraryRecords ||= componentLibraryEntries();
    const records=componentLibraryRecords;
    const options=(select,placeholder,values,preferred)=>{
      const current=preferred||select.value;
      select.replaceChildren(new Option(placeholder,'all'),...values.map(([value,label])=>new Option(label,value)));
      select.value=[...select.options].some(option=>option.value===current)?current:'all';
    };
    const keys=[...new Set(records.map(item=>item.character))].sort((a,b)=>componentCharacterLabel(a).localeCompare(componentCharacterLabel(b),'es'));
    options(character,'Todos',keys.map(key=>[key,componentCharacterLabel(key)]),first&&componentDraft.characterTarget!=='new'?componentDraft.characterTarget:'');
    const matchingCharacter=records.filter(item=>character.value==='all'||item.character===character.value);
    const types=[...new Set(matchingCharacter.map(item=>item.type))];
    options(part,'Todas',types.map(type=>[type,type==='pose'?'Poses completas':componentPartLabels[type]||'Otra parte']));
    const filtered=matchingCharacter.filter(item=>part.value==='all'||item.type===part.value);
    const target=$('#component-library-results');target.replaceChildren();
    if (!filtered.length) {
      const help=document.createElement('p');help.className='component-library-empty';
      help.textContent=records.length?'No hay piezas con esos filtros.':'Todavía no hay piezas guardadas. Dibuja y guarda una para usarla aquí.';
      target.append(help);return;
    }
    for (const item of filtered.slice(0,72)) {
      const card=document.createElement('button');card.type='button';card.className='component-library-row';
      const image=document.createElement('img'); image.alt='';image.loading='lazy';image.width=54;image.height=54;
      const artwork=item.type==='pose'?item.layers:item.layers.map(layer=>({...layer,visible:true}));
      image.src=componentThumbnail({layers:artwork},componentLibraryViewBox(artwork));
      const copy=document.createElement('span');
      const title=document.createElement('strong');title.textContent=item.label;
      const info=document.createElement('small');
      info.textContent=[item.type==='pose'?'Pose completa':(item.layers[0].variantName||item.component.name),componentCharacterLabel(item.character),item.projectTitle].join(' · ');
      copy.append(title,info);
      const plus=document.createElement('span');plus.className='component-library-use';plus.textContent='Usar';
      card.append(image,copy,plus);
      card.setAttribute('aria-label','Usar copia de '+item.label+' de '+componentCharacterLabel(item.character));
      card.onclick=()=>reuseComponentLibraryEntry(item);
      target.append(card);
    }
    if(filtered.length>72){const hint=document.createElement('p');hint.className='component-library-help';hint.textContent='Filtra por personaje o parte para ver el resto.';target.append(hint);}
  }
  function reuseComponentLibraryEntry(entry) {
    recordComponentHistory();
    // Copy strokes and IDs: a saved part must not be linked to edits of its source.
    let visibleSelection=null;
    const sourceLayers=entry.type==='pose'?entry.layers:entry.layers.map(layer=>({...layer,visible:true}));
    if(componentDraft.characterTarget==='new'&&entry.character!=='new'&&entry.character!=='shared') {
      componentDraft.characterTarget=entry.character;
    }
    const painted=componentDraft.layers.some(componentHasArt);
    if(!painted&&componentDraft.characterTarget==='new'&&entry.component.category!=='character'&&componentPartOptions[entry.component.category]){
      $('#component-studio-category').value=entry.component.category;
      componentDraft.category=entry.component.category;
    }
    if (!painted&&entry.type==='pose') {
      componentDraft.name=entry.component.name+' · copia';
      $('#component-studio-name').value=componentDraft.name;
    }
    for(const source of sourceLayers) {
      const libraryKey=[entry.projectId,entry.component.id,source.id].join(':');
      let copy=componentDraft.layers.find(layer=>layer.libraryKey===libraryKey);
      if(!copy) {
        copy={...componentClone(source),id:id(),libraryKey};
        componentDraft.layers=componentDraft.layers.filter(layer=>componentHasArt(layer)||layer.slotKey!==copy.slotKey);
        if(copy.partType==='body')componentDraft.layers.unshift(copy);else componentDraft.layers.push(copy);
      }
      if(source.visible!==false) {
        for(const layer of componentDraft.layers) if(layer.slotKey===copy.slotKey) layer.visible=layer.id===copy.id;
        visibleSelection=copy.id;
      }
    }
    componentLayerId=visibleSelection||componentLayerId;
    renderComponentStudio();
    componentShowPanel('layers',true);
    const status=$('#component-studio-status');status.classList.remove('is-error');
    status.textContent=entry.type==='pose'?'Pose copiada en capas editables.':'Pieza copiada. Puedes moverla o dibujar sobre ella.';
  }

  function renderComponentStudio() {
    if(!componentDraft)return;
    $('#component-brush-bucket').disabled=!componentCanFill();
    if(!componentCanFill()&&brushMode==='bucket')chooseDrawingBrush(lastInkBrush);
    $('#component-studio-undo-stroke').disabled=!componentUndo.length;
    $('#component-studio-redo-stroke').disabled=!componentRedo.length;
    const selector=$('#component-studio-existing'),selected=componentDraft.id;
    selector.innerHTML='<option value="">Elige una</option>';
    (state.customComponents||[]).forEach(component=>{const option=document.createElement('option');option.value=component.id;option.textContent=component.name;selector.append(option);});
    selector.value=(state.customComponents||[]).some(component=>component.id===selected)?selected:'';
    populateComponentCharacters();
    renderComponentGuide();
    $('#component-studio-start').hidden=componentDraft.category!=='character'
      || componentDraft.layers.some(componentHasArt);
    const list=$('#component-studio-layer-list');list.innerHTML='';
    if(!componentDraft.layers.length) { const empty=document.createElement('p');empty.className='component-library-help';empty.textContent='Añade una parte o elige una de la biblioteca.';list.append(empty); }
    componentDraft.layers.forEach(normalizeComponentLayer);
    componentDraft.layers.forEach(layer=>{
      const row=document.createElement('div');row.className=`component-layer-row${layer.id===componentLayerId?' active':''}`;
      const pick=document.createElement('button');pick.type='button';pick.className='component-layer-select';const title=document.createElement('span');title.className='component-layer-title';title.textContent=layer.name;const variant=document.createElement('span');variant.className='component-layer-variant';variant.textContent=layer.variantName;pick.append(title,variant);pick.setAttribute('aria-pressed',String(layer.id===componentLayerId));pick.onclick=()=>{if(layer.visible===false)recordComponentHistory();componentLayerId=layer.id;if(layer.visible===false)componentDraft.layers.forEach(entry=>{if(entry.slotKey===layer.slotKey)entry.visible=entry.id===layer.id;});renderComponentStudio();$('#component-studio-layer-list .component-layer-row.active .component-layer-select')?.focus();};
      const visibility=document.createElement('button');visibility.className='component-layer-visibility';visibility.type='button';visibility.innerHTML=svgIcon(layer.visible===false?'eyeOff':'eye');visibility.setAttribute('aria-pressed',String(layer.visible!==false));visibility.setAttribute('aria-label',`${layer.visible===false?'Activar':'Desactivar'} variante ${layer.variantName} de ${layer.name}`);visibility.onclick=()=>{recordComponentHistory();const active=layer.visible===false;componentDraft.layers.forEach(entry=>{normalizeComponentLayer(entry);if(entry.slotKey===layer.slotKey)entry.visible=false;});layer.visible=active;renderComponentStudio();};
      const remove=document.createElement('button');remove.className='component-layer-remove';remove.type='button';remove.innerHTML=svgIcon('trash');remove.setAttribute('aria-label',`Eliminar ${layer.name}, variante ${layer.variantName}`);remove.onclick=()=>{if(componentHasArt(layer)&&!window.confirm('¿Quitar esta parte de la pose?'))return;recordComponentHistory();componentDraft.layers=componentDraft.layers.filter(entry=>entry.id!==layer.id);if(componentLayerId===layer.id)componentLayerId=componentDraft.layers[0]?.id||null;renderComponentStudio();};
      const detail=document.createElement('small');
      detail.textContent=layer.visible===false?'Alternativa guardada':componentRaster(layer)?'Recorte de episodio':layer.strokes.length?'Visible en la pose':'Sin dibujar';
      row.append(pick,visibility,remove,detail);list.append(row);
    });
    const stack=$('#component-studio-layer-stack');stack.innerHTML='';
    componentDraft.layers.forEach(layer=>{
      const group=document.createElementNS('http://www.w3.org/2000/svg','g');group.dataset.layerId=layer.id;group.setAttribute('transform',componentLayerTransform(layer));group.style.display=layer.visible===false?'none':'';
      const asset=componentRaster(layer);
      if (asset) {
        const sprite=document.createElementNS('http://www.w3.org/2000/svg','image');
        const bounds=componentRasterBox(asset);
        for (const [name,value] of Object.entries({href:asset.src,x:bounds.x,y:bounds.y,width:bounds.w,height:bounds.h})) sprite.setAttribute(name,value);
        sprite.dataset.componentRaster=asset.id;
        group.append(sprite);
      }
      const art=document.createElementNS('http://www.w3.org/2000/svg','g');art.dataset.componentInk='';
      renderComponentLayerInk(art,layer.strokes||[]);group.append(art);stack.append(group);
    });
    const active=componentDraft.layers.find(layer=>layer.id===componentLayerId)||componentDraft.layers[0];
    const activeAsset=componentRaster(active);
    renderComponentRotationControl(componentRotationLayer());
    if(activeAsset && active.visible!==false) showComponentPartHandle(stack,active,activeAsset);
    $('#component-studio-context').textContent = active ? active.name + ' · ' + active.variantName : 'Sin capa activa';
    updateComponentSummary();
    if(active){const options=componentPartOptions[componentDraft.category]||componentPartOptions.character;if(options.some(([value])=>value===active.partType))$('#component-studio-part-type').value=active.partType;$('#component-studio-part-side').value=active.side;$('#component-studio-variant').value=active.variantName==='Principal'?'':active.variantName;$('#component-studio-custom-part').value=active.partLabel||'';}
    updateComponentCategoryUI();
    $('#component-studio-custom-part-field').hidden=$('#component-studio-part-type').value!=='custom';
    applyComponentView();
    refreshInkControls();
    celStudio?.render();
  }
  function renderComponentLayerInk(art,strokes) {
    art.replaceChildren();
    strokes.forEach(stroke=>appendInkPaths(art,paintInk(stroke,0,0,stroke.fillColor||stroke.color,'component')));
  }
  function showComponentPartHandle(stack,layer,asset) {
    const doc='http://www.w3.org/2000/svg', sprite=[...stack.children].find(group=>group.dataset.layerId===layer.id);
    const b=componentRasterBox(asset), handle=document.createElementNS(doc,'g');
    handle.dataset.moveCutout=asset.id;
    handle.setAttribute('class','component-cutout-handle');
    handle.setAttribute('aria-hidden','true'); // The same action is available via the move buttons and arrows.
    const position=()=>{
      sprite.setAttribute('transform',componentLayerTransform(layer));
      const point=componentLayerPoint(layer,{x:b.x+b.w,y:b.y});
      handle.setAttribute('transform',`translate(${point.x} ${point.y})`);
    };
    handle.innerHTML='<circle r="16" fill="var(--surface,#fff)" stroke="var(--ink,#302d2a)" stroke-width="1.5"/><path d="M0-8v16m-8-8H8M-3-5 0-8l3 3m-6 10 3 3 3-3M-5-3-8 0l3 3m10-6 3 3-3 3" fill="none" stroke="var(--ink,#302d2a)" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" pointer-events="none"/>';
    position();stack.append(handle);
    let drag=null;
    handle.addEventListener('pointerdown',event=>{
      if(drag || event.button!==0 || componentStroke || componentPointers.size) return;
      const point=componentArtPoint(event);
      drag={id:event.pointerId,point,x:layer.offsetX,y:layer.offsetY,before:snapshotComponent()};
      event.preventDefault();event.stopPropagation();
      try{handle.setPointerCapture(event.pointerId);}catch{}
    });
    handle.addEventListener('pointermove',event=>{
      if(drag?.id!==event.pointerId)return;
      event.preventDefault();event.stopPropagation();
      const point=componentArtPoint(event), clamp=value=>Math.max(-400,Math.min(400,value));
      layer.offsetX=clamp(drag.x+point.x-drag.point.x);
      layer.offsetY=clamp(drag.y+point.y-drag.point.y);
      position();
    });
    for(const type of ['pointerup','pointercancel','lostpointercapture'])handle.addEventListener(type,event=>{
      if(drag?.id!==event.pointerId)return;
      event.stopPropagation();
      if(type==='pointercancel'){layer.offsetX=drag.x;layer.offsetY=drag.y;position();}
      else if(layer.offsetX!==drag.x||layer.offsetY!==drag.y){
        recordComponentHistory(drag.before);
        $('#component-studio-undo-stroke').disabled=false;$('#component-studio-redo-stroke').disabled=true;
      }
      drag=null;
    });
  }
  function componentInkTransform(svg,layer) {
    const inverse=$('#component-studio-view').getScreenCTM()?.inverse()||svg.getScreenCTM()?.inverse();
    return (event,last)=>{
      const {clientX,clientY}=event;
      const localX=inverse ? inverse.a*clientX+inverse.c*clientY+inverse.e : clientX;
      const localY=inverse ? inverse.b*clientX+inverse.d*clientY+inverse.f : clientY;
      return {...componentLayerPoint(layer,{x:localX,y:localY},true),...inkSample(event,last)};
    };
  }
  function componentScreenPoint(event,target) {
    const inverse=target.getScreenCTM()?.inverse();
    const point=new DOMPoint(event.clientX,event.clientY);
    return inverse?point.matrixTransform(inverse):point;
  }
  const componentRawPoint=event=>componentScreenPoint(event,$('#component-studio-canvas'));
  const componentArtPoint=event=>componentScreenPoint(event,$('#component-studio-view'));
  function componentViewAnchor(center,view=componentView) {
    return rotateViewPoint((center.x-view.x)/view.scale,(center.y-view.y)/view.scale,-view.angle);
  }
  function transformComponentView(anchor,center,scale,angle) {
    const shift=rotateViewPoint(anchor.x*scale,anchor.y*scale,angle);
    componentView={scale,angle,x:center.x-shift.x,y:center.y-shift.y};
    applyComponentView();
  }
  function applyComponentView(){
    const {x,y,angle,scale}=componentView;
    $('#component-studio-view').setAttribute('transform',`translate(${x} ${y})${angle?` rotate(${angle})`:""} scale(${scale})`);
    $('#component-studio-zoom-value').value=`${Math.round(scale*100)}%`;
    $('#component-studio-view-angle').value=`${Math.round(angle)}°`;
    $('#component-studio-reset-rotation').disabled=Math.abs(angle)<.05;
  }
  function componentCanvasCenter(){
    const box=$('#component-studio-canvas').viewBox.baseVal;
    return {x:box.width/2,y:box.height/2};
  }
  function setComponentZoom(scale,center=componentCanvasCenter()) {
    stopComponentRotation();
    transformComponentView(componentViewAnchor(center),center,Math.max(.5,Math.min(4,scale)),componentView.angle);
  }
  function rotateComponentView(delta){
    stopComponentRotation();
    settleComponentInk();
    const center=componentCanvasCenter();
    transformComponentView(componentViewAnchor(center),center,componentView.scale,wrapAngle(componentView.angle+delta));
  }
  function componentShowFeedback(message){const feedback=$('#component-studio-gesture-feedback');feedback.textContent=message;feedback.classList.remove('show');void feedback.offsetWidth;feedback.classList.add('show');clearTimeout(componentFeedbackTimer);componentFeedbackTimer=setTimeout(()=>feedback.classList.remove('show'),1200);}
  function snapshotComponent() {
    return {layers:componentClone(componentDraft.layers),selected:componentLayerId,
      category:componentDraft.category,characterTarget:componentDraft.characterTarget,
      guideFruit:componentDraft.guideFruit,guideViewCount:componentDraft.guideViewCount,inkStyle:componentDraft.inkStyle,sheetAngle:componentSheetActive};
  }
  function recordComponentHistory(previous=snapshotComponent()) {
    componentUndo.push(previous);
    if(componentUndo.length>60)componentUndo.shift();
    componentRedo=[];
  }
  function componentUndoAction(redo=false,feedback=true) {
    if(!componentDraft || componentStroke) return;
    const source=redo?componentRedo:componentUndo,target=redo?componentUndo:componentRedo,previous=source.pop();
    if(!previous)return;
    target.push(snapshotComponent());
    componentDraft.layers=previous.layers;componentLayerId=previous.selected;componentSheetActive=previous.sheetAngle||'front';
    componentDraft.category=previous.category;componentDraft.characterTarget=previous.characterTarget;
    componentDraft.guideFruit=previous.guideFruit;componentDraft.guideViewCount=previous.guideViewCount;componentDraft.inkStyle=previous.inkStyle;
    $('#component-studio-category').value=previous.category;$('#component-studio-ink-style').value=componentInkStyle();
    renderComponentStudio();
    if(feedback)componentShowFeedback(redo?'Rehecho':'Deshecho');
  }
  let componentInkFrame = 0;
  function clearComponentInkPreview(){
    if(componentInkFrame){cancelAnimationFrame(componentInkFrame);componentInkFrame=0;}
    $('#component-studio-temp').replaceChildren();
    $$('#component-draw-sheet [data-sheet-temp]').forEach(group=>group.replaceChildren());
  }
  function scheduleComponentInkPreview(){
    if(!componentInkFrame)componentInkFrame=requestAnimationFrame(renderComponentInkPreview);
  }
  function componentBeginStroke(event){
    if(brushMode==='bucket'||componentStroke||!canStartInk(event))return;
    const masked=isEffectInk(brushMode)&&effectInside;
    const sheet=componentDrawSheet?componentSheetContact(event,brushMode!=='eraser'&&!masked):null;
    if(masked&&componentDrawSheet&&!sheet){componentShowFeedback('Empieza dentro de una silueta dibujada.');return;}
    const layer=sheet?.layer||componentDraft?.layers.find(item=>item.id===componentLayerId);
    if(!layer||(componentDrawSheet?!sheet:layer.visible===false))return;
    event.preventDefault();event.stopPropagation();
    const canvas=event.currentTarget;
    const initial=sheet?componentSheetPoint(sheet.model,event,layer):componentInkTransform(canvas,layer)(event);
    if(!initial)return;
    const effectClip=masked?effectContour(layer.strokes,initial,true):null;
    if(masked&&!effectClip){componentShowFeedback('Empieza dentro de un contorno cerrado de esta capa.');return;}
    canvas.focus({preventScroll:true});
    componentStroke={...inkPointerSession(event,canvas),sheet,layerId:layer.id,points:[initial],color:selectedColor,width:tipSizes[brushMode],brush:brushMode,eraserMode,effectClip,strength:effectStrength[brushMode]};
    if (componentStroke.brush==='eraser') {
      componentStroke.originalInk=componentStroke.workingInk=layer.strokes;
      if(event.pointerType==='touch')componentStroke.tapOrigin={x:event.clientX,y:event.clientY};
      else eraseComponentAtPoint(componentStroke,componentStroke.points[0]);
    }
    captureInkPointer(componentStroke);
    scheduleComponentInkPreview();
  }
  function componentMoveStroke(event){
    const stroke=componentStroke;
    if(!belongsToInk(stroke,event))return;
    const layer=stroke.sheet?.layer||componentDraft?.layers.find(item=>item.id===stroke.layerId);
    const toPoint=stroke.sheet?(sample,last)=>componentSheetPoint(stroke.sheet.model,sample,layer,last,true):componentInkTransform(stroke.canvas,layer);
    const samples=inkSamples(event,stroke);
    if(stroke.tapOrigin){
      const origin=stroke.tapOrigin;
      if(event.type!=='pointerup'&&!samples.some(sample=>Math.hypot(sample.clientX-origin.x,sample.clientY-origin.y)>STAGE_TAP_DRIFT))return;
      stroke.tapOrigin=null;eraseComponentAtPoint(stroke,stroke.points[0]);
    }
    for(const sample of samples){
      if(!belongsToInk(stroke,sample))continue;
      stroke.lastTime=sample.timeStamp;
      const last=stroke.points.at(-1),point=toPoint(sample,last);
      if(point&&Math.hypot(point.x-last.x,point.y-last.y)>.25){
        stroke.points.push(point);
        if(stroke.brush==='eraser')eraseComponentAtPoint(stroke,point);
      }
    }
    stroke.lastTime=Math.max(stroke.lastTime,event.timeStamp);
    scheduleComponentInkPreview();
  }
  function eraseComponentAtPoint(stroke,point) {
    inkSweep(stroke.eraserPoint,point,stroke.width,cursor=>{
      const next=eraseInk(stroke.workingInk,cursor,stroke.width,stroke.eraserMode);
      if(next!==stroke.workingInk){stroke.workingInk=next;stroke.inkDirty=true;}
    });
    stroke.eraserPoint=point;
  }
  function componentContour(stroke){
    return componentInkStyle()==='auto'&&['pen','felt','calligraphy','liveink'].includes(stroke.brush)&&Boolean(contourRegion(stroke));
  }
  function renderComponentInkPreview(){
    componentInkFrame=0;
    const stroke=componentStroke;
    if(!stroke||!componentDraft)return;
    const group=stroke.sheet?.model.querySelector('[data-sheet-temp]')||$('#component-studio-temp');
    const layer=stroke.sheet?.layer||componentDraft.layers.find(item=>item.id===stroke.layerId);
    group.setAttribute('transform',componentSheetLayerTransform(layer));
    if(stroke.brush==='eraser'){
      if(stroke.inkDirty){
        const stack=stroke.sheet?.model||$('#component-studio-layer-stack');
        const art=stack.querySelector('[data-layer-id="'+CSS.escape(stroke.layerId)+'"] [data-component-ink]');
        if(art&&layer?.strokes===stroke.originalInk)renderComponentLayerInk(art,stroke.workingInk);
        stroke.inkDirty=false;
      }
      const last=stroke.points.at(-1);
      if(!stroke.ring){
        stroke.ring=document.createElementNS('http://www.w3.org/2000/svg','circle');
        for(const [name,value] of Object.entries({r:stroke.width,fill:'none',stroke:'#6d635a','stroke-width':1.5,'stroke-dasharray':'3 2'}))stroke.ring.setAttribute(name,value);
        group.append(stroke.ring);
      }
      stroke.ring.setAttribute('cx',last.x);stroke.ring.setAttribute('cy',last.y);
    }else{
      // Don't flash a fill as a moving Pencil passes near its starting point.
      // The contour fills only when the pointer lifts and the shape commits.
      stroke.liveInk=updateLiveInk(group,freshInk(stroke.brush,stroke.color,stroke.width,stroke.points,false,stroke.strength,stroke.effectClip),stroke.liveInk);
    }
  }
  function componentFinishStroke(event){
    if(!belongsToInk(componentStroke,event))return;
    settleComponentInk(true,event.type==='pointerup');
  }
  function settleComponentInk(release=true,completedByPointer=false){
    if(!componentStroke||!componentDraft)return;
    const stroke=componentStroke;componentStroke=null;
    if(release)captureInkPointer(stroke,true);
    const layer=stroke.sheet?.layer||componentDraft.layers.find(entry=>entry.id===stroke.layerId);
    if(layer){
      let next=layer.strokes;
      if(stroke.brush==='eraser'){
        if(layer.strokes===stroke.originalInk)next=stroke.workingInk;
      } else {
        const closed=componentContour(stroke);
        const points=completedByPointer&&snapReleasedLine&&!closed&&!isEffectInk(stroke.brush)
          ?snapReleasedInk(stroke.points,componentInkScreenProjection(stroke,layer))
          :stroke.points;
        next=[...next,{...freshInk(stroke.brush,stroke.color,stroke.width,points,closed,stroke.strength,stroke.effectClip),fillColor:stroke.color}];
      }
      if(next!==layer.strokes){
        recordComponentHistory();
        if(stroke.sheet)commitComponentSheetContact(stroke.sheet);
        layer.strokes=next;
      }
    }
    clearComponentInkPreview();renderComponentStudio();
  }
  function insertCustomComponent(component, center=null, forceLayers=false) {
    if (!component) return;
    if(!forceLayers&&characterTurnViews(component).length)return insertCharacterTurn(component,center);
    const layers=(component.layers||[]).filter(layer=>layer.visible!==false&&componentHasArt(layer));if(!layers.length){toast('Esta plantilla todavía no tiene piezas visibles.');return;}
    let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
    for(const layer of layers){
      for(const point of componentLayerArtPoints(layer)){
        const {x,y}=componentLayerPoint(layer,point);
        minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);
      }
    }
    if(!Number.isFinite(minX)||!Number.isFinite(minY))return;
    const sourceW=Math.max(1,maxX-minX),sourceH=Math.max(1,maxY-minY),scale=Math.min(190/sourceW,190/sourceH,1);
    const width=sourceW*scale,height=sourceH*scale;
    const origin=Number.isFinite(center?.x)&&Number.isFinite(center?.y) ? {
      x:Math.max(0,Math.min(LOGICAL_WIDTH-width,center.x-width/2)),
      y:Math.max(0,Math.min(state.pageHeight-height,center.y-height/2))
    } : placeWithoutOverlap(width,height);
    snapshot();
    let inserted=0;
    for(const layer of layers){
      const view=componentGuideViews.find(([key])=>key===layer.guideAngle?.id);
      const guideAngle=view?{id:view[0],yaw:view[5],pitch:view[6],
        expression:['neutral','happy','surprise','angry','sad'].includes(layer.guideAngle.expression)?layer.guideAngle.expression:null}:undefined;
      const asset=componentRaster(layer);
      if(asset){
        const b=componentRasterBox(asset),mid=componentLayerPoint(layer,{x:b.x+b.w/2,y:b.y+b.h/2});
        currentPanel().items.push({id:id(),type:'image',name:`${component.name} · ${layer.name}`,resourceId:asset.id,category:'character',
          characterTarget:component.characterTarget||null,templateLayer:layer.name,templateVariant:layer.variantName,guideAngle,componentPartKey:layer.partType,partKey:layer.partType,
          src:asset.src,x:origin.x+(mid.x-b.w/2-minX)*scale,y:origin.y+(mid.y-b.h/2-minY)*scale,
          w:b.w*scale,h:b.h*scale,rotation:componentLayerRotation(layer),locked:false,assetSource:sourceFromArchive(asset)});
        inserted++;
      }
      if(!layer.strokes?.length)continue;
      inserted++;
      const move=point=>{const {x,y}=componentLayerPoint(layer,point);return {...point,x:origin.x+(x-minX)*scale,y:origin.y+(y-minY)*scale};};
      const strokes=layer.strokes.map(stroke=>({...stroke,points:stroke.points.map(move),effectClip:stroke.effectClip?.map(move),strokeWidth:(Number(stroke.strokeWidth)||5)*scale}));
      const item={id:id(),type:'drawing',name:`${component.name} · ${layer.name}`,resourceId:component.id,category:component.category,templateLayer:layer.name,templateVariant:layer.variantName,guideAngle,componentPartKey:layer.partType,characterTarget:component.characterTarget||null,x:origin.x,y:origin.y,w:width,h:height,path:'',strokes,color:strokes[0].color,strokeWidth:strokes[0].strokeWidth,fillEnabled:strokes.some(stroke=>stroke.closed),fillColor:strokes.find(stroke=>stroke.closed)?.fillColor||'#F87209',locked:false,rotation:0};updateDrawingBounds(item);currentPanel().items.push(item);
    }
    state.selected=currentPanel().items.at(-1)?.id||null;commit();toast(`“${component.name}” se insertó en ${inserted} capas editables.`);
  }
  async function saveComponentStudio(insert=false,asCharacter=false) {
    if(!componentDraft||componentSaving)return false;
    settleComponentInk();
    const status=$('#component-studio-status'),buttons=[$('#component-studio-save'),$('#component-studio-save-insert'),$('#component-studio-save-turn')];
    if(!componentDraft.layers.some(componentHasArt)){status.textContent='Dibuja al menos un trazo antes de guardar.';status.classList.add('is-error');componentShowFeedback('Todavía no hay trazos para guardar');return false;}
    const sheetSelection=componentDrawSheet?componentSheetSelection(componentSheetActive,true):null;
    const expression=characterTurnExpression(sheetSelection?.expression||componentDraft.turnExpression);
    const drawnViews=characterTurnViews(componentDraft,expression);
    const sheetInsert=sheetSelection?componentSheetArtwork(sheetSelection).map(layer=>({...layer,visible:true})):null;
    if(asCharacter&&!drawnViews.length)return false;
    if(insert&&!asCharacter&&!(sheetInsert??componentDraft.layers).some(layer=>layer.visible!==false&&componentHasArt(layer))){status.textContent='Activa una variante que tenga arte para poder insertarla.';status.classList.add('is-error');componentShowFeedback('No hay partes activas que insertar');return false;}
    const active=componentDraft.layers.find(layer=>layer.id===componentLayerId),part=active?.name||'Pieza',target=$('#component-studio-character').value;
    let name=$('#component-studio-name').value.trim();
    if(!name){const person=target.startsWith('asset:')?target.slice(6):target==='shared'?'Pieza común':target.startsWith('template:')?state.customComponents.find(entry=>entry.id===target.slice(9))?.name:'Personaje nuevo';name=`${person} · ${part}`;$('#component-studio-name').value=name;}
    componentSaving=true;
    buttons.forEach(button=>{button.disabled=true;button.setAttribute('aria-busy','true');});status.classList.remove('is-error');status.textContent='Guardando la pieza en este proyecto…';
    try{
      componentDraft.name=name;componentDraft.category=$('#component-studio-category').value;componentDraft.characterTarget=componentDraft.category==='character'?target:null;componentDraft.updatedAt=Date.now();
      if(sheetSelection)componentDraft.turnExpression=expression;
      const index=state.customComponents.findIndex(component=>component.id===componentDraft.id),previousComponents=[...state.customComponents],previousUndo=[...undoStack],previousRedo=redoStack,previousUpdatedAt=state.updatedAt;snapshot();
      if(index>=0)state.customComponents[index]=JSON.parse(JSON.stringify(componentDraft));else state.customComponents.push(JSON.parse(JSON.stringify(componentDraft)));
      const saved=componentClone(componentDraft);
      // A queued cloud request is not a confirmed save. Do not discard this workspace
      // if storage rejected it; the user's last saved piece remains untouched.
      if(!autosave({requireLocal:true})){
        state.customComponents=previousComponents;state.updatedAt=previousUpdatedAt;
        undoStack=previousUndo;redoStack=previousRedo;
        status.textContent='No se guardó la pieza. Libera espacio en este dispositivo y vuelve a intentar.';
        status.classList.add('is-error');componentShowFeedback('No se pudo guardar');return false;
      }
      componentSavedFingerprint=componentFingerprint();
      render();renderResources();renderComponentStudio();
      componentLibraryRecords=null;
      if (!$('#component-studio-library').hidden) updateComponentLibrary();
      status.textContent=$('#component-studio-save').textContent==='Guardar pose'?'Pose guardada en este proyecto.':'Pieza guardada en este proyecto.';
      if(insert){
        $('#component-studio-dialog').close();
        if(asCharacter){
          const inserted=await insertCharacterTurn(saved,null,sheetSelection?.view||'front',expression);
          if(inserted&&matchMedia('(max-width:1100px)').matches)setInspectorOpen(true,$('#character-turn-angle'));
        }
        else insertCustomComponent(sheetInsert?{...saved,layers:sheetInsert}:saved,null,true);
      }
      else{toast(`“${name}” se guardó en la biblioteca de este proyecto.`);componentShowFeedback('Pieza guardada');}
      return true;
    }catch(error){status.textContent=`No se pudo guardar: ${error?.message||'ocurrió un error inesperado'}`;status.classList.add('is-error');componentShowFeedback('Error al guardar');return false;}
    finally{componentSaving=false;buttons.forEach(button=>{button.disabled=false;button.removeAttribute('aria-busy');});}
  }
  let celStudio = null;
  // Use the exact same SVG editor, pointer handlers, brushes, layers, and undo
  // stack as the Piece Studio. The only adapter is where a completed frame saves.
  function paintStudioCel(ctx,w,h,ink){
    if(!Array.isArray(ink?.size)||!Array.isArray(ink.layers))return;
    const [iw,ih]=ink.size;
    if(!(iw>0&&ih>0&&iw<=1000&&ih<=1000))return;
    const scale=Math.min(w,h)/Math.min(iw,ih);
    ctx.save();
    ctx.translate((w-iw*scale)/2,(h-ih*scale)/2);ctx.scale(scale,scale);
    for(const l of ink.layers){
      if(l.visible===false||!Array.isArray(l.strokes))continue;
      ctx.save();ctx.translate(Number(l.offsetX)||0,Number(l.offsetY)||0);
      const {x,y}=componentLayerPivot(l);ctx.translate(x,y);ctx.rotate(componentLayerRotation(l)*Math.PI/180);ctx.translate(-x,-y);
      for(const stroke of l.strokes)for(const part of paintInk(stroke,0,0,stroke.fillColor||stroke.color,'component'))drawInkPart(ctx,part);
      ctx.restore();
    }
    ctx.restore();
  }
  function openStudioCel(opts){
    const dialog=$('#component-studio-dialog'), svg=$('#component-studio-canvas'), view=$('#component-studio-view');
    if(dialog.open||!state||celStudio)return null;
    loadComponentStudio('','new');
    const [w,h]=opts.dimensions, short=Math.min(w,h);
    const title=$('#component-studio-title'),focus=$('#component-studio-focus'),close=$('#component-studio-close');
    const svgState=[svg.getAttribute('viewBox'),svg.getAttribute('aria-label')];
    const focusText=focus.textContent,closeLabel=close.getAttribute('aria-label');
    const art=componentSheetNode('g',{'aria-hidden':'true','pointer-events':'none'});
    const background=componentSheetNode('image',{width:w,height:h,preserveAspectRatio:'xMidYMid meet'});
    const ghosts=componentSheetNode('image',{width:w,height:h});
    art.append(componentSheetNode('rect',{width:w,height:h,fill:'#fffdf8'}),background,ghosts);
    const grid=view.firstElementChild;grid.after(art);grid.style.display='none';
    dialog.classList.add('cel-studio-mode');dialog.dataset.celAppearance=opts.appearance||'system';
    dialog.querySelector('.component-studio-header').after(opts.toolbar);
    svg.setAttribute('viewBox',`0 0 ${w} ${h}`);svg.setAttribute('aria-label','Lienzo del fotograma');
    title.textContent='Papel cebolla';focus.textContent='Capas';close.setAttribute('aria-label','Volver al montaje');
    componentDraft.category='object';componentDraft.inkStyle='manual';
    $('#component-studio-ink-style').value='manual';
    const initial=()=>({id:id(),name:'Dibujo',partType:'custom',partLabel:'Dibujo',side:'center',slotKey:'cel:'+id(),variantName:'Principal',visible:true,offsetX:0,offsetY:0,strokes:[]});
    function legacy(frame){
      let strokes=[];
      for(const s of frame?.strokes||[]){
        if(!Array.isArray(s.points))continue;
        const points=s.points.map(([x,y,pressure])=>({x:w/2+x*short,y:h/2+y*short,pressure}));
        const radius=Math.max(1,(s.size||.01)*short/2);
        if(s.erase){for(let i=0;i<points.length;i++)inkSweep(points[i-1],points[i],radius,p=>{strokes=eraseInk(strokes,p,radius,'segment');});}
        else if(points.length)strokes.push(freshInk('pen',s.color,radius*2,points));
      }
      return [{...initial(),strokes}];
    }
    const cleanLayers=()=>componentClone(componentDraft.layers.map(({id,name,partType,partLabel,side,slotKey,variantName,visible,offsetX,offsetY,pivotX,pivotY,rotation,strokes})=>({
      id,name,partType,partLabel,side,slotKey,variantName,visible,offsetX,offsetY,pivotX,pivotY,rotation,strokes
    })));
    const signature=l=>JSON.stringify(l);
    let suppress=false, stamp=null;
    const painter=window.MandarinitaAnimationCels?.makePainter(), ghostCanvas=document.createElement('canvas');
    ghostCanvas.width=w;ghostCanvas.height=h;
    celStudio={
      render(){
        $('#component-studio-character-context').textContent=opts.title+' · ';
        if(suppress)return;
        const layers=cleanLayers(), key=signature(layers);
        if(key===stamp)return;
        opts.onInk(layers,key);stamp=key;componentSavedFingerprint=componentFingerprint();
      },
      close(){
        settleComponentInk();
        dialog.close();
      },
      restore(){
        art.remove();grid.style.display='';opts.toolbar.remove();
        dialog.classList.remove('cel-studio-mode','cel-studio-layers');
        delete dialog.dataset.celAppearance;
        svg.setAttribute('viewBox',svgState[0]);svg.setAttribute('aria-label',svgState[1]);
        title.textContent='Taller de piezas';focus.textContent=focusText;
        focus.setAttribute('aria-pressed','false');close.setAttribute('aria-label',closeLabel);
        $('#studio-ink-toolbar').dispatchEvent(new Event('taller-ink-reset'));
        opts.onClose();
      }
    };
    const session=celStudio;
    Promise.resolve().then(opts.background).then(image=>{
      if(celStudio!==session||!image)return;
      const url=typeof image==='string'?image:image.toDataURL?.('image/png');
      if(url)background.setAttribute('href',url);
    }).catch(()=>componentShowFeedback('No se pudo cargar el fondo; puedes seguir dibujando.'));
    return {
      dialog,
      load(frame){
        suppress=true;
        const native=frame?.ink, layers=Array.isArray(native?.layers)&&native.layers.length?componentClone(native.layers):legacy(frame);
        if(Array.isArray(native?.size)){
          const dx=(w-native.size[0])/2,dy=(h-native.size[1])/2;
          for(const layer of layers){layer.offsetX=(Number(layer.offsetX)||0)+dx;layer.offsetY=(Number(layer.offsetY)||0)+dy;}
        }
        componentDraft.layers=layers;
        componentLayerId=layers.find(l=>l.visible!==false)?.id||layers[0].id;
        componentUndo=[];componentRedo=[];componentStroke=null;clearComponentInkPreview();
        renderComponentStudio();
        stamp=signature(cleanLayers());componentSavedFingerprint=componentFingerprint();suppress=false;
        return stamp;
      },
      guides(previous,next,layers){
        if(!painter)return;
        const references=Array.isArray(layers)?layers:[{frame:previous,tint:'#df3b59',alpha:.38},{frame:next,tint:'#1598bd',alpha:.38}].filter(ref=>ref.frame);
        if(!references.length){ghosts.removeAttribute('href');return;}
        const ctx=ghostCanvas.getContext('2d');ctx.clearRect(0,0,w,h);
        for(const ref of references)painter(ctx,w,h,ref.frame,{tint:ref.tint,alpha:ref.alpha});
        ghosts.setAttribute('href',ghostCanvas.toDataURL());
      },
      settle:()=>settleComponentInk(),
      close:()=>session.close()
    };
  }
  window.MandarinitaStudioInk={open:openStudioCel,paint:paintStudioCel};

  let componentSavedFingerprint='', componentExitIntent=null, componentSaving=false;
  function componentFingerprint(){
    return componentDraft?JSON.stringify([
      $('#component-studio-name').value.trim(),componentDraft.category,
      componentDraft.category==='character'?$('#component-studio-character').value:null,componentDraft.guideFruit||null,componentDraft.guideViewCount||null,componentInkStyle(),componentDraft.layers
    ]):'';
  }
  function componentHasUnsavedWork(){
    return Boolean(componentDraft&&(componentStroke||componentFingerprint()!==componentSavedFingerprint));
  }
  function componentBeforeUnload(event){
    if(!componentHasUnsavedWork())return;
    event.preventDefault();event.returnValue='';
  }
  function requestComponentExit(action,changingPiece=false){
    if(componentSaving||componentExitIntent)return;
    settleComponentInk();
    if(!componentHasUnsavedWork()){action();return;}
    const guard=$('#component-exit-dialog');
    const verb=changingPiece?'abrir otra pieza':'salir';
    $('#component-exit-copy').textContent=`Guarda tus cambios antes de ${verb}, o descártalos y conserva la última versión guardada.`;
    $('#component-exit-error').textContent='';
    $('#component-exit-save').textContent=changingPiece?'Guardar y abrir':'Guardar y salir';
    $('#component-exit-discard').textContent=changingPiece?'Descartar y abrir':'Salir sin guardar';
    componentExitIntent=action;
    guard.showModal();
    $('#component-exit-stay').focus();
  }
  function setupComponentExitGuard(){
    const studio=$('#component-studio-dialog'),guard=$('#component-exit-dialog');
    const stay=$('#component-exit-stay'),save=$('#component-exit-save'),discard=$('#component-exit-discard');
    const finish=proceed=>{
      const action=componentExitIntent;
      componentExitIntent=null;guard.close();
      if(proceed)action?.();
    };
    stay.onclick=()=>{if(!componentSaving)finish(false);};
    discard.onclick=()=>{if(!componentSaving)finish(true);};
    guard.addEventListener('cancel',event=>{event.preventDefault();if(!componentSaving)finish(false);});
    save.onclick=async()=>{
      if(componentSaving||!componentExitIntent)return;
      for(const button of [stay,save,discard])button.disabled=true;
      guard.setAttribute('aria-busy','true');
      const error=$('#component-exit-error');error.textContent='Guardando…';
      try{
        if(await saveComponentStudio(false)){finish(true);return;}
        error.textContent=$('#component-studio-status').textContent;
      }catch{error.textContent='No se pudo guardar. Tus cambios siguen abiertos.';}
      finally{
        guard.removeAttribute('aria-busy');
        for(const button of [stay,save,discard])button.disabled=false;
        if(guard.open)stay.focus();
      }
    };
    studio.addEventListener('close',()=>{
      if(studio.open)return;
      window.removeEventListener('beforeunload',componentBeforeUnload);
      componentSavedFingerprint='';componentExitIntent=null;
      if(guard.open)guard.close();
    });
  }
  function setupComponentStudio() {
    setupComponentExitGuard();
    $('#open-component-studio').onclick=()=>openComponentStudio();
    $('#component-studio-close').onclick=()=>celStudio?celStudio.close():requestComponentExit(()=>$('#component-studio-dialog').close());
    $('#component-studio-dialog').addEventListener('close',()=>{
      if($('#component-studio-dialog').open)return;
      const frame=celStudio;celStudio=null;frame?.restore();
      stopComponentRotation();componentDraft=null;componentStroke=null;componentPointers.clear();componentGesture=null;clearComponentInkPreview();
    });
    $('#component-studio-focus').onclick=()=>{
      if(celStudio){
        const expanded=$('#component-studio-dialog').classList.toggle('cel-studio-layers');
        $('#component-studio-focus').setAttribute('aria-pressed',String(expanded));
        return;
      }
      componentFocusMode=!componentFocusMode;
      $('#component-studio-dialog').classList.toggle('focus-drawing',componentFocusMode);
      $('#component-studio-focus').setAttribute('aria-pressed',String(componentFocusMode));
      $('#component-studio-focus').textContent=componentFocusMode?'Ver panel':'Solo lienzo';
      placeComponentSheetTools();
    };
    $('#component-studio-layers-tab').onclick=()=>componentShowPanel('layers');
    $('#component-studio-library-tab').onclick=()=>componentShowPanel('library');
    $('#component-start-drawing').onclick=()=>{
      const parts=$('#component-studio-new-part');
      parts.open=true;
      $('#component-studio-part-type').focus();
    };
    $('#component-start-library').onclick=()=>{
      componentShowPanel('library');
      const character=$('#component-library-character'), target=componentDraft.characterTarget;
      if(Array.from(character.options).some(option=>option.value===target))character.value=target;
      $('#component-library-part').value='all';
      updateComponentLibrary();
      character.focus();
    };
    $('#component-library-character').onchange=()=>{$('#component-library-part').value='all';updateComponentLibrary();};
    $('#component-library-part').onchange=updateComponentLibrary;
    $('#component-studio-category').onchange=()=>{recordComponentHistory();componentDraft.category=$('#component-studio-category').value;if(componentDraft.category!=='character')componentDrawSheet=false;updateComponentCategoryUI();$('#component-studio-variant').value='';renderComponentStudio();};
    $('#component-studio-character').onchange=()=>{recordComponentHistory();componentDraft.characterTarget=$('#component-studio-character').value;$('#component-guide-fruit').value=fruitForCharacter(componentDraft.characterTarget);renderComponentStudio();};
    $('#component-studio-show-reference').onchange=syncComponentCharacterReference;
    setupComponentGuideSheet();setupComponentDrawSheet();
    for(const control of ['fruit','part','side','expression','count']) $('#component-guide-'+control).onchange=()=>{
      const next=componentGuideOptions(),selected=componentGuideViews.find(([view])=>view===next.view);
      if((selected&&selected[2]>next.count)||(isRearGuide(next.view)&&componentGuideFaces.has(next.part)))componentGuideView='none';
      renderComponentGuide();syncComponentCharacterReference();
    };
    $('#component-guide-prepare').onclick=prepareComponentGuideLayer;
    $('#component-guide-hide').onclick=()=>{
      componentGuideView='none';renderComponentGuide();syncComponentCharacterReference();
      $('#component-drawing-guide').open=false;$('#component-drawing-guide summary').focus();
    };
    // Escape closes the drawing guide first; only then can it leave the Studio.
    $('#component-studio-dialog').addEventListener('cancel',event=>{
      const guide=$('#component-drawing-guide');
      event.preventDefault();
      if(celStudio){celStudio.close();return;}
      if(guide.open){guide.open=false;guide.querySelector('summary').focus();return;}
      requestComponentExit(()=>$('#component-studio-dialog').close());
    });
    $('#component-studio-new-layer').onclick=()=>{
      settleComponentInk();
      recordComponentHistory();
      addComponentLayer('custom','center','',nextDrawingLayerName(componentDraft.layers));
      renderComponentStudio();
      componentShowPanel('layers');
      $('#component-studio-status').classList.remove('is-error');
      $('#component-studio-status').textContent='Capa vacía creada. Los próximos trazos van aquí.';
    };
    $('#component-studio-add-layer').onclick=()=>{
      const type=$('#component-studio-part-type').value,side=$('#component-studio-side-field').hidden?'center':$('#component-studio-part-side').value;
      const custom=$('#component-studio-custom-part').value,variant=$('#component-studio-variant').value;
      const sides=side==='pair'?['left','right']:[side];
      recordComponentHistory();
      for(const entrySide of sides)addComponentLayer(type,entrySide,variant,custom);
      $('#component-studio-status').classList.remove('is-error');
      $('#component-studio-status').textContent=sides.length>1?'Añadiste dos partes. Elige cuál quieres dibujar.':'Parte añadida. Ya puedes dibujar en esa capa.';
      $('#component-studio-new-part').open=false;
      renderComponentStudio();
    };
    $('#component-studio-part-type').onchange=updateComponentCategoryUI;
    $('#component-studio-add-variant').onclick=()=>{
      const active=componentDraft?.layers.find(layer=>layer.id===componentLayerId);
      if(!componentHasArt(active)) {
        $('#component-studio-status').textContent='Dibuja la parte activa primero para duplicarla.';
        return;
      }
      const siblings=componentDraft.layers.filter(layer=>normalizeComponentLayer(layer).slotKey===active.slotKey);
      const name=$('#component-studio-variant').value.trim()||('Alternativa '+(siblings.length+1));
      recordComponentHistory();
      const variant=addComponentLayer(active.partType,active.side,name,active.partLabel||'');
      Object.assign(variant,{assetId:active.assetId,strokes:componentClone(active.strokes),offsetX:active.offsetX,offsetY:active.offsetY});
      $('#component-studio-status').classList.remove('is-error');
      $('#component-studio-status').textContent='Creaste otra variante. La anterior sigue guardada.';
      $('#component-studio-new-part').open=false;
      renderComponentStudio();
    };
    $$('[data-component-stack]').forEach(button=>button.onclick=()=>{
      const index=componentDraft?.layers.findIndex(layer=>layer.id===componentLayerId);
      if(index==null||index<0)return;
      if(index===(button.dataset.componentStack==='front'?componentDraft.layers.length-1:0))return;
      recordComponentHistory();
      const [layer]=componentDraft.layers.splice(index,1);
      if(button.dataset.componentStack==='front')componentDraft.layers.push(layer);else componentDraft.layers.unshift(layer);
      renderComponentStudio();
    });
    $('#component-studio-edit').onclick=()=>{
      const template=state.customComponents.find(item=>item.id===$('#component-studio-existing').value);
      if(template)openComponentStudio(template.id);
    };
    $('#component-studio-save').onclick=()=>saveComponentStudio(false);$('#component-studio-save-insert').onclick=()=>saveComponentStudio(true);
    $('#component-studio-save-turn').onclick=()=>saveComponentStudio(true,true);
    $('#component-studio-undo-stroke').onclick=()=>componentUndoAction(false,false);$('#component-studio-redo-stroke').onclick=()=>componentUndoAction(true,false);
    $('#component-studio-view-left').onclick=()=>rotateComponentView(-15);
    $('#component-studio-view-right').onclick=()=>rotateComponentView(15);
    $('#component-studio-reset-rotation').onclick=()=>rotateComponentView(-componentView.angle);
    $('#component-studio-zoom-in').onclick=()=>setComponentZoom(componentView.scale*1.25);$('#component-studio-zoom-out').onclick=()=>setComponentZoom(componentView.scale/1.25);$('#component-studio-zoom-reset').onclick=()=>{stopComponentRotation();componentView={scale:1,x:0,y:0,angle:0};applyComponentView();};
    $('#component-studio-ink-style').onchange=event=>{
      if(!componentDraft||!componentInkStyles.has(event.target.value))return;
      settleComponentInk();recordComponentHistory();componentDraft.inkStyle=event.target.value;
      $('#component-studio-ink-style').value=componentInkStyle();
      $('#component-studio-status').classList.remove('is-error');
      $('#component-studio-status').textContent=componentCanFill()?'Puedes pintar nuevas zonas.':'Solo líneas: no se aplican rellenos nuevos. Los que ya hiciste se conservan.';
      renderComponentStudio();
    };
    const canvas=$('#component-studio-canvas');
    installInkTouchGuard(canvas,()=>Boolean(componentDraft));
    const abandonComponentTap=()=>{
      if(componentStroke?.pointerType!=='touch')return;
      const stroke=componentStroke;
      if(stroke.points.length>1){settleComponentInk(false);return;}
      componentStroke=null;clearComponentInkPreview();
    };
    const releaseComponentFingers=()=>{
      const fingers=[...componentPointers.keys()];
      componentPointers.clear();componentGesture=null;componentTapCandidate=null;
      for(const pointerId of fingers)captureInkPointer({canvas,pointerId},true);
    };
    canvas.addEventListener('pointerdown',event=>{
      if(!componentDraft||event.target.closest?.('[data-sheet-pick]'))return;
      stopComponentRotation();
      if(event.pointerType!=='touch'){
        if(event.pointerType==='pen'){
          if(componentStroke&&event.timeStamp<=componentStroke.lastTime)return;
          abandonComponentTap();releaseComponentFingers();
          settleComponentInk();
        }
        componentBeginStroke(event);return;
      }
      if(componentStroke?.pointerType==='pen')return;
      event.preventDefault();event.stopPropagation();const point=componentRawPoint(event);componentPointers.set(event.pointerId,{point,start:{x:event.clientX,y:event.clientY}});
      if(!componentTapCandidate)componentTapCandidate={count:1,time:performance.now(),moved:false};else componentTapCandidate.count=componentPointers.size;
      try{canvas.setPointerCapture(event.pointerId);}catch{}
      if(componentPointers.size>=2){abandonComponentTap();componentTapCandidate.count=componentPointers.size;const entries=[...componentPointers.entries()].slice(0,2),a=entries[0][1].point,b=entries[1][1].point,center={x:(a.x+b.x)/2,y:(a.y+b.y)/2};componentGesture={mode:'pinch',ids:entries.map(([id])=>id),startDistance:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y)),startAngle:degrees(Math.atan2(b.y-a.y,b.x-a.x)),startView:{...componentView},anchor:componentViewAnchor(center)};return;}
      if(drawWithFinger)componentBeginStroke(event);else componentGesture={mode:'pan',pointerId:event.pointerId,start:point,startView:{...componentView}};
    });
    const movePointer=event=>{
      if(!componentDraft)return;
      if(event.pointerType==='touch'&&componentPointers.has(event.pointerId)){event.preventDefault();const entry=componentPointers.get(event.pointerId);entry.point=componentRawPoint(event);if(Math.hypot(event.clientX-entry.start.x,event.clientY-entry.start.y)>8&&componentTapCandidate)componentTapCandidate.moved=true;
        if(componentGesture?.mode==='pan'&&componentTapCandidate?.moved&&componentGesture.pointerId===event.pointerId){componentView={...componentGesture.startView,x:componentGesture.startView.x+entry.point.x-componentGesture.start.x,y:componentGesture.startView.y+entry.point.y-componentGesture.start.y};applyComponentView();}
        else if(componentGesture?.mode==='pinch'&&componentTapCandidate?.moved&&componentPointers.size===2){
          const a=componentPointers.get(componentGesture.ids[0])?.point,b=componentPointers.get(componentGesture.ids[1])?.point;
          if(a&&b){
            const center={x:(a.x+b.x)/2,y:(a.y+b.y)/2};
            const scale=Math.max(.5,Math.min(4,componentGesture.startView.scale*Math.hypot(a.x-b.x,a.y-b.y)/componentGesture.startDistance));
            const angle=wrapAngle(componentGesture.startView.angle+degrees(Math.atan2(b.y-a.y,b.x-a.x))-componentGesture.startAngle);
            rememberViewTurn(componentGesture,angle,event.timeStamp);
            componentGesture.lastCenter=center;
            transformComponentView(componentGesture.anchor,center,scale,angle);
          }
        }
        else if(componentStroke?.pointerId===event.pointerId)componentMoveStroke(event);
        return;}
      componentMoveStroke(event);
    };
    canvas.addEventListener('pointermove',movePointer);
    const finishPointer=event=>{
      if(componentStroke?.pointerId===event.pointerId){componentMoveStroke(event);componentFinishStroke(event);}
      if(event.pointerType!=='touch')return;
      componentPointers.delete(event.pointerId);try{if(canvas.hasPointerCapture(event.pointerId))canvas.releasePointerCapture(event.pointerId);}catch{}
      if(componentPointers.size===0){
        const tap=componentTapCandidate, gesture=componentGesture;
        componentGesture=null;componentTapCandidate=null;
        if(tap&&!tap.moved&&performance.now()-tap.time<480){
          if(tap.count===2)componentUndoAction(false,true);
          else if(tap.count===3)componentUndoAction(true,true);
        }else if(tap?.count===2&&tap.moved&&gesture?.mode==='pinch'&&gesture.lastCenter){
          const {scale}=componentView, project=componentDraft;
          componentRotationMotion.play(gesture,event.timeStamp,angle=>{
            transformComponentView(gesture.anchor,gesture.lastCenter,scale,angle);
          },()=>Boolean(componentDraft===project&&$('#component-studio-dialog').open&&!componentStroke&&!componentPointers.size));
        }
      }
    };
    canvas.addEventListener('pointerup',finishPointer);
    const finalizeInterrupted = event => {
      if(componentStroke?.pointerId===event.pointerId)componentFinishStroke(event);
      if(componentPointers.delete(event.pointerId)) { componentGesture=null; if(!componentPointers.size)componentTapCandidate=null; }
    };
    canvas.addEventListener('pointercancel',finalizeInterrupted);
    canvas.addEventListener('lostpointercapture',finalizeInterrupted);
    // Capture can fail on iPad Safari. Maintain the pending trace if its next
    // sample lands elsewhere, without re-processing captured canvas events.
    const outside=event=>!canvas.contains(event.target instanceof Node ? event.target : null);
    const tracked=event=>belongsToInk(componentStroke,event)||componentPointers.has(event.pointerId);
    window.addEventListener('pointermove',event=>{if(outside(event)&&tracked(event))movePointer(event);},true);
    window.addEventListener('pointerup',event=>{if(outside(event)&&tracked(event))finishPointer(event);},true);
    window.addEventListener('pointercancel',event=>{if(outside(event)&&tracked(event))finalizeInterrupted(event);},true);
    window.addEventListener('blur',()=>{settleComponentInk();releaseComponentFingers();});
    $('#component-layer-angle').onchange=event=>{
      const input=event.currentTarget;
      if(input.value===''){
        renderComponentRotationControl(componentRotationLayer());return;
      }
      setComponentLayerRotation(Math.max(-180,Math.min(180,Math.round(input.valueAsNumber))));
    };
    $$('[data-layer-turn]').forEach(button=>button.onclick=event=>{
      const layer=componentRotationLayer();
      const direction=button.dataset.layerTurn,step=event.shiftKey?45:15;
      setComponentLayerRotation(direction==='reset'?0:componentLayerRotation(layer)+step*(direction==='left'?-1:1));
    });
    $$('[data-layer-move]').forEach(button=>button.onclick=event=>{const layer=componentDraft?.layers.find(item=>item.id===componentLayerId);if(!layer)return;recordComponentHistory();const step=event.shiftKey?10:2;const direction=button.dataset.layerMove;layer.offsetX+=direction==='left'?-step:direction==='right'?step:0;layer.offsetY+=direction==='up'?-step:direction==='down'?step:0;renderComponentStudio();});
    $('#component-studio-dialog').addEventListener('keydown',event=>{if(!componentDraft||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key)||event.target.matches('input,select,button'))return;event.preventDefault();const layer=componentDraft.layers.find(item=>item.id===componentLayerId);if(!layer)return;if(!event.repeat)recordComponentHistory();const step=event.shiftKey?10:2;layer.offsetX+=event.key==='ArrowLeft'?-step:event.key==='ArrowRight'?step:0;layer.offsetY+=event.key==='ArrowUp'?-step:event.key==='ArrowDown'?step:0;renderComponentStudio();});
  }

  function componentWords(value) {
    return normalizeAtlasSearch(value ?? '').split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  }
  function componentMatches(resource, terms, variantLabel = '') {
    const searchWords = componentWords([
      resource.name, ...(resource.aliases || []), ...(resource.tags || []), variantLabel,
      Number.isInteger(resource.episodeNumber) ? `ep episodio ${resource.episodeNumber}` : '',
      { character: 'personaje', object: 'objeto', background: 'fondo', sticker: 'sticker' }[resource.category]
    ].filter(Boolean).join(' '));
    return terms.every(term => searchWords.some(word => /^\d+$/.test(term) ? Number(word) === Number(term) : word.startsWith(term)));
  }
  function renderResources() {
    loadQaBrandVariants();
    const grid = $('#asset-grid'); const query = $('#asset-search').value.trim();
    const status = $('#asset-results-status');
    status.hidden = resourceFilter === 'reference';
    if (resourceFilter === 'reference') {
      $('#background-note').hidden = true;
      if (!referenceRecords && !referenceLoadFailed) {
        grid.innerHTML = '<div class="resource-note" role="status">Cargando el atlas de referencias…</div>';
        if (!referenceLoad) referenceLoad = loadCharacterReferences().then(records => { referenceRecords = records; }).catch(() => { referenceLoadFailed = true; }).finally(() => { referenceLoad = null; if (resourceFilter === 'reference') renderResources(); });
        return;
      }
      if (referenceLoadFailed) {
        grid.innerHTML = '<div class="resource-note" role="status">No pude cargar el atlas. Comprueba la conexión y vuelve a intentarlo.<button type="button" class="reference-retry">Reintentar</button></div>';
        const retry=grid.querySelector('.reference-retry');retry.classList.add('has-icon');retry.innerHTML=`${svgIcon('refresh')}<span>Reintentar</span>`;retry.onclick = () => { referenceLoadFailed = false; renderResources(); };
        return;
      }
      const characterSelect = $('#reference-character-select');
      if (characterSelect.options.length === 1) {
        const characters = [...new Map(referenceRecords.filter(reference => reference.characterId).map(reference => [reference.characterId, reference.characterName])).entries()].sort((a, b) => a[1].localeCompare(b[1], 'es'));
        characters.forEach(([id, name]) => { const option = document.createElement('option'); option.value = id; option.textContent = name; characterSelect.append(option); });
      }
      const selectedCharacter = characterSelect.value;
      const matchingReferences = referenceRecords.filter(reference => (!selectedCharacter || reference.characterId === selectedCharacter) && (query || reference.characterId) && matchesReferenceSearch(reference, query));
      const candidates = matchingReferences.slice(0, 100);
      const characterCount = new Set(referenceRecords.filter(reference => reference.characterId).map(reference => reference.characterId)).size;
      const sceneCount = referenceRecords.filter(reference => reference.referenceType === 'scene').length;
      $('#reference-note').textContent = query
        ? `Atlas: ${characterCount} personajes y ${sceneCount} escenas indexadas. ${matchingReferences.length > candidates.length ? `Mostrando ${candidates.length} de ` : ''}${matchingReferences.length} resultados para “${query}”. Las etiquetas sirven para localizar; confirma la fuente. Las escenas no se insertan como componentes.`
        : `Atlas de consulta: ${characterCount} personajes y ${sceneCount} escenas. Busca un personaje, objeto, mueble, vehículo, lugar o episodio. Las etiquetas son ayudas de búsqueda; las escenas completas no se insertan como componentes.`;
      renderReferenceCards(candidates, grid);
      return;
    }
    const terms = componentWords(query);
    const projectPieces = state?.customComponents || [];
    const customResources = projectPieces.map(component => ({ ...componentAsResource(component), component }));
    if (terms.length && typeof studioLibrarySources === 'function') {
      const currentIds = new Set(projectPieces.map(component => component.id));
      const seen = new Set();
      for (const { component, projectTitle } of studioLibrarySources()) {
        if (!component?.id || currentIds.has(component.id) || seen.has(component.id)) continue;
        seen.add(component.id);
        const resource = componentAsResource(component);
        const entry = { ...resource, component, aliases: [...resource.aliases, projectTitle || ''] };
        if (componentMatches(entry, terms)) customResources.push(entry);
      }
    }
    const families=characterFamilyOptions();
    const grouped=new Set(families.flatMap(family=>family.variants.map(option=>option.resource)));
    const pool=[...brandAssets,...customResources,...resources.filter(resource=>!grouped.has(resource))]
      .filter(resource => (resourceFilter === 'all' || resource.category === resourceFilter) && (!resource.partKey || terms.length));
    const familyCards = ['all','character'].includes(resourceFilter) ? families.flatMap(family=>{
      const options=family.variants;
      const matches=options.filter(option=>componentMatches({
        ...option.resource,name:family.name,aliases:[...family.aliases,...(option.resource.aliases||[])]
      },terms,option.name));
      return matches.length?[{...family,characterFamily:true,options,selectedOption:matches[0]}]:[];
    }) : [];
    const candidates = [...pool.filter(resource=>resource.category==='brand'||resource.customTemplate),...familyCards,...pool.filter(resource=>resource.category!=='brand'&&!resource.customTemplate)].flatMap(resource => {
      if (resource.characterFamily || componentMatches(resource, terms)) return [resource];
      const match = resource.variants?.findIndex(variant => componentMatches(resource, terms, variant.name)) ?? -1;
      return match < 0 ? [] : [{ ...resource, searchVariant: match }];
    });
    grid.replaceChildren();
    grid.scrollTop = 0;
    const isBackground = resourceFilter === 'background';
    $('#background-note').hidden = !isBackground;
    const count = candidates.length;
    const resultLabel = query ? `${count} ${count === 1 ? 'coincidencia' : 'coincidencias'}` : `${count} ${count === 1 ? 'recurso' : 'recursos'}`;
    if (status.textContent !== resultLabel) status.textContent = resultLabel;
    if (isBackground) renderBackgroundColors(grid, query);
    if (!count) {
      if (!isBackground) {
        const empty = document.createElement('p'); empty.className = 'resource-note';
        empty.textContent = query ? 'No hay coincidencias aquí. Prueba con otro término o elige Todo.' : 'Aún no hay recursos en esta categoría.';
        grid.append(empty);
      }
      return;
    }
    candidates.forEach(resource => {
      if (resource.characterFamily) {
        const card=document.createElement('button');card.type='button';card.className='asset-card character-family-card';
        card.setAttribute('aria-label','Elegir pose de '+resource.name);
        const image=document.createElement('img');image.alt='';image.src=resource.selectedOption.src;image.loading='lazy';image.decoding='async';
        const name=document.createElement('span');name.textContent=resource.name;
        const note=document.createElement('small');
        const count=resource.options.length;
        note.textContent=terms.length&&count>1 ? resource.selectedOption.name : count+' '+(count===1?'pose':'poses');
        card.append(image,name,note);
        card.onclick=()=>{if(Date.now()>=(assetClickSuppression.get(card)||0))openCharacterVariantPicker(resource,{options:resource.options,initial:resource.selectedOption});};
        card.title='Toca para elegir una pose o arrastra la pose visible';
        registerResourcePointerDrag(card,resource,resource.selectedOption.src);
        grid.append(card);return;
      }
      const card = document.createElement('button'); card.className = `asset-card${resource.approvedCutout ? '' : ' reference-card'}`;
      const variant = resource.variants?.[resource.searchVariant || 0];
      const thumb = variant?.src || resource.src;
      card.type = 'button';
      const caption=resource.turnViews ? resource.turnViews+' '+(resource.turnViews===1?'vista dibujada':'vistas dibujadas') : resource.customTemplate ? 'Editable por capas'
        : Number.isInteger(resource.episodeNumber) ? `Episodio ${resource.episodeNumber}.${resource.panelOrder}`
        : resource.searchVariant!==undefined ? variant?.name||'' : '';
      if(resource.src===brandAssets[2].src||resource.qaBrandVariant&&resource.recommendedBackground==='dark')card.classList.add('brand-card-on-dark');
      card.innerHTML = `<img src="${escapeHTML(thumb)}" alt="" loading="lazy" decoding="async"><span>${escapeHTML(resource.name)}</span>${caption ? `<small>${escapeHTML(caption)}</small>` : ''}`;
      if(resource.customTemplate)card.setAttribute('aria-label','Insertar '+resource.name+(resource.turnViews?' como personaje con vistas':' como capas editables'));
      card.onclick=()=>{
        if(Date.now()<(assetClickSuppression.get(card)||0))return;
        if(resource.customTemplate)insertCustomComponent(resource.component);
        else addResource(resource,resource.searchVariant||0);
      };
      registerResourcePointerDrag(card,resource,thumb);
      grid.append(card);
    });
  }
  function registerResourcePointerDrag(card,resource,thumb) {
    card.draggable=false;
    const grip=document.createElement('span');
    grip.className='asset-drag-grip';grip.innerHTML=svgIcon('grip');
    grip.setAttribute('aria-hidden','true');grip.title='Arrastra desde aquí';
    card.append(grip);
    let pointerDrag=null;
    const library=$('#library-panel');
    const boardAt=(x,y)=>document.elementFromPoint(x,y)?.closest('.artboard-canvas');
    const moveGhost=(event,drag)=>{
      drag.ghost.style.left=event.clientX+12+'px';drag.ghost.style.top=event.clientY+12+'px';
      const target=boardAt(event.clientX,event.clientY);
      if(target!==drag.target){drag.target?.classList.remove('drop-target');target?.classList.add('drop-target');drag.target=target;}
    };
    const startResourceDrag=(event,drag)=>{
      if(pointerDrag!==drag||drag.started)return;
      drag.started=true; assetClickSuppression.set(card,Date.now()+1200);
      try{card.setPointerCapture(drag.id);}catch{ /* Window events still track the drag. */ }
      library.classList.add('dragging-from-library');
      const ghost=document.createElement('div');ghost.className='asset-drag-ghost';ghost.setAttribute('aria-hidden','true');
      ghost.innerHTML=`<img src="${escapeHTML(thumb)}" alt=""><span>${escapeHTML(resource.name)}</span>`;
      document.body.append(ghost);drag.ghost=ghost;
      moveGhost(event,drag);
    };
    const endResourceDrag=(event,drop)=>{
      const drag=pointerDrag;
      if(!drag)return;
      pointerDrag=null;clearTimeout(drag.holdTimer);clearTimeout(drag.cancelTimer);drag.listeners.abort();
      drag.target?.classList.remove('drop-target');drag.ghost?.remove();
      // Hit-test before restoring the drawer so the card can't cover the drop.
      const target=drag.started&&drop ? boardAt(event.clientX,event.clientY) : null;
      library.classList.remove('dragging-from-library');
      if(!drag.started)return;
      event?.preventDefault?.();
      assetClickSuppression.set(card,Date.now()+800);
      const panelIndex=Number(target?.dataset.panelIndex);
      if(target&&Number.isInteger(panelIndex)){
        dropResourceAt(resource,panelIndex,target,event.clientX,event.clientY);
        library.classList.remove('open');
        $('#mobile-library').setAttribute('aria-expanded','false');
      }
    };
    const moveResourceDrag=(event,drag)=>{
      const dx=event.clientX-drag.x,dy=event.clientY-drag.y;
      if(!drag.started&&Math.hypot(dx,dy)>10){
        if(!drag.touch||drag.fromGrip||Math.abs(dx)>Math.abs(dy)*1.15)startResourceDrag(event,drag);
        else if(Math.abs(dy)>Math.abs(dx)*1.15){endResourceDrag(event,false);return;}
      }
      if(!drag.started)return;
      event.preventDefault?.();moveGhost(event,drag);
    };
    card.addEventListener('pointerdown',event=>{
      if(pointerDrag||event.button!==0||(event.pointerType==='touch'&&!event.isPrimary))return;
      const drag={id:event.pointerId,x:event.clientX,y:event.clientY,started:false,ghost:null,target:null,
        touch:event.pointerType==='touch',fromGrip:Boolean(event.target.closest('.asset-drag-grip')),
        identifier:null,holdTimer:null,cancelTimer:null,listeners:new AbortController()};
      pointerDrag=drag;
      const opts={capture:true,signal:drag.listeners.signal};
      if(drag.touch){
        drag.holdTimer=setTimeout(()=>startResourceDrag({clientX:drag.x,clientY:drag.y},drag),450);
        // Pointer capture is lost when Safari takes over a possible scroll.
        // Keep the native touch as a backup once dragging is intentional.
        window.addEventListener('touchstart',native=>{
          if(native.touches.length>1){endResourceDrag(native,false);return;}
          const touch=native.changedTouches[0];
          if(touch)drag.identifier=touch.identifier;
        },opts);
        window.addEventListener('touchmove',native=>{
          const changed=Array.from(native.changedTouches);
          const touch=changed.find(entry=>entry.identifier===drag.identifier)
            || (drag.identifier===null&&changed.length===1?changed[0]:null);
          if(!touch)return;
          drag.identifier=touch.identifier;clearTimeout(drag.cancelTimer);
          moveResourceDrag({clientX:touch.clientX,clientY:touch.clientY,preventDefault:()=>{if(native.cancelable)native.preventDefault();}},drag);
        },{...opts,passive:false});
        const finishNative=native=>{
          const changed=Array.from(native.changedTouches);
          const touch=changed.find(entry=>entry.identifier===drag.identifier)
            || (drag.identifier===null&&changed.length===1?changed[0]:null);
          if(touch)endResourceDrag({clientX:touch.clientX,clientY:touch.clientY},native.type==='touchend');
        };
        window.addEventListener('touchend',finishNative,opts);
        window.addEventListener('touchcancel',finishNative,opts);
      }else{try{card.setPointerCapture(drag.id);}catch{}}
      window.addEventListener('pointermove',move=>{if(move.pointerId===drag.id)moveResourceDrag(move,drag);},opts);
      window.addEventListener('pointerup',up=>{if(up.pointerId===drag.id)endResourceDrag(up,true);},opts);
      window.addEventListener('pointercancel',cancel=>{
        if(cancel.pointerId!==drag.id)return;
        if(drag.touch&&drag.started){
          // Safari may dispatch the first native touch before pointerdown.
          // Give the still-live native contact a chance to identify itself.
          if(drag.identifier===null)drag.cancelTimer=setTimeout(()=>endResourceDrag(null,false),200);
          return;
        }
        endResourceDrag(cancel,false);
      },opts);
      window.addEventListener('blur',()=>endResourceDrag(null,false),opts);
    });
  }
  function setReferencePreviewLink(src, label = 'Abrir imagen original') {
    const link = $('#reference-preview-source');
    link.hidden = !src;
    if (src) link.setAttribute('href', src); else link.removeAttribute('href');
    link.textContent = label;
  }
  function renderBackgroundColors(grid, query = '') {
    const matches = backgroundColors.filter(entry => componentMatches({ name: entry.name, aliases:[entry.source, entry.color] }, componentWords(query)));
    const section = document.createElement('section'); section.className = 'background-palette-library';
    const heading = document.createElement('div'); heading.className = 'background-palette-heading';
    const title = document.createElement('strong'); title.textContent = 'Fondos de color';
    heading.append(title); section.append(heading);
    const scopeLabel = document.createElement('label'); scopeLabel.className = 'background-color-scope';
    const caption = document.createElement('span'); caption.textContent = 'Aplicar a';
    const scope = document.createElement('select');
    scope.add(new Option('Esta viñeta','one')); scope.add(new Option('Todas las viñetas','all'));
    scope.addEventListener('change', () => {
      backgroundColorScope = { projectId:state.projectId, value:scope.value };
      syncPanelBackgroundControls();
    });
    scopeLabel.append(caption,scope); section.append(scopeLabel);
    if (matches.length) {
      const options = document.createElement('div'); options.className = 'background-color-options';
      matches.forEach(entry => {
        const button = document.createElement('button'); button.type = 'button'; button.className = 'background-color-card';
        button.dataset.color = entry.color;
        button.dataset.name = entry.name;
        const swatch = document.createElement('span'); swatch.className = 'background-color-swatch'; swatch.style.backgroundColor = entry.color; swatch.setAttribute('aria-hidden', 'true');
        const copy = document.createElement('span'); copy.className = 'background-color-copy';
        const name = document.createElement('b'); name.textContent = entry.name;
        const source = document.createElement('small'); source.textContent = `${entry.source} · ${entry.color}`;
        copy.append(name, source); button.append(swatch, copy);
        button.onclick = () => applyPanelBackground(entry.color, entry.name, scope.value);
        options.append(button);
      });
      section.append(options);
    } else {
      const empty = document.createElement('small'); empty.className = 'background-palette-empty'; empty.textContent = 'No hay muestras con ese término.'; section.append(empty);
    }
    const custom = document.createElement('label'); custom.className = 'background-custom-color';
    const customName = document.createElement('span'); customName.textContent = 'Elegir otro color';
    const picker = document.createElement('input'); picker.type = 'color';
    picker.addEventListener('change', () => applyPanelBackground(picker.value, 'Color personalizado', scope.value));
    custom.append(customName, picker); section.append(custom); grid.append(section);
    syncPanelBackgroundControls();
  }
  async function loadCharacterReferences() {
    const response = await fetch('/editor-art-catalog.json', { cache: 'no-cache' });
    if (!response.ok) throw new Error('No se pudo descargar el catálogo.');
    const catalog = await response.json();
    const names = {
      mando: ['Mando Mandarinita', ['Mando', 'mandarino', 'Sr. Mandarino', 'Señor Mandarino']],
      mandy: ['Mandy Mandarinita', ['Mandy', 'Mandarinita']],
      greg: ['Greg el Zanahorio', ['Greg', 'zanahorio', 'zanahoria']],
      'don-guineo': ['Don Guineo', ['guineo', 'banana']],
      'don-pepino': ['Don Pepino', ['pepino']],
      'limon-agrio': ['Limón Agrio', ['limón', 'limon agrio']],
      aguacatelo: ['Aguacatelo', ['aguacate']],
      morita: ['Morita', ['mora']],
      sandy: ['Sandy la Sandía', ['Sandy', 'sandía']],
      'champi-ñon': ['Champi Ñón', ['Champi', 'champiñón']],
      gato: ['Gato', ['gato']]
    };
    const records = new Map();
    const add = record => {
      const key = `${record.characterId}:${record.sourcePanel}`;
      const existing = records.get(key);
      if (!existing || record.source === 'pilot-atlas') records.set(key, record);
    };
    for (const panel of catalog.panels || []) {
      if ((panel.visualTags || []).length || panel.visualNote) {
        const panelName = panel.source.split('/').at(-1) || '';
        const episodeFolder = panel.source.split('/').find(part => part.startsWith('ep-')) || '';
        const episodeTitle = episodeFolder.replace(/^ep-\d+-/, '').replaceAll('-', ' ');
        records.set(`scene:${panel.source}`, {
          referenceType: 'scene', characterId: null, characterName: 'Escena y elementos', aliases: panel.visualTags || [],
          episodeNumber: panel.episodeNumber, panelName, sourcePanel: `/${panel.source}`,
          pose: (panel.visualTags || []).join(' · ') || 'Escena catalogada',
          expression: panel.visualNote || `Referencia del episodio ${panel.episodeNumber}`,
          searchDescription: `${episodeTitle} ${(panel.visualTags || []).join(' ')} ${panel.visualNote || ''}`,
          certainty: panel.visualTagsStatus || 'catalog-reference', sourceReview: panel.sourceReview || 'index-only', catalogStatus: panel.catalogStatus || 'review', reviewReason: panel.reviewReason || '', source: 'scene-catalog'
        });
      }
      if (!['full-resolution', 'large-preview'].includes(panel.sourceReview)) continue;
      for (const appearance of panel.characterAppearances || []) {
        if (appearance.certainty !== 'high') continue;
        const [characterName, aliases] = names[appearance.characterId] || [appearance.characterId, []];
        add({
          characterId: appearance.characterId, characterName, aliases,
          episodeNumber: panel.episodeNumber,
          panelName: panel.source.split('/').at(-1) || '',
          sourcePanel: `/${panel.source}`,
          pose: appearance.pose || 'Pose observada; descripción pendiente',
          expression: appearance.expression || 'Expresión pendiente de documentar',
          certainty: appearance.certainty, sourceReview: panel.sourceReview, source: 'panel-review'
        });
      }
    }
    for (const pilot of catalog.characterAtlasPilots || []) {
      for (const reference of pilot.referencePanels || []) {
        const pathParts = reference.sourcePanel.split('/'); const episodeFolder = pathParts.find(part => part.startsWith('ep-')) || ''; const episodeMatch = episodeFolder.match(/^ep-(\d+)-/); const panelName = pathParts.at(-1) || '';
        add({
          characterId: pilot.characterId,
          characterName: pilot.displayName || pilot.characterId,
          aliases: pilot.searchAliases || [],
          episodeNumber: episodeMatch ? Number(episodeMatch[1]) : 0,
          panelName,
          sourcePanel: reference.sourcePanel.startsWith('/') ? reference.sourcePanel : `/${reference.sourcePanel}`,
          pose: typeof reference.pose === 'string' ? reference.pose : reference.pose.join('; '),
          expression: typeof reference.expression === 'string' ? reference.expression : reference.expression.join('; '),
          certainty: reference.certainty, sourceReview: reference.sourceReview || 'catalog-review', source: 'pilot-atlas'
        });
      }
    }
    const pageCharacterIds = { 'Champi Ñón': 'champi-ñon', 'Los Cherrys': 'los-cherrys', 'Don Guineo': 'don-guineo', 'Don Manzanillo': 'don-manzanillo', 'Don Pepino': 'don-pepino', 'Sandy la Sandía': 'sandy', Superfreso: 'superfreso' };
    for (const asset of catalog.directCharacterAssets || []) {
      const listedOpaque = Boolean(asset.canonicalName && asset.characterPageStatus === 'listed' && asset.assetUse === 'opaque-scene-reference' && !asset.editorCutoutApproved);
      const supplementalPortrait = asset.assetUse === 'existing-transparent-variant' && asset.catalogStatus === 'review';
      if (!listedOpaque && !supplementalPortrait) continue;
      const panelName = asset.source.split('/').at(-1) || asset.source;
      const supplementalIdentity = asset.relatedToCanonicalCharacter || (asset.source.endsWith('/sr-mandarino-neutral.png') ? 'Mando Mandarinita' : null);
      const displayName = asset.canonicalName || (supplementalIdentity ? `${supplementalIdentity} · referencia suplementaria` : 'Retrato transparente · identidad pendiente');
      const supplementalCharacterId = supplementalIdentity === 'Mandy Mandarinita' ? 'mandy' : supplementalIdentity === 'Mando Mandarinita' ? 'mando' : null;
      add({
        characterId: supplementalCharacterId || (asset.canonicalName ? pageCharacterIds[asset.canonicalName] || `page:${asset.source}` : `asset:${asset.source}`), characterName: displayName,
        aliases: asset.searchAliases || [], episodeNumber: null, panelName,
        sourcePanel: `/${asset.source}`, pose: supplementalPortrait ? 'Retrato existente; fuente de episodio pendiente de enlazar' : 'Posición pendiente de cotejar con episodios',
        expression: asset.visualNote || asset.pageAltText || 'Expresión pendiente de documentar', searchDescription: `${asset.visualNote || ''} ${asset.relatedToCanonicalCharacter || ''}`,
        certainty: supplementalPortrait ? 'supplemental-source-unlinked' : 'listed-character-asset', sourceReview: supplementalPortrait ? 'asset-source-unlinked' : 'character-page-asset', source: supplementalPortrait ? 'supplemental-asset' : 'character-page', catalogStatus: asset.catalogStatus || 'review'
      });
    }
    const panelOrder = name => Number(name.match(/\.(\d+)(?:\.[^.]+)?$/)?.[1] ?? Number.MAX_SAFE_INTEGER);
    return [...records.values()].sort((a, b) => (a.episodeNumber ?? Number.MAX_SAFE_INTEGER) - (b.episodeNumber ?? Number.MAX_SAFE_INTEGER) || panelOrder(a.panelName) - panelOrder(b.panelName) || a.characterName.localeCompare(b.characterName, 'es') || a.panelName.localeCompare(b.panelName, 'es'));
  }
  function renderReferenceCards(candidates, grid) {
    grid.innerHTML = '';
    if (!candidates.length) { grid.innerHTML = '<div class="resource-note">No encontré referencias con ese término.</div>'; return; }
    candidates.forEach(reference => {
      const card = document.createElement('button'); card.type = 'button'; card.className = 'atlas-reference-card';
      const number = String(reference.episodeNumber).padStart(2, '0');
      card.setAttribute('aria-label', `Ver referencia de ${reference.characterName}, ${reference.episodeNumber ? `episodio ${reference.episodeNumber}, ` : 'página de personajes, '}${reference.panelName}`);
      const reviewBadge = reference.catalogStatus === 'review' ? ' · En revisión' : reference.source === 'scene-catalog' && reference.sourceReview === 'index-only' ? ' · Etiquetas por cotejar' : '';
      card.innerHTML = `<img src="${escapeHTML(reference.sourcePanel)}" alt="" loading="lazy"><span>${escapeHTML(reference.characterName)}</span><small>${reference.episodeNumber ? `Ep. ${number}` : 'Personajes'} · ${escapeHTML(reference.panelName)}${reviewBadge}</small><small>${escapeHTML(reference.pose)}</small>`;
      card.onclick = () => openReferencePreview(reference);
      grid.append(card);
    });
  }
  function openReferencePreview(reference) {
    const dialog = $('#reference-preview-dialog');
    $('#reference-preview-kicker').textContent = 'REFERENCIA · SOLO CONSULTA';
    $('#reference-preview-title').textContent = reference.characterName;
    $('#reference-preview-subtitle').textContent = reference.sourceReview === 'unlinked-file-review' ? `Episodio ${reference.episodeNumber} · archivo sin vínculo editorial · en revisión` : reference.episodeNumber ? `Episodio ${reference.episodeNumber} · ${reference.panelName}${reference.catalogStatus === 'review' ? ' · Episodio en revisión' : ''}` : reference.source === 'supplemental-asset' ? `Arte suplementario · ${reference.panelName}` : `Página de personajes · ${reference.panelName}`;
    $('#reference-preview-pose-label').textContent = reference.referenceType === 'scene' ? 'Etiquetas de búsqueda' : reference.source === 'character-page' ? 'Pose catalogada' : reference.source === 'supplemental-asset' ? 'Estado de la fuente' : 'Pose observada';
    $('#reference-preview-expression-label').textContent = reference.referenceType === 'scene' ? 'Nota visual del catálogo' : reference.source === 'character-page' ? 'Descripción del sitio' : reference.source === 'supplemental-asset' ? 'Nota del recurso' : 'Expresión observable';
    $('#reference-preview-pose').textContent = reference.pose;
    $('#reference-preview-expression').textContent = reference.expression;
    $('#reference-preview-image').src = reference.sourcePanel;
    $('#reference-preview-image').alt = reference.episodeNumber ? `Panel completo de ${reference.characterName}, episodio ${reference.episodeNumber}, ${reference.panelName}` : `Imagen de referencia de ${reference.characterName}, ${reference.panelName}`;
    setReferencePreviewLink(reference.sourcePanel);
    $('#reference-preview-note').textContent = reference.source === 'character-page' ? 'Imagen original de la página de personajes. Se conserva íntegra como referencia y no se inserta como componente.' : reference.source === 'supplemental-asset' ? 'Este arte transparente ya existe en el repositorio, pero aún no tiene una fuente de episodio enlazada. Se conserva como referencia, no como componente insertable.' : reference.reviewReason || 'La viñeta se conserva completa como referencia. No se puede insertar como componente.';
    dialog.showModal();
  }
  function openCharacterVariantPicker(family, {itemId=null,options=family?.variants,initial=null}={}) {
    if(!state||!family||!options?.length)return;
    const dialog=$('#character-variants-dialog'),grid=$('#character-variant-options'),apply=$('#character-variant-apply');
    const item=itemId ? currentPanel().items.find(entry=>entry.id===itemId) : null;
    if(itemId&&(!item||item.locked))return;
    const existingSrc=item?.originalSrc||item?.src;
    const previous=options.find(option=>option.src.replace(/^\//,'')===String(existingSrc||'').replace(/^\//,''));
    let active=previous||initial||options[0];
    const pageId=state.projectId,panelId=currentPanel().id;
    const parts=$('#character-variant-parts');
    parts.hidden=Boolean(itemId)||!archiveCutouts.some(asset=>asset.partKey&&asset.characterId===family.id);
    parts.textContent='Ver piezas';
    parts.setAttribute('aria-label',`Ver piezas de ${family.name}`);
    parts.onclick=()=>{dialog.close();openComponentStudio('',`asset:${family.name}`);$('#component-library-part').value='all';componentShowPanel('library',true);};
    $('#character-variants-title').textContent=family.name;
    $('#character-variants-intro').textContent=itemId?'Cambia la pose sin mover la capa.':'Elige una pose antes de añadirla a la viñeta.';
    const buttons=[];
    const showOption=option=>{
      active=option;
      for(const [variant,button] of buttons) button.setAttribute('aria-pressed',String(variant===option));
      $('#character-variant-art').src=option.src;
      $('#character-variant-art').alt=option.name;
      $('#character-variant-name').textContent=option.name;
      const source=$('#character-variant-source'),status=$('#character-variant-status');
      source.hidden=!option.fromArchive||!option.resource.source;
      if(!source.hidden) {
        source.href=option.resource.source;
        source.textContent='Ver viñeta original · '+option.resource.episodeNumber+'.'+option.resource.panelOrder;
      } else source.removeAttribute('href');
      status.textContent=option.fromArchive?'Recorte del episodio original.':option.saved?'Variante guardada en este borrador.':'Disponible en la biblioteca.';
      const note=$('#character-variant-review-note');note.hidden=!option.fromArchive||!option.resource.note;
      note.textContent=note.hidden?'':option.resource.note;
      apply.textContent=itemId?'Usar esta pose':'Añadir a la viñeta';
      apply.disabled=Boolean(itemId&&option===previous);
    };
    grid.replaceChildren();
    options.forEach(option=>{
      const control=document.createElement('button');control.type='button';control.className='character-variant-option';
      const image=document.createElement('img');image.src=option.src;image.alt='';image.loading='lazy';
      const copy=document.createElement('span');
      const title=document.createElement('strong');title.textContent=option.name;copy.append(title);
      if(option.fromArchive) {
        const note=document.createElement('small');note.textContent='Ep. '+option.resource.episodeNumber+'.'+option.resource.panelOrder;copy.append(note);
      }
      control.append(image,copy);control.onclick=()=>showOption(option);buttons.push([option,control]);grid.append(control);
    });
    apply.onclick=()=>{
      if(state?.projectId!==pageId||currentPanel()?.id!==panelId)return dialog.close();
      if(itemId) {
        const target=currentPanel().items.find(entry=>entry.id===itemId);
        if(!target||target.locked||active===previous)return;
        snapshot();applyCharacterArtwork(target,family,active);
        dialog.close();commit();$('#change-character-variant')?.focus();
        toast('Pose cambiada.');
      } else {
        dialog.close();addResource(active.resource,active.variantIndex,null,{family,option:active});
      }
    };
    showOption(active);
    dialog.onkeydown=event=>{if(event.key==='Escape')event.stopPropagation();};
    dialog.showModal();
    buttons.find(([option])=>option===active)?.[1].focus();
  }
  function openCharacterPicker(itemId) {
    const dialog=$('#resource-picker-dialog'),grid=$('#replace-resource-grid');
    grid.replaceChildren();
    characterFamilyOptions().forEach(family=>{
      const button=document.createElement('button');button.type='button';button.className='replace-resource-card';
      const option=family.variants[0];if(!option)return;
      const image=document.createElement('img');image.src=option.src;image.alt='';
      const title=document.createElement('span');title.textContent=family.name;
      button.append(image,title);
      button.onclick=()=>{dialog.close();openCharacterVariantPicker(family,{itemId});};
      grid.append(button);
    });
    dialog.showModal();
  }
  function adjustZoom(factor) {
    if (!state) return;
    const viewport = $('#stage-wrap'); const rect = viewport.getBoundingClientRect();
    setZoom((state.zoom || 1) * factor, rect.left + rect.width / 2, rect.top + rect.height / 2);
  }
  function setZoom(nextZoom, clientX, clientY) {
    if (!state) return;
    const next=Math.max(.35,Math.min(2.5,nextZoom));
    if(Math.abs(next-(state.zoom||1))<.002)return;
    settleInk();
    const stage=$('#stage'),viewport=$('#stage-wrap');
    const anchor=chooseEpisodeAnchor(stage,clientX,clientY);
    applyEpisodeViewport(stage,episodeFitScale(stage,viewport,viewport.classList.contains('drawing-active')),anchor,clientX,clientY,next,episodeView.angle);
  }
  function setupResourceFilters() {
    $$('.filters button').forEach(button => button.onclick = () => {
      $$('.filters button').forEach(candidate => {
        const active = candidate === button;
        candidate.classList.toggle('active', active);
        candidate.setAttribute('aria-pressed', String(active));
      });
      resourceFilter = button.dataset.filter;
      const viewingReferences = resourceFilter === 'reference';
      $('#library-title').textContent = viewingReferences ? 'Referencias' : 'Componentes';
      $('#upload-asset').hidden = viewingReferences;
      $('#component-note').hidden = viewingReferences;
      $('#component-note').textContent = 'Toca una pieza para añadirla o arrástrala a la viñeta.';
      $('#reference-note').hidden = !viewingReferences;
      $('#reference-character-filter').hidden = !viewingReferences;
      $('#asset-search').placeholder = viewingReferences ? 'Personaje, episodio, pose o emoción' : 'Nombre, pose o episodio';
      $('#asset-search').setAttribute('aria-label', viewingReferences ? 'Buscar referencias por personaje, episodio, pose o emoción' : 'Buscar componentes por nombre, pose o episodio');
      renderResources();
    });
    $('#asset-search').oninput = renderResources;
    $('#reference-character-select').onchange = renderResources;
    renderResources();
  }

  function inkPath(stroke, offsetX = 0, offsetY = 0) {
    const { points, closed } = stroke;
    if (!points?.length) return stroke.path || '';
    const path = points.map((p, index) => `${index ? 'L' : 'M'}${(p.x-offsetX).toFixed(2)},${(p.y-offsetY).toFixed(2)}`).join(' ');
    // A tiny round-capped segment keeps a Pencil tap visible in SVG and Canvas.
    if (points.length === 1) return path + ` L${(points[0].x-offsetX+.01).toFixed(2)},${(points[0].y-offsetY).toFixed(2)}`;
    return path + (closed ? ' Z' : '');
  }
  // Grafo's default nib profiles, adapted to editable vector art (no raster engine).
  const INK_PROFILES = {
    pen: { label:'Bolígrafo', icon:'pen', width:1, opacity:1 },
    pencil: { label:'Grafito', icon:'pencil', width:1.04, opacity:.53 },
    felt: { label:'Felpa', icon:'felt', width:1.3, opacity:.9 },
    marker: { label:'Marcador', icon:'marker', width:2.2, opacity:.5 },
    calligraphy: { label:'Pluma', icon:'nib', width:1.15, opacity:.94 },
    liveink: { label:'Tinta viva', icon:'liveink', width:1, opacity:1 },
    airbrush: { label:'Aerógrafo', icon:'airbrush' },
    glaze: { label:'Veladura', icon:'glaze' },
    eraser: { label:'Borrador', icon:'eraser' },
    bucket: { label:'Rellenar', icon:'bucket' }
  };
  const isEffectInk = brush => brush==='airbrush'||brush==='glaze';
  function effectContour(strokes,point,studio=false){
    const match=findBucketContour(strokes,point,studio);
    if(!match)return null;
    const points=strokes[match.index].points;
    return (match.range?points.slice(...match.range):points).map(({x,y})=>({x,y}));
  }
  // Editable feathered envelopes. Same paths for live ink, saved art and all exports.
  function effectInkPaths(stroke,x,y){
    const clip=Array.isArray(stroke.effectClip)&&stroke.effectClip.length>=4&&stroke.effectClip.length<=1800
      &&stroke.effectClip.every(p=>Number.isFinite(p?.x)&&Number.isFinite(p?.y))
      ? inkPath({points:stroke.effectClip,closed:true},x,y) : null;
    const strength=Math.max(.05,Math.min(1,(Number(stroke.strength)||60)/100));
    const soft=stroke.brush==='airbrush', steps=soft?14:8, color=safeComponentColor(stroke.color);
    const size=Math.max(.1,Math.min(2000,Number(stroke.strokeWidth)||44));
    const stride=Math.max(1,Math.ceil(stroke.points.length/1400));
    const points=stride===1?stroke.points:stroke.points.filter((_,i)=>i%stride===0||i===stroke.points.length-1);
    let previous=0;
    return Array.from({length:steps},(_,i)=>{
      const r=1-(i+.5)/steps;
      const target=strength*(soft ? .63*Math.pow(1-r*r,3.1) : .51*Math.min(1,Math.pow((1-r)/.34,1.65)));
      const opacity=(target-previous)/(1-previous);previous=target;
      const core={...stroke,points,brush:'pen',roundEnvelope:true,strokeWidth:size*r};
      return {d:vectorInkRange(core,x,y,0,core.points.length).profilePath,fill:color,stroke:'none',opacity,clip,detail:true};
    }).filter(part=>part.opacity>.0001);
  }
  function paintInk(stroke, x=0, y=0, fill='none', context='episode') {
    const color=safeComponentColor(stroke.color);
    const profile=INK_PROFILES[stroke.brush] || INK_PROFILES.pen;
    const size=Number(stroke.strokeWidth)||5, points=stroke.points;
    if(isEffectInk(stroke.brush)&&points?.length)return effectInkPaths(stroke,x,y);
    const bucketFill=points?.length>=5&&stroke.bucketFill ? safeComponentColor(stroke.bucketFill) : 'none';
    const closedFill=bucketFill!=='none'?bucketFill:stroke.closed?fill:'none';
    const fillPath=()=>inkPath({...stroke,closed:true,points:bucketFill!=='none'&&stroke.bucketRange ? points.slice(...stroke.bucketRange) : points},x,y);
    if(stroke.inkVersion!==2||!points?.length) {
      const episode=context==='episode';
      const applied=bucketFill!=='none'?[{d:fillPath(),fill:bucketFill,stroke:'none',opacity:1,detail:true}]:[];
      return [...applied,{d:inkPath(stroke,x,y),fill:applied.length?'none':closedFill,stroke:color,width:size*(episode&&stroke.brush==='marker'?1.8:episode&&stroke.brush==='pencil'?.65:1),opacity:episode&&stroke.brush==='marker'?.38:episode&&stroke.brush==='pencil'?.75:stroke.opacity??1,dash:stroke.brush==='pencil'?(episode?[.8,.45]:[size*.35,size*.12]):[]}];
    }
    const {profilePath,grain}=vectorInkRange(stroke,x,y,0,points.length);
    const result=[];
    if(closedFill!=='none')result.push({d:fillPath(),fill:closedFill,stroke:'none',opacity:1,detail:true});
    result.push({d:profilePath,fill:color,stroke:'none',opacity:profile.opacity});
    if(grain)result.push({d:grain,fill:color,stroke:'none',opacity:.3,detail:true});
    return result;
  }
  // The tooth of dry graphite leaves broken deposits across the whole mark,
  // not an ink ribbon edged with dust. Sample index + local cell seed the same
  // geometry for live SVG ranges, saved pieces and PNG exports.
  function graphiteInkRange(stroke,x,y,start,end) {
    const size=(Number(stroke.strokeWidth)||5)*INK_PROFILES.pencil.width, points=stroke.points;
    const pressure=p=>Math.min(1,Math.max(.08,p.pressure??.65));
    const radius=(p,q)=>size*(.12+.8*q+.56*(p.tilt||0))/2;
    const dot=(ox,oy)=>((ox-x).toFixed(2)+','+(oy-y).toFixed(2));
    const random=seed=>{
      seed=Math.imul(seed^(seed>>>16),0x45d9f3b);
      seed=Math.imul(seed^(seed>>>16),0x45d9f3b);
      return ((seed^(seed>>>16))>>>0)/4294967296;
    };
    let profilePath='',grain='';
    for(let i=start;i<end;i++){
      const p=points[i], prev=points[i-1]||p, px=p.x-prev.x, py=p.y-prev.y;
      const length=Math.hypot(px,py);
      if(i&&length<.005)continue;
      const dx=length?px/length:Math.cos(p.azimuth??0),dy=length?py/length:Math.sin(p.azimuth??0);
      const q0=pressure(prev), q1=pressure(p), r0=radius(prev,q0), r1=radius(p,q1);
      const cells=Math.min(360,Math.max(1,Math.ceil(length/Math.max(1.2,Math.min(3.4,size*.2)))));
      const pitch=length/cells;
      for(let j=0;j<cells;j++){
        const t=(j+.5)/cells, q=q0+(q1-q0)*t, r=r0+(r1-r0)*t;
        const seed=Math.imul(i+1,104729)+Math.imul(j+1,69621);
        const deposits=Math.min(14,Math.max(3,Math.ceil(3+r*.40+q*3)));
        for(let k=0;k<deposits;k++){
          const b=seed+Math.imul(k+1,3011);
          const along=(random(b)-.5)*(pitch||r*.8);
          const across=(random(b+31)*2-1)*(k%3===0?1.15:.88)*r;
          const ox=prev.x+px*t+dx*along-dy*across, oy=prev.y+py*t+dy*along+dx*across;
          const a=Math.max(.16,Math.min(3.2,(pitch||r*.62)*(.30+random(b+63)*(.35+q*.68))));
          const w=Math.max(.14,Math.min(1.9,r*(.12+random(b+97)*(.13+q*.23))));
          const deposit='M'+dot(ox-dx*a,oy-dy*a)+'L'+dot(ox+dx*a*.12+dy*w,oy+dy*a*.12-dx*w)+
            'L'+dot(ox+dx*a,oy+dy*a)+'L'+dot(ox-dx*a*.12-dy*w*.8,oy-dy*a*.12+dx*w*.8)+'Z';
          if(k%3===0)grain+=deposit;else profilePath+=deposit;
        }
      }
    }
    return {profilePath,grain};
  }
  // A range retains the preceding sample and absolute grain phase. Appending ranges
  // yields the exact same nib geometry as rendering the saved stroke in one pass.
  function vectorInkRange(stroke,x,y,start,end) {
    if(stroke.brush==='liveink')return liveInkRange(stroke,x,y,start,end);
    if(stroke.brush==='pencil')return graphiteInkRange(stroke,x,y,start,end);
    const profile=INK_PROFILES[stroke.brush] || INK_PROFILES.pen;
    const size=Number(stroke.strokeWidth)||5, points=stroke.points;
    const polygon=(...pts)=>'M'+pts.map(([a,b])=>[a-x,b-y].map(v=>v.toFixed(2)).join(',')).join('L')+'Z';
    const disc=(px,py,r)=>{
      if(!stroke.roundEnvelope)return polygon(...Array.from({length:8},(_,i)=>[px+Math.cos(i*Math.PI/4)*r,py+Math.sin(i*Math.PI/4)*r]));
      const a=(px-x-r).toFixed(2),b=(px-x+r).toFixed(2),yy=(py-y).toFixed(2),rr=r.toFixed(2);
      return `M${a},${yy}A${rr},${rr} 0 1 1 ${b},${yy}A${rr},${rr} 0 1 1 ${a},${yy}Z`;
    };
    const width=(p,angle=0)=>{
      const pressure=Math.min(1,Math.max(.08,p.pressure??.65));
      const tilt=p.tilt||0;
      const factor=stroke.brush==='marker'?.68+pressure*.52:
        stroke.brush==='calligraphy'?( .28+pressure*1.45 )*(.65+.6*Math.abs(Math.sin(angle-(p.azimuth??-.85)))+tilt*.25):
        stroke.brush==='felt'?.75+pressure*.45:.84+pressure*.25;
      return size*profile.width*factor;
    };
    let profilePath='';
    for(let i=start;i<end;i++){
      const p=points[i],prev=points[i-1]||p;
      const angle=Math.atan2(p.y-prev.y,p.x-prev.x), half=width(p,angle)/2;
      if(stroke.brush!=='marker')profilePath+=disc(p.x,p.y,half);
      else if(!i)profilePath+=polygon([p.x-half,p.y-half],[p.x+half,p.y-half],[p.x+half,p.y+half],[p.x-half,p.y+half]);
      if(!i)continue;
      const length=Math.hypot(p.x-prev.x,p.y-prev.y);
      if(length<.005)continue;
      const dx=(p.x-prev.x)/length,dy=(p.y-prev.y)/length;
      const a=width(prev,angle)/2,b=half, cap=stroke.brush==='marker'?1:0;
      profilePath+=polygon([prev.x-dx*a*cap+dy*a,prev.y-dy*a*cap-dx*a],[p.x+dx*b*cap+dy*b,p.y+dy*b*cap-dx*b],[p.x+dx*b*cap-dy*b,p.y+dy*b*cap+dx*b],[prev.x-dx*a*cap-dy*a,prev.y-dy*a*cap+dx*a]);
    }
    return {profilePath,grain:''};
  }
  // Round pressure-dependent joints plus one tapered connector per real sample.
  // Ranges retain the previous point, so live tail and export share exact geometry.
  function livingInkRadius(points,index,half) {
    const point=points[index], previous=points[index-1];
    const pressure=(point.pointerType==="mouse"||!Number.isFinite(point.pressure))
      ? .5+(previous?.x!=null ? .12-.24*Math.min(1,Math.hypot(point.x-previous.x,point.y-previous.y)/9) : 0)
      : Math.min(1,Math.max(.15,point.pressure));
    return half*(.62+.88*pressure);
  }
  function liveInkRange(stroke,x,y,start,end) {
    const points=stroke.points, half=(Number(stroke.strokeWidth)||5)/2;
    // Modulate the nib edge, never the input point. World-space phase keeps the
    // paper grain deterministic across preview chunks, eraser splits and export.
    const paper=stroke.liveInkPaper===1;
    const rough=(px,py)=>.66*Math.sin(px*1.21+py*.74)+.34*Math.sin(px*.47-py*1.63+1.1);
    const radius=index=>{
      const r=livingInkRadius(points,index,half),p=points[index];
      return paper ? r+Math.min(r*.24,1.9)*rough(p.x,p.y) : r;
    };
    const f=n=>n.toFixed(2);
    let profilePath='';
    for(let i=start;i<end;i++){
      const p=points[i], r=radius(i), px=p.x-x, py=p.y-y;
      const left=f(px-r), right=f(px+r), cy=f(py), rr=f(r);
      profilePath+=`M${left},${cy}A${rr},${rr} 0 1 1 ${right},${cy}A${rr},${rr} 0 1 1 ${left},${cy}Z`;
      const a=points[i-1]; if(!a)continue;
      const dx=p.x-a.x,dy=p.y-a.y,d=Math.hypot(dx,dy);
      if(d<.005)continue;
      const nx=dy/d,ny=-dx/d,ar=radius(i-1),ax=a.x-x,ay=a.y-y;
      const startSide=`M${f(ax+nx*ar)},${f(ay+ny*ar)}`;
      const finishSide=`${f(ax-nx*ar)},${f(ay-ny*ar)}Z`;
      if(!paper){
        profilePath+=`${startSide}L${f(px+nx*r)},${f(py+ny*r)} ${f(px-nx*r)},${f(py-ny*r)} ${finishSide}`;
        continue;
      }
      const mx=(ax+px)/2,my=(ay+py)/2,mr=(ar+r)/2;
      const flex=Math.min(mr*.43,1.9,d*.58);
      const cx=(a.x+p.x)/2,cyWorld=(a.y+p.y)/2;
      const l=mr+flex*rough(cx+.82,cyWorld-.52);
      const w=mr+flex*rough(cx-1.39,cyWorld+1.83);
      profilePath+=`${startSide}Q${f(mx+nx*l)},${f(my+ny*l)} ${f(px+nx*r)},${f(py+ny*r)}L${f(px-nx*r)},${f(py-ny*r)}Q${f(mx-nx*w)},${f(my-ny*w)} ${finishSide}`;
    }
    return {profilePath,grain:''};
  }
  const INK_PREVIEW_CHUNK = 40;
  function updateLiveInk(root,stroke,preview) {
    const svg = tag => document.createElementNS('http://www.w3.org/2000/svg',tag);
    if(isEffectInk(stroke.brush)){
      if(preview?.rendered===stroke.points.length)return preview;
      root.replaceChildren();
      appendInkPaths(root,effectInkPaths(stroke,0,0));
      return {rendered:stroke.points.length};
    }
    if(!preview) {
      const profile=INK_PROFILES[stroke.brush] || INK_PROFILES.pen;
      const color=safeComponentColor(stroke.color);
      const layer=opacity=>{
        const group=svg('g'),tail=svg('path');
        group.setAttribute('fill',color);
        group.setAttribute('stroke','none'); // Match committed outlines even under a styled SVG parent.
        group.setAttribute('opacity',opacity);
        group.append(tail);root.append(group);
        return {group,tail};
      };
      preview={core:layer(profile.opacity),grain:stroke.brush==='pencil'?layer(.3):null,start:0,rendered:0};
    }
    if(preview.rendered===stroke.points.length)return preview;
    const freeze=(layer,path)=>{
      if(!layer||!path)return;
      const node=svg('path');node.setAttribute('d',path);
      layer.group.insertBefore(node,layer.tail);
    };
    // Composite opacity once per stroke, so marker overlaps don't get darker
    // and chunk boundaries match the final single-path output.
    while(stroke.points.length-preview.start>=INK_PREVIEW_CHUNK) {
      const end=preview.start+INK_PREVIEW_CHUNK;
      const {profilePath,grain}=vectorInkRange(stroke,0,0,preview.start,end);
      freeze(preview.core,profilePath);freeze(preview.grain,grain);
      preview.start=end;
    }
    const {profilePath,grain}=vectorInkRange(stroke,0,0,preview.start,stroke.points.length);
    preview.core.tail.setAttribute('d',profilePath);
    preview.grain?.tail.setAttribute('d',grain);
    preview.rendered=stroke.points.length;
    return preview;
  }
  function applyInkPath(path, part) {
    for(const [key,value] of Object.entries({d:part.d,fill:part.fill,stroke:part.stroke,'stroke-width':part.width||0,
      'stroke-dasharray':part.dash?.join(' ')||'none','stroke-linecap':'round','stroke-linejoin':'round',opacity:part.opacity}))path.setAttribute(key,value);
  }
  let effectClipSequence=0;
  function appendInkPaths(root, parts) {
    const make=tag=>document.createElementNS('http://www.w3.org/2000/svg',tag);
    let previousClip, parent=root;
    for(const part of parts) {
      if(part.clip!==previousClip){
        previousClip=part.clip;parent=root;
        if(part.clip){
          const clip=make('clipPath'),outline=make('path'),group=make('g');
          clip.id='ink-tone-'+(++effectClipSequence);outline.setAttribute('d',part.clip);
          clip.append(outline);group.setAttribute('clip-path','url(#'+clip.id+')');
          root.append(clip,group);parent=group;
        }
      }
      const path=make('path');
      applyInkPath(path,part);if(!part.detail)path.dataset.inkTrace='';parent.append(path);
    }
  }
  function inkPathMarkup(parts){
    const path=part=>`<path d="${svgEscape(part.d)}" fill="${svgEscape(part.fill)}" stroke="${svgEscape(part.stroke)}" stroke-width="${part.width||0}" stroke-dasharray="${part.dash?.join(' ')||'none'}" stroke-linecap="round" stroke-linejoin="round" opacity="${Number(part.opacity)||0}"/>`;
    let result='',clip=null;
    for(const part of parts){
      const next=part.clip||null;
      if(next!==clip){
        if(clip)result+='</g>';
        if(next){
          const key='ink-tone-'+(++effectClipSequence);
          result+=`<clipPath id="${key}"><path d="${svgEscape(next)}"/></clipPath><g clip-path="url(#${key})">`;
        }
        clip=next;
      }
      result+=path(part);
    }
    return result+(clip?'</g>':'');
  }
  function drawInkPart(ctx,part){
    ctx.save();
    if(part.clip)ctx.clip(new Path2D(part.clip));
    ctx.globalAlpha=part.opacity;const path=new Path2D(part.d);
    if(part.fill!=='none'){ctx.fillStyle=part.fill;ctx.fill(path);}
    if(part.stroke!=='none'){ctx.strokeStyle=part.stroke;ctx.lineWidth=part.width;ctx.lineCap=ctx.lineJoin='round';ctx.setLineDash(part.dash||[]);ctx.stroke(path);}
    ctx.restore();
  }
  // Adapt Grafo's intentional straight-line-on-release heuristic. Check distance
  // in screen pixels, then project the original samples rather than discarding
  // pressure, texture, tilt and easing data from the artist's chosen tip.
  function snapReleasedInk(points,toScreen) {
    if(points.length<3||!toScreen)return points;
    const first=points[0],last=points.at(-1);
    const a=toScreen(first),b=toScreen(last),dx=b.x-a.x,dy=b.y-a.y;
    const length=Math.hypot(dx,dy);
    if(!Number.isFinite(length)||length<52)return points;
    const allowance=Math.min(7,Math.max(3.5,length*.028)),slack=allowance/length;
    let previous=a,previousProjection=0,travel=0,backtracking=0;
    const projected=[];
    for(const point of points){
      const p=toScreen(point),x=p.x-a.x,y=p.y-a.y;
      const projection=(dx*x+dy*y)/(length*length);
      if(!Number.isFinite(projection)||Math.abs(dx*y-dy*x)/length>allowance||projection<-slack||projection>1+slack)return points;
      travel+=Math.hypot(p.x-previous.x,p.y-previous.y);
      backtracking+=Math.max(0,previousProjection-projection);
      const t=Math.max(projected.at(-1)?.t??0,Math.min(1,projection));
      projected.push({t,point});
      previous=p;previousProjection=projection;
    }
    if(travel/length>1.13||backtracking>.075)return points;
    const x=last.x-first.x,y=last.y-first.y;
    return projected.map(({point,t},index)=>index===0||index===points.length-1?point:{...point,x:first.x+x*t,y:first.y+y*t});
  }
  function componentInkScreenProjection(stroke,layer){
    const frame=stroke.sheet?.model||$('#component-studio-view');
    const matrix=frame?.getScreenCTM();
    if(!matrix)return null;
    return point=>{
      const local=componentLayerPoint(layer,point);
      return {x:matrix.a*local.x+matrix.c*local.y,y:matrix.b*local.x+matrix.d*local.y};
    };
  }
  function episodeInkScreenProjection(canvas){
    if(!canvas)return null;
    const pose=episodeCanvasPose(canvas);
    return pose.visible?point=>episodeClientPoint(point,pose):null;
  }
  function freshInk(brush,color,width,points,closed=false,strength,effectClip) {
    return {inkVersion:2,brush,color,strokeWidth:width,points,closed,...(brush==='liveink'?{liveInkPaper:1}:null),...(isEffectInk(brush)?{strength,effectClip}:null)};
  }
  function inkSample(event, fallback) {
    const pressure=inkPressure(event,fallback?.pressure);
    if(event.pointerType!=='pen')return {pressure,...((event.pointerType==='mouse'||fallback?.pointerType==='mouse')?{pointerType:'mouse'}:null)};
    // WebKit's terminal event may report neutral pressure/orientation, even when
    // it adds a final position. Carry the last real nib orientation to that point.
    if(!(event.pressure>0)&&fallback)return {pressure,tilt:fallback.tilt,azimuth:fallback.azimuth};
    const tiltX=event.tiltX||0,tiltY=event.tiltY||0;
    const altitude=event.altitudeAngle;
    const angles=Number.isFinite(altitude)&&altitude>=0&&altitude<=Math.PI/2
      && (!(tiltX||tiltY)||altitude<Math.PI/2-.001);
    return {pressure,tilt:angles?1-altitude/(Math.PI/2):Math.min(1,Math.hypot(tiltX,tiltY)/90),
      azimuth:angles&&Number.isFinite(event.azimuthAngle)?event.azimuthAngle:Math.atan2(tiltY,tiltX)};
  }
  function interpolateInk(a,b,t) {
    if(t===0)return a;if(t===1)return b;
    return {x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,pressure:(a.pressure??.65)+((b.pressure??.65)-(a.pressure??.65))*t,
      tilt:(a.tilt||0)+((b.tilt||0)-(a.tilt||0))*t,azimuth:b.azimuth??a.azimuth,...(a.pointerType==='mouse'&&b.pointerType==='mouse'?{pointerType:'mouse'}:null)};
  }
  // Grafo's segment eraser concept: cut exact intersections rather than dropping
  // sampled points. Preserve pressure/tilt on the two replacement endpoints.
  function eraseInk(strokes,center,radius,mode) {
    let changed=false;const result=[];
    for(const stroke of strokes){
      const points=stroke.points;
      if(!points?.length){result.push(stroke);continue;}
      const profile=INK_PROFILES[stroke.brush]||INK_PROFILES.pen;
      const reach=radius+(stroke.strokeWidth||5)*profile.width/2;
      if(points.length===1){
        if(Math.hypot(points[0].x-center.x,points[0].y-center.y)<=reach)changed=true;
        else result.push(stroke);
        continue;
      }
      let hit=false;const fragments=[];
      for(let i=1;i<points.length;i++){
        const a=points[i-1],b=points[i],dx=b.x-a.x,dy=b.y-a.y;
        const length=dx*dx+dy*dy;if(!length)continue;
        const fx=a.x-center.x,fy=a.y-center.y,m=(fx*dx+fy*dy)/length;
        const inside=m*m-(fx*fx+fy*fy-reach*reach)/length;
        const range=inside>0?Math.sqrt(inside):0;
        const from=Math.max(0,-m-range),to=Math.min(1,-m+range);
        const cut=range>0&&from<to;
        if(cut)hit=true;
        if(hit&&mode==='stroke')break;
        for(const [start,end] of cut?[[0,from],[to,1]]:[[0,1]]){
          if(end-start<1e-6)continue;
          const p=interpolateInk(a,b,start),q=interpolateInk(a,b,end),last=fragments.at(-1);
          if(last&&Math.hypot(last.at(-1).x-p.x,last.at(-1).y-p.y)<1e-5)last.push(q);
          else fragments.push([p,q]);
        }
      }
      if(!hit)result.push(stroke);
      else {changed=true;if(mode!=='stroke')for(const points of fragments)result.push({...stroke,points,closed:false,bucketFill:undefined,bucketRange:undefined});}
    }
    return changed?result:strokes;
  }
  function inkSweep(a,b,radius,apply) {
    const steps=a?Math.min(360,Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.y-a.y)/Math.max(1,radius*.8)))):1;
    for(let i=1;i<=steps;i++)apply(a?interpolateInk(a,b,i/steps):b);
  }
  function inkPressure(event, fallback = .65) {
    return event.pointerType !== 'pen' ? .65 : Number.isFinite(event.pressure) && event.pressure > 0
      ? Math.min(1, Math.max(.15, event.pressure)) : fallback;
  }
  function pointOnCanvas(event, target = event.currentTarget) {
    return {...episodeCanvasPoint(event,target),...inkSample(event)};
  }
  function inkPointerSession(event, canvas) {
    return { pointerId:event.pointerId, pointerType:event.pointerType, lastTime:event.timeStamp, canvas };
  }
  function belongsToInk(session, event) {
    // Safari may deliver lostpointercapture without a pointerType.
    return session?.pointerId === event.pointerId && (!event.pointerType || session.pointerType === event.pointerType)
      && event.timeStamp >= session.lastTime;
  }
  function captureInkPointer(session, release = false) {
    try {
      if (!release) session.canvas.setPointerCapture(session.pointerId);
      else if (session.canvas.hasPointerCapture(session.pointerId)) session.canvas.releasePointerCapture(session.pointerId);
    } catch { /* Window-level pointer events continue the stroke without capture. */ }
  }
  function inkSamples(event, session) {
    let coalesced = [];
    try { coalesced = Array.from(event.getCoalescedEvents?.() || []); } catch { /* Older WebKit uses the native event alone. */ }
    const last = coalesced.at(-1);
    if (!last || last.clientX !== event.clientX || last.clientY !== event.clientY ||
      (event.pressure > 0 && last.pressure !== event.pressure)) coalesced.push(event);
    return coalesced.filter(sample => belongsToInk(session, sample) && Number.isFinite(sample.clientX) && Number.isFinite(sample.clientY));
  }
  function renderDrawingContents(svg,item) {
    svg.replaceChildren();
    // The inspector can increase the width after a rotated layer has been placed.
    svg.style.overflow='visible';
    const frame=inkGeometry(item);
    if(frame!==item){
      svg.setAttribute('viewBox',`0 0 ${frame.w} ${frame.h}`);
      svg.setAttribute('preserveAspectRatio','none');
    }
    drawingStrokes(item).forEach(stroke=>appendInkPaths(svg,paintInk({...stroke,color:stroke.color||item.color},
      frame.x,frame.y,item.fillEnabled?(item.fillColor||stroke.fillColor||'#F87209'):'none')));
  }
  function installInkTouchGuard(target,enabled) {
    const guard=event=>{
      if(!event.cancelable||!enabled(event))return;
      const changed=Array.from(event.changedTouches||[]);
      const typed=changed.some(touch=>touch&&'touchType' in touch);
      const fingerCount=event.type==='touchend' ? event.touches.length+changed.length : event.touches.length;
      // Match Grafo's native Safari guard: avoid Pencil Scribble taking single
      // stylus contacts, while leaving known fingers and real pinches available.
      if(changed.some(touch=>touch?.touchType==='stylus')||(!typed&&fingerCount<2))event.preventDefault();
    };
    for(const type of ['touchstart','touchmove','touchend'])target.addEventListener(type,guard,{capture:true,passive:false});
  }
  function drawingStrokes(item) { return item.strokes?.length ? item.strokes : item.path ? [{ points:null, path:item.path, color:item.color, strokeWidth:item.strokeWidth, opacity:item.opacity, brush:'pen', closed:false }] : []; }
  function inkGeometry(item) {
    const frame=item.inkFrame;
    return frame && [frame.x,frame.y,frame.w,frame.h].every(Number.isFinite) && frame.w>0 && frame.h>0
      ? frame : item;
  }
  function updateDrawingBounds(item) {
    const points = item.strokes.flatMap(stroke => stroke.effectClip || stroke.points || []); if (!points.length) return;
    const pad = Math.max(...item.strokes.map(stroke => stroke.effectClip ? 0 : (stroke.strokeWidth || 4) * (stroke.inkVersion===2?1.9:.8)));
    const minX = Math.min(...points.map(p => p.x)) - pad; const minY = Math.min(...points.map(p => p.y)) - pad;
    const maxX = Math.max(...points.map(p => p.x)) + pad; const maxY = Math.max(...points.map(p => p.y)) + pad;
    if(item.continuousInk||item.inkFrame){
      const frame=inkGeometry(item),sx=item.w/frame.w,sy=item.h/frame.h;
      const w=Math.max(1,maxX-minX),h=Math.max(1,maxY-minY);
      // Refit the box without moving the drawing, even if it has since been turned or flipped.
      const dx=(minX+w/2-frame.x-frame.w/2)*sx*(item.flipX?-1:1);
      const dy=(minY+h/2-frame.y-frame.h/2)*sy*(item.flipY?-1:1);
      const angle=(item.rotation||0)*Math.PI/180,cs=Math.cos(angle),sn=Math.sin(angle);
      const cx=item.x+item.w/2+dx*cs-dy*sn,cy=item.y+item.h/2+dx*sn+dy*cs;
      item.w=w*sx;item.h=h*sy;item.x=cx-item.w/2;item.y=cy-item.h/2;
      item.inkFrame={x:minX,y:minY,w,h};
    }else{
      item.x = Math.max(0,minX); item.y = Math.max(0,minY); item.w = Math.max(1,Math.min(LOGICAL_WIDTH,maxX)-item.x); item.h = Math.max(1,Math.min(state.pageHeight,maxY)-item.y);
    }
    const frame=inkGeometry(item);
    item.path = item.strokes.map(stroke => inkPath(stroke, frame.x, frame.y)).filter(Boolean).join(' ');
    const first = item.strokes[0]; item.color = first.color; item.strokeWidth = first.strokeWidth;
  }
  function projectPointToInk(item,point) {
    const frame=inkGeometry(item),dx=point.x-item.x-item.w/2,dy=point.y-item.y-item.h/2;
    const angle=(item.rotation||0)*Math.PI/180,cs=Math.cos(angle),sn=Math.sin(angle);
    return {...point,
      x:frame.x+frame.w*(.5+(dx*cs+dy*sn)*(item.flipX?-1:1)/positiveDimension(item.w,1)),
      y:frame.y+frame.h*(.5+(-dx*sn+dy*cs)*(item.flipY?-1:1)/positiveDimension(item.h,1))};
  }
  function canStartInk(event) {
    return event.button === 0 && (event.pointerType === 'pen' || event.pointerType === 'mouse'
      || (event.pointerType === 'touch' && event.isPrimary && drawWithFinger));
  }
  function refreshFingerControls() {
    $('#stage-wrap').classList.toggle('pencil-only',!drawWithFinger);
    for (const selector of ['#draw-touch-draw', '#component-studio-touch-draw']) {
      const control = $(selector);
      control.setAttribute('aria-pressed', String(drawWithFinger));
      control.title = drawWithFinger ? 'El dedo dibuja. Toca para usarlo solo para mover.' : 'El dedo mueve el lienzo. Toca para dibujar con el dedo.';
      control.innerHTML = svgIcon(drawWithFinger ? 'pen' : 'move') + '<span class="ink-finger-label">' +
        'Dedo</span>';
    }
    $('#component-studio-input-hint').textContent = drawWithFinger
      ? 'Pencil, ratón o dedo dibujan. Dos dedos mueven, acercan o giran la vista.'
      : 'Pencil o ratón dibujan. Dos dedos mueven, acercan o giran la vista.';
  }
  function toggleFingerDrawing() {
    drawWithFinger = !drawWithFinger;
    try { localStorage.setItem(DRAW_TOUCH_KEY, drawWithFinger ? '1' : '0'); } catch { /* Still applies while the editor is open. */ }
    refreshFingerControls();
  }
  // Bucket fills one editable contour, never pixels, artwork, or the background.
  const FILL_GAP_KEY = 'mandarinita-ink-gap';
  const clampFillGap = value => Math.min(32,Math.max(0,Math.round(Number(value)||0)));
  let fillGap=14;
  try{const saved=localStorage.getItem(FILL_GAP_KEY);if(saved!==null)fillGap=clampFillGap(saved);}catch{}
  function contourRegion(stroke,point=null,{range,visibleGap=false}={}){
    if(isEffectInk(stroke.brush))return null;
    const points=range?stroke.points.slice(...range):stroke.points;
    if(!points||points.length<5||points.length>1800||!points.every(p=>Number.isFinite(p?.x)&&Number.isFinite(p?.y)))return null;
    let polygon=points;
    const first=points[0],last=points.at(-1),gap=Math.hypot(first.x-last.x,first.y-last.y);
    if(gap<.35)polygon=points.slice(0,-1);
    if(polygon.length<4)return null;
    let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity,area2=0,perimeter=0,inside=false;
    for(let i=0;i<polygon.length;i++){
      const a=polygon[i],b=polygon[(i+1)%polygon.length];
      minX=Math.min(minX,a.x);maxX=Math.max(maxX,a.x);minY=Math.min(minY,a.y);maxY=Math.max(maxY,a.y);
      area2+=a.x*b.y-b.x*a.y;perimeter+=Math.hypot(b.x-a.x,b.y-a.y);
      if(point&&(a.y>point.y)!==(b.y>point.y)&&point.x<(b.x-a.x)*(point.y-a.y)/(b.y-a.y)+a.x)inside=!inside;
    }
    const span=Math.min(maxX-minX,maxY-minY),area=Math.abs(area2)*.5;
    // Studio tolerance measures the space between the visible ink edges,
    // not the distance between the centers of the two end caps.
    const profile=INK_PROFILES[stroke.brush]||INK_PROFILES.pen;
    const endCaps=visibleGap?(Number(stroke.strokeWidth)||5)*profile.width*.5:0;
    if((point&&!inside)||gap>Math.min(fillGap+endCaps+.35,span*.55,perimeter*.14)
      ||span<5||area<12||area<perimeter*perimeter*.018)return null;
    // Reject crossing loops and a closing chord that crosses the contour. Sweep
    // finite line boxes, skipping adjacent segments (which share one endpoint).
    const edges=polygon.map((a,i)=>{
      const b=polygon[(i+1)%polygon.length];return {a,b,i,x:Math.min(a.x,b.x),maxX:Math.max(a.x,b.x),y:Math.min(a.y,b.y),maxY:Math.max(a.y,b.y)};
    }).sort((a,b)=>a.x-b.x);
    const side=(a,b,c)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
    for(let i=0;i<edges.length;i++){
      const {a,b,i:idx,maxX,y,maxY}=edges[i];
      for(let j=i+1;j<edges.length&&edges[j].x<=maxX;j++){
        const {a:c,b:d,i:other,y:otherY,maxY:otherMaxY}=edges[j],distance=Math.abs(idx-other);
        if(distance===1||distance===polygon.length-1||otherY>maxY||otherMaxY<y)continue;
        if(side(a,b,c)*side(a,b,d)<=0&&side(c,d,a)*side(c,d,b)<=0)return null;
      }
    }
    return {area};
  }
  function studioBucketRegion(stroke,point){
    const region=contourRegion(stroke,point,{visibleGap:true});
    const points=stroke.points;
    if(region||!points||points.length<6||points.length>1800)return region;
    // A hand-drawn loop often crosses its own starting line by a few pixels.
    // Inspect only short endpoint tails, never interiors of open scribbles.
    const tails=(direction)=>{
      const indices=[];
      let i=direction>0?0:points.length-1,length=0;
      for(;i>=0&&i<points.length&&indices.length<24;i+=direction){
        if(i-direction>=0&&i-direction<points.length)length+=Math.hypot(points[i].x-points[i-direction].x,points[i].y-points[i-direction].y);
        if(length>Math.max(12,fillGap))break;
        indices.push({i,length});
      }
      return indices;
    };
    const candidates=[];
    for(const a of tails(1))for(const b of tails(-1)){
      if(b.i-a.i<4||!(a.length+b.length))continue;
      const gap=Math.hypot(points[a.i].x-points[b.i].x,points[a.i].y-points[b.i].y);
      // Trimming is solely for a visible overlap, not for extending tolerance.
      if(gap<=Math.max(2,(Number(stroke.strokeWidth)||5)*.5))candidates.push({range:[a.i,b.i+1],score:a.length+b.length+gap});
    }
    candidates.sort((a,b)=>a.score-b.score);
    for(const {range} of candidates.slice(0,16)){
      const trimmed=contourRegion(stroke,point,{range,visibleGap:true});
      if(trimmed)return {...trimmed,range};
    }
    return null;
  }
  function findBucketContour(strokes,point,studio=false){
    let match=null;
    strokes.forEach((stroke,index)=>{
      const region=studio?studioBucketRegion(stroke,point):contourRegion(stroke,point);
      if(region&&(!match||region.area<=match.area))match={index,...region};
    });
    return match;
  }
  const studioBucketEnabled=()=>typeof componentCanFill!=='function'||componentCanFill();
  function paintBucketTap(canvas,event,dropColor=selectedColor){
    const color=safeComponentColor(dropColor);
    const message='No hay un contorno cerrado aquí. Toca dentro de una forma o ajusta la abertura.';
    if(canvas.id==='component-studio-canvas'){
      if(!studioBucketEnabled())return false;
      const sheet=componentDrawSheet?componentSheetContact(event):null;
      const layer=sheet?.layer||componentDraft?.layers.find(item=>item.id===componentLayerId);
      if(!layer||(componentDrawSheet?!sheet:layer.visible===false)){componentShowFeedback(componentDrawSheet?'Toca una vista con un contorno dibujado.':'Selecciona una capa visible para rellenar.');return false;}
      const point=sheet?componentSheetPoint(sheet.model,event,layer):componentInkTransform(canvas,layer)(event);
      if(!point)return false;
      const match=findBucketContour(layer.strokes,point,true);
      if(!match){componentShowFeedback('No hay un contorno cerrado en esta capa. Revisa la capa o ajusta la abertura.');return false;}
      if(layer.strokes[match.index].bucketFill!==color){
        recordComponentHistory();
        if(sheet)commitComponentSheetContact(sheet);
        layer.strokes[match.index]={...layer.strokes[match.index],bucketFill:color,bucketRange:match.range};
        renderComponentStudio();
      }
      return true;
    }
    const panelIndex=Number(canvas.dataset.panelIndex);
    const point=pointOnCanvas(event,canvas);
    let match=null;
    state?.panels.forEach((panel,owner)=>{
      const shift=(panelIndex-owner)*LOGICAL_WIDTH;
      for(const item of [...panel.items].reverse()){
        if(!isInkLayerTarget(item)||!item.strokes?.length||(shift&&(!item.continuousInk||item.isolatedInk||panelFocusActive())))continue;
        const local=projectPointToInk(item,{...point,x:point.x+shift});
        const frame=inkGeometry(item);
        if(local.x<frame.x||local.y<frame.y||local.x>frame.x+frame.w||local.y>frame.y+frame.h)continue;
        const candidate=findBucketContour(item.strokes,local);
        if(candidate&&(!match||candidate.area<match.area))match={...candidate,item,owner};
      }
    });
    if(!match){toast(message);return;}
    const {item,index,owner}=match;
    if(item.strokes[index].bucketFill===color)return;
    snapshot();
    item.strokes=item.strokes.map((stroke,i)=>i===index?{...stroke,bucketFill:color}:stroke);
    setActivePanel(owner,false,false);
    state.selected=item.id;
    commit();
  }
  function installInkBucket(){
    let contact=null;
    const canvasId='#component-studio-canvas,#stage .artboard-canvas.draw-active';
    const visibleCanvas=canvas=>canvas?.isConnected && Boolean(canvas.getClientRects().length) &&
      (canvas.id!=='component-studio-canvas'||Boolean(componentDraft&&$('#component-studio-dialog').open));
    const canvasAt=target=>target.closest?.(canvasId) ||
      (panelFocusActive()&&target.closest?.('#stage-wrap') ? activeCanvas() : null);
    window.addEventListener('pointerdown',event=>{
      if(contact&&contact.id!==event.pointerId){contact=null;return;}
      if(brushMode!=='bucket'||event.isPrimary===false)return;
      const canvas=canvasAt(event.target);
      if(!visibleCanvas(canvas))return;
      const studio=canvas.id==='component-studio-canvas';
      if(studio&&(!studioBucketEnabled()||event.target.closest?.('.component-cutout-handle')))return;
      if(!canStartInk(event)&&!(studio&&event.pointerType==='touch'&&event.button===0))return;
      contact={id:event.pointerId,canvas,x:event.clientX,y:event.clientY,layerId:componentLayerId,projectId:state?.projectId};
    },true);
    const moved=event=>contact&&Math.hypot(event.clientX-contact.x,event.clientY-contact.y)>8;
    const clear=event=>{if(!event||event.pointerId===undefined||event.pointerId===contact?.id)contact=null;};
    window.addEventListener('pointermove',event=>{if(event.pointerId===contact?.id&&moved(event))clear(event);},true);
    window.addEventListener('pointerup',event=>{
      if(!contact||event.pointerId!==contact.id)return;
      const {canvas,layerId,projectId}=contact;
      const target=document.elementFromPoint(event.clientX,event.clientY);
      const underPointer=event.isTrusted?target:event.target;
      const valid=brushMode==='bucket'&&!moved(event)&&canvasAt(underPointer)===canvas&&visibleCanvas(canvas)&&
        projectId===state?.projectId&&(canvas.id!=='component-studio-canvas'||layerId===componentLayerId);
      contact=null;
      if(valid)paintBucketTap(canvas,event);
    },true);
    for(const type of ['blur','pointercancel','lostpointercapture'])window.addEventListener(type,clear,true);
    $$('[data-ink-gap]').forEach(input=>input.oninput=()=>{
      fillGap=clampFillGap(input.value);
      try{localStorage.setItem(FILL_GAP_KEY,String(fillGap));}catch{}
      refreshInkControls();
    });
  }
  const DRAW_SEAM_KEY = 'mandarinita-editor-ink-continuity';
  let continuousDraw = false;
  try { continuousDraw = localStorage.getItem(DRAW_SEAM_KEY) === '1'; } catch {}
  function refreshSeamControl() {
    const button = $('#draw-seam-mode');
    button.setAttribute('aria-pressed', String(continuousDraw));
    button.title = continuousDraw ? 'Entre viñetas: conservar como un solo dibujo' : 'Entre viñetas: separar el trazo';
    button.innerHTML = svgIcon(continuousDraw ? 'joinedPanels' : 'columns') + `<span aria-hidden="true">${continuousDraw ? 'Continuo' : 'Separado'}</span>`;
  }
  const STAGE_TAP_DRIFT = 9;
  function isInkLayerTarget(item){
    return item.type==='drawing'&&!item.hidden&&!item.locked&&(drawingObjectId&&drawingObjectId!=='__new_drawing_object__'?item.id===drawingObjectId:!item.draftSketch);
  }
  function beginDrawing(event, board = event.currentTarget) {
    if (brushMode==='bucket'||$('#toggle-draw').getAttribute('aria-pressed') !== 'true' || pinchZoom || !event.isPrimary || !canStartInk(event)) return;
    $('#stage-wrap').focus({preventScroll:true});
    const panelIndex = Number(board.dataset.panelIndex), pending=erasing||drawing;
    if(pending){
      if(event.pointerType!=='pen'||event.timeStamp<=pending.lastTime)return;
      // Recover an orphaned stroke instead of refusing every later contact.
      settleInk();
    }
    const target=board.isConnected ? board : $('#stage .artboard-canvas[data-panel-index="'+panelIndex+'"]');
    if(!target)return;
    event.preventDefault();event.stopPropagation();
    if (state.active !== panelIndex) setActivePanel(panelIndex,true,false);
    const session = inkPointerSession(event, target);
    if (brushMode === 'eraser') {
      erasing = { ...session, panelIndex, radius:tipSizes.eraser, mode:eraserMode, lastPoint:null, changed:false, snapshot:false, dirty:new Map(), frame:0 };
      captureInkPointer(erasing);
      if(event.pointerType==='touch')erasing.tapOrigin={clientX:event.clientX,clientY:event.clientY,point:pointOnCanvas(event,target)};
      else eraseAtPoint(pointOnCanvas(event,target));
      return;
    }
    let first = pointOnCanvas(event,target), tone=null;
    if(isEffectInk(brushMode)&&effectInside){
      const layers=state.panels[panelIndex].items.filter(item=>isInkLayerTarget(item)&&item.strokes?.length).reverse();
      layers.sort((a,b)=>Number(b.id===state.selected)-Number(a.id===state.selected));
      for(const item of layers){
        const local=projectPointToInk(item,first),effectClip=effectContour(item.strokes,local,true);
        if(effectClip){tone={item,effectClip};first=local;break;}
      }
      if(!tone){toast('Empieza dentro de un contorno cerrado para que la pintura no se salga.');return;}
    }
    const isolated=panelFocusActive()||Boolean(currentPanel().items.find(item=>item.id===drawingObjectId&&item.draftSketch));
    drawing = { ...session, isolated, continuous:!isolated&&continuousDraw, segments:new Map([[panelIndex,{canvas:target,points:[first]}]]), color:selectedColor, size:tipSizes[brushMode], brush:brushMode, panelIndex, objectId:drawingObjectId,tone,strength:effectStrength[brushMode], lastClient:{...first,x:event.clientX,y:event.clientY} };
    captureInkPointer(drawing);
    scheduleInkPreview();
  }
  function eraseAtPoint(point) {
    if (!erasing) return;
    const {panelIndex,radius,mode,lastPoint}=erasing;
    const targets=state.panels.flatMap((panel,anchorIndex)=>panel.items
      .filter(item=>isInkLayerTarget(item)&&(anchorIndex===panelIndex||(!panelFocusActive()&&item.continuousInk&&!item.isolatedInk)))
      .map(item=>({item,anchorIndex,items:panel.items})));
    inkSweep(lastPoint,point,radius,cursor=>{
      for(const {item,anchorIndex,items} of targets){
        if(erasing.dirty.get(item)?.removed)continue;
        const center={x:item.x+item.w/2,y:item.y+item.h/2},angle=(item.rotation||0)*Math.PI/180;
        const local={...cursor,x:cursor.x+(panelIndex-anchorIndex)*LOGICAL_WIDTH};
        const dx=local.x-center.x,dy=local.y-center.y;
        let inverse,adjustedRadius=radius;
        if(item.continuousInk||item.inkFrame){
          if(Math.hypot(dx,dy)>Math.hypot(item.w,item.h)/2+radius)continue;
          const frame=inkGeometry(item);
          inverse=projectPointToInk(item,local);
          adjustedRadius=radius*Math.min(frame.w/positiveDimension(item.w,1),frame.h/positiveDimension(item.h,1));
        }else{
          const cos=Math.cos(angle),sin=Math.sin(angle),flipX=item.flipX?-1:1,flipY=item.flipY?-1:1;
          inverse={x:center.x+(dx*cos+dy*sin)*flipX,y:center.y+(-dx*sin+dy*cos)*flipY};
        }
        const strokes=drawingStrokes(item),next=eraseInk(strokes,inverse,adjustedRadius,mode);
        if(next===strokes)continue;
        if(!erasing.snapshot){snapshot();erasing.snapshot=true;}
        if(!next.length&&!item.draftSketch){items.splice(items.indexOf(item),1);}
        else if(!next.length){item.strokes=[];item.path='';}
        else {
          item.strokes=next;
          // Continuous drawings rebox in scene coordinates without moving the existing ink.
          // Legacy turned/flipped layers keep their established pivot.
          if(item.continuousInk||(!item.rotation&&!item.flipX&&!item.flipY))updateDrawingBounds(item);
          else item.path=next.map(stroke=>inkPath(stroke,item.x,item.y)).join(' ');
        }
        erasing.dirty.set(item,{anchorIndex,removed:!next.length&&!item.draftSketch});
        erasing.changed=true;
      }
    });
    erasing.lastPoint=point;
    if(!erasing.cursor){
      const outline=document.createElement('div');
      outline.className='ink-eraser-cursor';outline.setAttribute('aria-hidden','true');
      outline.style.width=outline.style.height=radius*2+'px';
      erasing.canvas.append(outline);erasing.cursor=outline;
    }
    erasing.cursor.style.transform='translate('+(point.x-radius)+'px,'+(point.y-radius)+'px)';
    // Only redraw affected artwork, at most once per frame. The artboard,
    // cursor and pointer capture stay intact until the gesture ends.
    if(erasing.dirty.size&&!erasing.frame){
      const session=erasing;
      session.frame=requestAnimationFrame(()=>refreshErasedEpisodeInk(session));
    }
  }
  function refreshErasedEpisodeInk(session) {
    session.frame=0;
    if(erasing!==session)return;
    for(const [item,{anchorIndex,removed}] of session.dirty){
      const selector=CSS.escape(item.id);
      const source=$('#stage .artboard-canvas[data-panel-index="'+anchorIndex+'"]');
      const element=source?.querySelector('.placed.drawing[data-id="'+selector+'"]');
      if(removed){
        element?.remove();
        $$('#stage .panel-continuation-copy[data-source-id="'+selector+'"]').forEach(copy=>copy.remove());
        continue;
      }
      const svg=element?.querySelector('svg');
      if(!svg)continue;
      for(const [key,value] of Object.entries({left:item.x,top:item.y,width:item.w,height:item.h}))element.style[key]=value+'px';
      svg.setAttribute('viewBox',`0 0 ${item.w} ${item.h}`);
      renderDrawingContents(svg,item);
      applyLayerBlurPreview(element,item);
      updateObjectShadow(element,item);
      element.syncContinuations?.(true);
    }
    session.dirty.clear();
  }
  function continueDrawing(event) {
    const session = erasing || drawing;
    if (!belongsToInk(session, event)) return;
    const samples = inkSamples(event, session);
    if(erasing?.tapOrigin){
      const origin=erasing.tapOrigin;
      if(event.type!=='pointerup' && !samples.some(sample=>Math.hypot(sample.clientX-origin.clientX,sample.clientY-origin.clientY)>STAGE_TAP_DRIFT))return;
      erasing.tapOrigin=null;eraseAtPoint(origin.point);
    }
    if(drawing && drawing.layoutRevision!==inkLayoutRevision) {
      drawing.boards=$$('#stage .artboard-canvas')
        .map(canvas=>({canvas,index:Number(canvas.dataset.panelIndex),pose:episodeCanvasPose(canvas)}))
        .filter(board=>board.pose.visible).sort((a,b)=>a.index-b.index);
      drawing.layoutRevision=inkLayoutRevision;
    }
    for (const sample of samples) {
      if (!belongsToInk(session, sample)) continue;
      session.lastTime = sample.timeStamp;
      if (erasing) eraseAtPoint(pointOnCanvas(sample, erasing.canvas));
      else if(drawing.tone){
        const point=pointOnCanvas(sample,drawing.canvas);
        appendDrawingPoint(drawing.panelIndex,drawing.canvas,projectPointToInk(drawing.tone.item,point));
      }else routeDrawingPoint(sample, drawing.boards);
    }
    session.lastTime = Math.max(session.lastTime, event.timeStamp);
    if (drawing) scheduleInkPreview();
  }
  function routeDrawingPoint(event, boards) {
    const from=drawing.lastClient;
    const to={x:event.clientX,y:event.clientY,...inkSample(event,from)};
    const inBoard=(board,point)=>({...point,...episodeCanvasPoint({clientX:point.x,clientY:point.y},board.canvas,board.pose)});
    if(drawing.isolated){
      // A focused panel does not need segment clipping or transforms for neighboring panels.
      const board=boards.find(({index})=>index===drawing.panelIndex);
      if(board)appendDrawingPoint(board.index,board.canvas,inBoard(board,to));
      drawing.lastClient=to;
      return;
    }
    const positions=boards.map(board=>({board,from:inBoard(board,from),to:inBoard(board,to)}));
    const nearest=()=>positions.reduce((best,entry)=>{
      const distance=entry=>Math.max(-entry.to.x,entry.to.x-LOGICAL_WIDTH,0);
      return !best||distance(entry)<distance(best)?entry:best;
    },null);
    const inside=entry=>entry.to.x>=0&&entry.to.x<=LOGICAL_WIDTH;
    if(drawing.continuous){
      const entry=positions.find(inside)||nearest();
      if(entry){
        const x=(entry.board.index-drawing.panelIndex)*LOGICAL_WIDTH+Math.max(0,Math.min(LOGICAL_WIDTH,entry.to.x));
        appendDrawingPoint(drawing.panelIndex,drawing.canvas,{...entry.to,x});
      }
    }else{
      let routed=false;
      for(const {board,from:localFrom,to:localTo} of positions){
        const dx=localTo.x-localFrom.x;
        if(Math.abs(dx)*board.pose.scale<.5){
          if(localTo.x>=0&&localTo.x<=LOGICAL_WIDTH){appendDrawingPoint(board.index,board.canvas,localTo);routed=true;}
          continue;
        }
        const a=-localFrom.x/dx,b=(LOGICAL_WIDTH-localFrom.x)/dx;
        const start=Math.max(0,Math.min(a,b)),end=Math.min(1,Math.max(a,b));
        if(end<start)continue;
        routed=true;
        appendDrawingPoint(board.index,board.canvas,interpolateInk(localFrom,localTo,start));
        appendDrawingPoint(board.index,board.canvas,interpolateInk(localFrom,localTo,end));
      }
      if(!routed&&positions.length){const {board,to}=nearest();appendDrawingPoint(board.index,board.canvas,to);}
    }
    drawing.lastClient=to;
  }
  function appendDrawingPoint(panelIndex,canvas,point) {
    if(!drawing.segments.has(panelIndex))drawing.segments.set(panelIndex,{canvas,points:[]});
    const points=drawing.segments.get(panelIndex).points, previous=points.at(-1);
    if(!previous||Math.hypot(previous.x-point.x,previous.y-point.y)>.25)points.push(point);
  }
  let inkPreviewFrame = 0, inkLayoutRevision = 0;
  function scheduleInkPreview() {
    if (!inkPreviewFrame) inkPreviewFrame=requestAnimationFrame(drawPreview);
  }
  function drawPreview() {
    inkPreviewFrame=0;
    if (!drawing) return;
    for(const segment of drawing.segments.values()){
      if (!segment.preview) {
        const svg = document.createElementNS('http://www.w3.org/2000/svg','svg'); svg.classList.add('temporary-stroke'); svg.setAttribute('viewBox',`0 0 ${LOGICAL_WIDTH} ${state.pageHeight}`);
        if(drawing.continuous||drawing.isolated)svg.style.overflow='visible';
        segment.canvas.append(svg);segment.preview=svg;
      }
      const tone=drawing.tone,item=tone?.item,frame=item&&inkGeometry(item);
      if(tone&&!segment.toneGroup){
        const g=document.createElementNS('http://www.w3.org/2000/svg','g');
        g.setAttribute('transform',`translate(${item.x+item.w/2} ${item.y+item.h/2}) rotate(${item.rotation||0}) scale(${item.w/frame.w*(item.flipX?-1:1)} ${item.h/frame.h*(item.flipY?-1:1)}) translate(${-frame.x-frame.w/2} ${-frame.y-frame.h/2})`);
        segment.preview.append(g);segment.toneGroup=g;
      }
      const width=tone?drawing.size*Math.min(frame.w/item.w,frame.h/item.h):drawing.size;
      segment.liveInk=updateLiveInk(segment.toneGroup||segment.preview,freshInk(drawing.brush,drawing.color,width,segment.points,false,drawing.strength,tone?.effectClip),segment.liveInk);
    }
  }
  function finishDrawing(event) {
    const session = erasing || drawing;
    if (!belongsToInk(session, event)) return;
    continueDrawing(event);
    settleInk(true);
  }
  function cancelDrawing(event) {
    if (belongsToInk(erasing || drawing, event)) settleInk();
  }
  function settleInk(completedByPointer=false) {
    if (erasing) {
      const current = erasing; erasing=null; if(current.frame)cancelAnimationFrame(current.frame); current.cursor?.remove(); captureInkPointer(current,true);
      if(current.changed)commit(); return;
    }
    if (!drawing) return;
    const current = drawing; drawing=null; captureInkPointer(current,true);
    if (inkPreviewFrame) { cancelAnimationFrame(inkPreviewFrame); inkPreviewFrame=0; }
    for(const segment of current.segments.values()) segment.preview?.remove();
    if(current.tone){
      const {item,effectClip}=current.tone,frame=inkGeometry(item);
      const panel=state.panels[current.panelIndex],points=current.segments.get(current.panelIndex)?.points;
      if(!points?.length||!panel?.items.includes(item))return;
      const width=current.size*Math.min(frame.w/item.w,frame.h/item.h);
      snapshot();
      // Masked paint cannot change the bounding box of the underlying drawing.
      item.strokes=[...item.strokes,freshInk(current.brush,current.color,width,points,false,current.strength,effectClip)];
      state.selected=item.id;commit();return;
    }
    const strokes=[];
    for(const [panelIndex,segment] of current.segments){
      if(!segment.points.length || !state.panels[panelIndex])continue;
      const first=segment.points[0],last=segment.points.at(-1);
      const closed=!isEffectInk(current.brush)&&segment.points.length>4&&Math.hypot(first.x-last.x,first.y-last.y)<=Math.max(14,current.size*2);
      const points=completedByPointer&&snapReleasedLine&&!closed&&!isEffectInk(current.brush)&&current.segments.size===1
        ?snapReleasedInk(segment.points,episodeInkScreenProjection(segment.canvas))
        :segment.points;
      strokes.push({panelIndex,stroke:freshInk(current.brush,current.color,current.size,points,closed,current.strength)});
    }
    if(!strokes.length)return;
    snapshot(); let selectedItem=null;
    for(const {panelIndex,stroke} of strokes){
      const panel=state.panels[panelIndex];
      const grouped=current.objectId && panel.items.find(entry=>entry.id===current.objectId&&entry.type==='drawing');
      const compatibleLayer=grouped&&(!grouped.strokes?.length||(current.isolated?grouped.isolatedInk:!current.continuous||!grouped.isolatedInk));
      let item=compatibleLayer && !grouped.locked && !grouped.hidden && Array.isArray(grouped.strokes) ? grouped : null;
      if(current.isolated&&item&&!item.isolatedInk){
        item.isolatedInk=true;
        item.continuousInk=true;
      }
      if(item){
        if(current.continuous && !item.continuousInk){
          item.continuousInk=true;
          item.inkFrame||={x:item.x,y:item.y,w:item.w,h:item.h};
        }
        if(item.continuousInk||item.inkFrame){
          const frame=inkGeometry(item);
          stroke.points=stroke.points.map(point=>projectPointToInk(item,point));
          stroke.strokeWidth*=Math.min(frame.w/positiveDimension(item.w,1),frame.h/positiveDimension(item.h,1));
        }
        item.strokes.push(stroke);
        updateDrawingBounds(item);
      }else{
        item={id:id(),type:'drawing',name:current.objectId?'Dibujo':current.continuous?'Trazo continuo':'Trazo',x:0,y:0,w:1,h:1,path:'',strokes:[stroke],color:stroke.color,strokeWidth:stroke.strokeWidth,fillEnabled:false,fillColor:'#F87209',locked:false,rotation:0};
        if(current.continuous||current.isolated)item.continuousInk=true;
        // Keep the real bounds for margin ink while preventing inter-panel copies.
        if(current.isolated)item.isolatedInk=true;
        updateDrawingBounds(item);
        panel.items.push(item);
        if(current.objectId && panelIndex===current.panelIndex) drawingObjectId=item.id;
      }
      selectedItem ||= item;
    }
    state.selected=selectedItem?.id||null; commit();
  }
  function drawCurvedCanvasText(ctx,item){
    const fontSize=item.fontSize||34,lines=String(item.text||'').split('\n'),sagitta=Number(item.textCurve)||0,sign=Math.sign(sagitta),sag=Math.abs(sagitta);
    if(!sag){wrapText(ctx,item.text,0,0,item.w*.92,fontSize*1.2);return;}
    const measured=lines.map(line=>line||' '),lineGap=fontSize*1.15;
    measured.forEach((line,row)=>{
      const fullWidth=ctx.measureText(line).width,ratio=Math.min(1,item.w*.92/Math.max(1,fullWidth)),width=fullWidth*ratio,radius=(width*width/4+sag*sag)/(2*sag),sweep=2*Math.asin(Math.min(.999,width/2/radius)),centerY=(row-(measured.length-1)/2)*lineGap+sign*(radius-sag),start=sign>0?-Math.PI/2-sweep/2:Math.PI/2+sweep/2;
      let offset=0;ctx.save();ctx.scale(ratio,1);
      for(const character of line){const advance=ctx.measureText(character).width*ratio,angle=start+sign*(offset+advance/2)/Math.max(1,radius),x=radius*Math.cos(angle),y=centerY+radius*Math.sin(angle),rotation=angle+(sign>0?Math.PI/2:-Math.PI/2);ctx.save();ctx.translate(x,y);ctx.rotate(rotation);if(item.textEffect==='outline'){ctx.strokeStyle='#fff';ctx.lineWidth=3;ctx.strokeText(character,-advance/(2*ratio),0);}ctx.fillText(character,-advance/(2*ratio),0);ctx.restore();offset+=advance;}
      ctx.restore();
    });
  }
  async function makeSocialEpisodeCover(png) {
    const url=URL.createObjectURL(png);
    try {
      const image=await loadImage(url);
      const scale=Math.min(1,1080/Math.max(image.naturalWidth,image.naturalHeight));
      const canvas=document.createElement('canvas');
      canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));
      canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
      const ctx=canvas.getContext('2d');
      if(!ctx)return null;
      ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(image,0,0,canvas.width,canvas.height);
      for(const quality of [.86,.73,.60,.47]){
        const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',quality));
        if(blob?.type==='image/jpeg'&&blob.size<=260000)return blob;
      }
      return null;
    } finally { URL.revokeObjectURL(url); }
  }
  async function renderPanelPng(panel, panelIndex = state.panels.indexOf(panel), encoding = 'image/png', {project = state, thumbnail = false, artwork = null} = {}) {
    await document.fonts?.ready;
    const preset = FORMAT[project.format] || FORMAT.web;
    const configuredHeight = Number(project.pageHeight);
    const logicalHeight = Number.isFinite(configuredHeight) && configuredHeight > 0 ? configuredHeight : preset.logicalHeight;
    const brandedClosing=isBrandedOutputClosing(panel);
    const style = thumbnail||artwork||brandedClosing||project.contentType==='design' ? 'bleed' : project.exportStyle || DEFAULT_EXPORT_STYLE;
    const output = document.createElement('canvas');
    // Keep thumbnail raster size bounded while showing the real draft aspect ratio.
    const thumbnailScale = 540 / Math.max(logicalHeight,LOGICAL_WIDTH);
    output.width = artwork ? artwork.width : thumbnail ? Math.max(1,Math.round(LOGICAL_WIDTH*thumbnailScale)) : preset.width;
    output.height = artwork ? artwork.height : thumbnail ? Math.max(1,Math.round(logicalHeight*thumbnailScale)) : preset.height;
    const mainCtx = output.getContext('2d');
    let ctx=mainCtx,alphaSurface=null;
    const bounds = style === 'bleed'
      ? {x:0,y:0,w:output.width,h:output.height}
      : style === 'classic'
        ? { x:output.width*.10, y:output.height*.085, w:output.width*.80, h:output.height*.84 }
        : style === 'cream'
          ? { x:output.width*.065, y:output.height*.075, w:output.width*.87, h:output.height*.85 }
          : { x:output.width*.035, y:output.height*.035, w:output.width*.93, h:output.height*.79 };
    if(!artwork){ctx.fillStyle=style==='classic'?'#FFC928':style==='cream'?'#FFF5D6':'#FFFFFF';ctx.fillRect(0,0,output.width,output.height);}
    if (style === 'classic') {
      ctx.fillStyle = '#FFD84A';
      for (let y=output.height*.015;y<output.height;y+=output.height*.055) for (let x=output.width*.015;x<output.width;x+=output.width*.055) { ctx.beginPath();ctx.arc(x,y,Math.max(4,output.width*.014),0,Math.PI*2);ctx.fill(); }
    }
    if(style!=='bleed'){
      ctx.save();ctx.shadowColor=style==='classic'?'#8D681733':'#4D38251A';ctx.shadowBlur=output.width*.015;ctx.shadowOffsetY=output.height*.007;
      ctx.fillStyle=style==='classic'?'#FFFFFF':'#FFFEFB';roundedRect(ctx,bounds.x,bounds.y,bounds.w,bounds.h,output.width*.045);ctx.fill();ctx.restore();
      if(style!=='footer'){ctx.strokeStyle=style==='classic'?'#FFF8E9':'#E9DCC8';ctx.lineWidth=Math.max(2,output.width*.002);roundedRect(ctx,bounds.x,bounds.y,bounds.w,bounds.h,output.width*.045);ctx.stroke();}
    }
    const viewport = artwork?.viewport;
    const scale = viewport ? output.width / viewport.w : Math.min(bounds.w / LOGICAL_WIDTH, bounds.h / logicalHeight);
    const offsetX = viewport ? -viewport.x * scale : bounds.x + (bounds.w - LOGICAL_WIDTH * scale) / 2;
    const offsetY = viewport ? -viewport.y * scale : bounds.y + (bounds.h - logicalHeight * scale) / 2;
    ctx.save(); if(style==='bleed'){ctx.beginPath();ctx.rect(artwork&&!viewport?offsetX:0,artwork&&!viewport?offsetY:0,artwork&&!viewport?LOGICAL_WIDTH*scale:output.width,artwork&&!viewport?logicalHeight*scale:output.height);ctx.clip();}else{roundedRect(ctx,bounds.x,bounds.y,bounds.w,bounds.h,output.width*.045);ctx.clip();}
    if(!artwork){ctx.fillStyle=panel.backgroundColor||'#FFFFFF';ctx.fillRect(bounds.x,bounds.y,bounds.w,bounds.h);}
    const exportItems=[];
    project.panels.forEach((sourcePanel,sourcePanelIndex)=>(sourcePanel.items || []).forEach((item,layerIndex)=>{
      if(!item || item.draftSketch || (thumbnail||artwork)&&(item.hidden||item.visible===false) || artwork&&item.mockupOnly)return;
      if(sourcePanelIndex!==panelIndex && (item.isolatedInk||isClosingPanel(panel)||isClosingPanel(sourcePanel)))return;
      const panelX=item.x+(sourcePanelIndex-panelIndex)*LOGICAL_WIDTH;
      const {min,max}=panelLayerHorizontalBounds(item,style==='bleed');
      const centerX=panelX+item.w/2;
      if(centerX+max<=0||centerX+min>=LOGICAL_WIDTH)return;
      exportItems.push({item,panelX,sourcePanelIndex,layerIndex});
    }));
    exportItems.sort((a,b)=>a.sourcePanelIndex-b.sourcePanelIndex||a.layerIndex-b.layerIndex);
    for (const {item,panelX} of exportItems) {
      const alpha=layerOpacity(item)/100;
      if(alpha===0)continue;
      ctx=mainCtx;
      // Compose all strokes, shadows and filters at full strength, then apply
      // layer opacity once. Overlapping strokes must not darken each other.
      if(alpha<1){
        if(!alphaSurface){
          alphaSurface=document.createElement('canvas');
          alphaSurface.width=output.width;alphaSurface.height=output.height;
        }
        ctx=alphaSurface.getContext('2d');
        ctx.clearRect(0,0,output.width,output.height);
      }
      ctx.save();
      if(item.isolatedInk){
        ctx.beginPath();ctx.rect(offsetX,offsetY,LOGICAL_WIDTH*scale,logicalHeight*scale);ctx.clip();
      }
      ctx.translate(offsetX + (panelX + item.w / 2) * scale, offsetY + (item.y + item.h / 2) * scale); ctx.rotate((item.rotation || 0) * Math.PI / 180); ctx.scale(item.flipX ? -1 : 1, item.flipY ? -1 : 1); ctx.scale(scale, scale);
      if (item.type === 'image') {
        if (thumbnail) {
          // Gallery must not trigger requests to an imported third-party image host.
          let safe = false;
          if (typeof item.src === 'string' && item.src) {
            try {
              const source = new URL(item.src,location.href);
              safe = source.origin === location.origin
                || (source.protocol === 'data:' && /^data:image\/(?:png|jpe?g|webp|gif|avif|svg\+xml)[;,]/i.test(source.href));
            } catch { /* Ignore malformed image sources. */ }
          }
          if (!safe) { ctx.restore(); continue; }
        }
        if(item.mockupOnly&&project.mockupPreview===false){ctx.restore();continue;}
        try {
          const image=await loadImage(item.src);
          if(artwork?.dpi&&!/\.svg(?:[?#]|$)|^data:image\/svg\+xml/i.test(item.src)&&Math.min(item.w/image.naturalWidth,item.h/image.naturalHeight)*scale>1.01)artwork.lowResolution++;
          await drawObjectShadowPng(ctx,item,image);
          const surface=renderLayerBlurSurface(item,image,scale);
          if(surface)ctx.drawImage(surface.canvas,-surface.width/2,-surface.height/2,surface.width,surface.height);
          else drawContained(ctx,image,item.w,item.h);
        } catch { if(artwork)throw new Error(`No se pudo cargar la capa «${item.name||'imagen'}».`); }
      } else if (item.type === 'drawing') {
        await drawObjectShadowPng(ctx,item);
        const surface=renderLayerBlurSurface(item,null,scale);
        if(surface)ctx.drawImage(surface.canvas,-surface.width/2,-surface.height/2,surface.width,surface.height);
        else drawLayerInk(ctx,item);
      } else if (item.type === 'shape') {
        paintShape(ctx,item);
      } else if (item.type === 'text') {
        ctx.fillStyle=item.color||'#292725';ctx.font=`${item.fontWeight||600} ${displayTextSize(item)}px "${item.fontFamily||'Fredoka'}", sans-serif`;ctx.textAlign=item.align||'center';ctx.textBaseline='middle';if(item.textEffect==='shadow'){ctx.shadowColor='#0003';ctx.shadowBlur=2;ctx.shadowOffsetX=2;ctx.shadowOffsetY=3;}if(item.textEffect==='outline'){ctx.lineJoin='round';ctx.lineWidth=3;ctx.strokeStyle='#fff';const lines=String(item.text||'').split('\n');for(let i=0;i<lines.length;i++)ctx.strokeText(lines[i],0,(i-(lines.length-1)/2)*(displayTextSize(item))*1.25,item.w*.92);}if(item.textCurve)drawCurvedCanvasText(ctx,item);else wrapText(ctx,item.text,ctx.textAlign==='left'?-item.w*.46:ctx.textAlign==='right'?item.w*.46:0,0,item.w*.92,(displayTextSize(item))*1.25);
      } else {
        if (item.kind === 'sfx') {
          ctx.fillStyle='#F87209';ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.shadowColor='#292725';ctx.shadowBlur=0;ctx.shadowOffsetX=3;ctx.shadowOffsetY=4;
        } else {
          ctx.fillStyle=item.kind==='narration'?'#fff5df':'#fff';ctx.strokeStyle='#302d2a';ctx.lineWidth=3*textBoxScale(item);
          const silhouette=new Path2D(organicBubblePath(item.w,item.h,item));ctx.save();ctx.translate(-item.w/2,-item.h/2);ctx.fill(silhouette);ctx.stroke(silhouette);ctx.restore();
          if(item.kind==='thought'&&item.tail)thoughtDots(item).forEach(({x,y,radius})=>{ctx.beginPath();ctx.arc(x,y,radius,0,Math.PI*2);ctx.fill();ctx.stroke();});
        }
        const metrics=bubbleTypography(item),lines=bubbleLines(item,metrics);
        ctx.fillStyle=item.kind==='sfx'?'#F87209':'#302d2a';ctx.font=metrics.font;ctx.textAlign=metrics.align;ctx.textBaseline='middle';
        const x=metrics.align==='left'?-metrics.width/2:metrics.align==='right'?metrics.width/2:0;
        if(!paintBubbleRichText(ctx,item,metrics))lines.forEach((line,index)=>ctx.fillText(line,x,(index-(lines.length-1)/2)*metrics.leading,metrics.width));
      }
      ctx.restore();
      if(alpha<1){
        mainCtx.save();
        mainCtx.globalAlpha=alpha;
        mainCtx.drawImage(alphaSurface,0,0);
        mainCtx.restore();
      }
    }
    ctx=mainCtx;
    ctx.restore();
    if(thumbnail||artwork)return output;
    if(project.contentType==='design'||brandedClosing)return new Promise(resolve=>output.toBlob(resolve,encoding,encoding==='image/jpeg'?.94:undefined));
    if (style === 'footer') {
      ctx.fillStyle='#FFF5D6';ctx.fillRect(0,output.height*.86,output.width,output.height*.14);
      ctx.fillStyle='#F87209';ctx.fillRect(output.width*.035,output.height*.86,output.width*.93,Math.max(4,output.height*.006));
    }
    // Bake attribution into each independent image without moving the panel edges.
    const logo = await loadImage('/assets/mandarinita-logo.svg').catch(()=>null);
    if (style === 'bleed') {
      ctx.save();
      const {unit,pad,logoH,logoW,signature,w,h,x,y}=bleedSignatureLayout(ctx,output.width,output.height,logo?logo.naturalWidth/logo.naturalHeight:0,new Date().getFullYear());
      ctx.fillStyle = '#FFF5D6';
      roundedRect(ctx, x, y, w, h, 7 * unit); ctx.fill();
      if (logo) ctx.drawImage(logo, x + pad, y + (h - logoH) / 2, logoW, logoH);
      ctx.fillStyle = '#302D2A'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText(signature, x + pad + (logoW ? logoW + pad : 0), y + h / 2);
      ctx.restore();
    }
    const maxLogoWidth=output.width*.26, maxLogoHeight=style==='footer' ? Math.min(output.height*.085,output.width*.085) : Math.min(bounds.y*.66,output.width*.075);
    const logoScale=logo?Math.min(maxLogoWidth/logo.naturalWidth,maxLogoHeight/logo.naturalHeight):0;
    const logoW=logo?logo.naturalWidth*logoScale:0, logoH=logo?logo.naturalHeight*logoScale:0;
    const logoX=(output.width-logoW)/2, logoY=style==='footer'?output.height*.86+(output.height*.14-logoH)/2:(bounds.y-logoH)/2;
    if (logo && style !== 'bleed') {
      const padX=logoH*.34,padY=logoH*.12;
      ctx.fillStyle='#F5FFE0';roundedRect(ctx,logoX-padX,logoY-padY,logoW+padX*2,logoH+padY*2,(logoH+padY*2)*.48);ctx.fill();
      ctx.drawImage(logo,logoX,logoY,logoW,logoH);
    }
    const copyright=`© ${new Date().getFullYear()}. Mandarinita es una marca comercial mixta, registrada por Mauricio Quezada.`;
    if(['classic','cream'].includes(style)){
      ctx.save();ctx.translate(output.width*.035,output.height*.51);ctx.rotate(-Math.PI/2);ctx.fillStyle='#50493D';ctx.font=`${Math.max(10,output.width*.012)}px "Work Sans",sans-serif`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(copyright,0,0,output.height*.9);ctx.restore();
      ctx.save();ctx.translate(output.width*.965,output.height*.51);ctx.rotate(Math.PI/2);ctx.fillStyle='#E86408';ctx.font=`700 ${Math.max(12,output.width*.016)}px "Work Sans",sans-serif`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('www.mandarinita.art',0,0,output.height*.72);ctx.restore();
      ctx.fillStyle='#E86408';ctx.font=`700 ${Math.max(12,output.width*.019)}px "Work Sans",sans-serif`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('@mandarinita.art',output.width/2,output.height*.965,output.width*.35);
    } else if(style==='footer'){
      ctx.fillStyle='#50493D';ctx.font=`${Math.max(9,output.width*.009)}px "Work Sans",sans-serif`;ctx.textAlign='left';ctx.textBaseline='middle';ctx.fillText(`© ${new Date().getFullYear()} Mandarinita® · Mauricio Quezada`,output.width*.035,output.height*.95,output.width*.39);
      ctx.fillStyle='#E86408';ctx.font=`700 ${Math.max(10,output.width*.011)}px "Work Sans",sans-serif`;ctx.textAlign='right';ctx.fillText('www.mandarinita.art',output.width*.965,output.height*.95,output.width*.25);
    }
    return new Promise(resolve => output.toBlob(resolve, encoding, encoding === 'image/jpeg' ? 0.94 : undefined));
  }
  function roundedRect(ctx,x,y,w,h,r) { ctx.beginPath();if (ctx.roundRect) ctx.roundRect(x,y,w,h,r); else { ctx.moveTo(x+r,y);ctx.lineTo(x+w-r,y);ctx.quadraticCurveTo(x+w,y,x+w,y+r);ctx.lineTo(x+w,y+h-r);ctx.quadraticCurveTo(x+w,y+h,x+w-r,y+h);ctx.lineTo(x+r,y+h);ctx.quadraticCurveTo(x,y+h,x,y+h-r);ctx.lineTo(x,y+r);ctx.quadraticCurveTo(x,y,x+r,y);ctx.closePath(); } }
  async function drawObjectShadowPng(ctx,item,image=null){
    if(objectShadowMode(item)==='none')return;
    const art=await objectShadowArtwork(item,image);
    if(!art)return;
    const size=objectShadowSize(item);
    ctx.save();
    ctx.scale(item.flipX?-1:1,item.flipY?-1:1);
    ctx.rotate(-(item.rotation||0)*Math.PI/180);
    ctx.globalAlpha=objectShadowStrength(item);
    ctx.drawImage(art.canvas,-size/2,-size/2,size,size);
    ctx.restore();
  }
  async function objectShadowSvg(item,image=null){
    if(objectShadowMode(item)==='none')return '';
    const art=await objectShadowArtwork(item,image);
    if(!art)return '';
    const size=objectShadowSize(item);
    return `<image x="${item.x+(item.w-size)/2}" y="${item.y+(item.h-size)/2}" width="${size}" height="${size}" opacity="${objectShadowStrength(item)}" href="${art.url}"/>`;
  }
  function drawContained(ctx, image, width, height) {
    const scale = Math.min(width / image.naturalWidth, height / image.naturalHeight); const w = image.naturalWidth * scale; const h = image.naturalHeight * scale;
    ctx.drawImage(image, -w / 2, -h / 2, w, h);
  }
  function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
    const lines = [];
    for (const paragraph of String(text || '').split('\n')) {
      let line='';
      for (const word of paragraph.trim().split(/\s+/)) {
        const test=line?`${line} ${word}`:word;
        if(line&&ctx.measureText(test).width>maxWidth){lines.push(line);line=word;}
        else line=test;
      }
      lines.push(line);
    }
    const firstY=y-(lines.length-1)*lineHeight/2;
    lines.forEach((part,i)=>ctx.fillText(part,x,firstY+i*lineHeight,maxWidth));
  }
  function zipStore(files) {
    const encoder = new TextEncoder(); const locals = []; const centrals = []; let offset = 0;
    for (const file of files) {
      const name = encoder.encode(file.name); const bytes = file.data; const crc = crc32(bytes);
      const local = new Uint8Array(30 + name.length + bytes.length); const header = new DataView(local.buffer);
      header.setUint32(0, 0x04034b50, true); header.setUint16(4, 20, true); header.setUint16(6, 0x800, true); header.setUint16(8, 0, true);
      header.setUint32(14, crc, true); header.setUint32(18, bytes.length, true); header.setUint32(22, bytes.length, true); header.setUint16(26, name.length, true); local.set(name, 30); local.set(bytes, 30 + name.length); locals.push(local);
      const central = new Uint8Array(46 + name.length); const centralHeader = new DataView(central.buffer);
      centralHeader.setUint32(0, 0x02014b50, true); centralHeader.setUint16(4, 20, true); centralHeader.setUint16(6, 20, true); centralHeader.setUint16(8, 0x800, true); centralHeader.setUint16(10, 0, true);
      centralHeader.setUint32(16, crc, true); centralHeader.setUint32(20, bytes.length, true); centralHeader.setUint32(24, bytes.length, true); centralHeader.setUint16(28, name.length, true); centralHeader.setUint32(42, offset, true); central.set(name, 46); centrals.push(central); offset += local.length;
    }
    const centralSize = centrals.reduce((sum, part) => sum + part.length, 0); const end = new Uint8Array(22); const endHeader = new DataView(end.buffer);
    endHeader.setUint32(0, 0x06054b50, true); endHeader.setUint16(8, files.length, true); endHeader.setUint16(10, files.length, true); endHeader.setUint32(12, centralSize, true); endHeader.setUint32(16, offset, true);
    return new Blob([...locals, ...centrals, end], { type: 'application/zip' });
  }
  function crc32(bytes) { let crc = -1; for (const byte of bytes) { crc ^= byte; for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0); } return (crc ^ -1) >>> 0; }
  function downloadEditableProject(project, notify=true) {
    const clone = JSON.parse(JSON.stringify(project)); clone.selected = null;
    const hasSketch=clone.panels.some(panel=>panel.items.some(item=>item.draftSketch));
    if(hasSketch&&!window.confirm('Este archivo conserva tus bocetos privados. Ábrelo solo en el Taller QA compatible: las versiones anteriores podrían mostrar los bocetos al exportar arte. ¿Descargar el archivo editable?'))return;
    const bytes = new TextEncoder().encode(JSON.stringify(clone, null, 2));
    download(zipStore([{ name: 'proyecto.json', data: bytes }]), `${slugify(clone.title||'episodio')}.mandarinita`);
    if(notify)toast('Archivo editable .mandarinita descargado.');
  }
  async function exportSource() {
    const clone = captureState(); clone.selected = null;
    downloadEditableProject(clone);
  }
  function svgEscape(value) { return String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[char])); }
  function svgLines(text, maxChars) {
    const lines=[];
    for (const paragraph of String(text||'').split('\n')) {
      let line='';
      for (const word of paragraph.split(/\s+/)) {
        const next=line?`${line} ${word}`:word;
        if(line&&next.length>maxChars){lines.push(line);line=word;}else line=next;
      }
      lines.push(line);
    }
    return lines;
  }
  async function base64Asset(src) {
    if(/^data:/.test(src))return src;
    const response=await fetch(src);if(!response.ok)throw new Error(`No pude preparar el recurso ${src}`);
    const blob=await response.blob(),bytes=new Uint8Array(await blob.arrayBuffer());let binary='';
    for(let i=0;i<bytes.length;i+=0x8000)binary+=String.fromCharCode(...bytes.subarray(i,i+0x8000));
    return `data:${blob.type||'application/octet-stream'};base64,${btoa(binary)}`;
  }
  function blurredLayerSvg(surface,transform) {
    return `<image data-raster-effect="blur" x="${-surface.pad}" y="${-surface.pad}" width="${surface.width}" height="${surface.height}" transform="${transform}" href="${surface.canvas.toDataURL('image/png')}" preserveAspectRatio="none"/>`;
  }
  async function renderPanelSvg(panel,printSize=null) {
    await document.fonts?.ready;
    const hasMockup=(state.contentType||'')==='mockup';
    const fontFiles={'Fredoka':'/assets/fonts/fredoka-latin.woff2','Baloo 2':'/assets/fonts/baloo-2-latin.woff2','Bangers':'/assets/fonts/bangers-latin.woff2','Comic Neue':'/assets/fonts/comic-neue-regular.ttf','Lilita One':'/assets/fonts/lilita-one-latin.woff2','Work Sans':'/assets/fonts/work-sans-latin.woff2'};
    const usedFonts=[...new Set(panel.items.filter(item=>!item.draftSketch&&((item.type==='text'&&!item.mockupOnly)||item.type==='bubble')).map(item=>item.type==='bubble'?'Comic Neue':item.fontFamily).filter(font=>fontFiles[font]))];
    const fontFaces=await Promise.all(usedFonts.flatMap(font=>(font==='Comic Neue'?[['400','/assets/fonts/comic-neue-regular.ttf'],['700','/assets/fonts/comic-neue-bold.ttf']]:[[(['Bangers','Lilita One'].includes(font)?'400':font==='Baloo 2'?'400 800':'400 700'),fontFiles[font]]]).map(async ([weight,path])=>`@font-face{font-family:'${font}';src:url('${await base64Asset(path)}') format('${font==='Comic Neue'?'truetype':'woff2'}');font-weight:${weight};font-style:normal}`)));
    const content=[];
    if(!hasMockup&&panel.backgroundColor)content.push(`<rect width="${LOGICAL_WIDTH}" height="${state.pageHeight}" fill="${svgEscape(panel.backgroundColor)}"/>`);
    for(const item of panel.items){
      if(item.draftSketch||item.mockupOnly||printSize&&(item.hidden||item.visible===false))continue;
      const opacity=layerOpacity(item);
      if(!opacity)continue;
      const start=content.length;
      const transform=`translate(${item.x+item.w/2} ${item.y+item.h/2}) rotate(${item.rotation||0}) scale(${item.flipX?-1:1} ${item.flipY?-1:1}) translate(${-item.w/2} ${-item.h/2})`;
      if(item.type==='image'){
        const src=printSize?await base64Asset(item.src):await base64Asset(item.src).catch(()=>item.src);
        const needsRaster=layerBlurMargin(item)>0;
        const image=(needsRaster||objectShadowMode(item)!=='none')?await loadImage(src).catch(()=>null):null;
        if(objectShadowMode(item)!=='none')content.push(await objectShadowSvg(item,image));
        if(needsRaster&&!image)throw new Error(`No pude preparar el desenfoque de «${item.name||'imagen'}».`);
        const surface=needsRaster?renderLayerBlurSurface(item,image,2):null;
        content.push(surface?blurredLayerSvg(surface,transform):`<image x="0" y="0" width="${item.w}" height="${item.h}" transform="${transform}" href="${svgEscape(src)}" preserveAspectRatio="xMidYMid meet"/>`);
      } else if(item.type==='drawing'){
        const strokes=item.strokes?.length?item.strokes:[{path:item.path,color:item.color,strokeWidth:item.strokeWidth}];
        const frame=inkGeometry(item);
        const paths=inkPathMarkup(strokes.flatMap(stroke=>paintInk({...stroke,color:stroke.color||item.color},frame.x,frame.y,item.fillEnabled?(item.fillColor||stroke.fillColor||'#F87209'):'none')));
        const scale=frame!==item?` scale(${item.w/frame.w} ${item.h/frame.h})`:'';
        const shadow=objectShadowMode(item)!=='none'?await objectShadowSvg(item):'';
        const surface=renderLayerBlurSurface(item,null,2);
        const drawingMarkup=shadow+(surface?blurredLayerSvg(surface,transform):`<g transform="${transform}${scale}">${paths}</g>`);
        content.push(item.isolatedInk?`<g clip-path="url(#isolated-ink-clip)">${drawingMarkup}</g>`:drawingMarkup);
      } else if(item.type==='shape'){
        content.push(`<g transform="${transform}">${shapeMarkup(item)}</g>`);
      } else if(item.type==='text'||item.type==='bubble'){
        const isBubble=item.type==='bubble',metrics=isBubble?bubbleTypography(item):null;
        const size=metrics?.size||displayTextSize(item),font=item.fontFamily||'Fredoka',align=item.align||'center',anchor=align==='left'?'start':align==='right'?'end':'middle';
        const textWidth=metrics?.width||(item.manualTextBox?item.w*.92:item.w-16);
        const x=item.w/2+(align==='left'?-textWidth/2:align==='right'?textWidth/2:0);
        const lines=isBubble?bubbleLines(item,metrics):svgLines(item.text,Math.max(8,Math.floor(item.w/(size*.53))));
        const leading=metrics?.leading||size*1.16,startY=isBubble?item.h/2-(lines.length-1)*leading/2:(item.h-lines.length*leading)/2+size*.82;
        let shape='';
        if(isBubble&&item.kind!=='sfx'){
          shape=`<path d="${organicBubblePath(item.w,item.h,item)}" fill="${item.kind==='narration'?'#fff5df':'#fff'}" stroke="#302d2a" stroke-width="${3*textBoxScale(item)}" stroke-linecap="round" stroke-linejoin="round"/>`;
          if(item.kind==='thought'&&item.tail)shape+=thoughtDots(item).map(({x,y,radius})=>`<circle cx="${item.w/2+x}" cy="${item.h/2+y}" r="${radius}" fill="#fff" stroke="#302d2a" stroke-width="${2*textBoxScale(item)}"/>`).join('');
        }
        const family=isBubble?'Comic Neue':font,weight=item.fontWeight||(isBubble&&['shout','sfx'].includes(item.kind)?700:isBubble?400:700),color=item.color||(item.kind==='sfx'?'#F87209':'#302d2a');
        const effect=item.textEffect==='outline'?'stroke="#fff" stroke-width="2" paint-order="stroke fill"':item.textEffect==='shadow'?'filter="url(#text-shadow)"':'';
        const textLines=lines.map((line,index)=>`<tspan x="${x}" y="${startY+index*leading}"${isBubble?' dominant-baseline="central"':''}>${svgEscape(line)}</tspan>`).join('');
        const curveId=`curve-export-${String(item.id).replace(/[^a-zA-Z0-9_-]/g,'')}`,curveBase=item.h*.58,curvePath=`M 4 ${curveBase} Q ${item.w/2} ${curveBase-(item.textCurve||0)*1.8} ${item.w-4} ${curveBase}`;
        const curved=!isBubble&&item.textCurve?`<defs><path id="${curveId}" d="${curvePath}"/></defs><textPath href="#${curveId}" startOffset="50%" text-anchor="middle">${svgEscape(item.text)}</textPath>`:textLines;
        const lettering=isBubble?bubbleRichSvg(item,metrics):'';
        content.push(`<g transform="${transform}">${shape}${lettering||`<text text-anchor="${anchor}" font-family="'${svgEscape(family)}',sans-serif" font-size="${size}" font-weight="${weight}" fill="${svgEscape(color)}" ${effect}>${curved}</text>`}</g>`);
      }
      if(opacity<100)content.push(`<g opacity="${opacity/100}">${content.splice(start).join('')}</g>`);
    }
    const svg=`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${printSize?`${printSize.widthMm}mm`:LOGICAL_WIDTH*2}" height="${printSize?`${printSize.heightMm}mm`:state.pageHeight*2}" viewBox="0 0 ${LOGICAL_WIDTH} ${state.pageHeight}"><defs><clipPath id="isolated-ink-clip"><rect width="${LOGICAL_WIDTH}" height="${state.pageHeight}"/></clipPath><filter id="text-shadow" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="2" dy="3" stdDeviation="1" flood-opacity=".25"/></filter></defs><style>${fontFaces.join('')}</style>${printSize?`<clipPath id="print-artboard-clip"><rect width="${LOGICAL_WIDTH}" height="${state.pageHeight}"/></clipPath><g clip-path="url(#print-artboard-clip)">${content.join('')}</g>`:content.join('')}</svg>`;
    return svg;
  }
  async function exportPanelSvg() {
    try {
      const svg=await renderPanelSvg(currentPanel()),blob=new Blob([svg],{type:'image/svg+xml;charset=utf-8'});
      download(blob,`${slugify(state.title||'diseno-mandarinita')}-arte.svg`);
      toast(state.contentType==='mockup'?'SVG listo: conserva el texto como vector y omite el mockup del producto.':'SVG listo. Los desenfoques se guardan como imágenes; el resto del dibujo conserva sus vectores.');
    } catch(error) { toast(error instanceof Error?error.message:'No pude exportar el arte vectorial.'); }
  }
  async function exportReview(destination=null) {
    if(state.contentType==='mockup')return openPrintProduct();
    state.format = $('#export-preset').value; state.exportStyle = $('#export-style').value || DEFAULT_EXPORT_STYLE; state.status = 'review'; const savedLocally = autosave();
    const title = state.title || 'Episodio nuevo'; const slug = slugify(title) || 'episodio-nuevo';
    const isEpisode=(state.contentType||'episode')==='episode';
    const reviewPanels=typeof destination==='string'?panelsForDestination(destination):state.panels.map((panel,index)=>({panel,index}));
    const metadata = isEpisode
      ? { schemaVersion: 1, editorialPolicy: 'manual-approval', exportTemplate:state.exportStyle, episodes: [{ id: slug, title: { es: title }, episodeNumber: null, status: 'review', type: 'comic', complete: false, source: { kind: 'editor-draft', instagramMediaId: null, instagramPermalink: null }, panels: reviewPanels.map(({panel}, index) => ({ order: index + 1, alt: { es: isClosingPanel(panel)?'Cierre del episodio':`Viñeta ${index + 1} pendiente de revisión` }, src: `assets/episodes/drafts/${slug}/vineta-${String(index + 1).padStart(2, '0')}.png` })) }] }
      : { schemaVersion:1, editorialPolicy:'manual-approval', exportTemplate:state.exportStyle, status:'review', published:false, contentType:state.contentType, title, projectSource:'proyecto.json', panels:state.panels.map((panel,index)=>({order:index+1,asset:`assets/content/drafts/${state.contentType}/${slug}/frame-${String(index+1).padStart(2,'0')}.png`,text:panel.items.filter(item=>item.type==='text'||item.type==='bubble').map(item=>({type:item.type,text:item.text||'',x:item.x,y:item.y,w:item.w,h:item.h,fontSize:item.fontSize||null,align:item.align||'center'}))})) };
    const files = [{ name: 'metadata-review.json', data: new TextEncoder().encode(JSON.stringify(metadata, null, 2)) }];
    for (const [index,entry] of reviewPanels.entries()) { const image = await renderPanelPng(entry.panel,entry.index); const path=isEpisode?`assets/episodes/drafts/${slug}/vineta-${String(index+1).padStart(2,'0')}.png`:`assets/content/drafts/${state.contentType}/${slug}/frame-${String(index+1).padStart(2,'0')}.png`; files.push({ name:path, data: new Uint8Array(await image.arrayBuffer()) }); }
    download(zipStore(files), `${slug}-revision.zip`); toast(savedLocally ? 'Paquete de revisión listo. No se publica automáticamente.' : 'Paquete listo; conserva el ZIP porque el borrador no cupo en este dispositivo.');
  }

  function suggestedPanelAlt(panel, index, language, episodeNumber, title) {
    const images = panel.items.filter(item => item.type === 'image').map(item => item.name).filter(Boolean);
    const texts = panel.items.filter(item => item.type === 'text' || item.type === 'bubble').map(item => String(item.text || '').trim()).filter(Boolean);
    const names = [...new Set(images)].slice(0, 5);
    const esParts = [`Viñeta ${index + 1}${episodeNumber ? ` del episodio ${episodeNumber}` : ''}: ${title}.`];
    const enParts = [`Panel ${index + 1}${episodeNumber ? ` of episode ${episodeNumber}` : ''}: ${title}.`];
    if (names.length) { esParts.push(`Aparecen ${names.join(', ')}.`); enParts.push(`Featuring ${names.join(', ')}.`); }
    if (texts.length) { esParts.push(`Texto visible: ${texts.join('; ')}.`); enParts.push(`Visible text: ${texts.join('; ')}.`); }
    const value = language === 'en' ? enParts.join(' ') : esParts.join(' ');
    return value.slice(0, 300);
  }

  let publishedEpisodeRecords = [];
  let editorCharacterCatalog = null;
  async function getEditorCharacterCatalog() {
    if (!editorCharacterCatalog) editorCharacterCatalog = fetch('/characters.json', { cache: 'no-cache' }).then(response => response.ok ? response.json() : { characters: [] }).then(data => data.characters || []).catch(() => []);
    return editorCharacterCatalog;
  }
  const splitEditorialList = value => [...new Set(String(value || '').split(/[\n,;]+/).map(item => item.trim()).filter(Boolean))].slice(0, 24);
  function episodeCanvasMetadata() {
    const storyPanels=state.panels.filter(panel=>!isClosingPanel(panel));
    const imageItems = storyPanels.flatMap(panel => panel.items.filter(item => item.type === 'image'));
    const characters = [...new Set(imageItems.flatMap(item => {
      const person = people.find(candidate => candidate.name === item.name || candidate.variants?.some(variant => variant.name === item.name || variant.src === item.src));
      return person ? [person.name] : [];
    }))];
    const objects = [...new Set(imageItems.filter(item => item.category === 'object').map(item => item.name).filter(Boolean))];
    const swatches = [...new Set(storyPanels.map(panel => panel.backgroundColor).concat(storyPanels.flatMap(panel => panel.items.filter(item=>!item.draftSketch).flatMap(item => [item.color, item.fillColor]))).filter(value => typeof value === 'string' && /^#[\da-f]{6}$/i.test(value)))];
    const knownColorNames = { '#f87209': 'naranja Mandarinita', '#607d3b': 'verde Mandarinita', '#fac421': 'amarillo Mandarinita', '#ffc928': 'amarillo sol', '#fff8ec': 'crema Mandarinita', '#282522': 'tinta oscura', '#ffffff': 'blanco' };
    const colors = [...new Set(swatches.flatMap(color => [color.toUpperCase(), knownColorNames[color.toLowerCase()]].filter(Boolean)))];
    const spokenText = storyPanels.flatMap(panel => panel.items.filter(item => item.type === 'text' || item.type === 'bubble').map(item => String(item.text || '').trim())).filter(Boolean).join('\n');
    return { characters, objects, themes: [], colors, searchTerms: [...new Set(imageItems.map(item => item.name).filter(Boolean))], spokenText, externalLinks: [] };
  }
  function parseExternalLinks(value) {
    return String(value || '').split('\n').map(line => line.trim()).filter(Boolean).slice(0, 12).flatMap(line => {
      const [rawLabel, ...parts] = line.split('|');
      const url = (parts.length ? parts.join('|') : rawLabel).trim();
      const label = (parts.length ? rawLabel : (() => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return 'Enlace'; } })()).trim();
      try { return /^https:$/.test(new URL(url).protocol) && label ? [{ label: label.slice(0, 60), url: new URL(url).href }] : []; } catch { return []; }
    });
  }
  function externalLinksText(links) { return (links || []).map(link => `${link.label} | ${link.url}`).join('\n'); }
  async function characterIdsFromNames(value) {
    const entries = await getEditorCharacterCatalog();
    const normalize = text => String(text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es').trim();
    const tokens = splitEditorialList(value);
    const ids = [], unknown = [];
    for (const token of tokens) {
      const match = entries.find(entry => entry.id === token || normalize(entry.name) === normalize(token) || (entry.aliases || []).some(alias => normalize(alias) === normalize(token)));
      if (match) ids.push(match.id); else unknown.push(token);
    }
    return { ids: [...new Set(ids)], unknown };
  }
  async function characterNamesFromIds(ids) {
    const entries = await getEditorCharacterCatalog();
    return (ids || []).map(value => entries.find(entry => entry.id === value)?.name || value);
  }
  const webMoment = (date,time) => date ? date + 'T' + (time || '00:00') : '';
  function santoDomingoMinute(){
    const fields=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'America/Santo_Domingo',
      year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'
    }).formatToParts(new Date()).map(({type,value})=>[type,value]));
    return fields.year+'-'+fields.month+'-'+fields.day+'T'+fields.hour+':'+fields.minute;
  }
  function updateRetirementDateMinimum(startSelector,endSelector){
    const start=$(startSelector), end=$(endSelector), startTime=$(startSelector.replace(/date$/,'time')), endTime=$(endSelector.replace(/date$/,'time'));
    if(!start||!end)return;
    if(start.value)end.min=start.value;else end.removeAttribute('min');
    if(startTime)startTime.disabled=!start.value||startTime.closest('label').hidden;
    if(endTime)endTime.disabled=!end.value||endTime.closest('label').hidden;
    const from=webMoment(start.value,startTime?.disabled?'':startTime?.value);
    const to=webMoment(end.value,endTime?.disabled?'':endTime?.value);
    end.setCustomValidity(from&&to&&to<=from?'El retiro debe ser posterior a la publicación.':'');
  }

  // Publishing metadata is a local scratchpad, separate from the comic and
  // from the public operation. Save only edited fields so fresh suggestions
  // can still update unedited dates, metadata and captions.
  let webPublishDraft=null, webPublishDraftDirty=false, webPublishDraftWritten=true;
  const webPublishDraftExcluded=new Set(['submit','button','hidden','file']);
  function webPublishFieldKey(field){
    if(!['INPUT','TEXTAREA','SELECT'].includes(field.tagName)||webPublishDraftExcluded.has(field.type))return '';
    return field.dataset.publicationDraftKey||field.id||field.name;
  }
  function loadWebPublishDraft(form){
    const key='mandarinita-web-publication-v1:'+state.projectId;
    let saved={};
    try{const parsed=JSON.parse(localStorage.getItem(key)||'null');if(parsed&&typeof parsed==='object'&&!Array.isArray(parsed))saved=parsed;}catch{}
    const fields={...saved};
    for(const field of form.elements){
      const id=webPublishFieldKey(field);
      if(!id||field.disabled||!Object.hasOwn(saved,id))continue;
      const value=saved[id];
      if(field.type==='checkbox'&&typeof value==='boolean')field.checked=value;
      else if(field.type!=='checkbox'&&typeof value==='string')field.value=value;
      else continue;
      fields[id]=value;
    }
    webPublishDraft={key,fields};
    webPublishDraftDirty=false;
    webPublishDraftWritten=true;
    $('#publish-episode-draft-status').textContent=Object.keys(fields).length?'Se recuperó el borrador de publicación de este dispositivo.':'';
  }
  function storeWebPublishDraft(event){
    const field=event.target,id=webPublishFieldKey(field);
    if(!webPublishDraft||!id||field.disabled||!$('#publish-episode-dialog').open)return;
    webPublishDraftDirty=true;
    webPublishDraft.fields[id]=field.type==='checkbox'?field.checked:field.value;
    try{
      localStorage.setItem(webPublishDraft.key,JSON.stringify(webPublishDraft.fields));
      webPublishDraftWritten=true;
      const notice=$('#publish-episode-draft-status');
      if(notice.textContent!=='Borrador guardado en este dispositivo.')notice.textContent='Borrador guardado en este dispositivo.';
    }catch{
      webPublishDraftWritten=false;
      $('#publish-episode-draft-status').textContent='No pude guardar el borrador en este dispositivo.';
    }
  }
  function closePublishEpisodeDialog(){
    if($('#publish-episode-form').dataset.pending==='true')return;
    if(webPublishDraftDirty&&!webPublishDraftWritten&&!window.confirm('No pude guardar el borrador. ¿Cerrar y perder estos cambios?'))return;
    $('#publish-episode-dialog').close();
  }

  const recoveryTools = () => import('/editor-episode-recovery.js?v=20261203-3');
  const santoDomingoToday = () => new Intl.DateTimeFormat('sv-SE', { timeZone:'America/Santo_Domingo' }).format(new Date());

  let webPublishOptions = {};
  const recentInstagramPosts = new Map();
  function rememberInstagramPost(post) {
    if (!/^\d{1,32}$/.test(String(post?.id || ''))) return;
    if (recentInstagramPosts.size >= 160) recentInstagramPosts.delete(recentInstagramPosts.keys().next().value);
    recentInstagramPosts.set(String(post.id),post);
  }
  function matchesInstagramSource(post, id, code) {
    const postCode = instagramPermalinkKey(post?.permalink);
    return Boolean(id ? String(post?.id) === id && (!code || postCode === code) : code && postCode === code);
  }
  async function restoreOriginalInstagramDate(recovery, options, id, code, gaps) {
    const importer = window.MandarinitaInstagramImport;
    if (!importer || !location.origin.startsWith('https://') || (!id && !code)) return;
    const date = $('#publish-episode-date'), note = $('#publish-episode-date-note');
    const dialog = $('#publish-episode-dialog');
    const active = () => dialog.open && webPublishOptions === options && !date.value;
    if (!active()) return;
    note.textContent = 'Buscando la fecha de la publicación original en Instagram…';
    let cursor = '';
    const seen = new Set();
    const started = Date.now();
    try {
      for (let page = 0; page < 8 && active() && Date.now() - started < 12000 && !seen.has(cursor); page++) {
        seen.add(cursor);
        const batch = await importer.list(cursor);
        const posts = Array.isArray(batch.posts) ? batch.posts : [];
        posts.forEach(rememberInstagramPost);
        if (!active()) return;
        const match = posts.find(post => matchesInstagramSource(post,id,code));
        if (match) {
          const numberField = $('#publish-episode-number');
          const guess = !state.instagramSource?.numberNeedsReview && recovery.suggestRecovery(match,gaps);
          if (guess && !numberField.value) {
            numberField.value = guess.number;
            $('#publish-episode-number-note').textContent = 'Sugerido a partir de la publicación original. Confírmalo antes de publicar.';
          }
          const original = recovery.santoDomingoDate(match.publishedAt);
          if (original) {
            date.value = original;
            note.textContent = 'Fecha verificada en la publicación original de Instagram.';
            updateRetirementDateMinimum('#publish-episode-date','#publish-episode-unpublish-date');
            return;
          }
          break;
        }
        cursor = batch.nextCursor;
        if (!cursor) break;
      }
    } catch { /* Keep the field blank if the original date cannot be verified. */ }
    if (active()) note.textContent = 'No pude verificar la fecha. Revisa la publicación original antes de continuar.';
  }
  function publicationBannerIsNew() {
    const date = $('#publish-episode-date').value;
    return !webPublishOptions.historical && !state.publishedEpisodeId && Boolean(date && date >= santoDomingoToday());
  }
  function suggestBannerCopy(panel, title) {
    const normalize=value=>String(value||'').trim().replace(/\s+/g,' ');
    const titleKey=normalize(title).toLocaleLowerCase('es').replace(/[.!?¡¿«»]/g,'');
    const candidates=[];
    for(const item of panel?.items||[]){
      if(item.type!=='bubble'||!['dialogue','narration','shout'].includes(item.kind||'dialogue')||item.hidden||item.visible===false)continue;
      const text=normalize(item.text);
      if(!text)continue;
      const sentences=typeof Intl.Segmenter==='function'
        ? Array.from(new Intl.Segmenter('es',{granularity:'sentence'}).segment(text),segment=>segment.segment.trim())
        : (text.match(/[^.!?]+[.!?]*/g)||[]).map(value=>value.trim());
      for(const sentence of sentences){
        if(sentence.length<22||sentence.length>150||sentence.split(/\s+/).length<5||/^(sí|no|bueno|ajá)[,.:!]/i.test(sentence)
          ||/https?:|#\w|@\w/i.test(sentence)||normalize(sentence).toLocaleLowerCase('es').replace(/[.!?¡¿«»]/g,'')===titleKey)continue;
        candidates.push(sentence);
      }
    }
    const line=candidates.find(value=>value.endsWith('?'))||candidates[0];
    return line?'«'+line+'»':'';
  }
  const publicationKind = () => $('#publish-kind').value === 'publication' ? 'publication' : 'episode';
  function syncPublicationKind() {
    const post=publicationKind()==='publication';
    const field=$('#publish-episode-number');
    $('#publish-number-field').hidden=post;
    field.disabled=post; field.required=!post;
    $('#publish-kind-note').textContent=post?'Frases, reflexiones, ilustraciones y anuncios. Se muestran en Gajitos, sin consumir un número.':'Los episodios conservan la numeración del archivo.';
    const flag=$('#publish-episode-create-banner');
    flag.disabled=post||webPublishOptions.previewOnly===true;
    $('#publish-home-banner-option').style.display=flag.disabled?'none':'';
    if(post)flag.checked=false;
    $('#publish-episode-help').textContent=webPublishOptions.previewOnly?'Revisión privada; nada será publicado.':post?'Se mostrará en Gajitos, separado de los episodios.':'Revisa los datos del episodio antes de publicarlo en mandarinita.art.';
    $('#publish-episode-submit').textContent=webPublishOptions.previewOnly?(webPublishOptions.instagram?'Continuar a Instagram':'Terminar revisión web'):webPublishOptions.instagram?'Publicar en la web y continuar':state.publishedEpisodeId?'Actualizar publicación':post?'Publicar sin número':'Publicar episodio';
    $('#publish-episode-title').textContent=webPublishOptions.previewOnly?'Revisión web de prueba':post?'Publicar sin número':'Publicar episodio';
    refreshPublicationBannerLabel();
  }
  function refreshPublicationBannerLabel() {
    const isNew = publicationBannerIsNew();
    const type = isNew ? 'Nuevo episodio' : 'Episodio destacado';
    $('#publish-home-banner-title').textContent = 'Publicar también un banner en la portada';
    $('#publish-home-banner-help').textContent = 'Dirá «' + type + '» y mostrará la primera viñeta.';
    const flag=$('#publish-episode-create-banner'),copy=$('#publish-banner-copy');
    copy.hidden=flag.disabled||!flag.checked;
    copy.disabled=copy.hidden;
  }
  async function openPublishEpisodeDialog(options = {}) {
    if (archiveArtId()) { toast('Este borrador solo puede actualizar el arte de su episodio original.'); return; }
    webPublishOptions = options;
    const previewOnly = options.previewOnly === true;
    const kindField=$('#publish-kind');
    kindField.disabled=Boolean(state.publishedEpisodeId);
    kindField.value=state.publicationKind || options.publicationKind || (state.publishedEpisodeId?'episode':state.contentType==='episode'?'episode':'publication');
    $('#publish-episode-number').disabled=false; $('#publish-episode-number').required=true;
    $('#export-preview-dialog').close();
    const form = $('#publish-episode-form');
    const status = $('#publish-episode-status');
    status.textContent = '';
    $('#publish-episode-title').textContent = previewOnly ? 'Revisión web de prueba' : 'Publicar episodio';
    $('#publish-episode-help').textContent = previewOnly
      ? 'Esta es una revisión privada. El episodio no se publicará ni se programará en la web.'
      : 'Revisa los datos del episodio antes de publicarlo en mandarinita.art.';
    $('#publish-episode-title-es').value = state.title || '';
    $('#publish-episode-title-en').value = state.episodeTitleEn || '';
    const today = santoDomingoToday();
    let catalog, recovery;
    try {
      [catalog, recovery] = await Promise.all([
        fetch(previewOnly && location.origin !== 'https://mandarinita.art' ? '/episodes.json' : '/api/editor/episodes', { credentials: 'same-origin', cache: 'no-store' })
          .then(async response => {
            const result = await response.json().catch(() => ({}));
            if (!response.ok || !Array.isArray(result.episodes)) throw new Error(result.error || 'No pude consultar el catálogo de episodios.');
            return result;
          }),
        recoveryTools()
      ]);
    } catch (error) { toast(error instanceof Error ? error.message : 'No pude consultar el catálogo de episodios.'); return; }
    const placeholders = catalog.recoveryPlaceholders || catalog.episodes.filter(recovery.isRecoveryPlaceholder);
    const records = catalog.episodes.filter(entry => !recovery.isRecoveryPlaceholder(entry));
    const maxEpisode = Math.max(0, ...records.map(entry => recovery.episodeNumberOf(entry.episodeNumber) || 0));
    const gaps = recovery.historicalGaps(records,placeholders,today);
    const imported = recovery.isInstagramRecovery(state);
    const mediaId = /^ig-(\d{1,32})$/.exec(state.projectId || '')?.[1]
      || (/^\d{1,32}$/.test(state.instagramSource?.mediaId || '') ? String(state.instagramSource.mediaId) : '');
    const originalCode = instagramPermalinkKey(state.instagramSource?.permalink) || (imported
      ? (state.editorialMetadata?.externalLinks || []).map(link => instagramPermalinkKey(link?.url)).find(Boolean) : '');
    const remembered = [...recentInstagramPosts.values()].find(post => matchesInstagramSource(post,mediaId,originalCode));
    const caption = state.instagramSource?.caption?.trim() || remembered?.caption?.trim() || state.title;
    const guessed = !state.instagramSource?.numberNeedsReview ? recovery.suggestRecovery({caption},gaps) : null;
    const historical = imported || Boolean(guessed);
    webPublishOptions = {...options,historical,imported};
    const original = historical ? (recovery.santoDomingoDate(state.instagramSource?.publishedAt) || recovery.santoDomingoDate(remembered?.publishedAt)) : '';
    const currentPublication = Boolean(state.publishedEpisodeId);
    const numberField = $('#publish-episode-number');
    const dateField = $('#publish-episode-date');
    numberField.value = (currentPublication ? state.episodeNumber : null) || (historical ? guessed?.number || '' : state.episodeNumber || maxEpisode + 1);
    dateField.value = (currentPublication ? state.publishedAt : null) || (historical ? original : state.publishedAt || today);
    $('#publish-episode-number-note').textContent = !historical ? 'Se sugiere el siguiente número disponible; puedes cambiarlo.'
      : currentPublication ? 'Usa el número guardado en la publicación web.'
      : guessed?.reason === 'number' ? 'Número identificado en el texto. Confírmalo antes de publicar.'
      : guessed ? 'Sugerido por el título del episodio que falta. Confírmalo antes de publicar.'
      : 'No encontré un número claro. Escribe el original; no se usará el siguiente.';
    $('#publish-episode-date-note').textContent = !historical ? ''
      : currentPublication ? 'Fecha guardada en la web.' : original
      ? 'Fecha original de Instagram, en horario de Santo Domingo.'
      : 'No encontré la fecha original. Escríbela antes de publicar.';
    $('#publish-episode-unpublish-date').value = state.unpublishAt || '';
    $('#publish-episode-time').value = state.publishTime || '';
    $('#publish-episode-unpublish-time').value = state.unpublishTime || '';
    updateRetirementDateMinimum('#publish-episode-date','#publish-episode-unpublish-date');
    const inferred = episodeCanvasMetadata();
    const saved = state.editorialMetadata || {};
    const instagramSource = state.instagramSource?.permalink;
    const sourceLinks = Array.isArray(saved.externalLinks) ? saved.externalLinks.slice() : [];
    if (instagramPermalinkKey(instagramSource) && !sourceLinks.some(link => link.url === instagramSource)) {
      sourceLinks.push({label:'Publicación original en Instagram',url:instagramSource});
    }
    const characterNames = saved.characters ? await characterNamesFromIds(saved.characters) : inferred.characters;
    $('#publish-characters').value = characterNames.join(', ');
    $('#publish-objects').value = (saved.objects || inferred.objects).join(', ');
    $('#publish-themes').value = (saved.themes || []).join(', ');
    $('#publish-colors').value = (saved.colors || inferred.colors).join(', ');
    $('#publish-search-terms').value = (saved.searchTerms || inferred.searchTerms).join(', ');
    $('#publish-spoken-text').value = saved.spokenText || inferred.spokenText;
    $('#publish-external-links').value = externalLinksText(sourceLinks);
    const descriptions = $('#publish-panel-descriptions');
    descriptions.replaceChildren();
    const webPanels=panelsForDestination('web');
    if(!webPanels.some(({panel})=>!isClosingPanel(panel))){toast('Añade una viñeta antes de publicar el cierre.');return;}
    $('#publish-closing-note').textContent=webPanels.some(({panel})=>isClosingPanel(panel))?'El cierre se incluye al final de la publicación web.':'La publicación web no incluye el cierre.';
    $('#publish-closing-note').hidden=!getClosingPanel();
    webPanels.forEach(({panel}, index) => {
      const card = document.createElement('section');
      card.className = 'publish-panel-description';
      const heading = document.createElement('h3');
      heading.textContent = isClosingPanel(panel)?'Cierre':`Viñeta ${index + 1}`;
      card.append(heading);
      for (const [language, label] of [['es', 'Descripción en español'], ['en', 'Description in English']]) {
        const fieldLabel = document.createElement('label');
        fieldLabel.textContent = label;
        const textarea = document.createElement('textarea');
        textarea.name = `alt-${language}-${index + 1}`;
        if(panel.id)textarea.dataset.publicationDraftKey=`alt-${language}-panel-${panel.id}`;
        textarea.required = true;
        textarea.minLength = 8;
        textarea.maxLength = 300;
        textarea.value = panel.alt?.[language] || suggestedPanelAlt(panel, index, language, null, state.title || 'Sin título');
        fieldLabel.append(textarea);
        card.append(fieldLabel);
      }
      descriptions.append(card);
    });
    form.dataset.pending = 'false';
    $('#publish-home-banner-option').style.display = previewOnly ? 'none' : '';
    $('#publish-episode-create-banner').disabled = previewOnly;
    $('#publish-episode-create-banner').checked = !previewOnly && !historical;
    // Enable these fields while restoring their draft even if the checkbox was
    // previously off. The visibility and disabled state are applied afterward.
    $('#publish-banner-copy').disabled=false;
    const openingPanel=panelsForDestination('web').find(({panel})=>!isClosingPanel(panel))?.panel;
    $('#publish-banner-copy-es').value=historical?'':suggestBannerCopy(openingPanel,state.title);
    $('#publish-banner-copy-en').value='';
    $('#publish-episode-time').disabled = false;
    $('#publish-episode-unpublish-time').disabled = false;
    loadWebPublishDraft(form);
    if(state.publishedEpisodeId)kindField.value=state.publicationKind||'episode';
    else if(options.publicationKind)kindField.value=options.publicationKind;
    syncPublicationKind();
    updateRetirementDateMinimum('#publish-episode-date','#publish-episode-unpublish-date');
    refreshPublicationBannerLabel();
    $('#publish-episode-submit').disabled = false;
    syncPublicationKind();
    $('#publish-episode-dialog').showModal();
    if (imported && !currentPublication && !dateField.value && (mediaId || originalCode) && location.origin === 'https://mandarinita.art') {
      void restoreOriginalInstagramDate(recovery,webPublishOptions,mediaId,originalCode,gaps);
    }
  }

  // Web delivery may use smaller previews, but the signed PNG is still the
  // authoritative release and download. Unsupported encoders are simply skipped.
  async function makeResponsivePanelPreviews(source) {
    if(typeof createImageBitmap!=='function'||!(source instanceof Blob))return [];
    let bitmap;
    try {
      bitmap=await createImageBitmap(source);
      const tiny=document.createElement('canvas');tiny.width=tiny.height=1;
      const supported=[];
      for(const [format,mime,quality] of [['webp','image/webp',.92],['avif','image/avif',.90]]){
        const probe=await new Promise(resolve=>{try{tiny.toBlob(resolve,mime,quality);}catch{resolve(null);}});
        if(probe?.type===mime)supported.push({format,mime,quality});
      }
      const previews=[];
      for(const width of [480,720,1080]){
        if(width>bitmap.width)continue; // No upscaling: keep the original resolution.
        const height=Math.max(1,Math.round(bitmap.height*width/bitmap.width));
        const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
        const ctx=canvas.getContext('2d');if(!ctx)continue;
        ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
        ctx.drawImage(bitmap,0,0,width,height);
        for(const {format,mime,quality} of supported){
          const blob=await new Promise(resolve=>{try{canvas.toBlob(resolve,mime,quality);}catch{resolve(null);}});
          if(blob?.type===mime&&blob.size>=24&&blob.size<=1024*1024&&blob.size<source.size)previews.push({format,width,height,blob});
        }
        canvas.width=canvas.height=1;
      }
      return previews;
    }catch{return [];}
    finally{bitmap?.close?.();}
  }

  async function submitEpisodePublication(event) {
    event.preventDefault();
    const form = event.currentTarget;
    if (form.dataset.pending === 'true' || !form.reportValidity()) return;
    const options = webPublishOptions;
    const kind=publicationKind(),post=kind==='publication';
    const titleEs = $('#publish-episode-title-es').value.trim();
    const titleEn = $('#publish-episode-title-en').value.trim();
    if ([titleEs, titleEn].some(title => !title || /^(episodio nuevo|episodio sin título|nuevo episodio|untitled|new episode)$/i.test(title))) {
      $('#publish-episode-status').textContent = 'Escribe un título en español y otro en inglés antes de continuar.';
      return;
    }
    if (options.previewOnly) {
      if (options.instagram) {
        $('#publish-episode-dialog').close();
        openInstagramAfterWeb(options.instagram, { title: titleEs, episodeNumber: post?null:Number($('#publish-episode-number').value),publicationKind:kind }, true);
      } else {
        $('#publish-episode-status').textContent = post?'Revisión lista: Gajitos, sin número de episodio. No se publicó nada.':'Revisión web lista. No se publicó nada.';
      }
      return;
    }
    if (location.origin !== 'https://mandarinita.art') return;
    const date = $('#publish-episode-date').value;
    const chosenTime = $('#publish-episode-time').value || null;
    const scheduleLabel = date + (chosenTime ? ' a las ' + chosenTime + ' (Santo Domingo)' : '');
    const number = post?null:Number($('#publish-episode-number').value);
    const displayNumber=post?'la publicación sin número':`el #${number}`;
    const action = webMoment(date,chosenTime) > santoDomingoMinute() ? `¿Programar ${displayNumber}, «${titleEs}», en mandarinita.art para el ${scheduleLabel}?`
      : `¿Publicar ahora ${displayNumber}, «${titleEs}», en mandarinita.art con fecha ${date}?`;
    const isNewBanner = publicationBannerIsNew();
    const createBanner=!post&&$('#publish-episode-create-banner').checked;
    const descriptionEs=$('#publish-banner-copy-es').value.trim(),descriptionEn=$('#publish-banner-copy-en').value.trim();
    const banner = createBanner
      ? ' También se activará un banner en la portada: «' + (isNewBanner ? 'Nuevo episodio' : 'Episodio destacado') + '».' : '';
    if (!window.confirm(action + banner + ' Este paso no es una prueba.')) return;
    form.dataset.pending = 'true';
    const submit = $('#publish-episode-submit');
    const status = $('#publish-episode-status');
    submit.disabled = true;
    $('#publish-episode-close').disabled = true;
    $('#publish-episode-cancel').disabled = true;
    submit.textContent = 'Preparando viñetas…';
    status.textContent = 'Subiendo el contenido al sitio. No cierres esta ventana todavía.';
    try {
      const episodeNumber = number;
      const publishedAt = $('#publish-episode-date').value;
      const unpublishAt = $('#publish-episode-unpublish-date').value || null;
      const publishTime = chosenTime;
      const unpublishTime = unpublishAt ? $('#publish-episode-unpublish-time').value || null : null;
      const title = { es: titleEs, en: titleEn };
      const idValue = state.publishedEpisodeId || `ep-${String(state.projectId || '').replace(/[^a-zA-Z0-9_-]/g, '')}`;
      const resolvedCharacters = await characterIdsFromNames($('#publish-characters').value);
      const editorialMetadata = {
        characters: resolvedCharacters.ids,
        objects: splitEditorialList($('#publish-objects').value),
        themes: splitEditorialList($('#publish-themes').value),
        colors: splitEditorialList($('#publish-colors').value),
        searchTerms: [...new Set(splitEditorialList($('#publish-search-terms').value).concat(resolvedCharacters.unknown))],
        spokenText: $('#publish-spoken-text').value.trim(),
        externalLinks: parseExternalLinks($('#publish-external-links').value)
      };
      const webPanels=panelsForDestination('web');
      const panels = webPanels.map(({panel}, index) => ({
        order: index + 1,
        alt: {
          es: form.elements.namedItem(`alt-es-${index + 1}`).value.trim(),
          en: form.elements.namedItem(`alt-en-${index + 1}`).value.trim()
        }
      }));
      const payload = new FormData();
      payload.append('metadata', JSON.stringify({ id: idValue, projectId: state.projectId, publicationKind:kind, episodeNumber, publishedAt, unpublishAt, publishTime, unpublishTime, title, recoveredFromInstagram: options.imported === true, exportTemplate: state.exportStyle || DEFAULT_EXPORT_STYLE, metadata: editorialMetadata, panels }));
      for (const [index, entry] of webPanels.entries()) {
        const image = await renderPanelPng(entry.panel, entry.index);
        payload.append(`panel-${index + 1}`, image, `${post?'publicacion':'episodio-'+episodeNumber}-vineta-${index + 1}.png`);
        if(index===0){
          // Only the featured/default panel needs eager derivatives; other panels remain original.
          for(const {format,width,blob} of await makeResponsivePanelPreviews(image))payload.append(`preview-1-${width}-${format}`,blob,`portada-${width}.${format}`);
          const cover=await makeSocialEpisodeCover(image).catch(()=>null);
          if(cover)payload.append('share-cover',cover,'portada.jpg');
        }
        submit.textContent = `Subiendo viñeta ${index + 1} de ${webPanels.length}…`;
      }
      const response = await fetch('/api/published-episodes', { method: 'POST', credentials: 'same-origin', body: payload });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'No se pudo publicar el episodio.');
      state.publishedEpisodeId = idValue;
      state.episodeNumber = episodeNumber;
      state.publicationKind=kind;
      state.title = title.es;
      state.publishedAt = publishedAt;
      state.unpublishAt = unpublishAt;
      state.publishTime = publishTime;
      state.unpublishTime = unpublishTime;
      state.editorialMetadata = editorialMetadata;
      state.episodeTitleEn = title.en;
      state.status = result.scheduled ? 'scheduled' : 'published';
      webPublicationByProject.set(state.projectId,{
        sourceType:'editor',id:idValue,projectId:state.projectId,type:post?'publication':'comic',episodeNumber,publishedAt,unpublishAt,title,status:state.status,publishTime,unpublishTime
      });
      try{if(webPublishDraft)localStorage.removeItem(webPublishDraft.key);}catch{}
      webPublishDraft=null;
      autosave();
      $('#publish-episode-dialog').close();
      $('#publish-episode-close').disabled = false;
      $('#publish-episode-cancel').disabled = false;
      const archiveUrl = `${location.origin}/${post?'publicaciones':'episodios'}.html`;
      let bannerNotice = '';
      if (createBanner) {
        try {
          const bannerResponse = await fetch('/api/admin/banners', {
            method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ episodeBanner: { episodeId: idValue, copyVersion: 1, descriptionEs, descriptionEn, isNew: isNewBanner } })
          });
          const bannerResult = await bannerResponse.json().catch(() => ({}));
          if (!bannerResponse.ok) throw new Error(bannerResult.error || 'No se pudo crear el banner.');
          bannerNotice = bannerResult.created ? ' También se publicó su banner en la portada.' : ' Este episodio ya tenía un banner en la portada.';
        } catch (error) {
          bannerNotice = ` El episodio sí se publicó, pero no se pudo crear su banner: ${error instanceof Error ? error.message : 'inténtalo desde Sitio web'}`;
        }
      }
      toast((result.scheduled ? `${post?'Publicación sin número':'Episodio '+episodeNumber} programada para ${scheduleLabel}. Se mostrará en ${archiveUrl}.` : `${post?'Publicación sin número':'Episodio '+episodeNumber} disponible en ${archiveUrl}.`) + bannerNotice);
      if (!$('#published-episodes-section').hidden) loadPublishedEpisodes();
      if (options.instagram) openInstagramAfterWeb(options.instagram, { title: title.es, episodeNumber, publicationKind:kind, webScheduled: Boolean(result.scheduled) }, false);
    } catch (error) {
      status.textContent = error instanceof Error ? error.message : 'No se pudo publicar. El borrador sigue guardado.';
      form.dataset.pending = 'false';
      submit.disabled = false;
      $('#publish-episode-close').disabled = false;
      $('#publish-episode-cancel').disabled = false;
      syncPublicationKind();
    }
  }

  function showHomeSection(section) {
    lastHomeSection = section;
    const published = section === 'published';
    $('#home-heading').hidden = published;
    $('#project-list').hidden = published;
    $('#home-footnote').hidden = published;
    $('#published-episodes-section').hidden = !published;
    $('#show-drafts').classList.toggle('active', !published);
    $('#show-published-episodes').classList.toggle('active', published);
    if (published) { $('#show-published-episodes').setAttribute('aria-current', 'page'); $('#show-drafts').removeAttribute('aria-current'); }
    else { $('#show-drafts').setAttribute('aria-current', 'page'); $('#show-published-episodes').removeAttribute('aria-current'); }
    $('.home-actions').hidden = published;
    if (published) loadPublishedEpisodes();
    else void checkDraftPublications();
  }

  let showArchivedPublications = false;
  let publishedListRequest = 0;
  async function loadPublishedEpisodes() {
    const currentRequest = ++publishedListRequest;
    const archived = showArchivedPublications;
    const status = $('#published-episode-list-status');
    status.textContent = 'Cargando catálogo…';
    try {
      const response = await fetch('/api/editor/episodes' + (archived ? '?archived=1' : ''), { credentials: 'same-origin', cache: 'no-store' });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'No pude cargar los episodios.');
      if (currentRequest !== publishedListRequest) return;
      publishedEpisodeRecords = Array.isArray(result.episodes) ? result.episodes : [];
      if (!archived) refreshDraftPublicationIndex(publishedEpisodeRecords);
      renderPublishedEpisodes();
    } catch (error) {
      if (currentRequest === publishedListRequest) status.textContent = error instanceof Error ? error.message : 'No pude cargar el catálogo. Vuelve a intentarlo.';
    }
  }

  function renderPublishedEpisodes() {
    const list = $('#published-episode-list');
    const query = String($('#published-episode-search').value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es').trim();
    const selectedStatus = $('#published-episode-status-filter').value;
    const selectedKind = $('#published-episode-kind-filter').value;
    const filtered = publishedEpisodeRecords.filter(entry => {
      if(selectedKind!=='all'&&(entry.type==='publication'?'publication':'episode')!==selectedKind)return false;
      if (selectedStatus !== 'all' && entry.status !== selectedStatus) return false;
      const search = [entry.episodeNumber, entry.title?.es, entry.title?.en, entry.status, entry.publishedAt, entry.unpublishAt, entry.characters, entry.objects, entry.themes, entry.colors, entry.searchTerms, entry.spokenText, entry.externalLinks?.map(link => `${link.label} ${link.url}`)].flat(2).join(' ').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es');
      return !query || search.includes(query);
    });
    list.replaceChildren();
    $('#published-episode-list-status').textContent = `${filtered.length} de ${publishedEpisodeRecords.length} publicaciones · Puedes buscar por personaje, color, tema, frase o número.`;
    if (!filtered.length) {
      const empty = document.createElement('div'); empty.className = 'published-episode-empty';
      empty.textContent = publishedEpisodeRecords.length ? 'No encontré episodios con esa búsqueda.' : showArchivedPublications ? 'No hay publicaciones archivadas.' : 'No hay episodios en el catálogo. Comprueba la sesión y actualiza.';
      list.append(empty); return;
    }
    for (const entry of filtered) {
      const card = document.createElement('article'); card.className = 'published-episode-card';
      const thumb = document.createElement('div'); thumb.className = 'published-episode-thumb'; thumb.setAttribute('aria-hidden','true');
      const showCoverPlaceholder = () => { thumb.innerHTML = svgIcon('image'); };
      if (!entry.thumbnail) showCoverPlaceholder();
      else {
        const image = document.createElement('img');
        image.alt = ''; image.loading = 'lazy'; image.decoding = 'async';
        image.addEventListener('error', showCoverPlaceholder, {once:true});
        image.src = entry.thumbnail; thumb.append(image);
      }
      const copy = document.createElement('div'); copy.className = 'published-episode-copy';
      const title = document.createElement('strong'); title.textContent = entry.type==='publication'?`Gajitos · ${entry.title?.es || 'Sin título'}`:`#${entry.episodeNumber || '—'} · ${entry.title?.es || 'Episodio sin título'}`;
      const status = document.createElement('small');
      const labels = { published: 'Publicado', scheduled: 'Programado', unpublished: 'No publicado' };
      status.textContent = `${labels[entry.status] || entry.status} · ${entry.panelCount} viñetas${entry.publishedAt ? ` · ${entry.publishedAt}${entry.publishTime?' '+entry.publishTime:''}` : ''}${entry.unpublishAt ? ` → ${entry.unpublishAt}${entry.unpublishTime?' '+entry.unpublishTime:''}` : ''} · ${entry.sourceType === 'editor' ? 'Del editor' : 'Catálogo existente'}`;
      const tags = document.createElement('div'); tags.className = 'published-episode-meta';
      for (const value of [...(entry.characters || []), ...(entry.themes || []), ...(entry.colors || [])].slice(0, 6)) { const tag = document.createElement('span'); tag.textContent = value; tags.append(tag); }
      copy.append(title, status); if (tags.childElementCount) copy.append(tags);
      const button = document.createElement('button'); button.type = 'button'; button.className = 'button'; button.textContent = 'Administrar'; button.onclick = () => openManagePublishedEpisode(entry);
      const actions = document.createElement('div'); actions.className = 'published-episode-actions';
      if (entry.sourceType === 'editor' && validProjectId(entry.projectId)) {
        const edit = document.createElement('button'); edit.type = 'button'; edit.className = 'button';
        edit.textContent = 'Abrir en el Taller';
        edit.setAttribute('aria-label','Abrir en el Taller '+(entry.type==='publication'?entry.title?.es:'el episodio '+entry.episodeNumber));
        edit.onclick = () => openProject(entry.projectId,entry);
        actions.append(edit);
      } else if (entry.sourceType === 'catalog' && entry.type === 'comic' && entry.status === 'published') {
        const edit = document.createElement('button'); edit.type = 'button'; edit.className = 'button';
        edit.textContent = 'Abrir para retocar';
        edit.setAttribute('aria-label','Abrir para retocar el episodio ' + entry.episodeNumber);
        edit.onclick = () => openEpisodeFromReader(entry.id);
        actions.append(edit);
      }
      if (!entry.archiveListHidden) actions.append(button);
      if (entry.canArchive) {
        const archive = document.createElement('button'); archive.type = 'button'; archive.className = 'button';
        archive.textContent = entry.archiveListHidden ? 'Volver a mostrar' : 'Archivar';
        archive.setAttribute('aria-label', `${archive.textContent} episodio ${entry.episodeNumber}`);
        archive.onclick = () => archivePublication(entry, archive);
        actions.append(archive);
      }
      card.append(thumb, copy, actions); list.append(card);
    }
  }

  async function archivePublication(entry, button) {
    const archive = !entry.archiveListHidden;
    if (archive && !window.confirm(`¿Archivar el registro de ${entry.type==='publication'?entry.title?.es:'episodio '+entry.episodeNumber}? Sale de esta lista y no borra el borrador.`)) return;
    button.disabled = true;
    try {
      const response = await fetch('/api/editor/episodes', { method:'PATCH', credentials:'same-origin',
        headers:{'Content-Type':'application/json'}, body:JSON.stringify({id:entry.id,archiveListHidden:archive}) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'No se pudo actualizar el archivo.');
      await loadPublishedEpisodes();
      $('#show-archived-publications').focus();
      toast(archive ? 'Registro archivado. Tu borrador sigue intacto.' : 'Registro de nuevo en la lista. No se publicó nada.');
    } catch (error) {
      $('#published-episode-list-status').textContent = error.message;
      button.disabled = false;
    }
  }

  async function openManagePublishedEpisode(entry) {
    const form = $('#manage-published-episode-form');
    $('#manage-published-episode-id').value = entry.id;
    $('#manage-published-episode-title').textContent = entry.type==='publication'?'Publicación sin número':`Episodio ${entry.episodeNumber || ''}`;
    $('#manage-number-field').hidden=entry.type==='publication';
    $('#manage-episode-number').disabled=entry.type==='publication';
    $('#manage-episode-number').required=entry.type!=='publication';
    $('#manage-episode-number').value = entry.episodeNumber || '';
    $('#manage-episode-status').value = entry.status || 'published';
    $('#manage-episode-title-es').value = entry.title?.es || '';
    $('#manage-episode-title-en').value = entry.title?.en || '';
    $('#manage-episode-date').value = entry.publishedAt || '';
    $('#manage-episode-unpublish-date').value = entry.unpublishAt || '';
    $('#manage-episode-time').value = entry.publishTime || '';
    $('#manage-episode-unpublish-time').value = entry.unpublishTime || '';
    $$('.manage-episode-hour').forEach(label=>label.hidden=entry.sourceType!=='editor');
    updateRetirementDateMinimum('#manage-episode-date','#manage-episode-unpublish-date');
    $('#manage-episode-characters').value = (await characterNamesFromIds(entry.characters || [])).join(', ');
    $('#manage-episode-objects').value = (entry.objects || []).join(', ');
    $('#manage-episode-themes').value = (entry.themes || []).join(', ');
    $('#manage-episode-colors').value = (entry.colors || []).join(', ');
    $('#manage-episode-search-terms').value = (entry.searchTerms || []).join(', ');
    $('#manage-episode-spoken-text').value = entry.spokenText || '';
    $('#manage-episode-external-links').value = externalLinksText(entry.externalLinks || []);
    $('#manage-published-episode-status').textContent = '';
    form.dataset.pending = 'false';
    $('#manage-published-episode-save').disabled = false;
    $('#manage-published-episode-close').disabled = false;
    $('#manage-published-episode-cancel').disabled = false;
    $('#manage-published-episode-dialog').showModal();
  }

  async function saveManagedEpisode(event) {
    event.preventDefault();
    const form = event.currentTarget;
    if (form.dataset.pending === 'true' || !form.reportValidity()) return;
    form.dataset.pending = 'true';
    const button = $('#manage-published-episode-save');
    const status = $('#manage-published-episode-status');
    button.disabled = true; $('#manage-published-episode-close').disabled = true; $('#manage-published-episode-cancel').disabled = true; status.textContent = 'Guardando…';
    try {
      const characters = await characterIdsFromNames($('#manage-episode-characters').value);
      const payload = {
        id: $('#manage-published-episode-id').value,
        episodeNumber: $('#manage-episode-number').disabled?null:Number($('#manage-episode-number').value),
        title: { es: $('#manage-episode-title-es').value.trim(), en: $('#manage-episode-title-en').value.trim() },
        status: $('#manage-episode-status').value,
        publishedAt: $('#manage-episode-date').value,
        unpublishAt: $('#manage-episode-unpublish-date').value || null,
        publishTime: $('#manage-episode-time').disabled ? null : $('#manage-episode-time').value || null,
        unpublishTime: $('#manage-episode-unpublish-time').disabled ? null : $('#manage-episode-unpublish-time').value || null,
        metadata: {
          characters: characters.ids, objects: splitEditorialList($('#manage-episode-objects').value),
          themes: splitEditorialList($('#manage-episode-themes').value), colors: splitEditorialList($('#manage-episode-colors').value),
          searchTerms: [...new Set(splitEditorialList($('#manage-episode-search-terms').value).concat(characters.unknown))],
          spokenText: $('#manage-episode-spoken-text').value.trim(), externalLinks: parseExternalLinks($('#manage-episode-external-links').value)
        }
      };
      const response = await fetch('/api/editor/episodes', { method: 'PATCH', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'No se pudieron guardar los cambios.');
      $('#manage-published-episode-dialog').close();
      await loadPublishedEpisodes();
      toast(payload.status === 'unpublished' ? 'Publicación retirada de la web.' : 'Cambios guardados.');
    } catch (error) {
      status.textContent = error instanceof Error ? error.message : 'No se pudieron guardar los cambios.';
      form.dataset.pending = 'false'; button.disabled = false; $('#manage-published-episode-close').disabled = false; $('#manage-published-episode-cancel').disabled = false;
    }
  }

  const archiveArtId = () => isArchiveProject(state?.projectId) ? 'ep-' + state.projectId.slice(8) : null;
  let previewArchiveArtwork = null;
  async function archiveArtSources(idValue) {
    const payload = await cloudFetch('/episodes.json');
    const entry = payload.episodes?.find(item => item.id === idValue && item.type === 'comic' && item.complete === true);
    if (!entry || !Array.isArray(entry.panels) || !entry.panels.length || entry.panels.length > 20)
      throw new Error('Este episodio no admite la revisión de sus viñetas originales.');
    return Promise.all([...entry.panels].sort((a,b)=>a.order-b.order).map(async (panel, i) => {
      const path = String(panel.sourceSrc || panel.src || '').replace(/^\//,'');
      if (panel.order !== i+1 || !/^assets\/(?:episodes\/[a-zA-Z0-9/_.-]+\.(?:png|jpe?g|webp)|comic-(?:focus|rage)-2019\.webp)$/i.test(path) || path.split('/').includes('..'))
        throw new Error('No pude identificar una viñeta original.');
      const image = await loadImage('/' + path);
      const width=image.naturalWidth,height=image.naturalHeight;
      if (width<1 || height<1 || width>4096 || height>4096)
        throw new Error('Una viñeta original supera el límite de 4096 píxeles. No se renormalizó ni se publicó nada.');
      return {image,width,height,ratio:width/height,src:'/' + path};
    }));
  }
  async function archiveArtPanel(panel,index,source,project) {
    const { width,height,ratio,image } = source;
    const w=Math.min(LOGICAL_WIDTH,project.pageHeight*ratio),h=w/ratio;
    const viewport={x:(LOGICAL_WIDTH-w)/2,y:(project.pageHeight-h)/2,w,h};
    const canvas=await renderPanelPng(panel,index,'image/png',{project,artwork:{width,height,viewport}});
    const reference=document.createElement('canvas'); reference.width=width; reference.height=height;
    const ctx=reference.getContext('2d',{willReadFrequently:true});
    ctx.drawImage(image,0,0,width,height);
    const rendered=canvas.getContext('2d');
    let changed=false;
    for(let y=0;y<height&&!changed;y+=64) {
      const rows=Math.min(64,height-y), a=ctx.getImageData(0,y,width,rows).data, b=rendered.getImageData(0,y,width,rows).data;
      changed=a.some((byte,i)=>byte!==b[i]);
    }
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
    if (!blob) throw new Error('No pude representar la viñeta en su tamaño original.');
    return {blob,changed};
  }
  async function submitArchiveArtwork(action) {
    const preview = previewArchiveArtwork;
    if (!preview || preview.id !== archiveArtId() || !cloudUser || location.origin !== 'https://mandarinita.art' || preview.busy) return;
    const restoring = action === 'restore';
    if (restoring ? !preview.revision : !preview.files.length) return;
    const name = 'episodio ' + preview.number + ' · ' + (preview.title?.es || '');
    const message = restoring ? '¿Restaurar el arte anterior de ' + name + '?'
      : '¿Actualizar el arte público de ' + name + ' con las viñetas de esta vista previa?';
    if (!window.confirm(message + ' El enlace, número y fecha se mantienen. No se publicará en Instagram.')) return;
    const button = $('#publish-episode'), restore = $('#restore-archive-art'), status = $('#archive-art-status');
    preview.busy = true; button.disabled = true; restore.disabled = true; status.textContent = 'Guardando…';
    try {
      const form = new FormData();
      form.set('confirmedId',preview.id); form.set('expected',preview.etag || ''); form.set('action',action);
      form.set('baseAssets',JSON.stringify(preview.baseAssets || {}));
      if (!restoring) for (const {order,blob} of preview.files) form.set('panel-' + order,blob,'viñeta-' + order + '.png');
      const response = await fetch('/api/editor/archive-art?id=' + encodeURIComponent(preview.id),{method:'POST',credentials:'same-origin',body:form});
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'No pude actualizar el episodio.');
      const assetsBefore = preview.assets || {};
      Object.assign(preview,result);
      if (state?.projectId === 'archive-' + preview.id.slice(3)) {
        const base = {...(state.archiveArtBase || {})};
        const affected = restoring
          ? Object.keys(assetsBefore).filter(order=>base[order] === assetsBefore[order])
          : preview.files.map(({order})=>order);
        let updated = false;
        for (const order of affected) {
          const next = result.assets?.[order];
          if (next === base[order]) continue;
          if (next) base[order] = next;
          else delete base[order];
          updated = true;
        }
        if (updated) { state.archiveArtBase = base; preview.baseAssets = base; }
        if (restoring && state.archiveWorkspace !== 'baseline') {
          // Keep the former visual work pending after rollback; no layer is replaced.
          archiveCleanSnapshot = null;
        } else if (!restoring && !cloudConflicts.has(state.projectId) && archiveEditableContent(state) === preview.editable) {
          state.archiveWorkspace = 'published';
          setArchiveCleanSnapshot();
        }
        if (!restoring || updated || state.archiveWorkspace !== 'baseline') autosave();
      }
      $('#archive-mark-reviewed').hidden = true;
      preview.matchesPublicArtwork = false;
      restore.hidden = !result.revision;
      status.textContent = restoring ? 'Arte anterior restaurado. Tu borrador sigue intacto.' : 'Arte actualizado en el mismo episodio. El original sigue disponible.';
    } catch (error) { status.textContent = error.message; }
    finally { preview.busy = false; button.disabled = !preview.files.length; restore.disabled = false; }
  }
  async function sameArchivePixels(blob, image) {
    const rendered = await createImageBitmap(blob);
    try {
      if (rendered.width !== image.naturalWidth || rendered.height !== image.naturalHeight) return false;
      const a=document.createElement('canvas'), b=document.createElement('canvas');
      a.width=b.width=rendered.width; a.height=b.height=rendered.height;
      const left=a.getContext('2d',{willReadFrequently:true}), right=b.getContext('2d',{willReadFrequently:true});
      left.drawImage(rendered,0,0); right.drawImage(image,0,0);
      for (let y=0;y<a.height;y+=64) {
        const rows=Math.min(64,a.height-y), local=left.getImageData(0,y,a.width,rows).data, published=right.getImageData(0,y,a.width,rows).data;
        if (local.some((byte,i)=>byte!==published[i])) return false;
      }
      return true;
    } finally { rendered.close(); }
  }
  async function offerArchiveReview(preview, blobs, changed) {
    // For versions saved before a publication receipt existed, asset IDs alone
    // cannot tell whether a layer was changed after publishing. Compare actual pixels.
    try {
      const changedOrders = new Set(changed.map(({order})=>order));
      const {revision,etag} = preview;
      const samePreview = () => preview === previewArchiveArtwork && preview.revision === revision && preview.etag === etag && !preview.busy;
      for (let order=1;order<=preview.count;order++) {
        if (!samePreview()) return;
        if (!preview.assets?.[order]) { if (changedOrders.has(order)) return; continue; }
        if (!changedOrders.has(order)) return;
        const path = '/api/published-episodes/' + encodeURIComponent(preview.id) + '/' + order + '.png?v=' + encodeURIComponent(revision);
        if (!await sameArchivePixels(blobs.get(order-1), await loadImage(path))) return;
      }
      if (!samePreview() || archiveEditableContent(state) !== preview.editable) return;
      preview.matchesPublicArtwork = true;
      $('#archive-mark-reviewed').hidden = false;
      $('#archive-art-status').textContent = 'El arte coincide con lo publicado. Si no hay más cambios por publicar, puedes conservar la copia editable fuera de Mis borradores.';
    } catch { /* Comparison is optional and fails closed; keep the draft visible. */ }
  }
  async function markArchiveReviewed() {
    const preview=previewArchiveArtwork, button=$('#archive-mark-reviewed');
    if (!preview?.matchesPublicArtwork || preview.busy || cloudConflicts.has(state?.projectId) ||
        archiveArtId() !== preview.id || archiveEditableContent(state) !== preview.editable) return;
    if (!window.confirm('¿Quitar esta copia de Mis borradores? Se conservarán las capas y versiones en Episodios publicados, en “Abrir para retocar”.')) return;
    preview.busy=true; button.disabled=true;
    try {
      const latest=await cloudFetch('/api/editor/archive-art?id='+encodeURIComponent(preview.id));
      if (!latest.etag || latest.etag!==preview.etag || preview!==previewArchiveArtwork || archiveEditableContent(state)!==preview.editable)
        throw new Error('La revisión cambió. Vuelve a abrir la vista previa; el borrador no se ocultó.');
      state.archiveWorkspace='published';
      setArchiveCleanSnapshot();
      autosave();
      button.hidden=true;
      $('#archive-art-status').textContent='Copia editable conservada en Episodios publicados.';
    } catch(error) { $('#archive-art-status').textContent=error.message; }
    finally { preview.busy=false; button.disabled=false; }
  }
  let instagramPreviewFiles = [];
  let outputPreviewGeneration=0;
  let instagramPreviewSlug = '';
  const INSTAGRAM_CAROUSEL_MIN = 1;
  const INSTAGRAM_CAROUSEL_MAX = 20;
  function downloadInstagramPreview() {
    if (instagramPreviewFiles.length < INSTAGRAM_CAROUSEL_MIN) return;
    if (instagramPreviewFiles.length === 1) {
      download(new Blob([instagramPreviewFiles[0].data], {type:'image/jpeg'}), `${instagramPreviewSlug}-instagram.jpg`);
      toast('Imagen descargada. No se ha publicado.');
      return;
    }
    download(zipStore(instagramPreviewFiles), `${instagramPreviewSlug}-instagram.zip`);
    toast('Carrusel descargado. No se ha publicado.');
  }

  const META_QA_ORIGIN = 'https://mandarinita-taller-qa.pages.dev';
  function instagramJob() {
    return { projectId: state.projectId, title: state.title, episodeNumber: state.episodeNumber, files: instagramPreviewFiles.slice() };
  }
  function openInstagramAfterWeb(job, values, previewOnly, fromWeb = true) {
    const images = job.files.map(({ data }) => URL.createObjectURL(new Blob([data], { type: 'image/jpeg' })));
    $('#instagram-publisher').addEventListener('close', () => images.forEach(url => URL.revokeObjectURL(url)), { once: true });
    window.MandarinitaInstagramPublisher.open({ ...job, ...values, images, previewOnly, fromWeb });
  }
  function openPublishChannels() {
    if (!window.MandarinitaInstagramPublisher || instagramPreviewFiles.length < 1 || instagramPreviewFiles.length > 8) return;
    $('#publish-channels-note').hidden = location.origin !== META_QA_ORIGIN;
    $('#channel-publication-kind').value=state.publicationKind || (state.publishedEpisodeId||(state.contentType==='episode'&&instagramPreviewFiles.length>1)?'episode':'publication');
    $('#channel-publication-kind').disabled=Boolean(state.publishedEpisodeId);
    $('#publish-channels').showModal();
  }
  function selectPublishChannel(channel) {
    const kind=$('#channel-publication-kind').value;
    const job = {...instagramJob(),publicationKind:kind,episodeNumber:kind==='publication'?null:state.episodeNumber};
    $('#publish-channels').close();
    if (channel === 'instagram') {
      openInstagramAfterWeb(job, {}, location.origin !== 'https://mandarinita.art', false);
    } else if (channel === 'rehearsal' || channel === 'web' || channel === 'both') {
      openPublishEpisodeDialog({ publicationKind:kind, previewOnly: channel === 'rehearsal' || location.origin !== 'https://mandarinita.art', instagram: channel === 'web' ? null : job });
    }
  }
  async function openExportPreview(destination=null) {
    if(state.contentType==='mockup')return openPrintProduct();
    const button=$('#preview-export'),target=$('#export-preview-destination');
    if(button.disabled)return;
    button.disabled=true;target.disabled=true;
    const generation=++outputPreviewGeneration;
    instagramPreviewFiles = [];
    const archiveId = archiveArtId();
    previewArchiveArtwork = null;
    $('#archive-art-status').hidden = !archiveId;
    $('#archive-art-status').textContent = '';
    $('#restore-archive-art').hidden = true;
    $('#archive-mark-reviewed').hidden = true;
    const publish = $('#publish-episode');
    const label = archiveId ? 'Actualizar publicación' : 'Publicar en la web';
    publish.textContent = label; publish.setAttribute('aria-label',label);
    publish.disabled = Boolean(archiveId);
    const carouselDownload = $('#export-preview-instagram');
    carouselDownload.hidden = true;
    const metaButton = $('#export-preview-meta');
    const metaStatus = $('#export-preview-meta-status');
    metaButton.hidden = true;
    metaStatus.hidden = true;
    metaStatus.textContent = '';
    exportPreviewUrls.forEach(url=>URL.revokeObjectURL(url));exportPreviewUrls=[];
    const pages=$('#export-preview-pages');pages.replaceChildren();pages.classList.toggle('export-preview-continuous',$('#export-style').value==='bleed');
    if(!archiveId){state.format=$('#export-preset').value;state.exportStyle=$('#export-style').value||DEFAULT_EXPORT_STYLE;
    state.pageHeight=FORMAT[state.format].logicalHeight;autosave();render();}
    const formatLabel=$('#export-preset').selectedOptions[0]?.textContent.trim()||FORMAT[state.format].label;
    const styleLabel=$('#export-style').selectedOptions[0]?.textContent.trim()||state.exportStyle;
    const instagramPanels=panelsForDestination('instagram');
    const instagram = !archiveId && (state.format === 'portrait' || (state.format === 'square' && instagramPanels.length === 1)) && ['episode','design'].includes(state.contentType || 'episode');
    const previewDestination=archiveId?'web':typeof destination==='string'?destination:(instagram?'instagram':'web');
    const displayPanels=panelsForDestination(previewDestination);
    $('#export-preview-destination-field').hidden=Boolean(archiveId)||!getClosingPanel();
    target.value=previewDestination;
    const canDownloadCarousel = instagram && instagramPanels.some(({panel})=>!isClosingPanel(panel)) && instagramPanels.length >= INSTAGRAM_CAROUSEL_MIN && instagramPanels.length <= INSTAGRAM_CAROUSEL_MAX;
    const formatNote = instagram ? (canDownloadCarousel ? ' · JPG '+FORMAT[state.format].width+' × '+FORMAT[state.format].height+' · No se publica' : ' · Instagram admite de 1 a 20 imágenes') : '';
    instagramPreviewSlug = slugify(state.title || '') || 'episodio';
    const graphic=state.contentType==='design';
    $('#export-preview-template').textContent=graphic?`Formato: ${formatLabel} · Diseño sin marco ni firma añadida`
      : `Formato: ${formatLabel} · Plantilla: ${styleLabel} · ${displayPanels.length} imágenes${formatNote}`;
    const carouselFiles = [], changedArtwork = [];
    try {
      const draft = archiveId ? captureState() : null;
      if (draft) draft.pageHeight = Number(draft.pageHeight) || FORMAT[draft.format].logicalHeight;
      const archiveEditable = draft && archiveEditableContent(draft);
      const sources=archiveId?await archiveArtSources(archiveId):null;
      if (sources && (sources.length !== displayPanels.length || !displayPanels.every(({panel,index},i) => {
        const src=sources[i].src;
        return index===i && (panel.archiveOrder !== undefined || panel.archiveSource !== undefined
          ? panel.archiveOrder===i+1 && panel.archiveSource===src
          : panel.items.some(item=>item.type==='image' && item.locked===true && '/' + String(item.src || '').replace(/^\//,'')===src));
      }))) throw new Error('Mantén las viñetas originales en su misma posición para retocar este episodio. No se publicó nada.');
      const blobs=new Map(), encoding=instagram?'image/jpeg':'image/png';
      const getBlob=async ({panel,index})=>{
        if(!blobs.has(index)){
          const input = sources ? await archiveArtPanel(draft.panels[index],index,sources[index],draft) : null;
          const blob = input?.blob || await renderPanelPng(panel,index,encoding);
          if(input?.changed) changedArtwork.push({order:index+1,blob});
          if(!blob||blob.type!==encoding)throw new Error('No pude generar la vista previa.');
          blobs.set(index,blob);
        }
        return blobs.get(index);
      };
      if(canDownloadCarousel)for(const [index,entry] of instagramPanels.entries()){
        carouselFiles.push({name:`vineta-${String(index+1).padStart(2,'0')}.jpg`,data:new Uint8Array(await (await getBlob(entry)).arrayBuffer())});
      }
      for(const [index,entry] of displayPanels.entries()){
        const blob=await getBlob(entry);
        if(generation!==outputPreviewGeneration)return;
        const url=URL.createObjectURL(blob);exportPreviewUrls.push(url);
        const card=document.createElement('article');card.className='export-preview-page';
        const label=document.createElement('span');label.textContent=isClosingPanel(entry.panel)?'CIERRE':graphic?`DISEÑO ${index+1}`:`VIÑETA ${index+1}`;
        const image=document.createElement('img');image.src=url;image.alt=graphic?`Vista previa del diseño ${index+1}`:`Vista previa final de la viñeta ${index+1}, con la plantilla ${styleLabel}`;
        card.append(label,image);pages.append(card);
      }
    if(generation!==outputPreviewGeneration)return;
    instagramPreviewFiles = carouselFiles;
    carouselDownload.hidden = !canDownloadCarousel;
    carouselDownload.textContent = carouselFiles.length === 1 ? 'Descargar JPG' : 'Descargar carrusel JPG';
    $('#export-preview-instagram-note').hidden = !instagram;
    if (canDownloadCarousel && (location.origin === META_QA_ORIGIN || window.MandarinitaInstagramPublisher?.productionEnabled)) {
      metaButton.hidden = carouselFiles.length > 8;
      if (metaButton.hidden) {
        metaStatus.textContent = 'El publicador de Instagram admite de 1 a 8 imágenes.';
        metaStatus.hidden = false;
      }
    }
    publish.hidden = !metaButton.hidden;
    if(!$('#export-preview-dialog').open)$('#export-preview-dialog').showModal();
    if (archiveId) {
      const note = $('#archive-art-status');
      if (location.origin !== 'https://mandarinita.art' || !cloudUser) {
        note.textContent = 'Modo de revisión: esta vista no actualiza el episodio público.';
      } else {
        try {
          const record = await cloudFetch('/api/editor/archive-art?id=' + encodeURIComponent(archiveId));
          if (generation !== outputPreviewGeneration || record.id !== archiveId) return;
          const files = changedArtwork.sort((a,b)=>a.order-b.order);
          if (generation !== outputPreviewGeneration) return;
          const baseAssets = draft.archiveArtBase || {};
          previewArchiveArtwork = {...record,files,baseAssets,editable:archiveEditable};
          if (record.revision && !isSettledArchive(state.archiveWorkspace) && record.count === displayPanels.length) {
            void offerArchiveReview(previewArchiveArtwork, blobs, files.slice());
          }
          const stale = files.filter(({order})=>(baseAssets[order] || null) !== (record.assets?.[order] || null));
          const exceeded = files.some(({blob})=>blob.size > 16*1024*1024) || files.reduce((sum,{blob})=>sum+blob.size,0) > 80*1024*1024;
          publish.disabled = !files.length || exceeded || stale.length > 0 || record.count !== displayPanels.length;
          if (publish.disabled) previewArchiveArtwork.files=[];
          $('#restore-archive-art').hidden = !record.revision;
          note.textContent = exceeded ? 'El retoque supera 16 MB por viñeta o 80 MB en total. No se publicó nada.'
            : stale.length ? 'La publicación tiene una versión más reciente de las viñetas ' + stale.map(v=>v.order).join(', ') + '. Se conservó tu borrador.'
            : !files.length ? 'Sin retoques para publicar. Las viñetas originales siguen intactas.'
            : record.count !== displayPanels.length ? 'Conserva la cantidad de viñetas del episodio original.'
            : 'Actualizar solo cambia las viñetas retocadas. El episodio conserva su enlace, fecha y datos.';
        } catch (error) {
          if (generation === outputPreviewGeneration) note.textContent = error.message;
        }
      }
    }
    } catch(error) {toast(error instanceof Error?error.message:'No se pudo preparar la vista previa.');}
    finally {button.disabled=false;target.disabled=false;}
  }
  function closeExportPreview() { previewArchiveArtwork=null; outputPreviewGeneration++; instagramPreviewFiles = []; exportPreviewUrls.forEach(url=>URL.revokeObjectURL(url));exportPreviewUrls=[];$('#export-preview-pages').replaceChildren(); }
  function slugify(value) { return String(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }
  function download(blob, filename) { const url = URL.createObjectURL(blob); const anchor = document.createElement('a'); anchor.href = url; anchor.download = filename; anchor.click(); setTimeout(() => URL.revokeObjectURL(url), 2000); }
  function loadImage(src) { return new Promise((resolve, reject) => { const image = new Image(); image.onload = () => resolve(image); image.onerror = reject; image.src = src; }); }
  async function removeFlatBackground(src, tolerance, sampledColor = null) {
    const image = await loadImage(src), width = image.naturalWidth, height = image.naturalHeight, total = width * height;
    if (!width || !height || total > 8_000_000) throw new Error('La imagen supera 8 megapíxeles y puede agotar la memoria del iPad o del navegador. Redúcela y vuelve a importarla.');
    const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('Este navegador no pudo abrir el procesador de imágenes.');
    ctx.drawImage(image, 0, 0, width, height);
    const output = ctx.getImageData(0, 0, width, height), pixels = output.data;
    const stride = Math.max(1, Math.floor(Math.max(width, height) / 64)), points = [];
    for (let x = 0; x < width; x += stride) points.push([x, 0], [x, height - 1]);
    for (let y = 0; y < height; y += stride) points.push([0, y], [width - 1, y]);
    if (points.every(([x, y]) => pixels[(y * width + x) * 4 + 3] === 0)) {
      let hasVisiblePixels = false;
      for (let i = 3; i < pixels.length; i += 4) if (pixels[i]) { hasVisiblePixels = true; break; }
      return { removed: 0, total, alreadyTransparent: hasVisiblePixels, emptyImage: !hasVisiblePixels };
    }
    const samples = points.map(([x, y]) => { const i = (y * width + x) * 4; return { alpha: pixels[i + 3], color: [pixels[i], pixels[i + 1], pixels[i + 2]] }; }).filter(sample => sample.alpha > 128).map(sample => sample.color);
    if (!samples.length && !sampledColor) throw new Error('No encontré color sólido en el borde. Elige el color directamente sobre el dibujo.');
    const distanceBetween = (a, b) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2]));
    const clusters = samples.map(color => samples.filter(other => distanceBetween(color, other) <= tolerance * 1.4).length);
    const base = sampledColor || samples[clusters.indexOf(Math.max(...clusters))];
    const limit = Math.min(180, tolerance + 36), seen = new Uint8Array(total), queue = new Int32Array(total);
    let head = 0, tail = 0, removed = 0;
    const pixelDistance = i => Math.max(Math.abs(pixels[i] - base[0]), Math.abs(pixels[i + 1] - base[1]), Math.abs(pixels[i + 2] - base[2]));
    const enqueue = index => {
      if (index < 0 || index >= total || seen[index]) return;
      const i = index * 4;
      if (!pixels[i + 3] || pixelDistance(i) > limit) return;
      seen[index] = 1; queue[tail++] = index;
    };
    for (let x = 0; x < width; x++) { enqueue(x); enqueue((height - 1) * width + x); }
    for (let y = 1; y < height - 1; y++) { enqueue(y * width); enqueue(y * width + width - 1); }
    while (head < tail) {
      const index = queue[head++], i = index * 4, distance = pixelDistance(i);
      if (distance <= tolerance) { pixels[i + 3] = 0; removed++; }
      else pixels[i + 3] = Math.round(pixels[i + 3] * Math.max(0, Math.min(1, (distance - tolerance) / (limit - tolerance))));
      const x = index % width;
      if (x) enqueue(index - 1); if (x < width - 1) enqueue(index + 1);
      if (index >= width) enqueue(index - width); if (index < total - width) enqueue(index + width);
      if (head % 131072 === 0) await new Promise(resolve => setTimeout(resolve, 0));
    }
    if (removed < Math.max(4, total * .0002)) return { removed: 0, total };
    ctx.putImageData(output, 0, 0);
    return { src: canvas.toDataURL('image/png'), removed, total, background: base };
  }
  function instagramPermalinkKey(value) {
    try {
      const url = new URL(value);
      if (!['www.instagram.com','instagram.com'].includes(url.hostname) || url.protocol !== 'https:') return '';
      return url.pathname.match(/^\/(?:p|reel|tv)\/([a-zA-Z0-9_-]+)\/?$/)?.[1] || '';
    } catch { return ''; }
  }
  function installInstagramImport() {
    const importer = window.MandarinitaInstagramImport;
    if (location.origin !== 'https://mandarinita.art' || !importer) return;
    const dialog = $('#ig-import-dialog'), open = $('#open-ig-import-home'), status = $('#ig-import-status');
    const list = $('#ig-import-posts'), more = $('#ig-import-more'), close = $('#ig-import-close'), retry = $('#ig-import-retry');
    const dateFormat = new Intl.DateTimeFormat('es-DO',{dateStyle:'medium',timeZone:'America/Santo_Domingo'});
    const linksPath = '/api/editor/instagram-links';
    const posts = new Map();
    const syncedSelections = new Map();
    const filters = $('#ig-import-filters'), filterCount = $('#ig-import-filter-count');
    const cloudDrafts = new Map();
    const workshopPosts = new Set();
    const gapsPanel = $('#ig-recovery-gaps'), gapList = $('#ig-recovery-list'), gapSummary = $('#ig-recovery-summary');
    let gaps = [], recover = null;
    let filter = 'all';
    const icons = {
      linked:'<path d="M10 13a4 4 0 0 0 6 .5l3.5-3.5a4 4 0 0 0-5.7-5.7L12 6m0 12-1.8 1.7a4 4 0 0 1-5.7-5.7L8 10.5a4 4 0 0 1 6 .5"/>',
      pending:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
      draft:'<path d="M12 20H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v5M7 8h10M7 12h6m3 6 4-4 2 2-4 4-3 1z"/>',
      review:'<circle cx="12" cy="12" r="9"/><path d="M12 7.5v5M12 16h.01"/>',
      detached:'<path d="m9 15-2 2a3.5 3.5 0 0 1-5-5l2.5-2.5m10 0 2-2a3.5 3.5 0 0 1 5 5L19 15m-5-9V3M10 21v-3"/>'
    };
    function filterIcon(name) {
      if (!icons[name]) return svgIcon(name);
      return `<svg class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${icons[name]}</svg>`;
    }
    const filterOptions = [
      ['all','Todos','grid'],['unlinked','Sin enlace','detached'],['linked','Enlazados','linked'],['to-import','Por traer','download']
    ];
    const filterButtons = new Map(filterOptions.map(([key,label,icon]) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'ig-import-filter';
      button.innerHTML = filterIcon(icon) + '<span>' + label + '</span>';
      button.dataset.filter = key;
      button.onclick = () => { if (!busy) { filter = key; render(); } };
      return [key,button];
    }));
    filters.querySelector('[role="group"]').append(...filterButtons.values());
    let cursor, busy = false, episodes = [], links = [], compare = null, hasLoaded = false;

    function make(tag, css, content) {
      const el = document.createElement(tag);
      if (css) el.className = css;
      if (content) el.textContent = content;
      return el;
    }
    function makeButton(label, css, click) {
      const button = make('button', css, label);
      button.type = 'button'; button.onclick = click;
      return button;
    }
    function pending(value) {
      busy = value;
      close.disabled = more.disabled = retry.disabled = value;
      list.setAttribute('aria-busy', String(value));
      [...list.querySelectorAll('button,select,input[type=search]'),...gapList.querySelectorAll('button')].forEach(control => { control.disabled = value; });
      for (const [key,button] of filterButtons) button.disabled = value || (!compare && key !== 'all');
    }
    async function read(path, options = {}) {
      const response = await fetch(path,{credentials:'same-origin',cache:'no-store',redirect:'error',...options});
      const data = await response.json().catch(() => null);
      if (!response.ok || !data) throw new Error(data?.error || 'No se pudo consultar el catálogo del taller.');
      return data;
    }
    async function loadComparison() {
      const [catalog, recorded, matcher, recovery] = await Promise.all([
        read('/api/editor/episodes'), read(linksPath), import('/editor-instagram-matching.js?v=20261203-2'), recoveryTools()
      ]);
      if (!Array.isArray(catalog.episodes) || !Array.isArray(recorded.links) || typeof matcher.matchInstagramEpisodes !== 'function') {
        throw new Error('No se pudo comprobar qué publicaciones ya tienen episodio.');
      }
      episodes = catalog.episodes.filter(episode => !episode.archiveListHidden && /^ep-[A-Za-z0-9_-]{1,96}$/.test(episode.id || ''));
      links = recorded.links;
      compare = matcher.matchInstagramEpisodes;
      gaps = recovery.historicalGaps(episodes,catalog.recoveryPlaceholders || [],santoDomingoToday());
      recover = recovery.suggestRecovery;
    }
    async function syncVisiblePublicLinks(items) {
      // The service verifies ownership and the signed selection, then computes the
      // public matches itself. Never send draft data or client-invented permalinks.
      const now = Date.now();
      const selections = (items || [])
        .filter(post => /^\d{1,32}$/.test(String(post.id)) && typeof post.ticket === 'string' &&
          now - (syncedSelections.get(String(post.id)) || 0) > 15*60*1000)
        .slice(0,12).map(post => ({id:String(post.id),ticket:post.ticket}));
      if (!selections.length) return;
      try {
        const result = await read('/api/editor/instagram-links-sync',{
          method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({selections})
        });
        if (result.ok !== true) return;
        for (const {id} of selections) syncedSelections.set(id,now);
        for (const [id,at] of syncedSelections) if (now-at>15*60*1000) syncedSelections.delete(id);
      } catch { /* Private review still works; retry on the next list load. */ }
    }
    async function loadWorkshopPostReceipts() {
      try {
        const {jobs} = await read('/api/editor/instagram-schedule');
        for (const job of Array.isArray(jobs) ? jobs : []) {
          const code = job.status === 'published' && instagramPermalinkKey(job.permalink);
          if (code) workshopPosts.add(code);
        }
      } catch { /* The editable web project remains available if receipts cannot load. */ }
    }
    async function openLinkedProject(episode) {
      if (busy || episode?.sourceType !== 'editor' || !validProjectId(episode.projectId)) return;
      pending(true);
      status.textContent = 'Abriendo el proyecto del Taller…';
      try {
        if (await openProject(episode.projectId,episode)) dialog.close();
        else status.textContent = 'No pude abrir el proyecto original. Comprueba la conexión e inténtalo de nuevo.';
      } finally { pending(false); }
    }
    async function loadDraftIndex() {
      if (!cloudUser) return;
      try {
        const data = await read('/api/projects');
        for (const entry of data.projects || []) if (/^ig-\d{1,32}$/.test(entry.id)) cloudDrafts.set(entry.id,entry.status || 'draft');
      } catch { /* The local draft index is still available. */ }
    }
    function episodeName(episode) {
      const title = typeof episode.title === 'string' ? episode.title : episode.title?.es || episode.title?.en;
      const availability = episode.status === 'scheduled' ? 'Programado' : episode.status === 'unpublished' ? 'No publicado' : '';
      return [episode.episodeNumber ? 'Episodio ' + episode.episodeNumber : 'Episodio', title, availability].filter(Boolean).join(' · ');
    }
    function newCopy(original) {
      const candidate = normalizeProject({
        ...original,
        projectId: uniqueProjectId(), title: ('Copia · ' + (original.title || 'Episodio de Instagram')).slice(0,140),
        status:'review', contentType:'episode', active:0, selected:null, createdAt:Date.now(), updatedAt:Date.now(),
        editorialMetadata:{...original.editorialMetadata, externalLinks:[]}
      });
      ['publishedEpisodeId','episodeNumber','publishedAt','unpublishAt','publishTime','unpublishTime','episodeTitleEn','archiveListHidden','scheduledAt',
        'instagramSource','instagramMediaId','instagramPermalink','source','externalLinks'].forEach(key => delete candidate[key]);
      return candidate;
    }
    async function sourceDraft(post) {
      const draft = await importer.prepare(post);
      if (draft.projectId !== 'ig-' + post.id || draft.status !== 'review' || draft.contentType !== 'episode') {
        throw new Error('Instagram devolvió un borrador que no coincide.');
      }
      validateEditableProject(draft);
      return draft;
    }
    async function existingCopySource(episode) {
      if (!validProjectId(episode?.projectId)) return null;
      const local = localProject(episode.projectId);
      if (local) {
        try {
          validateEditableProject(local);
          if (!local.contentType || local.contentType === 'episode') return local;
        } catch { /* Try the synced original instead. */ }
      }
      if (!cloudUser) return null;
      try {
        const {project} = await readRemoteProject(episode.projectId);
        return project.contentType === 'episode' || !project.contentType ? project : null;
      } catch { return null; }
    }
    async function adopt(post, episode = null) {
      if (busy || !compare) return;
      const importId = 'ig-' + String(post.id);
      if (!/^ig-\d{1,32}$/.test(importId)) return;
      pending(true);
      status.textContent = episode ? 'Preparando una copia privada…' : 'Buscando un borrador existente…';
      try {
        if (!episode && (listProjects().some(item => item.id === importId) || localProject(importId))) {
          dialog.close(); await openProject(importId); return;
        }
        if (!episode && cloudUser) {
          try {
            const existing = await readRemoteProject(importId);
            storeRemoteProject(existing.project,existing.etag);
            dialog.close(); await openProject(importId); return;
          } catch (error) { if (error.status !== 404) throw error; }
        }
        const editableOriginal = episode ? await existingCopySource(episode) : null;
        if (!editableOriginal) status.textContent = 'Trayendo las viñetas de Instagram…';
        const original = editableOriginal || await sourceDraft(post);
        const candidate = episode ? newCopy(original) : normalizeProject(original);
        if (!episode && candidate.instagramSource) {
          const number = recover?.(candidate.instagramSource,gaps)?.number;
          if (number && [...posts.values()].some(other => other.id !== post.id && recover?.(other,gaps)?.number === number)) {
            candidate.instagramSource.numberNeedsReview = true;
          }
        }
        let projectId = candidate.projectId;
        if (!episode && localProject(projectId)) { dialog.close(); await openProject(projectId); return; }
        if (cloudUser) {
          let cloudResult;
          for (let attempt = 0; attempt < 3; attempt++) {
            try {
              cloudResult = await cloudFetch('/api/projects/' + encodeURIComponent(projectId),{method:'PUT',body:JSON.stringify(candidate),headers:{'If-None-Match':'*'}});
              break;
            } catch (error) {
              if (error.status !== 412 || attempt === 2) throw error;
              if (episode) { candidate.projectId = projectId = uniqueProjectId(); continue; }
              const existing = await readRemoteProject(projectId);
              storeRemoteProject(existing.project,existing.etag);
              dialog.close(); await openProject(projectId); return;
            }
          }
          saveCloudBase(projectId,cloudResult.etag,candidate.updatedAt);
          try { saveProject(candidate,{sync:false}); }
          catch { storeRemoteProject(candidate,cloudResult.etag); }
        } else {
          try { saveProject(candidate,{sync:false}); }
          catch {
            status.textContent = 'No queda espacio en este navegador. Puedes descargar el borrador.';
            list.prepend(makeButton('Descargar borrador editable','button ig-import-download',() => downloadEditableProject(candidate)));
            return;
          }
        }
        state = candidate; undoStack = []; redoStack = []; dialog.close(); showEditor();
        toast(episode ? (editableOriginal ? 'Copia editable guardada, sin cambiar el original.' : 'Copia guardada con las fotos como capas. El original sigue intacto.') : 'Guardado para revisión. No se publicó nada.');
      } catch (error) { if (dialog.open) status.textContent = error.message || 'No pude preparar el borrador.'; }
      finally { pending(false); }
    }
    async function saveLink(post, episode, decision) {
      if (busy || !compare || !episode) return;
      pending(true);
      status.textContent = decision === 'linked' ? 'Guardando el vínculo…' : 'Retirando el vínculo…';
      let rowId;
      try {
        const data = await read(linksPath,{
          method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({postId:String(post.id),episodeId:episode.id,decision})
        });
        if (!data.ok || !Array.isArray(data.links)) throw new Error('No se pudo verificar el cambio.');
        links = data.links;
        render();
        rowId = 'ig-import-post-' + post.id;
        status.textContent = decision === 'linked' ? 'Vínculo guardado. No se modificó ninguna publicación.' : 'Vínculo retirado. No se modificó ninguna publicación.';
      } catch (error) { status.textContent = error.message || 'No se pudo guardar el vínculo.'; }
      finally { pending(false); }
      if (rowId) (document.getElementById(rowId) || filterButtons.get(filter))?.focus({preventScroll:true});
    }
    function makeReview(post, match, isAmbiguous, eligible) {
      const details = make('details','ig-import-review');
      const summary = make('summary','',match ? 'Revisar vínculo' : 'Vincular a un episodio');
      details.append(summary);
      const form = make('form','ig-import-link-form');
      const isManual = match?.reason === 'manual';
      if (match) {
        form.append(make('p','',isManual
          ? 'Para elegir otro episodio, desvincula esta publicación primero.'
          : 'Confirma este episodio, elige otro o rechaza la coincidencia. El cambio solo afecta al registro del taller.'));
      } else if (isAmbiguous) {
        form.append(make('p','','Hay más de una coincidencia posible. Abre el original antes de elegir.'));
      }
      if (!isManual && eligible.length) {
        const LIMIT = 12;
        const searchBox = make('div','ig-import-episode-picker');
        const searchId = 'ig-import-episode-query-' + post.id;
        const label = make('label','','Buscar episodio');
        label.htmlFor = searchId;
        const query = make('input','ig-import-episode-query');
        query.id = searchId; query.type = 'search'; query.maxLength = 120;
        query.placeholder = 'Número o título'; query.autocomplete = 'off';
        query.setAttribute('autocapitalize','none'); query.setAttribute('enterkeyhint','search');
        const clear = makeButton('Limpiar','button ig-import-episode-clear',() => resetQuery());
        clear.setAttribute('aria-label','Limpiar búsqueda');
        const queryRow = make('div','ig-import-episode-query-row'); queryRow.append(query,clear);
        const feedback = make('p','ig-import-episode-feedback');
        feedback.id = searchId + '-feedback'; feedback.setAttribute('role','status');
        query.setAttribute('aria-describedby',feedback.id);
        const results = make('ul','ig-import-episode-results');
        results.setAttribute('aria-label','Episodios encontrados');
        const choice = make('p','ig-import-episode-choice');
        choice.id = searchId + '-choice'; choice.setAttribute('role','status');
        const submit = make('button','button ig-import-save-link','Guardar vínculo'); submit.type = 'submit';
        submit.setAttribute('aria-describedby',choice.id);
        searchBox.append(label,queryRow,feedback,results,choice);
        form.append(searchBox,submit);

        let selected = null, index;
        const tokens = input => String(input || '').normalize('NFD').replace(/\p{M}/gu,'')
          .toLocaleLowerCase('es').match(/[\p{L}\p{N}]+/gu) || [];
        const matchesQuery = () => {
          index ||= eligible.map(episode => ({
            episode, number:String(episode.episodeNumber || ''),
            words:tokens([episode.episodeNumber, typeof episode.title === 'string' ? episode.title
              : [episode.title?.es,episode.title?.en].filter(Boolean).join(' ')].filter(Boolean).join(' '))
          }));
          const terms = tokens(query.value).filter(word => !['episodio','episode','ep'].includes(word));
          const candidates = index.filter(entry => terms.every(term => entry.words.some(word => word.includes(term))));
          if (terms.length === 1 && /^\d+$/.test(terms[0])) {
            candidates.sort((a,b) => Number(b.number === terms[0]) - Number(a.number === terms[0]));
          }
          return candidates;
        };
        function setSelection(episode) {
          selected = episode;
          choice.textContent = selected ? 'Seleccionado: ' + episodeName(selected) : 'Selecciona un resultado para guardar.';
          submit.setAttribute('aria-disabled',String(!selected));
          results.querySelectorAll('button').forEach(button => {
            button.setAttribute('aria-pressed',String(button.dataset.episodeId === selected?.id));
          });
        }
        function drawResults() {
          const candidates = matchesQuery();
          clear.hidden = !query.value; results.hidden = !candidates.length;
          feedback.textContent = !candidates.length ? 'No hay episodios para esa búsqueda.'
            : candidates.length > LIMIT ? `Mostrando ${LIMIT} de ${candidates.length}. Escribe más para acotar.`
            : candidates.length === 1 ? '1 episodio encontrado.' : `${candidates.length} episodios encontrados.`;
          results.replaceChildren();
          for (const {episode} of candidates.slice(0,LIMIT)) {
            const row = make('li');
            const button = makeButton(episodeName(episode),'ig-import-episode-result',() => {
              if (busy) return;
              setSelection(episode); submit.focus();
            });
            button.dataset.episodeId = episode.id;
            button.setAttribute('aria-pressed',String(episode.id === selected?.id));
            row.append(button); results.append(row);
          }
        }
        function resetQuery() {
          query.value = ''; setSelection(null); drawResults(); query.focus({preventScroll:true});
        }
        setSelection(null);
        details.addEventListener('toggle',() => { if (details.open && !index) drawResults(); });
        query.addEventListener('input',() => { setSelection(null); drawResults(); });
        query.addEventListener('keydown',event => {
          if (event.isComposing) return;
          if (event.key === 'Escape' && query.value) { event.preventDefault(); event.stopPropagation(); resetQuery(); return; }
          if (!['ArrowDown','Enter'].includes(event.key)) return;
          event.preventDefault();
          const buttons = results.querySelectorAll('button');
          if (event.key === 'Enter' && buttons.length === 1) buttons[0].click();
          else buttons[0]?.focus();
        });
        results.addEventListener('keydown',event => {
          const buttons = [...results.querySelectorAll('button')], i = buttons.indexOf(event.target);
          if (i < 0 || !['ArrowDown','ArrowUp','Home','End','Escape'].includes(event.key)) return;
          event.preventDefault();
          if (event.key === 'Escape') { event.stopPropagation(); query.focus(); return; }
          if (event.key === 'ArrowUp' && i === 0) { query.focus(); return; }
          const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1
            : Math.max(0,Math.min(buttons.length - 1,i + (event.key === 'ArrowDown' ? 1 : -1)));
          buttons[next]?.focus();
        });
        form.onsubmit = event => {
          event.preventDefault();
          if (event.submitter !== submit || !selected) { query.focus(); return; }
          saveLink(post,selected,'linked');
        };
      }
      if (match) form.append(makeButton(isManual ? 'Desvincular' : 'Rechazar coincidencia','button ig-import-text-action',() => saveLink(post,match.episode,'rejected')));
      if (form.children.length) details.append(form);
      return details;
    }
    let gapCandidates = new Map();
    async function searchGap(number) {
      if (busy || !cursor) return;
      pending(true);
      status.textContent = 'Buscando el episodio ' + number + ' en publicaciones más antiguas…';
      const seen = new Set();
      let publicSync = Promise.resolve();
      try {
        for (let page = 0; page < 8 && cursor && !seen.has(cursor); page++) {
          seen.add(cursor);
          const batch = await importer.list(cursor);
          for (const post of batch.posts || []) if (/^\d{1,32}$/.test(String(post.id))) { posts.set(String(post.id),post); rememberInstagramPost(post); }
          cursor = batch.nextCursor;
          // Searching the older feed should verify the same links as clicking load more.
          if (compare) publicSync = publicSync.then(() => syncVisiblePublicLinks(batch.posts));
          const found = (batch.posts || []).some(post => recover?.(post,gaps)?.number === number);
          if (found) break;
        }
        more.hidden = !cursor;
        render();
        const matches = gapCandidates.get(number) || [];
        status.textContent = matches.length === 1 ? 'Encontré una sugerencia para el episodio ' + number + '.'
          : matches.length > 1 ? 'Hay varias publicaciones para revisar.'
          : cursor ? 'Todavía no encontré el #' + number + '. Puedes seguir buscando.' : 'No encontré una publicación para el #' + number + '.';
      } catch (error) {
        render();
        status.textContent = error.message || 'No pude buscar en las publicaciones anteriores.';
      } finally {
        pending(false);
        (gapList.querySelector('[data-recovery-number="' + number + '"]') || gapSummary).focus();
      }
    }
    function renderGaps(suggestions) {
      gapCandidates = suggestions;
      gapsPanel.hidden = !compare;
      if (!compare) return;
      gapSummary.textContent = gaps.length === 1 ? 'Falta el episodio ' + gaps[0].number + ' en la web' : gaps.length ? gaps.length + ' episodios faltan en la web' : 'No faltan números en la secuencia';
      gapList.replaceChildren();
      if (!gaps.length) {
        gapList.append(make('li','','La secuencia está completa hasta el último episodio publicado.'));
        return;
      }
      for (const gap of gaps.slice(0,100)) {
        const line = make('li','ig-recovery-gap');
        const label = make('span','', 'Episodio ' + gap.number + ((gap.title?.es || gap.title?.en) ? ' · ' + (gap.title.es || gap.title.en) : ''));
        line.append(label);
        const matches = suggestions.get(gap.number) || [];
        if (matches.length === 1) {
          const button = makeButton('Ver sugerencia','ig-recovery-link',() => {
            if (busy) return;
            const id = 'ig-import-post-' + matches[0].id;
            if (!document.getElementById(id)) { filter = 'all'; render(); }
            document.getElementById(id)?.focus();
          });
          button.setAttribute('aria-label','Ver sugerencia para el episodio ' + gap.number);
          button.dataset.recoveryNumber = gap.number;
          line.append(button);
        } else if (cursor && !matches.length) {
          const button = makeButton('Buscar en Instagram','ig-recovery-link',() => searchGap(gap.number));
          button.dataset.recoveryNumber = gap.number;
          button.setAttribute('aria-label','Buscar el episodio ' + gap.number + ' en Instagram');
          line.append(button);
        } else {
          line.append(make('small','', matches.length ? 'Varias publicaciones posibles' : 'Sin sugerencia'));
        }
        gapList.append(line);
      }
      if (gaps.length > 100) gapList.append(make('li','', 'Se muestran los primeros 100 números faltantes.'));
    }
    function render() {
      const values = [...posts.values()];
      const comicEpisodes = episodes.filter(episode => !episode.type || episode.type === 'comic');
      const result = compare ? compare(values,comicEpisodes,links) : {matches:[],ambiguousPosts:[]};
      const matched = new Map(result.matches.map(entry => [String(entry.post.id),entry]));
      const ambiguous = new Set(result.ambiguousPosts.map(entry => String((entry.post || entry).id)));
      const suggestions = new Map();
      if (recover) for (const post of values) {
        if (matched.has(String(post.id)) || ambiguous.has(String(post.id)) || links.some(entry => String(entry.postId) === String(post.id) && entry.decision === 'rejected')) continue;
        const suggestion = recover(post,gaps);
        if (!suggestion) continue;
        const candidates = suggestions.get(suggestion.number) || [];
        suggestions.set(suggestion.number,[...candidates,post]);
      }
      renderGaps(suggestions);
      const assigned = new Map(links.filter(entry => entry.decision === 'linked').map(entry => [entry.episodeId,String(entry.postId)]));
      for (const entry of result.matches) if (!assigned.has(entry.episode.id)) assigned.set(entry.episode.id,String(entry.post.id));
      const localDrafts = new Map([...cloudDrafts,...listProjects().map(entry => [entry.id,entry.status || 'draft'])]);
      const hasDraft = post => localDrafts.has('ig-' + post.id);
      const isLinked = post => matched.has(String(post.id));
      const included = values.filter(post => {
        if (filter === 'linked') return isLinked(post);
        if (filter === 'unlinked') return !isLinked(post);
        if (filter === 'to-import') return !isLinked(post) && !hasDraft(post);
        return true;
      });
      filters.hidden = !hasLoaded || !values.length;
      for (const [key,button] of filterButtons) {
        button.setAttribute('aria-pressed',String(filter === key));
        button.disabled = busy || (!compare && key !== 'all');
      }
      filterCount.textContent = filter === 'all'
        ? values.length + (values.length === 1 ? ' publicación cargada' : ' publicaciones cargadas')
        : included.length + ' de ' + values.length + ' publicaciones cargadas';
      list.replaceChildren();
      if (values.length && !included.length) {
        list.append(make('p','ig-import-no-filter-results',cursor
          ? 'Ninguna publicación cargada cumple este filtro. Puedes abrir más publicaciones.'
          : 'Ninguna publicación cumple este filtro.'));
      }
      for (const post of included) {
        const match = matched.get(String(post.id)), isAmbiguous = ambiguous.has(String(post.id));
        const episode = match?.episode;
        const hasOriginal = episode?.sourceType === 'editor' && validProjectId(episode.projectId);
        const publishedFromWorkshop = workshopPosts.has(instagramPermalinkKey(post.permalink));
        const row = make('article','ig-import-entry');
        row.dataset.postId = post.id;
        const thumbnail = make('div','ig-import-thumb');
        const placeholder = make('div','ig-import-thumb-empty'); placeholder.innerHTML = svgIcon('image');
        placeholder.setAttribute('aria-hidden','true'); thumbnail.append(placeholder);
        let imageUrl;
        try { imageUrl = importer.thumbnail?.(post); } catch { /* The original stays available with no thumbnail. */ }
        if (imageUrl) {
          try {
            const url = new URL(imageUrl, location.origin);
            if (url.origin === location.origin && url.pathname === '/api/editor/instagram-import') {
              const img = make('img');
              img.alt = ''; img.loading = 'lazy'; img.decoding = 'async'; img.width = 120; img.height = 120;
              img.addEventListener('load',() => { placeholder.hidden = true; }, {once:true});
              img.addEventListener('error',() => { img.remove(); }, {once:true});
              img.src = url.href; thumbnail.append(img);
            }
          } catch { /* Ignore malformed thumbnail locations. */ }
        }
        const body = make('div','ig-import-entry-copy');
        const metadata = make('p','ig-import-meta');
        const kind = post.type === 'CAROUSEL_ALBUM' ? 'Carrusel' : 'Foto';
        const time = make('time');
        const date = new Date(post.publishedAt || NaN);
        if (Number.isFinite(date.getTime())) { time.dateTime = date.toISOString(); time.textContent = dateFormat.format(date); }
        metadata.append(kind);
        if (time.textContent) metadata.append(' · ',time);
        const id = 'ig-import-post-' + post.id;
        const lines = String(post.caption || '').trim().split(/\r?\n/).map(line => line.trim());
        const lineIndex = lines.findIndex(line => line && !line.startsWith('#'));
        const heading = make('h3','', lineIndex >= 0 ? lines[lineIndex].slice(0,160) : match ? episodeName(match.episode) : kind + ' de Instagram');
        heading.id = id; heading.tabIndex = -1; row.setAttribute('aria-labelledby',id);
        body.append(metadata,heading);
        const caption = lines.filter((line,index) => index !== lineIndex).join('\n').trim();
        if (caption) body.append(make('p','ig-import-caption',caption));
        const matchStatus = make('p','ig-import-match');
        const isDraft = hasDraft(post);
        const isReleased = ['published','scheduled'].includes(localDrafts.get('ig-' + post.id));
        const retired = links.some(entry => String(entry.postId) === String(post.id) && entry.decision === 'rejected');
        const checkedStatus = match ? (match.reason === 'manual' ? 'Vínculo confirmado' : 'Coincidencia automática')
          : isAmbiguous ? 'Revisión necesaria' : compare ? (retired ? 'Vínculo retirado' : 'Sin vínculo en la web') : 'Comparación no disponible';
        matchStatus.dataset.state = match ? 'matched' : isAmbiguous ? 'ambiguous' : retired || !compare ? 'neutral' : 'pending';
        const badge = make('span','ig-import-state');
        badge.innerHTML = filterIcon(match ? 'linked' : isAmbiguous || !compare ? 'review' : retired ? 'detached' : 'pending');
        badge.append(make('strong','',checkedStatus));
        matchStatus.append(badge);
        if (match) {
          const linkedTitle = make('span','ig-import-episode',episodeName(match.episode));
          linkedTitle.title = linkedTitle.textContent;
          matchStatus.append(linkedTitle);
        }
        if (publishedFromWorkshop || hasOriginal) {
          const origin = make('p','ig-import-match');
          origin.dataset.state = 'draft';
          const label = make('span','ig-import-state');
          label.innerHTML = filterIcon('draft');
          label.append(make('strong','',publishedFromWorkshop ? 'Publicado desde el Taller' : 'Proyecto original en el Taller'));
          origin.append(label);
          body.append(origin);
        }
        body.append(matchStatus);
        const suggested = !match && recover?.(post,gaps);
        if (suggested && suggestions.get(suggested.number)?.some(entry => entry.id === post.id)) {
          const competing = suggestions.get(suggested.number).length > 1;
          body.append(make('p','ig-recovery-hint',competing
            ? 'Revisa el #' + suggested.number + ': hay varias publicaciones posibles.'
            : 'Posible episodio ' + suggested.number + ' · Falta en la web'));
        }
        if (isDraft) {
          const drafted = make('p','ig-import-match ig-import-match-draft');
          drafted.dataset.state = 'draft';
          const draftBadge = make('span','ig-import-state');
          draftBadge.innerHTML = filterIcon('draft');
          draftBadge.append(make('strong','',isReleased ? 'Ya traído al Taller' : 'Borrador guardado'));
          drafted.append(draftBadge); body.append(drafted);
        }

        const actions = make('div','ig-import-choices');
        if (hasOriginal) {
          const edit = makeButton('Editar en el Taller','button ig-import-main-action',() => openLinkedProject(episode));
          edit.prepend(document.createRange().createContextualFragment(filterIcon('draft')));
          actions.append(edit);
        } else if (compare && match) {
          actions.append(makeButton('Crear copia editable','button ig-import-main-action',() => adopt(post,match.episode)));
        } else if (compare && !isAmbiguous) {
          actions.append(makeButton(isDraft ? (isReleased ? 'Abrir en el Taller' : 'Abrir borrador') : 'Traer como borrador','button ig-import-main-action',() => adopt(post)));
        }
        if (instagramPermalinkKey(post.permalink)) {
          const link = make('a','ig-import-original','Ver en Instagram');
          link.href = post.permalink; link.target = '_blank'; link.rel = 'noopener noreferrer';
          actions.append(link);
        }
        row.append(thumbnail,body,actions);
        if (compare) {
          const eligible = comicEpisodes.filter(episode => !assigned.has(episode.id) || assigned.get(episode.id) === String(post.id));
          if (match || eligible.length) row.append(makeReview(post,match,isAmbiguous,eligible));
        }
        list.append(row);
      }
    }
    async function load(nextCursor, comparisonOnly = false) {
      if (busy) return;
      pending(true); retry.hidden = true;
      status.textContent = comparisonOnly ? 'Comparando con el catálogo…' : 'Consultando publicaciones…';
      try {
        const [result, catalog] = await Promise.allSettled([
          comparisonOnly ? null : importer.list(nextCursor),
          compare ? null : loadComparison(),
          !hasLoaded && !comparisonOnly ? loadDraftIndex() : null,
          !hasLoaded && !comparisonOnly ? loadWorkshopPostReceipts() : null
        ]);
        if (result.status === 'rejected') throw result.reason;
        if (result.value) {
          for (const post of result.value.posts || []) if (/^\d{1,32}$/.test(String(post.id))) { posts.set(String(post.id),post); rememberInstagramPost(post); }
          cursor = result.value.nextCursor;
          hasLoaded = true;
        }
        more.hidden = !cursor;
        render();
        if (catalog.status === 'rejected') {
          status.textContent = 'No pude comparar con el catálogo. Puedes ver los originales; reintenta antes de crear un borrador.';
          retry.hidden = false;
        } else {
          status.textContent = posts.size ? '' : 'No encontré fotos ni carruseles en esta página.';
          // One small batch per page, including the already loaded batch after a retry.
          if (compare) void syncVisiblePublicLinks(result.value?.posts || [...posts.values()]);
        }
      } catch (error) {
        status.textContent = error.message || 'No se pudo leer Instagram.';
        retry.hidden = false;
      } finally { pending(false); }
    }
    open.hidden = false;
    open.onclick = () => {
      cursor = null; compare = null; episodes = []; links = []; gaps = []; recover = null; gapsPanel.open = false; gapsPanel.hidden = true; hasLoaded = false; posts.clear(); cloudDrafts.clear(); workshopPosts.clear(); filter = 'all'; filters.hidden = true;
      more.hidden = retry.hidden = true; list.replaceChildren(); dialog.showModal(); load();
    };
    more.onclick = () => { if (cursor) load(cursor); };
    retry.onclick = () => load(cursor || undefined, hasLoaded && !compare);
    close.onclick = () => dialog.close();
    dialog.addEventListener('cancel',event => { if (busy) event.preventDefault(); });
  }
  async function importProjectFile(file) {
    if (!file) return;
    try {
      let project;
      if (file.name.toLowerCase().endsWith('.json')) project = JSON.parse(await file.text());
      else project = JSON.parse(await readZipProject(await file.arrayBuffer()));
      validateEditableProject(project);
      state = normalizeProject(project); state.projectId = id(); state.title ||= file.name.replace(/\.(mandarinita|man|zip|json)$/i, ''); undoStack = []; redoStack = [];
      saveProject(); showEditor(); toast('Proyecto editable importado.');
    } catch (error) { console.error(error); toast(error instanceof Error ? error.message : 'No pude abrir ese archivo editable.'); }
  }
  function validateEditableProject(project) {
    if (!project || typeof project !== 'object' || Array.isArray(project) || !Array.isArray(project.panels) || !project.panels.length || !project.panels.every(panel => panel && typeof panel === 'object' && Array.isArray(panel.items))) {
      throw new Error('El archivo no contiene un proyecto editable con viñetas y capas.');
    }
    if (project.schemaVersion !== undefined && project.schemaVersion !== 1) throw new Error(`La versión ${project.schemaVersion} del archivo no es compatible con este editor.`);
    if (project.contentType !== undefined && !['episode', 'copy', 'banner', 'section','design','mockup'].includes(project.contentType)) throw new Error('El archivo tiene un tipo de contenido no compatible.');
    const itemTypes = new Set(['image', 'text', 'bubble', 'drawing', 'shape']);
    const bubbleKinds = new Set(['dialogue', 'thought', 'narration', 'shout', 'sfx']);
    for (const panel of project.panels) for (const item of panel.items) {
      if (!item || typeof item !== 'object' || !itemTypes.has(item.type)) throw new Error('El proyecto contiene una capa con un tipo no compatible.');
      if (item.type === 'shape' && (!['rect','line','polygon'].includes(item.shapeKind)
          || (item.shapeKind==='polygon'&&!polygonSides(item.shapeSides))
          || ![item.x,item.y,item.w,item.h].every(Number.isFinite) || item.w<=0 || item.h<=0
          || (item.rotation!==undefined&&!Number.isFinite(item.rotation))
          || (item.cornerRadius!==undefined&&shapeValue(item.cornerRadius,-1)<0)
          || (item.strokeWidth!==undefined&&shapeValue(item.strokeWidth,-1,item.shapeKind==='line' ? .1 : 0)<0)
          || [item.strokeColor,item.fillColor].some(value=>value!==undefined&&!shapeColor(value,''))))
        throw new Error('El proyecto contiene una forma con medidas, radio o colores no válidos.');
      if (item.type === 'bubble' && !bubbleKinds.has(item.kind)) throw new Error('El proyecto contiene un tipo de globo no compatible.');
      if (item.type === 'image') {
        const source = String(item.src || '');
        const embedded = /^data:image\/[a-z0-9.+-]+(?:;[^,]*)?,/i.test(source);
        const local = /^\/?assets\/[a-zA-Z0-9/_.-]+$/.test(source) && !source.split('/').includes('..');
        if (!embedded && !local) throw new Error('Una capa apunta a una imagen externa o no válida. Descarga e incrusta el recurso antes de importar.');
      }
    }
    project.schemaVersion ??= 1;
  }
  function readZipProject(buffer) {
    const view = new DataView(buffer); const bytes = new Uint8Array(buffer); let offset = 0;
    while (offset + 30 < view.byteLength && view.getUint32(offset, true) === 0x04034b50) {
      const method = view.getUint16(offset + 8, true); const expectedCrc = view.getUint32(offset + 14, true); const compressedSize = view.getUint32(offset + 18, true); const uncompressedSize = view.getUint32(offset + 22, true); const nameLength = view.getUint16(offset + 26, true); const extraLength = view.getUint16(offset + 28, true);
      const nameStart = offset + 30; const name = new TextDecoder().decode(bytes.slice(nameStart, nameStart + nameLength)); const dataStart = nameStart + nameLength + extraLength; const data = bytes.slice(dataStart, dataStart + compressedSize);
      if (dataStart + compressedSize > view.byteLength || nameStart + nameLength > view.byteLength) throw new Error('El archivo editable está incompleto o dañado.');
      if (method !== 0) throw new Error('El ZIP usa una compresión que este editor aún no admite.');
      if (compressedSize !== uncompressedSize) throw new Error('El tamaño del archivo dentro del ZIP no coincide.');
      if (['proyecto.json', 'project.json'].includes(name)) {
        if (crc32(data) !== expectedCrc) throw new Error('La comprobación de integridad del proyecto falló. Vuelve a descargar o exportar el archivo.');
        return new TextDecoder().decode(data);
      }
      offset = dataStart + compressedSize;
    }
    throw new Error('El ZIP no contiene proyecto.json. Importa un .mandarinita creado por este editor.');
  }

  function installEvents() {
    installAuthorNotes();
    installCharacterGyroscope();
    installInstagramImport();
    installCanvasContextControls();
    const labeledIcon = (selector, iconName, label) => { const button = $(selector); if(!button)return; button.classList.add('has-icon'); button.innerHTML = `${svgIcon(iconName)}<span class="button-label">${label}</span>`; if(label){button.title ||= label;button.setAttribute('aria-label',label);} };
    for(const group of [['#undo','#draw-undo','#component-studio-undo-stroke'],['#redo','#draw-redo','#component-studio-redo-stroke']]){
      const icon=group[0].slice(1);
      group.forEach(selector=>$(selector).innerHTML=svgIcon(icon));
    }
    labeledIcon('#back-home','arrowLeft','Mis borradores'); labeledIcon('#download-source','fileDown','Archivo editable'); labeledIcon('#export-project','download','Exportar revisión'); labeledIcon('#taller-downloads-trigger','download','Descargas');
    labeledIcon('#new-project','plus','Nuevo contenido'); labeledIcon('#import-project','download','Importar archivo .mandarinita');
    labeledIcon('#confirm-delete','trash','Borrar episodio'); labeledIcon('#delete-project-dialog [value="cancel"]','close','Cancelar');
    labeledIcon('#conflict-download-local','fileDown','Descargar mi copia editable'); labeledIcon('#conflict-use-cloud','cloudDownload','Usar la nube y reemplazar mi copia local'); labeledIcon('#conflict-overwrite-cloud','cloudUpload','Reemplazar la nube con mi copia local'); labeledIcon('#conflict-later','close','Resolver más tarde');
    labeledIcon('#upload-asset','download',''); labeledIcon('#close-library','close',''); labeledIcon('#close-inspector','close',''); labeledIcon('#focus-mode','maximize','Viñeta única');
    labeledIcon('#mobile-library','panelLeft','Componentes'); labeledIcon('#mobile-properties','sliders','Propiedades');
    $('#tab-components').innerHTML=`${svgIcon('box')}<span>Componentes</span>`;
    $('#tab-layers').innerHTML=`${svgIcon('layers')}<span>Capas</span> <span id="layer-count-tab">0</span>`;
    labeledIcon('#add-panel','panelPlus','Viñeta'); labeledIcon('#add-text','text','Texto'); labeledIcon('#text-style','sparkles','Estilos');labeledIcon('#change-mockup','refresh','Cambiar producto');labeledIcon('#mockup-preview','eye','Simular e imprimir');labeledIcon('#export-vector','fileDown','Arte vectorial SVG');labeledIcon('#show-speech-library','bubble','Globos de texto');labeledIcon('#preview-export','eye','Vista previa final');labeledIcon('#export-preview-download','download','Exportar esta revisión');labeledIcon('#publish-episode','cloudUpload','Publicar episodio en la web');
    const filterIcons={all:'grid',character:'users',object:'box',background:'image',sticker:'layers',review:'search',reference:'book'};
    $$('.filters [data-filter]').forEach(button=>{const label=button.textContent.trim();button.classList.add('has-icon');button.innerHTML=`${svgIcon(filterIcons[button.dataset.filter]||'grid')}<span class="button-label">${label}</span>`;button.setAttribute('aria-label',label);button.title=label;});
    const orderToggle = $('#toggle-order-strip');
    if (window.matchMedia('(max-width: 720px)').matches) {
      $('.story-strip').classList.add('collapsed'); orderToggle.setAttribute('aria-expanded', 'false');
      orderToggle.innerHTML = `${svgIcon('up')}<span>Mostrar viñetas</span>`;
    } else orderToggle.innerHTML = `${svgIcon('down')}<span>Ocultar viñetas</span>`;
    labeledIcon('#toggle-draw','pen','Dibujar'); labeledIcon('#toggle-grid','grid','Guías'); labeledIcon('#add-cta-panel','message','Añadir cierre');
    $('#zoom-out').innerHTML = svgIcon('zoomOut'); $('#zoom-in').innerHTML = svgIcon('zoomIn'); $('#fit').innerHTML = `${svgIcon('fit')}<span>Ajustar</span>`;
    $('#new-project').onclick = newProject;
    $('#show-drafts').onclick = () => showHomeSection('drafts');
    $('#show-published-episodes').onclick = () => showHomeSection('published');
    $('#refresh-published-episodes').onclick = loadPublishedEpisodes;
    $('#show-archived-publications').onclick = event => {
      showArchivedPublications = !showArchivedPublications;
      event.currentTarget.setAttribute('aria-pressed', String(showArchivedPublications));
      $('#published-episode-status-filter').value = 'all';
      $('#published-episode-status-filter').disabled = showArchivedPublications;
      $('#published-episode-list').replaceChildren();
      loadPublishedEpisodes();
    };
    $('#published-episode-search').addEventListener('input', renderPublishedEpisodes);
    $('#published-episode-status-filter').addEventListener('change', renderPublishedEpisodes);
    $('#published-episode-kind-filter').addEventListener('change', renderPublishedEpisodes);
    $('#manage-published-episode-form').addEventListener('submit', saveManagedEpisode);
    $('#manage-published-episode-close').onclick = () => $('#manage-published-episode-dialog').close();
    $('#manage-published-episode-cancel').onclick = () => $('#manage-published-episode-dialog').close();
    $('#manage-published-episode-dialog').addEventListener('cancel', event => { if ($('#manage-published-episode-form').dataset.pending === 'true') event.preventDefault(); });
    $('#version-history-refresh').onclick = refreshVersionHistory;
    $('#version-history-close').onclick = () => $('#version-history-dialog').close();
    $('#version-history-dialog').addEventListener('close', () => { historyProjectId = null; historyEtag = ''; });
    $$('.content-type-card').forEach(button=>button.onclick=()=>{$('#new-content-dialog').close();createContentDraft(button.dataset.contentType);});
    $$('.design-template-card').forEach(button=>button.onclick=()=>{$('#design-template-dialog').close();if(changingMockup)changeProductMockup(button.dataset.designTemplate);else createDesignProject(button.dataset.designTemplate);changingMockup=false;});
    const typeDialog=$('#text-style-dialog'),typeSearch=$('#type-search'),typePreview=$('#type-preview-text'),typeCards=$$('.text-style-card'),typeFilters=$$('[data-type-category][aria-pressed]');
    let typeCategory='all';
    const normalizeTypeQuery=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('es').trim();
    function filterTypeStyles(){
      const words=normalizeTypeQuery(typeSearch.value).split(/\s+/).filter(Boolean);
      let visible=0;
      for(const card of typeCards){
        const matches=(typeCategory==='all'||card.dataset.typeCategory===typeCategory)&&words.every(word=>normalizeTypeQuery(card.dataset.typeSearch).includes(word));
        card.hidden=!matches;if(matches)visible++;
      }
      $('#type-result-count').textContent=`${visible} ${visible===1?'estilo':'estilos'}`;
      $('#type-empty').hidden=visible!==0;
      for(const button of typeFilters)button.setAttribute('aria-pressed',String(button.dataset.typeCategory===typeCategory));
    }
    function renderTypePreview(){
      const sample=typePreview.value.trim();
      for(const demo of typeDialog.querySelectorAll('[data-type-demo]')){
        demo.textContent=sample||demo.dataset.typeDemo;
        if(demo.localName==='textPath'){
          if(sample.length>14){demo.setAttribute('textLength','165');demo.setAttribute('lengthAdjust','spacingAndGlyphs');}
          else{demo.removeAttribute('textLength');demo.removeAttribute('lengthAdjust');}
        }
      }
    }
    typeSearch.addEventListener('input',filterTypeStyles);
    typePreview.addEventListener('input',renderTypePreview);
    for(const button of typeFilters)button.onclick=()=>{typeCategory=button.dataset.typeCategory;filterTypeStyles();};
    $('#type-clear').onclick=()=>{typeSearch.value='';typeCategory='all';filterTypeStyles();typeSearch.focus();};
    for(const card of typeCards)card.onclick=()=>{const chosen=typePreview.value.trim()||'Escribe aquí…';typeDialog.close();addTextBlock(chosen,card.dataset.textStyle);};
    $('#text-style').onclick=()=>{typeSearch.value='';typePreview.value='';typeCategory='all';filterTypeStyles();renderTypePreview();typeDialog.showModal();typeDialog.querySelector('.type-picker-close').focus({preventScroll:true});};
    $('#change-mockup').onclick=()=>{changingMockup=true;pendingDesignType='mockup';describeDesignPicker(true);$$('.product-template-choice').forEach(button=>button.hidden=false);$$('.design-template-card:not(.product-template-choice)').forEach(button=>button.hidden=true);$('#design-template-dialog').showModal();};
    $('#mockup-preview').onclick=openPrintProduct;
    $('#print-toggle-art').onclick=()=>{
      state.mockupPreview=state.mockupPreview!==false?false:true;render();autosave();
      $('#print-toggle-art').textContent=state.mockupPreview===false?'Mostrar la guía antigua al cerrar':'Ocultar la guía antigua al cerrar';
    };
    $('#print-product-dialog').addEventListener('cancel',event=>{if($('#print-product-dialog').dataset.busy==='true')event.preventDefault();});
    $('#print-product-close').onclick=()=>{if($('#print-product-dialog').dataset.busy!=='true')$('#print-product-dialog').close();};
    $('#print-product-dialog').addEventListener('close',()=>{productPreviewVersion++;$('#print-scene-art').replaceChildren();});
    ['#print-width','#print-height','#print-dpi'].forEach(selector=>$(selector).addEventListener('input',setPrintFormSize));
    $('#print-png').onclick=()=>savePrintArtwork('png');
    $('#print-svg').onclick=()=>savePrintArtwork('svg');
    $('#print-sticker').onclick=savePrintSticker;
    $('#export-vector').onclick=()=>exportPanelSvg();
    const episodeTemplateForm = $('#episode-template-form');
    episodeTemplateForm.addEventListener('change', event => {
      if (event.target.name === 'template') {
        const template = EPISODE_TEMPLATES[event.target.value];
        if (!template) return;
        $('#episode-template-format').value = template.format;
        $('#episode-template-count').value = template.panels;
      }
      updateEpisodeTemplateSummary();
    });
    episodeTemplateForm.addEventListener('submit', event => {
      event.preventDefault();
      const format = $('#episode-template-format').value;
      const count = $('#episode-template-count').valueAsNumber;
      if (!Object.hasOwn(FORMAT, format) || !Number.isInteger(count) || count < 1 || count > 20) return;
      $('#template-dialog').close();
      createProjectFromTemplate({ format, count });
    });
    $('#import-project').onclick = () => $('#project-file').click();
    $('#project-file').onchange = event => importProjectFile(event.target.files[0]);
    $('#back-home').onclick = showHome;
    const downloadMenu=$('#taller-downloads');
    downloadMenu.addEventListener('beforetoggle',event=>{
      if(event.newState!=='open')return;
      const trigger=$('#taller-downloads-trigger').getBoundingClientRect();
      downloadMenu.style.setProperty('--downloads-top',trigger.bottom+5+'px');
      downloadMenu.style.setProperty('--downloads-right',Math.max(8,document.documentElement.clientWidth-trigger.right)+'px');
    });
    $('#download-source').onclick = () => { downloadMenu.hidePopover(); exportSource(); };
    $('#export-project').onclick = () => { downloadMenu.hidePopover(); exportReview(); };
    $('#preview-export').onclick = openExportPreview;
    $('#open-animation').onclick = () => {
      if (!state || !window.MandarinitaAnimation || state.contentType !== 'episode') return;
      stopPanelCel();
      settleInk();
      const project=structuredClone(state);
      const drawn=new Map();
      const panels=project.panels.map((panel,index)=>{
        const turnOptions=panel.items.flatMap(item=>{
          if(!item.characterTurn||item.locked||item.hidden||item.visible===false)return [];
          const component=project.customComponents?.find(part=>part.id===item.characterTurn.componentId);
          const options=characterTurnViews(component,characterTurnExpression(item.characterTurn.expression))
            .filter(view=>characterTurnOrder.slice(0,8).includes(view.angle));
          if(options.length<2||!options.some(view=>view.angle===item.characterTurn.angle))return [];
          drawn.set(JSON.stringify([panel.id,item.id]),new Map(options.map(view=>[view.angle,view])));
          return [{id:item.id,label:item.name||component.name||'Personaje',from:item.characterTurn.angle,
            views:options.map(view=>({id:view.angle,label:characterTurnLabel(view.angle),yaw:characterTurnOrder.indexOf(view.angle)*45}))}];
        });
        return {id:panel.id,index,label:`Viñeta ${index+1}`,turnOptions};
      });
      const poseSources=new Map();
      async function animationPanel(entry){
        const panel=project.panels[entry.index], pose=entry.turnPose;
        if(!pose)return panel;
        const view=drawn.get(JSON.stringify([panel.id,pose.item]))?.get(pose.view);
        if(!view)return panel;
        if(!poseSources.has(view))poseSources.set(view,characterTurnSource(view));
        const src=await poseSources.get(view);
        return {...panel,items:panel.items.map(item=>item.id===pose.item?
          {...item,src,originalSrc:undefined,backgroundSample:undefined,characterTurn:{...item.characterTurn,angle:pose.view}}:item)};
      }
      async function paintAnimationPanel(entry,options){
        const panel=await animationPanel(entry);
        const snapshot=panel===project.panels[entry.index]?project:{...project,panels:project.panels.map((p,i)=>i===entry.index?panel:p)};
        return renderPanelPng(panel,entry.index,'image/png',{project:snapshot,...options});
      }
      void window.MandarinitaAnimation.open({
        key:`episode:${project.projectId}`,title:project.title,panels,
        renderPanel:entry=>paintAnimationPanel(entry,{thumbnail:true}),
        async renderVideoPanel(entry,width,height,count=panels.length) {
          const h=project.pageHeight;
          const fit=Math.min(width/LOGICAL_WIDTH,height/h);
          const budget=Math.sqrt(24000000/(count*LOGICAL_WIDTH*h));
          const scale=Math.min(fit,budget);
          const artwork={width:Math.max(1,Math.round(LOGICAL_WIDTH*scale)),height:Math.max(1,Math.round(h*scale))};
          const canvas=await paintAnimationPanel(entry,{artwork});
          const ctx=canvas.getContext('2d');
          ctx.save();ctx.globalCompositeOperation='destination-over';ctx.fillStyle=project.panels[entry.index].backgroundColor||'#fff';
          ctx.fillRect(0,0,canvas.width,canvas.height);ctx.restore();
          return canvas;
        }
      });
    };
    $('#export-preview-destination').onchange = event=>openExportPreview(event.target.value);
    $('#closing-form').onsubmit=saveClosingPanel;
    $('#closing-cancel').onclick=()=>$('#closing-dialog').close();
    $('#export-preview-close').onclick = () => $('#export-preview-dialog').close();
    $('#export-preview-instagram').onclick = downloadInstagramPreview;
    $('#export-preview-meta').onclick = openPublishChannels;
    $('#publish-channels-close').onclick = () => $('#publish-channels').close();
    $$('#publish-channels [data-publish-channel]').forEach(button => {
      button.onclick = () => selectPublishChannel(button.dataset.publishChannel);
    });
    $('#export-preview-download').onclick = () => { $('#export-preview-dialog').close(); exportReview($('#export-preview-destination').value); };
    $('#publish-episode').onclick = () => archiveArtId() ? submitArchiveArtwork('replace') : openPublishEpisodeDialog({ previewOnly: location.origin !== 'https://mandarinita.art' });
    $('#restore-archive-art').onclick = () => submitArchiveArtwork('restore');
    $('#archive-mark-reviewed').onclick = markArchiveReviewed;
    $('#publish-episode-close').onclick = closePublishEpisodeDialog;
    $('#publish-episode-cancel').onclick = closePublishEpisodeDialog;
    const publishForm=$('#publish-episode-form');
    publishForm.addEventListener('submit', submitEpisodePublication);
    $('#publish-episode-create-banner').addEventListener('change',refreshPublicationBannerLabel);
    $('#publish-kind').addEventListener('change',syncPublicationKind);
    for(const eventName of ['input','change']){
      publishForm.addEventListener(eventName,storeWebPublishDraft);
      for(const prefix of ['publish','manage']){
        for(const field of ['date','time','unpublish-date','unpublish-time']){
          $(`#${prefix}-episode-${field}`).addEventListener(eventName,()=>{
            updateRetirementDateMinimum(`#${prefix}-episode-date`,`#${prefix}-episode-unpublish-date`);
            if(prefix==='publish')refreshPublicationBannerLabel();
          });
        }
      }
    }
    $('#publish-episode-dialog').addEventListener('cancel',event=>{event.preventDefault();closePublishEpisodeDialog();});
    $('#export-preview-dialog').addEventListener('close',closeExportPreview);
    $('#project-title').addEventListener('input', event => { state.title = event.currentTarget.textContent; autosave(); });
    $('#add-panel').onclick = addPanel;
    $('#add-cta-panel').onclick = addClosingPanel;
    $('#toggle-order-strip').onclick = event => {
      const strip = event.currentTarget.closest('.story-strip');
      const collapsed = strip.classList.toggle('collapsed');
      event.currentTarget.setAttribute('aria-expanded', String(!collapsed));
      event.currentTarget.innerHTML = `${svgIcon(collapsed ? 'up' : 'down')}<span>${collapsed ? 'Mostrar viñetas' : 'Ocultar viñetas'}</span>`;
    };
    $('#add-text').onclick = () => addTextBlock();
    labeledIcon('#add-shape','shape','Formas');
    $('#add-shape').onclick=()=>$('#shape-picker').showModal();
    for(const button of $$('#shape-picker [data-shape-kind]')){
      button.onclick=()=>{
        $('#shape-picker').close();
        addShape(button.dataset.shapeKind,Number(button.dataset.shapeRadius)||0,Number(button.dataset.shapeSides)||0);
        setInspectorOpen(true);
      };
    }
    const viewSettings = $('#view-settings');
    const viewSummary = viewSettings.querySelector('summary');
    viewSummary.insertAdjacentHTML('afterbegin', svgIcon('sliders'));
    document.addEventListener('click', event => {
      if (viewSettings.open && !viewSettings.contains(event.target)) viewSettings.open = false;
    });
    viewSettings.addEventListener('keydown', event => {
      if (event.key !== 'Escape' || !viewSettings.open) return;
      event.stopPropagation();
      viewSettings.open = false;
      viewSummary.focus();
    });
    $$('[data-speech-kind]').forEach(button => {
      const kind = button.dataset.speechKind;
      const [label, icon] = SPEECH_COMPONENTS[kind];
      button.innerHTML = `${svgIcon(icon)}<span>${label}</span>`;
      button.draggable = true;
      button.addEventListener('dragstart', event => {
        event.dataTransfer.effectAllowed = 'copy';
        event.dataTransfer.setData(SPEECH_DRAG_TYPE, kind);
      });
      button.addEventListener('dragend', () => {
        $$('.artboard-canvas.drop-target').forEach(canvas => canvas.classList.remove('drop-target'));
      });
      button.onclick = () => {
        addBubble(kind);
        if (matchMedia('(max-width:640px)').matches) setLibraryOpen(false);
      };
    });
    $('#export-preset').onchange = event => changeFormat(event.target.value);
    $('#export-style').onchange = () => { state.exportStyle=$('#export-style').value; autosave(); render(); toast(state.exportStyle==='bleed'?'Arte a borde completo. Firma discreta en cada viñeta.':'Plantilla actualizada; mira la vista previa final antes de exportar.'); };
    $('#toggle-publication-guide').onclick=()=>{
      publicationGuide=!publicationGuide;
      try{localStorage.setItem(PUBLICATION_GUIDE_KEY,publicationGuide?'1':'0');}catch{}
      refreshPublicationGuide();
      if(publicationGuide)document.fonts?.ready.then(()=>{if(publicationGuide)refreshPublicationGuide();});
    };
    $('#toggle-grid').onclick = event => { state.grid = !state.grid; event.currentTarget.setAttribute('aria-pressed', String(state.grid)); render(); };
    $('#zoom-in').onclick = () => adjustZoom(1.1);
    $('#zoom-out').onclick = () => adjustZoom(1 / 1.1);
    $('#fit').onclick=resetEpisodeView;
    $('#episode-view-left').onclick=()=>rotateEpisodeView(-15);
    $('#episode-view-right').onclick=()=>rotateEpisodeView(15);
    ['#episode-reset-rotation','#episode-reset-rotation-phone'].forEach(selector=>{$(selector).onclick=enderezarEpisodeView;});
    const viewport = $('#stage-wrap');
    window.addEventListener('pointerdown',()=>{stopEpisodeRotation();stopComponentRotation();},true);
    window.addEventListener('blur',()=>{stopEpisodeRotation();stopComponentRotation();});
    // Window fallback preserves input even when WebKit cannot capture the pointer.
    window.addEventListener('pointermove', continueDrawing, true);
    window.addEventListener('pointerup', finishDrawing, true);
    window.addEventListener('pointercancel', cancelDrawing, true);
    window.addEventListener('blur', settleInk);
    window.addEventListener('scroll',()=>{inkLayoutRevision++;},{capture:true,passive:true});
    const layerControl = target => target.closest?.('.move-handle,.resize-handle,.rotate-handle');
    const stageInkTarget=target=>Boolean(target.closest?.('.artboard-canvas,.panel-fullscreen .stage-wrap'));
    installInkTouchGuard(viewport,event=>viewport.classList.contains('drawing-active')&&stageInkTarget(event.target)&&!layerControl(event.target));
    let resizeFrame = 0;
    window.addEventListener('resize', () => { if (!state) return; cancelAnimationFrame(resizeFrame); resizeFrame=requestAnimationFrame(() => { settleInk(); render(); }); });
    viewport.addEventListener('wheel', event => {
      if (!state || !(event.ctrlKey || event.metaKey)) return;
      event.preventDefault(); setZoom((state.zoom || 1) * Math.exp(-event.deltaY * .002), event.clientX, event.clientY);
    }, { passive:false });
    let spacePanning=false,stagePan=null,stageTap=null,nativePan=null,stageCoast=null;
    const navigationTouches=new Set();
    let suppressNavigationDrag=false;
    const tapMode = () => $('#toggle-draw').getAttribute('aria-pressed') === 'true';
    const pencilActive = () => (drawing || erasing)?.pointerType === 'pen';
    const touchInk = () => (drawing || erasing)?.pointerType === 'touch';
    const touchDistance=(a,b)=>Math.hypot(b.clientX-a.clientX,b.clientY-a.clientY);
    const overTapDrift=(a,b)=>touchDistance(a,b)>STAGE_TAP_DRIFT;
    const TAP_GROUP_MS=580,TAP_JOIN_MS=280,TAP_RELEASE_MS=260,TAP_CONTACT_DRIFT=14;
    const newTouchStream=()=>({contacts:new Map(),points:new Map(),started:null,firstRelease:null,total:0,peak:0,moved:false,invalid:false});
    // The paper, frames and pasteboard are one work surface. A contact need not
    // hit the absolutely positioned artwork element to navigate or undo.
    const canStartStageTap=target=>Boolean(state&&!$('#editor-view').hidden&&target instanceof Element&&viewport.contains(target)
      &&(!target.closest('button,input,select,a')||layerControl(target)));
    const canStartNativePan=target=>canStartStageTap(target)&&!layerControl(target)
      &&(tapMode()?!drawWithFinger:!target.closest('.placed,textarea,[contenteditable]'));
    const stageTapGroup=()=>({projectId:state.projectId,pointers:newTouchStream(),native:null,moved:false,blocked:Boolean(pencilActive())});
    function noteTapStart(stream,id,contact,time){
      if(id==null||stream.contacts.has(id))return;
      if(stream.started===null)stream.started=time;
      if(time-stream.started>TAP_JOIN_MS||stream.firstRelease!==null)stream.invalid=true;
      stream.contacts.set(id,{clientX:contact.clientX,clientY:contact.clientY});
      stream.points.set(id,{identifier:id,clientX:contact.clientX,clientY:contact.clientY});
      stream.total++;
      stream.peak=Math.max(stream.peak,stream.contacts.size);
      if(stream.peak>3)stream.invalid=true;
    }
    function noteTapMotion(stream,id,contact){
      const origin=stream?.contacts.get(id);
      if(!origin)return;
      stream.points.set(id,{identifier:id,clientX:contact.clientX,clientY:contact.clientY});
      if(touchDistance(origin,contact)>TAP_CONTACT_DRIFT)stream.moved=true;
    }
    function noteTapRelease(stream,id,contact,time,cancelled){
      if(!stream?.contacts.has(id))return;
      if(!cancelled)noteTapMotion(stream,id,contact);
      else stream.invalid=true;
      if(stream.firstRelease===null)stream.firstRelease=time;
      stream.contacts.delete(id);stream.points.delete(id);
    }
    function finishStageTap(tap,stream,time,cancelled=false){
      if(stageTap!==tap||stream.contacts.size)return;
      stageTap=null;finishStagePinch(!cancelled);
      if(tap.blocked||tap.moved||stream.moved||stream.invalid||stream.total!==stream.peak
        ||pencilActive()||tap.projectId!==state?.projectId||$('#editor-view').hidden
        ||time-stream.started>TAP_GROUP_MS||time-stream.firstRelease>TAP_RELEASE_MS
        ||(stream.peak!==2&&stream.peak!==3))return;
      stageIgnoreClickUntil=performance.now()+240;
      if(stream.peak===2&&undoStack.length){$('#undo').click();toast('Deshecho');}
      else if(stream.peak===3&&redoStack.length){$('#redo').click();toast('Rehecho');}
    }
    function takeOverFingerInk() {
      if(!touchInk())return;
      if(stageTap?.moved||stageTap?.pointers.moved||stageTap?.native?.moved||erasing?.changed){settleInk();return;}
      // A stationary first finger is still provisional: a second finger changes
      // its meaning from a dot/eraser tap to a gesture. Don't write either.
      const current=drawing||erasing;
      drawing=erasing=null;
      captureInkPointer(current,true);
      current.cursor?.remove();
      if(inkPreviewFrame){cancelAnimationFrame(inkPreviewFrame);inkPreviewFrame=0;}
      for(const segment of current.segments?.values()||[])segment.preview?.remove();
    }
    window.addEventListener('keydown', event => { if (event.code === 'Space' && !/INPUT|TEXTAREA|SELECT|BUTTON/.test(document.activeElement?.tagName || '') && !document.activeElement?.isContentEditable) { spacePanning = true; viewport.classList.add('pan-ready'); event.preventDefault(); } });
    window.addEventListener('keyup', event => { if (event.code === 'Space') { spacePanning = false; viewport.classList.remove('pan-ready'); } });
    viewport.addEventListener('taller:context-takeover',event=>{
      if(stageTap)stageTap.blocked=true;
      cancelEpisodeLayerGesture(true,event.detail?.pointerId);
      stageIgnoreClickUntil=performance.now()+240;
    });
    viewport.addEventListener('click',event=>{
      if(event.detail>0&&performance.now()<stageIgnoreClickUntil){
        event.preventDefault();event.stopImmediatePropagation();
      }
    },true);
    viewport.addEventListener('pointerdown', event => {
      if(typeof stopEpisodeRotation==='function')stopEpisodeRotation();
      if(event.pointerType==='pen'){
        if(stageTap)stageTap.blocked=true;
        cancelEpisodeLayerGesture(true);
        finishStagePinch(false);
        stageCoast=null;finishNativePan();
        if(stagePan?.pointerType==='touch')finishStagePan();
        takeOverFingerInk();
        return;
      }
      if(event.pointerType!=='touch')return;
      if(!stageTap&&canStartStageTap(event.target))stageTap=stageTapGroup();
      if(stageTap){
        if(pencilActive())stageTap.blocked=true;
        // Do not let PointerEvent geometry (reported differently on iPad)
        // veto the real TouchEvent navigation stream.
        if(!canStartStageTap(event.target)||Math.max(event.width||0,event.height||0)>64)stageTap.pointers.invalid=true;
        noteTapStart(stageTap.pointers,event.pointerId,event,event.timeStamp);
      }
      navigationTouches.add(event.pointerId);
      if(navigationTouches.size>1||stageTap?.pointers.contacts.size>1){
        if((stagePan?.moved||episodeLayerGesture?.moved)&&stageTap)stageTap.moved=true;
        suppressNavigationDrag=true;
        cancelEpisodeLayerGesture(true);
        finishStagePan();
        takeOverFingerInk();
        stageIgnoreClickUntil=performance.now()+240;
        if(stageTap&&!stageTap.native&&stageTap.pointers.contacts.size===2&&!stageTap.blocked){
          beginViewPinch([...stageTap.pointers.points.values()],'pointer');
        }else if(!stageTap?.native&&stageTap?.pointers.contacts.size>2){
          finishStagePinch(true);stageCoast=null;
        }
        event.preventDefault();event.stopPropagation();
      }
    },true);
    const noteTouchDrift=event=>{
      if(event.pointerType!=='touch'||!stageTap||stageTap.native)return;
      const stream=stageTap.pointers,origin=stream.contacts.get(event.pointerId);
      if(origin&&stream.peak===1&&overTapDrift(origin,event))stageTap.moved=true;
      noteTapMotion(stream,event.pointerId,event);
      if(!stageTap.native&&stream.contacts.size===2)updateViewPinch(event,[...stream.points.values()],'pointer');
    };
    const endTouch=event=>{
      const tap=stageTap,stream=tap?.pointers;
      if(event.pointerType!=='touch'||!stream?.contacts.has(event.pointerId))return;
      noteTapRelease(stream,event.pointerId,event,event.timeStamp,event.type==='pointercancel');
      // Native Safari contact lifetime takes precedence when PointerEvents
      // are cancelled while the actual touch fingers are still down.
      if(!tap.native){
        const cancelled=event.type==='pointercancel';
        if(cancelled)stageCoast=null;
        if(stream.contacts.size<2)releaseViewPinch(!cancelled);
        if(!stream.contacts.size){
          finishStageTap(tap,stream,event.timeStamp,cancelled);
          releaseStageCoast(event.timeStamp,!cancelled&&!tap.blocked);
        }
      }
    };
    function finishNativePan(){
      if(!nativePan)return;
      nativePan=null;viewport.classList.remove('panning');
    }
    function startNativePan(touch,afterPinch=false){
      nativePan={id:touch.identifier,origin:{clientX:touch.clientX,clientY:touch.clientY},
        view:episodeView,moved:false,afterPinch};
    }
    function moveNativePan(event,touch,tap){
      const pan=nativePan;
      if(!pan||pan.id!==touch.identifier)return;
      if(episodeLayerGesture?.pointerType==='touch'){finishNativePan();return;}
      const dx=touch.clientX-pan.origin.clientX,dy=touch.clientY-pan.origin.clientY;
      // No pointer capture or scrollLeft feedback in the native lane: Safari's
      // hit target and scrollable bounds can change while the table is moving.
      if(!pan.moved&&Math.hypot(dx,dy)<(pan.afterPinch?TAP_CONTACT_DRIFT:6))return;
      pan.moved=true;tap.moved=true;stageCoast=null;
      clearCanvasMenuPress();
      if(event.cancelable)event.preventDefault();
      suppressNavigationDrag=true;stageIgnoreClickUntil=performance.now()+240;
      viewport.classList.add('panning');
      episodeView={...pan.view,x:pan.view.x+dx,y:pan.view.y+dy};
      applyEpisodeView();
    }
    function nativeStageTouch(event){
      const touches=Array.from(event.touches||[]),changed=Array.from(event.changedTouches||[]);
      const direct=touches.filter(touch=>touch.touchType!=='stylus');
      const isStart=event.type==='touchstart';
      if(isStart){
        const local=direct.some(touch=>canStartStageTap(touch.target||event.target));
        if(!stageTap&&!local)return;
        if(!stageTap)stageTap=stageTapGroup();
        if(local&&typeof stopEpisodeRotation==='function')stopEpisodeRotation();
        if(pencilActive()||[...touches,...changed].some(touch=>touch.touchType==='stylus'))stageTap.blocked=true;
        if(!direct.length)return;
        const tap=stageTap;
        const needsNative=!tap.native;
        if(needsNative){
          // A native touchstart can arrive before or after pointerdown.
          // Once we've seen it, only the native stream updates the camera.
          if(pinchZoom?.source==='pointer')finishStagePinch(false);
          if(stagePan?.pointerType==='touch')finishStagePan();
          stageCoast=null;
        }
        const stream=tap.native ||= newTouchStream();
        const owned=direct.filter(touch=>stream.contacts.has(touch.identifier)||canStartStageTap(touch.target||event.target));
        if(owned.length!==direct.length)stream.invalid=true;
        for(const touch of owned){
          if(!stream.contacts.has(touch.identifier)&&Math.max(touch.radiusX||0,touch.radiusY||0)>32)stream.invalid=true;
          noteTapStart(stream,touch.identifier,touch,event.timeStamp);
        }
        if(tap.blocked)return;
        if(owned.length>1){
          if(nativePan?.moved||episodeLayerGesture?.moved)tap.moved=true;
          finishNativePan();stageCoast=null;
          suppressNavigationDrag=true;clearCanvasMenuPress();
          cancelEpisodeLayerGesture(true);takeOverFingerInk();
          if(event.cancelable)event.preventDefault();
          if(owned.length===2&&direct.length===2)beginViewPinch(owned,'native');
          else finishStagePinch(true);
        }else if(owned.length===1&&direct.length===1&&stream.peak===1
          &&episodeLayerGesture?.pointerType!=='touch'&&canStartNativePan(owned[0].target||event.target))startNativePan(owned[0]);
        return;
      }
      const tap=stageTap,stream=tap?.native;
      if(!stream)return;
      if(pencilActive()||[...touches,...changed].some(touch=>touch.touchType==='stylus'))tap.blocked=true;
      const owned=direct.filter(touch=>stream.contacts.has(touch.identifier));
      for(const touch of owned){
        const origin=stream.contacts.get(touch.identifier);
        if(event.type==='touchmove'&&origin&&stream.peak===1&&overTapDrift(origin,touch))tap.moved=true;
        noteTapMotion(stream,touch.identifier,touch);
      }
      if(event.type==='touchmove'){
        if(tap.blocked){finishNativePan();finishStagePinch(false);stageCoast=null;return;}
        if(owned.length===2&&direct.length===2)updateViewPinch(event,owned,'native');
        else if(owned.length===1&&direct.length===1)moveNativePan(event,owned[0],tap);
        return;
      }
      const cancelled=event.type==='touchcancel';
      if(cancelled)stream.invalid=true;
      if(owned.length<2)releaseViewPinch(!cancelled&&!tap.blocked);
      const changedById=new Map(changed.map(touch=>[touch.identifier,touch]));
      const remaining=new Set(owned.map(touch=>touch.identifier));
      for(const [id,origin] of stream.contacts){
        if(!remaining.has(id))noteTapRelease(stream,id,changedById.get(id)||origin,event.timeStamp,cancelled);
      }
      if(nativePan&&!remaining.has(nativePan.id))finishNativePan();
      if(owned.length===1&&stream.peak===2&&tap.moved&&!tap.blocked&&!cancelled&&!nativePan){
        startNativePan(owned[0],true);
      }
      if(!stream.contacts.size){
        finishNativePan();
        if(suppressNavigationDrag)stageIgnoreClickUntil=performance.now()+240;
        navigationTouches.clear();suppressNavigationDrag=false;
        finishStageTap(tap,stream,event.timeStamp,cancelled);
        releaseStageCoast(event.timeStamp,!cancelled&&!tap.blocked);
      }
    }
    for(const type of ['touchstart','touchmove','touchend','touchcancel']){
      // Safari may claim a scroll or browser zoom before a passive listener or
      // before PointerEvent capture. The work surface owns direct touch here.
      window.addEventListener(type,nativeStageTouch,{capture:true,passive:false});
    }
    for(const type of ['gesturestart','gesturechange']){
      viewport.addEventListener(type,event=>{
        if(stageTap?.native?.contacts.size>=2&&event.cancelable)event.preventDefault();
      },{passive:false});
    }
    viewport.addEventListener('pointermove',event=>{
      if(event.pointerType==='touch'&&suppressNavigationDrag){
        event.preventDefault();event.stopPropagation();
      }
    },true);
    const finishTouchNavigation=event=>{
      navigationTouches.delete(event.pointerId);
      if(!navigationTouches.size&&!stageTap?.native?.contacts.size){
        if(suppressNavigationDrag)stageIgnoreClickUntil=performance.now()+240;
        suppressNavigationDrag=false;
      }
    };
    window.addEventListener('pointerup',finishTouchNavigation,true);
    window.addEventListener('pointercancel',finishTouchNavigation,true);
    window.addEventListener('pointermove',noteTouchDrift,true);
    window.addEventListener('pointerup',endTouch,true);
    window.addEventListener('pointercancel',endTouch,true);
    viewport.addEventListener('pointerdown',event=>{
      if(!state?.selected||event.defaultPrevented||event.altKey||event.button!==0||spacePanning||pinchZoom||backgroundPickerItemId)return;
      const board=activeCanvas(),item=currentItem();
      if(!board||!item||item.locked||item.hidden||item.visible===false)return;
      const targetBoard=event.target.closest?.('.artboard-canvas');
      if(targetBoard&&targetBoard!==board)return;
      const selected=board.querySelector(`.placed.selected[data-id="${CSS.escape(item.id)}"]`);
      if(!selected||selected.contains(event.target))return;
      const selectedMove=beginEpisodeLayerMove.get(selected);
      // Hit the selected controls even if another layer visually covers them.
      if(event.target.closest?.('.placed')&&(!tapMode()||(!drawWithFinger&&event.pointerType==='touch'))){
        for(const handle of selected.querySelectorAll('.move-handle:not([hidden]),.resize-handle:not([hidden])')){
          const rect=handle.getBoundingClientRect();
          if(!rect.width||event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom)continue;
          if(handle.matches('.move-handle'))selectedMove?.(event,true);
          else handle.onpointerdown?.(event);
          return;
        }
      }
      if(tapMode()||!targetBoard)return;
      const p=episodeCanvasPoint(event,board);
      const local=rotateViewPoint(p.x-item.x-item.w/2,p.y-item.y-item.h/2,-(item.rotation||0));
      if(Math.abs(local.x)<=item.w/2&&Math.abs(local.y)<=item.h/2)selectedMove?.(event);
    },true);
    viewport.addEventListener('pointerdown', event => {
      if(event.defaultPrevented||!panelFocusActive() || event.target.closest('.artboard-canvas,button,input,textarea'))return;
      const board=activeCanvas();
      if(board)beginDrawing(event,board);
    });
    viewport.addEventListener('pointerdown', event => {
      const emptyNavigation= !tapMode() && !event.target.closest?.('.placed,button,input,textarea');
      const touchPan=event.pointerType==='touch'&&event.isPrimary&&!stageTap?.native&&!pinchZoom&&!layerControl(event.target)
        &&(emptyNavigation||(!drawWithFinger&&tapMode()&&canStartStageTap(event.target)));
      if (event.defaultPrevented || stagePan || (event.pointerType === 'touch' && pencilActive())
        || !(touchPan || (event.pointerType === 'mouse' && (event.button === 1 || (event.button === 0 && spacePanning))))) return;
      if(event.pointerType==='mouse')event.preventDefault();
      stagePan={x:event.clientX,y:event.clientY,left:viewport.scrollLeft,top:viewport.scrollTop,view:episodeView,pointerId:event.pointerId,pointerType:event.pointerType,moved:false};
      if(event.pointerType==='mouse'){
        try{viewport.setPointerCapture(event.pointerId);}catch{}
        viewport.classList.add('panning');
      }
    });
    viewport.addEventListener('pointermove', event => {
      if(!stagePan||event.pointerId!==stagePan.pointerId)return;
      if(!stagePan.moved&&stagePan.pointerType==='touch'){
        if(Math.hypot(event.clientX-stagePan.x,event.clientY-stagePan.y)<=STAGE_TAP_DRIFT)return;
        stagePan.moved=true;
        if(stageTap)stageTap.moved=true;
        try{viewport.setPointerCapture(event.pointerId);}catch{}
        viewport.classList.add('panning');
      }
      event.preventDefault();
      const dx=event.clientX-stagePan.x,dy=event.clientY-stagePan.y;
      viewport.scrollLeft=stagePan.left-dx;viewport.scrollTop=stagePan.top-dy;
      episodeView={...stagePan.view,x:stagePan.view.x+dx+viewport.scrollLeft-stagePan.left,y:stagePan.view.y+dy+viewport.scrollTop-stagePan.top};
      applyEpisodeView();
    });
    const finishStagePan = event => {
      if(!stagePan||(event&&(event.pointerId!==stagePan.pointerId
        ||(event.type==='lostpointercapture'&&event.target!==viewport))))return;
      const { pointerId } = stagePan;
      stagePan = null; viewport.classList.remove('panning');
      try { if (viewport.hasPointerCapture(pointerId)) viewport.releasePointerCapture(pointerId); } catch { /* Already released */ }
    };
    viewport.addEventListener('pointerup', finishStagePan); viewport.addEventListener('pointercancel', finishStagePan); viewport.addEventListener('lostpointercapture', finishStagePan);
    window.addEventListener('blur',()=>{
      stageTap=null;stageCoast=null;navigationTouches.clear();suppressNavigationDrag=false;cancelEpisodeLayerGesture();
      finishStagePinch(false);finishStagePan();finishNativePan();
      if(typeof stopEpisodeRotation==='function')stopEpisodeRotation();
    });
    function paintStagePinch(gesture) {
      gesture.frame=0;
      const sample=gesture.pending;
      gesture.pending=null;
      if(!sample||gesture.projectId!==state?.projectId||!gesture.anchor?.board.isConnected)return;
      applyEpisodeViewport(gesture.stage,gesture.fitScale,gesture.anchor,sample.x,sample.y,sample.zoom,sample.angle);
    }
    function finishStagePinch(flush) {
      const gesture=pinchZoom;
      pinchZoom=null;
      if(!gesture)return;
      if(gesture.frame)cancelAnimationFrame(gesture.frame);
      if(flush)paintStagePinch(gesture);
    }
    function beginViewPinch(touches,source){
      if(!state||touches.length!==2)return;
      finishStagePinch(true);
      const [a,b]=touches,x=(a.clientX+b.clientX)/2,y=(a.clientY+b.clientY)/2,stage=$('#stage');
      pinchZoom={source,distance:Math.max(1,touchDistance(a,b)),zoom:state.zoom||1,
        starts:touches.map(touch=>({clientX:touch.clientX,clientY:touch.clientY})),midpoint:{clientX:x,clientY:y},moved:false,
        touchIds:touches.map(touch=>touch.identifier),startAngle:degrees(Math.atan2(b.clientY-a.clientY,b.clientX-a.clientX)),angle:episodeView.angle,
        stage,projectId:state.projectId,fitScale:episodeFitScale(stage,viewport,tapMode()),anchor:chooseEpisodeAnchor(stage,x,y),
        frame:0,pending:null,lastSample:null};
    }
    function updateViewPinch(event,touches,source){
      const gesture=pinchZoom;
      if(!gesture||gesture.source!==source||touches.length!==2||pencilActive()||stageTap?.blocked)return;
      if(event.cancelable)event.preventDefault();
      const [a,b]=gesture.touchIds.map(identifier=>touches.find(touch=>touch.identifier===identifier));
      if(!a||!b)return;
      const distance=touchDistance(a,b),midpoint={clientX:(a.clientX+b.clientX)/2,clientY:(a.clientY+b.clientY)/2};
      gesture.moved ||= Math.abs(distance-gesture.distance)>STAGE_TAP_DRIFT||overTapDrift(gesture.midpoint,midpoint)
        ||[a,b].some((touch,index)=>touchDistance(gesture.starts[index],touch)>TAP_CONTACT_DRIFT);
      if(!gesture.moved)return;
      if(stageTap)stageTap.moved=true;
      gesture.pending=gesture.lastSample={zoom:Math.max(.35,Math.min(2.5,gesture.zoom*distance/gesture.distance)),
        angle:wrapAngle(gesture.angle+degrees(Math.atan2(b.clientY-a.clientY,b.clientX-a.clientX))-gesture.startAngle),
        x:midpoint.clientX,y:midpoint.clientY};
      if(typeof rememberViewTurn==='function')rememberViewTurn(gesture,gesture.lastSample.angle,event.timeStamp);
      if(!gesture.frame)gesture.frame=requestAnimationFrame(()=>paintStagePinch(gesture));
    }
    function releaseViewPinch(flush){
      const gesture=pinchZoom;
      if(!gesture)return;
      if(flush&&gesture.moved&&gesture.lastSample)stageCoast={gesture,sample:gesture.lastSample};
      else stageCoast=null;
      finishStagePinch(flush);
    }
    function releaseStageCoast(time,allowed){
      const coast=stageCoast;
      stageCoast=null;
      if(allowed&&coast&&typeof coastEpisodeRotation==='function')coastEpisodeRotation(coast.gesture,coast.sample,time);
    }
    const setLeftTab = tab => {
      const components = tab === 'components';
      $('#tab-components').setAttribute('aria-selected',String(components));
      $('#tab-layers').setAttribute('aria-selected',String(!components));
      $('#components-panel').hidden = !components;
      $('#layers-panel').hidden = components;
      if (!$('#reference-note').hidden) $('#library-title').textContent = components ? 'Referencias' : 'Capas';
      else $('#library-title').textContent = components ? 'Componentes' : 'Capas';
    };
    $('#tab-components').onclick = () => setLeftTab('components');
    $('#tab-layers').onclick = () => setLeftTab('layers');
    [$('#tab-components'),$('#tab-layers')].forEach((tab,index,tabs) => tab.onkeydown = event => {
      if (!['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return;
      event.preventDefault(); const next = event.key === 'Home' ? 0 : event.key === 'End' ? 1 : (index + (event.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length;
      tabs[next].focus(); tabs[next].click();
    });
    const setLibraryOpen = open => {
      const mobile=matchMedia('(max-width:640px)').matches,shell=$('#app-shell');
      if(mobile&&open){$('#inspector-panel').classList.remove('open');$('#mobile-properties').setAttribute('aria-expanded','false');}
      $('#library-panel').classList.toggle('open',open);
      if(!mobile)shell.classList.toggle('library-collapsed',!open);else shell.classList.remove('library-collapsed');
      $('#mobile-library').setAttribute('aria-expanded',String(open));
      (open?$('#close-library'):$('#mobile-library')).focus({preventScroll:true});
    };
    $('#mobile-library').onclick = () => {const mobile=matchMedia('(max-width:640px)').matches;setLibraryOpen(mobile?!$('#library-panel').classList.contains('open'):$('#app-shell').classList.contains('library-collapsed'));};
    $('#close-library').onclick = () => setLibraryOpen(false);
    $('#show-speech-library').onclick = () => {
      if ($('#app-shell').classList.contains('focus-mode')) $('#focus-mode').click();
      setLibraryOpen(true);
      setLeftTab('components');
      const shelf = $('#speech-library');
      shelf.open = true;
      shelf.querySelector('summary').focus();
    };
    const mobileLibraryBreakpoint = matchMedia('(max-width:640px)');
    const resetLibraryDrawerOnResize = event => {
      if (event.matches || !$('#library-panel').classList.contains('open')) return;
      $('#library-panel').classList.remove('open','dragging-from-library');
      $('#mobile-library').setAttribute('aria-expanded','false');
      $('#tab-components').focus({ preventScroll:true });
    };
    if (mobileLibraryBreakpoint.addEventListener) mobileLibraryBreakpoint.addEventListener('change', resetLibraryDrawerOnResize);
    else mobileLibraryBreakpoint.addListener(resetLibraryDrawerOnResize);
    $('#mobile-properties').onclick = () => {const drawer=matchMedia('(max-width:1100px)').matches;setInspectorOpen(drawer?!$('#inspector-panel').classList.contains('open'):$('#app-shell').classList.contains('inspector-collapsed'));};
    $('#close-inspector').onclick = () => setInspectorOpen(false);
    $('#focus-mode').onclick = () => setPanelFocus(!panelFocusActive());
    $('#theme-toggle').onclick = () => {
      const choices = ['system','dark','light']; const current = getThemeChoice(); const next = choices[(choices.indexOf(current) + 1) % choices.length];
      localStorage.setItem('mandarinita-editor-theme', next); applyTheme(next);
    };
    $('#confirm-delete').onclick = () => { if (pendingDeleteId) deleteProject(pendingDeleteId); pendingDeleteId = null; };
    $('#undo').onclick = () => { if (!undoStack.length) return; redoStack.push(JSON.stringify(state)); state = JSON.parse(undoStack.pop()); commit(); };
    $('#redo').onclick = () => { if (!redoStack.length) return; undoStack.push(JSON.stringify(state)); state = JSON.parse(redoStack.pop()); commit(); };
    $('#draw-undo').onclick = () => $('#undo').click();
    $('#draw-redo').onclick = () => $('#redo').click();
    $('#upload-asset').onclick = () => $('#asset-file').click();
    $('#asset-file').onchange = async event => {
      const file = event.target.files[0]; if (!file) return;
      const data = await new Promise(resolve => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.readAsDataURL(file); });
      const resource = { name: file.name.replace(/\.[^.]+$/, ''), src: data, aliases: [], category: 'character', approvedCutout: true, variants: [{ name: 'Importado', src: data }] };
      addResource(resource); event.target.value = '';
    };
    $('#toggle-draw').onclick = event => { const enabled = event.currentTarget.getAttribute('aria-pressed') !== 'true'; setDrawMode(enabled); };
    const alignmentToggle=$('#episode-alignment-toggle');
    if(alignmentToggle){
      const updateAlignmentToggle=()=>{
        alignmentToggle.setAttribute('aria-pressed',String(episodeAlignment));
        alignmentToggle.title=episodeAlignment?'Desactivar guías magnéticas':'Activar guías magnéticas';
      };
      alignmentToggle.innerHTML=svgIcon('magnet');
      updateAlignmentToggle();
      alignmentToggle.onclick=()=>{
        episodeAlignment=!episodeAlignment;
        try{localStorage.setItem(EPISODE_ALIGNMENT_KEY,episodeAlignment?'on':'off');}catch{}
        updateAlignmentToggle();
      };
    }
    installInkControls();
    window.MandarinitaDrawingWorkspace?.dock($('#draw-toolbar'),$('#stage-wrap'));
    const compactMore=$('#ink-compact-more'),drawBar=$('#draw-toolbar');
    const setCompactTools=expanded=>{
      drawBar.classList.toggle('compact-tools-expanded',expanded);
      compactMore.setAttribute('aria-expanded',String(expanded));
      compactMore.setAttribute('aria-label',expanded?'Menos herramientas de dibujo':'Más herramientas de dibujo');
      compactMore.querySelector('span').textContent=expanded?'Menos':'Más';
      if(!expanded)drawBar.querySelectorAll('details[open]').forEach(detail=>{detail.open=false;});
    };
    compactMore.onclick=()=>setCompactTools(compactMore.getAttribute('aria-expanded')!=='true');
    drawBar.addEventListener('taller-compact-reset',()=>setCompactTools(false));
    drawBar.addEventListener('keydown',event=>{
      if(event.key==='Escape'&&compactMore.getAttribute('aria-expanded')==='true'&&matchMedia('(max-width:600px)').matches){event.preventDefault();event.stopPropagation();setCompactTools(false);compactMore.focus();}
    });
    const compactScreen=matchMedia('(max-width:600px)');
    compactScreen.addEventListener?.('change',()=>setCompactTools(false));

    window.MandarinitaDrawingWorkspace?.dock($('#studio-ink-toolbar'),$('.component-studio-canvas-wrap'));
    refreshSeamControl();
    $('#draw-seam-mode').onclick = () => {
      settleInk();
      continuousDraw = !continuousDraw;
      try { localStorage.setItem(DRAW_SEAM_KEY, continuousDraw ? '1' : '0'); } catch {}
      refreshSeamControl();
      toast(continuousDraw ? 'Al cruzar viñetas, el trazo se guarda como un solo dibujo.' : 'Al cruzar viñetas, el trazo se separa en una capa por viñeta.');
    };
    for(const selector of ['#draw-new-layer','#component-studio-new-layer'])$(selector).innerHTML=svgIcon('layersPlus');
    $('#draw-new-layer').onclick=()=>createEpisodeDrawingLayer(false);
    $('#add-sketch-layer').onclick=()=>{setDrawMode(true);createEpisodeDrawingLayer(true);};
    $('#group-drawing').innerHTML = svgIcon('layers')+'<span class="ink-layer-label" aria-hidden="true">Capa</span>'; $('#end-drawing-object').innerHTML = svgIcon('fit');
    $('#draw-touch-draw').onclick = $('#component-studio-touch-draw').onclick = toggleFingerDrawing;
    refreshFingerControls();
    const lineSnapControls=$$('[data-ink-snap-line]');
    lineSnapControls.forEach(control=>{
      control.checked=snapReleasedLine;
      control.addEventListener('change',()=>{
        snapReleasedLine=control.checked;
        for(const other of lineSnapControls)other.checked=snapReleasedLine;
        try {localStorage.setItem(SNAP_RELEASED_LINE_KEY,snapReleasedLine?'1':'0');} catch {}
      });
    });
    $('#group-drawing').onclick = () => { if(drawingObjectId){finishDrawingObject();return;} drawingObjectId = currentItem()?.type === 'drawing' ? currentItem().id : '__new_drawing_object__'; syncDrawingLayerControls(); toast(currentItem()?.type === 'drawing' ? 'Los trazos se añadirán a la capa seleccionada.' : 'Los próximos trazos formarán una capa de dibujo.'); };
    $('#end-drawing-object').onclick = finishDrawingObject;
    $('#project-list').addEventListener('click', event => {
      const filter = event.target.closest('[data-project-filter]');
      if (filter) { $$('.project-filter').forEach(button => button.classList.toggle('active', button === filter)); renderProjectList(filter.dataset.projectFilter); }
    });
    document.addEventListener('keydown', event => {
      if(event.defaultPrevented || event.isComposing) return;
      const editing=editableShortcutTarget(event.target) || document.getSelection()?.isCollapsed===false;
      const openDialogs=$$('dialog[open]'),studio=$('#component-studio-dialog');
      const studioActive=studio.open && openDialogs.length===1;
      const key=event.key.toLowerCase();
      if(!editing && !event.altKey && (event.metaKey||event.ctrlKey) && (key==='z'||key==='y') && (studioActive || (!openDialogs.length && state && !$('#editor-view').hidden))) {
        event.preventDefault();
        const redo=key==='y'||event.shiftKey;
        if(studioActive)componentUndoAction(redo);
        else $(redo?'#redo':'#undo').click();
        return;
      }
      if(!openDialogs.length && state && !$('#editor-view').hidden && (event.ctrlKey||event.metaKey) && !event.altKey && !event.shiftKey && key==='s'){
        event.preventDefault();
        if(!event.repeat && autosave({requireLocal:true}))toast('Borrador guardado en este dispositivo');
        return;
      }
      if(openDialogs.length || editing || !state || $('#editor-view').hidden) return;
      const command=(event.ctrlKey||event.metaKey)&&!event.altKey;
      const scoped=layerShortcutScope(event.target);
      if(scoped && command && !event.shiftKey && !event.repeat && layerDestination()){
        const item=currentItem();
        if(key==='c' && copyLayer(item)){event.preventDefault();return;}
        if(key==='x' && cutLayer(item)){event.preventDefault();return;}
        if(key==='v' && pasteLayer()){event.preventDefault();return;}
        if(key==='d' && item && !item.locked){event.preventDefault();$('#duplicate')?.click();return;}
      }
      if(scoped && !command && !event.altKey && layerDestination() && state?.selected&&/^Arrow(Left|Right|Up|Down)$/.test(event.key)&&!['TEXTAREA','INPUT','SELECT'].includes(document.activeElement.tagName)&&!document.activeElement.isContentEditable){
        const item=currentItem();if(item&&!item.locked){event.preventDefault();if(!event.repeat)snapshot();const step=event.shiftKey?10:1;item.x+=event.key==='ArrowLeft'?-step:event.key==='ArrowRight'?step:0;item.y+=event.key==='ArrowUp'?-step:event.key==='ArrowDown'?step:0;const element=activeCanvas()?.querySelector(`[data-id="${item.id}"]`);if(element){element.style.left=`${item.x}px`;element.style.top=`${item.y}px`;element.syncContinuations?.(false);element.classList.toggle('offstage',isFullyOffstage(item));}renderOffstage();autosave();}
      }
      if (scoped && layerDestination() && !command && !event.altKey && (event.key === 'Delete' || (event.key === 'Backspace' && /Mac|iPhone|iPad/.test(navigator.platform||''))) && currentItem() && !currentItem().locked){event.preventDefault();if(!event.repeat)$('#delete')?.click();return;}
      if (event.key === 'Escape') {
        if(scoped && state.selected && layerDestination()){event.preventDefault();selectItem(null);return;}
        if(panelFocusActive()){event.preventDefault();setPanelFocus(false);return;}
        if ($('#library-panel').classList.contains('open') || !$('#app-shell').classList.contains('library-collapsed')) setLibraryOpen(false);
        else $('#library-panel').classList.remove('dragging-from-library');
        if ($('#inspector-panel').classList.contains('open') || !$('#app-shell').classList.contains('inspector-collapsed')) setInspectorOpen(false);
      }
    });
  }
  function refreshEpisodeHistory() {
    for(const [id,stack] of [['#draw-undo',undoStack],['#draw-redo',redoStack]])$(id).disabled=!stack.length;
  }
  function setDrawMode(enabled) {
    if (!enabled) {
      settleInk();
      $$('#draw-toolbar .ink-options').forEach(option=>option.open=false);
      $('#draw-toolbar').dispatchEvent(new Event('taller-compact-reset'));
    }
    $('#toggle-draw').setAttribute('aria-pressed', String(enabled)); $('#draw-toolbar').hidden = !enabled;
    if(!enabled)drawingObjectId=null;
    else {const selected=currentItem();drawingObjectId=selected?.type==='drawing'&&!selected.hidden&&!selected.locked?selected.id:null;}
    syncDrawingLayerControls();
    render();
  }
  function nextDrawingLayerName(layers) {
    let n=1;
    while(layers.some(layer=>layer.name===`Dibujo ${n}`))n++;
    return `Dibujo ${n}`;
  }
  function createEpisodeDrawingLayer(sketch=false){
    settleInk();
    const panel=currentPanel();
    snapshot();
    const layer={id:id(),type:'drawing',name:sketch?'Boceto privado':nextDrawingLayerName(panel.items),x:0,y:0,w:1,h:1,
      path:'',strokes:[],color:selectedColor,strokeWidth:tipSizes[brushMode],fillEnabled:false,
      fillColor:'#F87209',locked:false,rotation:0};
    if(sketch){layer.draftSketch=true;layer.opacity=35;layer.isolatedInk=true;layer.continuousInk=true;}
    panel.items.push(layer);
    state.selected=drawingObjectId=layer.id;
    syncDrawingLayerControls();
    commit();
    toast(sketch?'Boceto privado · 35 % de opacidad · no se exporta.':'Capa vacía creada. Los próximos trazos van aquí.');
  }
  function syncDrawingLayerControls() {
    const grouping = Boolean(drawingObjectId);
    $('#end-drawing-object').hidden = !grouping;
    $('#group-drawing').classList.toggle('active', grouping);
    $('#group-drawing').setAttribute('aria-pressed', String(grouping));
  }
  function finishDrawingObject() {
    drawingObjectId = null;
    syncDrawingLayerControls();
    toast('Capa de dibujo cerrada. Los próximos trazos quedan separados.');
  }
  function chooseDrawingBrush(mode) {
    brushMode=(mode==='eraser'||mode==='bucket')&&brushMode===mode?lastInkBrush:mode;
    if(brushMode!=='eraser'&&brushMode!=='bucket')lastInkBrush=brushMode;
    else {
      const bar=$('#component-studio-dialog').open?$('#studio-ink-toolbar'):$('#draw-toolbar');
      bar.querySelector('.ink-colors').open=false;bar.querySelector('.ink-controls').open=true;
    }
    refreshInkControls();
    $$('.artboard-canvas').forEach(board=>board.classList.toggle('eraser-active',brushMode==='eraser'));
  }
  function refreshInkControls(){
    $$('[data-ink-tip]').forEach(button=>{
      const active=button.dataset.inkTip===brushMode;
      button.setAttribute('aria-pressed',String(active));button.classList.toggle('active',active);
    });
    const effect=isEffectInk(brushMode);
    $$('[data-effect-controls]').forEach(group=>{
      group.hidden=!effect;
      group.querySelector('[data-effect-strength]').value=effectStrength[brushMode]||60;
      group.querySelector('output').textContent=(effectStrength[brushMode]||60)+'%';
      group.querySelector('[data-effect-mask]').checked=effectInside;
    });
    $$('.ink-effect-options > summary').forEach(summary=>{
      summary.classList.toggle('effect-active',effect);
      summary.title=effect ? INK_PROFILES[brushMode].label : 'Pinceles de efecto';
      summary.setAttribute('aria-label',effect ? 'Pinceles de efecto: '+INK_PROFILES[brushMode].label : 'Pinceles de efecto');
    });
    const filling=brushMode==='bucket';
    document.documentElement.classList.toggle('ink-bucket-active',filling);
    const activeWidth=tipSizes[brushMode]||tipSizes[lastInkBrush];
    for(const id of ['#brush-size','#component-studio-width']){$(id).max=effect?160:34;$(id).value=activeWidth;}
    for(const id of ['#draw-ink-width-value','#component-studio-width-value'])$(id).value=activeWidth;
    $$('.ink-width-preset').forEach(button=>button.setAttribute('aria-pressed',String(Number(button.dataset.inkWidth)===tipSizes[brushMode])));
    $$('[data-ink-erase-mode]').forEach(group=>{group.hidden=brushMode!=='eraser';group.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.eraseAs===eraserMode)));});
    $$('.ink-controls').forEach(group=>{
      group.dataset.tip=brushMode;
      const label=group.querySelector('.ink-settings-label');
      const comment=filling?'Abertura máxima del relleno: '+fillGap+' px':INK_PROFILES[brushMode].label+' · grosor '+activeWidth;
      label.textContent=filling?fillGap+' ↔':String(activeWidth);
      group.querySelector('.ink-width-controls').hidden=filling;
      group.querySelector('.ink-fill-settings').hidden=!filling;
      group.querySelector('[data-ink-gap]').value=fillGap;
      group.querySelector('[data-ink-gap]').setAttribute('aria-valuetext',fillGap+' píxeles');
      group.querySelector('[data-ink-gap-value]').textContent=fillGap+' px';
      label.title=comment;label.setAttribute('aria-label',comment);
    });
    $$('.color-swatch,.component-studio-color').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.color.toLowerCase()===selectedColor.toLowerCase())));
    $$('.ink-color-custom').forEach(input=>input.value=selectedColor);
    $$('.ink-color-trigger').forEach(trigger=>trigger.style.setProperty('--ink-current',selectedColor));
  }
  function installViewportControls() {
    const details = $$('#view-settings, .ink-workbar .ink-options, #component-drawing-guide');
    const fitOpenControls = () => {
      const viewport = window.visualViewport;
      const left = (viewport?.offsetLeft || 0) + 8;
      const top = (viewport?.offsetTop || 0) + 8;
      const right = left + (viewport?.width || innerWidth) - 16;
      const bottom = top + (viewport?.height || innerHeight) - 16;
      for (const entry of details) {
        if (!entry.open || !entry.getClientRects().length) continue;
        const panel = entry.querySelector('.view-settings-panel, .ink-options-panel');
        const trigger = entry.querySelector('summary').getBoundingClientRect();
        const dialog = entry.closest('dialog')?.getBoundingClientRect();
        const minX = Math.max(left, (dialog?.left ?? left) + (dialog ? 8 : 0));
        const maxX = Math.min(right, (dialog?.right ?? right) - (dialog ? 8 : 0));
        const minY = Math.max(top, (dialog?.top ?? top) + (dialog ? 8 : 0));
        const maxY = Math.min(bottom, (dialog?.bottom ?? bottom) - (dialog ? 8 : 0));
        panel.style.removeProperty('--control-panel-x');
        panel.style.removeProperty('--control-panel-y');
        panel.style.removeProperty('--control-panel-room');
        const rect = panel.getBoundingClientRect();
        const x = Math.max(minX, Math.min(rect.left, maxX - rect.width)) - rect.left;
        const below = maxY - rect.top;
        const above = trigger.top - minY - 5;
        const moveAbove = below < Math.min(panel.scrollHeight, 125) && above > below;
        const room = Math.max(36, Math.floor(moveAbove ? above : below));
        const y = moveAbove ? trigger.top - 5 - Math.min(room, rect.height) - rect.top : 0;
        panel.style.setProperty('--control-panel-x', `${Math.round(x)}px`);
        panel.style.setProperty('--control-panel-y', `${Math.round(y)}px`);
        panel.style.setProperty('--control-panel-room', `${room}px`);
      }
    };
    let frame = 0;
    const update = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => { frame = 0; fitOpenControls(); });
    };
    for (const entry of details) entry.addEventListener('toggle', update);
    window.addEventListener('resize', update);
    window.visualViewport?.addEventListener('resize', update);
    window.visualViewport?.addEventListener('scroll', update);
  }
  function installStudioSwatchDrag(palette){
    const dialog=$('#component-studio-dialog'),canvas=$('#component-studio-canvas');
    let drag=null,swallowClick=null;
    const clear=()=>{
      if(!drag)return;
      drag.preview?.remove();
      canvas.classList.remove('studio-color-drop');
      drag=null;
    };
    const canvasHit=event=>canvas.contains(document.elementFromPoint(event.clientX,event.clientY));
    palette.addEventListener('pointerdown',event=>{
      const swatch=event.target.closest('button[data-color]');
      swallowClick=null;
      if(drag||!swatch||event.isPrimary===false||event.button!==0||!dialog.open||!studioBucketEnabled())return;
      drag={id:event.pointerId,x:event.clientX,y:event.clientY,swatch,draft:componentDraft,layerId:componentLayerId};
      try{swatch.setPointerCapture(event.pointerId);}catch{}
    });
    window.addEventListener('pointerdown',event=>{if(drag&&event.pointerId!==drag.id)clear();},true);
    window.addEventListener('pointermove',event=>{
      if(drag?.id!==event.pointerId)return;
      if(!drag.preview){
        if(Math.hypot(event.clientX-drag.x,event.clientY-drag.y)<7)return;
        const preview=document.createElement('span');
        preview.className='studio-color-drag-preview';
        preview.style.backgroundColor=drag.swatch.dataset.color;
        preview.setAttribute('aria-hidden','true');
        dialog.append(preview);
        drag.preview=preview;
      }
      event.preventDefault();
      drag.preview.style.transform=`translate3d(${event.clientX+10}px,${event.clientY-30}px,0)`;
      canvas.classList.toggle('studio-color-drop',canvasHit(event));
    },true);
    window.addEventListener('pointerup',event=>{
      if(drag?.id!==event.pointerId)return;
      const {swatch,draft,layerId,preview}=drag;
      clear();
      if(!preview)return;
      swallowClick=swatch;
      if(dialog.open&&draft===componentDraft&&layerId===componentLayerId&&canvasHit(event)){
        swatch.closest('details').open=false;
        paintBucketTap(canvas,event,swatch.dataset.color);
      }
    },true);
    palette.addEventListener('click',event=>{
      const swatch=event.target.closest('button[data-color]');
      if(swatch&&swatch===swallowClick&&event.detail!==0){event.preventDefault();event.stopImmediatePropagation();}
      swallowClick=null;
    },true);
    for(const type of ['pointercancel','lostpointercapture'])window.addEventListener(type,event=>{if(event.pointerId===drag?.id)clear();},true);
    window.addEventListener('blur',clear);
    dialog.addEventListener('close',clear);
  }
  function installInkControls(){
    installInkBucket();
    installViewportControls();
    document.addEventListener('pointerdown', event=>{
      for(const option of $$('.ink-options[open]'))if(!option.contains(event.target))option.open=false;
    });
    document.addEventListener('keydown',event=>{
      if(event.key!=='Escape')return;
      const option=event.target.closest?.('.ink-options[open]');
      if(option){event.preventDefault();option.open=false;option.querySelector('summary').focus();}
    });
    $$('[data-ink-tip]').forEach(button=>{
      const mode=button.dataset.inkTip,{icon,label}=INK_PROFILES[mode];
      button.innerHTML=svgIcon(icon)+(isEffectInk(mode)?'<span>'+label+'</span>':'');
      button.title=label;button.setAttribute('aria-label',label);
      button.onclick=()=>{
        chooseDrawingBrush(mode);
        const menu=button.closest('.ink-effect-options');
        if(menu){menu.open=false;menu.querySelector('summary').focus();}
      };
    });
    $$('.ink-effect-options > summary').forEach(summary=>summary.innerHTML=svgIcon('airbrush'));
    $$('[data-effect-controls]').forEach(group=>{
      group.querySelector('[data-effect-strength]').oninput=event=>{if(isEffectInk(brushMode)){effectStrength[brushMode]=Number(event.target.value);refreshInkControls();}};
      group.querySelector('[data-effect-mask]').onchange=event=>{effectInside=event.target.checked;refreshInkControls();};
    });
    $$('.ink-controls').forEach(group=>{
      const range=group.querySelector('.ink-width-controls input[type=range]');
      range.oninput=()=>{tipSizes[brushMode]=Number(range.value);refreshInkControls();};
      group.querySelectorAll('[data-erase-as]').forEach(button=>{button.onclick=()=>{eraserMode=button.dataset.eraseAs;refreshInkControls();};});
      for(const size of [2,5,10,18,30]){
        const button=document.createElement('button');
        button.type='button';button.className='ink-width-preset';button.dataset.inkWidth=size;
        button.setAttribute('aria-label',`Grosor ${size}`);button.title=`Grosor ${size}`;
        button.style.setProperty('--nib-size',`${Math.min(17,3+size*.46)}px`);
        button.onclick=()=>{tipSizes[brushMode]=size;refreshInkControls();};
        group.querySelector('.ink-preset-widths').append(button);
      }
    });
    for(const [selector,studio] of [['#color-palette',false],['#component-studio-palette',true]]){
      const root=$(selector);
      const colors=[['Contorno Mandarinita',ISOTYPE_INK],['Negro','#000000'],['Negro cálido','#282522'],['Mandarina','#F87209'],['Verde hoja','#607D3B'],['Terracota','#A8522B'],
        ['Blanco','#FFFFFF'],['Amarillo','#F7C843'],['Verde agua','#6CA8A4'],['Coral claro','#F5B6A8'],['Lavanda','#B7B2E7']];
      for(const [label,color] of colors){
        const button=document.createElement('button');button.type='button';button.className=studio?'component-studio-color':'color-swatch';
        button.dataset.color=color;button.style.backgroundColor=color;button.title=studio?`${label} · arrastra al dibujo para rellenar`:label;button.setAttribute('aria-label',`Color: ${label}`);
        button.onclick=()=>{selectedColor=color;refreshInkControls();const popup=root.closest('details');popup.open=false;popup.querySelector('summary').focus();};root.append(button);
      }
      const custom=document.createElement('input');custom.type='color';custom.className='ink-color-custom';custom.setAttribute('aria-label','Elegir otro color');custom.title='Elegir otro color';
      custom.oninput=()=>{selectedColor=custom.value;refreshInkControls();};root.append(custom);
      if(studio)installStudioSwatchDrag(root);
    }
    refreshInkControls();
  }
  function crc32(bytes) { let crc = -1; for (const byte of bytes) { crc ^= byte; for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0); } return (crc ^ -1) >>> 0; }
  function loadImage(src) { return new Promise((resolve, reject) => { const image = new Image(); image.onload = () => resolve(image); image.onerror = reject; image.src = src; }); }

  function getThemeChoice() {
    const saved = localStorage.getItem('mandarinita-editor-theme');
    return saved === 'dark' || saved === 'light' ? saved : 'system';
  }
  function applyTheme(choice = getThemeChoice()) {
    const systemDark = matchMedia('(prefers-color-scheme: dark)').matches;
    const dark = choice === 'dark' || (choice === 'system' && systemDark);
    document.documentElement.classList.toggle('theme-dark', dark);
    document.documentElement.dataset.themeChoice = choice;
    const label = choice === 'system' ? 'Sistema' : choice === 'dark' ? 'Oscuro' : 'Claro';
    const themeButton = $('#theme-toggle');
    themeButton.innerHTML = '<span>Apariencia · '+label+'</span>'+svgIcon(choice === 'system' ? 'monitor' : choice === 'dark' ? 'moon' : 'sun');
    themeButton.title = `Tema: ${label} · cambiar`;
    themeButton.setAttribute('aria-label', `Tema ${label}. Cambiar tema`);
  }
  migrateLegacyProject();
  applyTheme();
  matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => { if (getThemeChoice() === 'system') applyTheme('system'); });
  const updateResumeKey = 'mandarinita:resume-after-update';
  window.addEventListener('mandarinita:before-workspace-refresh', event => {
    const block = message => { event.preventDefault(); event.detail.block(message); };
    if (document.querySelector('dialog[open]')) {
      block('Termina o cierra la ventana actual antes de recargar.');
      return;
    }
    if (!state || $('#editor-view').hidden) return;
    settleInk();
    if (!autosave({requireLocal:true})) {
      block('No pude guardar el borrador en este dispositivo. Descarga el archivo editable antes de recargar.');
      return;
    }
    try { sessionStorage.setItem(updateResumeKey,state.projectId); } catch { /* The saved draft is still available from Mis borradores. */ }
  });
  $('#open-approved-library')?.addEventListener('click',openApprovedLibrary);
  $('#approved-library-close')?.addEventListener('click',()=>$('#approved-library-dialog').close());
  $('#approved-library-dialog')?.addEventListener('close',()=>{qaLibrarySession++;qaLibraryAnchor=null;});
  installSceneTurn(); installEvents(); setupResourceFilters(); setupComponentStudio();  loadCloudBases(); const migratedIds=migrateInvalidLocalProjectIds(); renderProjectList(); const cloudStart = setupCloudSync(); void checkDraftPublications();
  const readerEpisode = new URLSearchParams(location.search).get('edit-episode');
  if (readerEpisode) void cloudStart.then(() => openEpisodeFromReader(readerEpisode));
  try {
    const resume = sessionStorage.getItem(updateResumeKey);
    sessionStorage.removeItem(updateResumeKey);
    if (!readerEpisode && resume && validProjectId(resume) && localProject(resume)) void openProject(resume);
  } catch { /* The draft list is already available. */ }
  if(migratedIds)toast('Se corrigió el identificador de un borrador antiguo. Su contenido quedó guardado en este dispositivo.');
})();
