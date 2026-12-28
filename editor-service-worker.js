const CACHE_NAME = 'mandarinita-editor-v148-publication-guide-qa';
const APP_SHELL = [
  '/editor.css?v=20261228-publication-guide-qa',
  '/editor.js?v=20261228-publication-guide-qa',
  '/editor-alignment-guides.js?v=1',
  '/editor-author-sketchbook.js?v=1',
  '/editor-animation.css?v=21',
  '/editor-animation-video.js?v=15',
  '/editor-drawing-workspace.js?v=5',
  '/editor-animation-cels.js?v=19',
  '/editor-animation.js?v=22',
  '/editor-character-gyro.css?v=2',
  '/editor-character-gyro.js?v=3',
  '/editor-scene-turn.css?v=1',
  '/editor-scene-turn.js?v=1',
  '/editor-instagram-publisher.js?v=20261226-taller-clean-rc',
  '/editor-instagram-schedule.js',
  '/editor-instagram-import.js',
  '/editor-instagram-matching.js?v=20261203-2',
  '/editor-episode-recovery.js?v=20261203-3',
  '/editor-art-catalog.json',
  '/assets/taller-revision/mandy-confundida-18-3.webp',
  '/assets/taller-revision/mando-mascara-respirador-18-3.webp',
  '/assets/taller-revision/fogata-15-3.webp',
  '/assets/taller-revision/mandy-fregando-45-1.webp',
  '/assets/taller-revision/portarrollos-vacio-45-4.webp',
  '/merch-surface.js?v=2',
  '/assets/merch-blank-studio.png',
  '/assets/merch-blank-stationery.png',
  '/assets/print/product-fronts.webp',
  '/assets/taller-revision/aguacatelo-brazo-pinza-80-2.webp',
  '/assets/taller-revision/aguacatelo-brazo-sujeta-80-2.webp',
  '/assets/taller-revision/aguacatelo-funda-pan-80-1.webp',
  '/assets/taller-revision/auto-mando-100-3.webp',
  '/assets/taller-revision/cielo-turquesa-nube-30-2.webp',
  '/assets/taller-revision/cucaracha-vuelo-35-4.webp',
  '/assets/taller-revision/escritorio-volcado-35-4.webp',
  '/assets/taller-revision/mando-bigote-82-3.webp',
  '/assets/taller-revision/mando-espaldas-71-1.webp',
  '/assets/taller-revision/mando-hoja-angular-92-2.webp',
  '/assets/taller-revision/mando-ojos-mirada-lateral-92-2.webp',
  '/assets/taller-revision/mando-silla-22-7.webp',
  '/assets/taller-revision/mesa-cuencos-59-4.webp',
  '/assets/taller-revision/regalo-lazo-22-5.webp',
  '/assets/taller-revision/sol-30-2.webp',
  '/editor.webmanifest',
  '/workspace-install.css?v=1',
  '/workspace-install.js?v=1',
  '/assets/mandarinita-logo.svg',
  '/assets/favicon.svg',
  '/assets/mandarinita-logo-white.svg',
  '/assets/mandarinita-workspace-192.png',
  '/assets/mandarinita-workspace-512.png',
  '/assets/mandarinita-workspace-maskable-512.png',
  '/assets/mandarinita-workspace-180.png',
  '/assets/mandarinita-workspace-shortcut-96.png',
  '/assets/fonts/baloo-2-latin.woff2',
  '/assets/fonts/bangers-latin.woff2',
  '/assets/fonts/comic-neue-regular.ttf',
  '/assets/fonts/comic-neue-bold.ttf',
  '/assets/fonts/lilita-one-latin.woff2',
  '/assets/fonts/fredoka-latin.woff2',
  '/assets/fonts/work-sans-latin.woff2',
  '/assets/characters/mando-transparent.webp',
  '/assets/characters/mando-episodio-82-3.png',
  '/assets/characters/mandy-transparent.webp',
  '/assets/characters/greg-transparent.webp',
  '/assets/characters/greg-episodio-14-1.png',
  '/assets/characters/greg-episodio-82-1.png',
  '/assets/characters/limon-agrio-transparent.webp',
  '/assets/characters/aguacatelo-transparent.png',
  '/assets/characters/morita.png',
  '/assets/characters/morita-carrera-episodio-59-3.png',
  '/assets/characters/morita-carrera-episodio-59-4.png',
  '/assets/characters/sra-pera-transparent.webp',
  '/assets/characters/champi-transparent.webp',
  '/assets/characters/cherrys-transparent.webp',
  '/assets/characters/don-guineo-transparent.webp',
  '/assets/characters/don-pepino-transparent.webp',
  '/assets/characters/manzanillo-transparent.webp',
  '/assets/characters/sandy-transparent.webp',
  '/assets/characters/superfreso-transparent.webp',
  '/assets/objects/review/paperclip-episode-85-3-review.png',
  '/assets/objects/review/envelope-episode-85-1-review.png',
  '/assets/objects/review/toilet-episode-77-3-review.png',
  '/assets/backgrounds/review/sky-clouds-episode-85-1.png',
  '/assets/stickers/sticker-pack-01.webp',
  '/assets/stickers/sticker-pack-02.webp',
  '/assets/stickers/sticker-pack-03.webp',
  '/assets/stickers/sticker-pack-04.webp',
  '/assets/stickers/sticker-pack-05.webp',
  '/assets/stickers/sticker-pack-06.webp',
  '/assets/stickers/sticker-pack-07.webp'
];

if(self.location.hostname==='mandarinita-taller-qa.pages.dev')APP_SHELL.push('/assets/brand/brand-palette.mjs',"/assets/brand/mandarinita-imagotipo-negro.svg","/assets/brand/mandarinita-simbolo-negro.svg","/assets/brand/mandarinita-imagotipo-blanco.svg","/assets/brand/mandarinita-simbolo-blanco.svg","/assets/brand/mandarinita-imagotipo-naranja.svg","/assets/brand/mandarinita-simbolo-naranja.svg","/assets/brand/mandarinita-imagotipo-verde.svg","/assets/brand/mandarinita-simbolo-verde.svg","/assets/brand/mandarinita-imagotipo-gris.svg","/assets/brand/mandarinita-simbolo-gris.svg");
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(APP_SHELL.map(url => new Request(url, { redirect: 'error' })))));
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('mandarinita-editor-') && key !== CACHE_NAME).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});

self.addEventListener('message', event => {
  if (event.data?.type !== 'CLEAR_EDITOR_CACHE') return;
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('mandarinita-editor-')).map(key => caches.delete(key)))).then(() => event.ports[0]?.postMessage({ ok:true })));
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') return;

  const isEditorFile = /^\/(editor(?:-instagram-(?:publisher|schedule|import|matching)|-episode-recovery|-character-gyro|-scene-turn|-drawing-workspace|-animation(?:-video|-cels)?)?\.(?:css|js|webmanifest)|merch-surface\.js|workspace-install\.(?:css|js)|editor-art-catalog\.json|assets\/|docs\/art-review\/cutouts\/.*\.png$)/.test(url.pathname);
  if (!isEditorFile) return;
  // respondWith must be called synchronously during fetch dispatch. Check the
  // client inside that promise so this root-scoped worker leaves the public
  // site's requests and cache behavior untouched.
  event.respondWith((async () => {
    const client = await self.clients.get(event.clientId);
    if (!client || !/^\/editor(?:\.html|\/?$)/.test(new URL(client.url).pathname)) return fetch(request);
    const cached = await caches.match(request);
    if (cached) return cached;
    const response = await fetch(request);
    if (response.ok && !response.redirected && response.type === 'basic') caches.open(CACHE_NAME).then(cache => cache.put(request, response.clone()));
    return response;
  })());
});
