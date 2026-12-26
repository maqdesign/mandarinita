import { activeBanners, carouselDotsMarkup, embeddedBannerJson, readPublicBanners } from './_lib/public-banners.js';
import { episodeShareRequest, rewriteEpisodeShare } from './_lib/episode-share.js';
import { isManagedSectionPage, renderPublicSections } from './_lib/site-sections.js';
import { analyticsDay, analyticsPath } from './_lib/analytics.js';
import { isAllowedEmail, isAuthConfigured, missingAuthSettings, readSession } from './_lib/session.js';

const FIXED_QA_ONLY_PATHS = new Set(["/prototypes/brand-monochrome-preview","/prototypes/brand-monochrome-preview.html","/assets/brand/catalog.json","/assets/brand/brand-palette.mjs","/assets/brand/README.md","/assets/brand/mandarinita-imagotipo-negro.svg","/assets/brand/mandarinita-simbolo-negro.svg","/assets/brand/mandarinita-imagotipo-blanco.svg","/assets/brand/mandarinita-simbolo-blanco.svg","/assets/brand/mandarinita-imagotipo-naranja.svg","/assets/brand/mandarinita-simbolo-naranja.svg","/assets/brand/mandarinita-imagotipo-verde.svg","/assets/brand/mandarinita-simbolo-verde.svg","/assets/brand/mandarinita-imagotipo-gris.svg","/assets/brand/mandarinita-simbolo-gris.svg",'/prototypes/character-library-preview','/prototypes/character-library-preview.html','/prototypes/character-library-preview.css','/prototypes/character-library-preview.js','/prototypes/character-library-preview.json','/prototypes/character-library-bridge.mjs','/prototypes/stationery-preview','/prototypes/stationery-preview.html','/prototypes/onion-skin-preview','/prototypes/onion-skin-preview.html']);
const PRIVATE_EDITOR_PATHS = new Set([
  ...FIXED_QA_ONLY_PATHS,
  '/editor-merch-lab', '/editor-merch-lab.html', '/editor-merch-lab.js', '/merch-workshop.css', '/merch-model.js', '/merch-catalog.js', '/merch-surface.js',
  '/editor', '/editor/', '/editor.html', '/editor.css', '/editor.js', '/editor-instagram-publisher.js', '/editor-instagram-schedule.js', '/editor-instagram-import.js', '/editor-instagram-matching.js',
  '/editor-author-sketchbook.js', '/editor-animation.css', '/editor-animation.js', '/editor-animation-cels.js', '/editor-animation-video.js', '/editor-drawing-workspace.js', '/editor-alignment-guides.js',
  '/editor-character-gyro.css', '/editor-character-gyro.js', '/editor-scene-turn.css', '/editor-scene-turn.js',
  '/editor.webmanifest', '/workspace-install.js', '/workspace-install.css', '/editor-service-worker.js', '/editor-art-catalog.json',
  '/admin', '/admin/', '/admin.html', '/admin.css', '/admin.js', '/admin-summary.js', '/admin-banner-art.css',
  '/admin-secciones', '/admin-secciones/', '/admin-secciones.html', '/admin-secciones.js', '/admin-secciones.css',
  '/admin-buzon.html', '/admin-rendimiento.html', '/admin-rendimiento.css', '/admin-data.js', '/admin-insights-model.js'
]);
const HERO_IMAGE_PATH = /^(?:assets\/[A-Za-z0-9._/-]+\.(?:png|webp|jpe?g)|\/api\/site-content\/image\/(?:site-content\/hero\/)?[0-9a-f-]{36}\.(?:png|webp|jpg)|\/api\/published-episodes\/ep-[A-Za-z0-9_-]{1,96}\/[1-9][0-9]?\.png\?v=[0-9a-f-]{36})$/i;

const STATIC_HERO_SRCSET = '/assets/hero-mandy-mando-morita-480.webp 480w, /assets/hero-mandy-mando-morita-720.webp 720w, /assets/hero-mandy-mando-morita-1080.webp 1080w';
const STATIC_HERO_PATH = /^\/assets\/hero-mandy-mando-morita\.(?:png|webp)$/;
const HERO_PREVIEW_SIZES = '(max-width: 680px) 82vw, (max-width: 1100px) 46vw, 575px';
const attribute = value=>String(value).replace(/[&"<]/g,ch=>({'&':'&amp;','"':'&quot;','<':'&lt;'})[ch]);
const heroSrcset = (responsive,format)=>(responsive?.preview?.[format]||[]).map(item=>`${item.url} ${item.width}w`).join(', ');

async function updateHomeShareImage(request, env, next) {
  const response = await next();
  if (!env.MANDARINITA_INBOX) return response;
  try {
    if (!response.ok || !response.headers.get('content-type')?.startsWith('text/html')) return response;
    if (new URL(request.url).searchParams.has('admin-banner-preview')) return response;
    const instant = new Date();
    const banners = await readPublicBanners(env, instant);
    if (!banners?.length) return response;
    const active = activeBanners(banners,instant);
    const banner = active[0] || null;
    const fields = banner?.fields || {};
    const lang = new URL(request.url).searchParams.get('lang') === 'en' ? 'en' : 'es';
    const hero = { image_path: fields['hero.image']?.es, alt_es: fields['hero.image.alt']?.[lang], effect: fields['hero.effect']?.es };
    const imagePath = hero.image_path;
    const imageUrl = imagePath && HERO_IMAGE_PATH.test(imagePath) && !imagePath.split('/').includes('..')
      ? new URL(imagePath.startsWith('/') ? imagePath : `/${imagePath}`, request.url).href
      : null;
    const effect = hero.effect === 'still' ? 'still' : 'orbit';
    const rewriter = new HTMLRewriter().on('section.hero', { element(element) {
      element.append('<script id="public-hero-banners" type="application/json">' + embeddedBannerJson(banners) + '</script>', { html: true });
      if (!banner) return;
      const featured = fields['hero.mediaType']?.es === 'episode';
      const angle = fields['hero.mediaStyle']?.es;
      const paper = angle !== 'tilt-left' && angle !== 'tilt-right';
      element.setAttribute('data-featured', featured ? 'episode' : 'image');
      element.setAttribute('data-is-new', String(featured && fields['hero.isNew']?.es === 'true'));
      if (featured && paper) element.setAttribute('class', (element.getAttribute('class') || '') + ' hero-paper-banner');
    }});
    // Match the scheduled client view on first paint, including the exact
    // active count and ordering; no dummy carousel row on a 0/1-banner page.
    if(active.length>=2){
      const english=lang==='en';
      const localizedLabel=(selector,es,en)=>rewriter.on(selector,{element(node){node.setAttribute('aria-label',english?en:es);}});
      rewriter.on('#hero-carousel-controls',{element(node){node.removeAttribute('hidden');node.setAttribute('inert','');}});
      rewriter.on('#hero-carousel-status',{element(node){node.setInnerContent(english?`Banner 1 of ${active.length}`:`Banner 1 de ${active.length}`);node.setAttribute('aria-live','off');}});
      rewriter.on('#hero-carousel-dots',{element(node){
        node.setInnerContent(carouselDotsMarkup(active,lang),{html:true});
      }});
      localizedLabel('#hero-carousel-controls','Controles del carrusel de portada','Homepage carousel controls');
      localizedLabel('#hero-carousel-previous','Banner anterior','Previous banner');
      localizedLabel('#hero-carousel-next','Banner siguiente','Next banner');
      localizedLabel('#hero-carousel-dots','Elegir banner','Choose banner');
      localizedLabel('#hero-carousel-toggle','Pausar rotación automática','Pause automatic rotation');
      localizedLabel('#hero-carousel-progress','Progreso de este banner','Banner progress');
      rewriter.on('#hero-carousel-toggle-label',{element(node){node.setInnerContent(english?'Pause':'Pausar');}});
      rewriter.on('#hero-carousel-timing',{element(node){node.setInnerContent(english?'8 s per banner':'8 s por banner');}});
    }
    if (banner) {
      const description=fields['hero.description']?.[lang];
      if(typeof description==='string')rewriter.on('.hero-description',{element(node){if(description.trim())node.removeAttribute('hidden');else node.setAttribute('hidden','');}});
      rewriter.on('.hero [data-live-content]', { element(element) {
        const value = fields[element.getAttribute('data-live-content')];
        if (typeof value?.[lang] !== 'string') return;
        element.setInnerContent(value[lang]);
        if (typeof value.es === 'string') element.setAttribute('data-es', value.es);
        if (typeof value.en === 'string') element.setAttribute('data-en', value.en);
      }});
      rewriter.on('.hero-art-family', { element(element) {
        const featured = fields['hero.mediaType']?.es === 'episode';
        const angle = fields['hero.mediaStyle']?.es;
        element.setAttribute('data-featured', featured ? 'episode' : 'image');
        element.setAttribute('data-composition', featured ? (angle === 'tilt-left' || angle === 'tilt-right' ? 'full' : 'paper') : '');
        element.setAttribute('data-angle', angle === 'tilt-left' ? 'left' : 'right');
      }});
      let destination;
      try {
        const site = new URL(request.url);
        const url = new URL(banner.ctaHref || '/episodios?view=calendario', site.origin);
        if (url.origin === site.origin && !url.username && !url.password) {
          if (lang === 'en' && !url.hash) url.searchParams.set('lang', 'en');
          destination = url.pathname + url.search + url.hash;
        }
      } catch {}
      if (destination) rewriter.on('.hero-copy .button-dark, .hero-art-link', { element: element => element.setAttribute('href', destination) });
    }
    if (imageUrl) {
      rewriter
        .on('meta[property="og:image"]', { element: element => element.setAttribute('content', imageUrl) })
        .on('meta[property="og:image:secure_url"]', { element: element => element.setAttribute('content', imageUrl) })
        .on('meta[property="og:image:width"]', { element: element => element.remove() })
        .on('meta[property="og:image:height"]', { element: element => element.remove() })
        .on('meta[name="twitter:image"]', { element: element => element.setAttribute('content', imageUrl) });
    }
    if (imageUrl && hero.alt_es) {
      rewriter
        .on('meta[property="og:image:alt"]', { element: element => element.setAttribute('content', hero.alt_es) })
        .on('meta[name="twitter:image:alt"]', { element: element => element.setAttribute('content', hero.alt_es) });
    }
    if (imageUrl) {
      const responsive=banner?.imageResponsive;
      const isStaticHero=STATIC_HERO_PATH.test(new URL(imageUrl).pathname);
      const avif=heroSrcset(responsive,'avif'), webp=isStaticHero?STATIC_HERO_SRCSET:heroSrcset(responsive,'webp');
      const sources=[['avif',avif],['webp',webp]].filter(([,srcset])=>srcset)
        .map(([format,srcset])=>`<source class="hero-preview-${format}" type="image/${format}" srcset="${attribute(srcset)}" sizes="${attribute(HERO_PREVIEW_SIZES)}">`).join('');
      if(!isStaticHero){
        rewriter.on('source.hero-static-preview',{element(node){node.remove();}});
        if(sources)rewriter.on('picture.hero-responsive-picture',{element(node){node.prepend(sources,{html:true});}});
      }
      // Preload one preferred candidate list, never both WebP and AVIF. Browsers
      // that cannot use this type discover their fallback from the picture.
      rewriter.on('head',{element(node){
        const preferred=avif||webp;
        const preload=preferred
          ? `<link rel="preload" as="image" type="image/${avif?'avif':'webp'}" imagesrcset="${attribute(preferred)}" imagesizes="${attribute(HERO_PREVIEW_SIZES)}" fetchpriority="high">`
          : `<link rel="preload" as="image" href="${attribute(imageUrl)}" fetchpriority="high">`;
        node.append(preload,{html:true});
      }});
      rewriter.on('img.hero-family-image', { element: element => {
        if (imageUrl) {
          element.setAttribute('src', imageUrl);
          element.setAttribute('data-server-hero-src', imageUrl);
          if(responsive?.dimensions){const {width,height}=responsive.dimensions;element.setAttribute('width',String(width));element.setAttribute('height',String(height));element.setAttribute('style',`--episode-aspect-ratio:${width} / ${height}`);}

        }
        if (hero.alt_es) element.setAttribute('alt', hero.alt_es);
      } });
    }
    if (hero.effect) {
      rewriter.on('div.hero-episode-orbit', { element: element => {
        element.setAttribute('data-effect', effect);
        if (effect === 'still') element.setAttribute('hidden', '');
        else element.removeAttribute('hidden');
      } });
    }
    const rendered = rewriter.transform(response);
    const headers = new Headers(rendered.headers);
    headers.delete('ETag');
    headers.delete('Last-Modified');
    headers.set('Cache-Control', 'no-cache, max-age=0');
    return new Response(rendered.body, { status: rendered.status, statusText: rendered.statusText, headers });
  } catch (error) {
    console.error('Homepage social image could not be updated', { name: error?.name || 'Error' });
    return response;
  }
}

function recordPublicPageView(context, response) {
  const { request, env } = context;
  if (!env.MANDARINITA_INBOX) return;
  const path = analyticsPath(request, response);
  if (path === null) return;
  const day = analyticsDay();
  const write = env.MANDARINITA_INBOX.prepare(`
    INSERT INTO public_page_views_daily (day, path, views) VALUES (?, ?, 1)
    ON CONFLICT(day, path) DO UPDATE SET views = views + 1
  `).bind(day, path).run().catch(error => {
    console.error('Could not record public page view', { name: error?.name || 'Error' });
  });

  if (typeof context.waitUntil === 'function') context.waitUntil(write);
  else return write;
}

function unavailablePage(env) {
  const missing = missingAuthSettings(env);
  const details = missing.length
    ? `<p>En este entorno faltan estas variables: <code>${missing.join(', ')}</code>.</p><p>Configúralas en Cloudflare Pages → Configuración → Variables y secretos → el entorno correspondiente y vuelve a desplegar.</p>`
    : '<p>Las variables de acceso están presentes, pero el entorno aún no puede validar la sesión. Abre la URL de este despliegue y vuelve a intentarlo.</p>';
  return new Response(`<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Taller privado no configurado</title><style>body{margin:0;padding:32px;background:#f7f2e9;color:#30221b;font:16px/1.6 system-ui,sans-serif}main{max-width:680px;margin:10vh auto;padding:28px;border:1px solid #eadcc9;border-radius:20px;background:#fffefa}h1{font-size:1.7rem}code{padding:2px 6px;border-radius:5px;background:#f2e9dc;color:#823b08}</style><main><h1>Taller Mandarinita</h1><p>El acceso privado de esta administración no está listo.</p>${details}</main></html>`, {
    status: 503,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }
  });
}

export async function onRequest(context) {
  const { request, env, next } = context;
  const url = new URL(request.url);
  // Pages also resolves extensionless HTML routes. Guard the same private page
  // before serving any alias (including a trailing slash).
  // Normalize encoded aliases before deciding whether a static route is private.
  let decoded;
  try { decoded = decodeURIComponent(url.pathname); }
  catch { return new Response(null,{status:400,headers:{'Cache-Control':'no-store'}}); }
  if (/%[0-9a-f]{2}/i.test(decoded) || decoded.includes('\\')) return new Response(null,{status:400,headers:{'Cache-Control':'no-store'}});
  const segments=[];
  for(const segment of decoded.split('/')){if(!segment||segment==='.')continue;if(segment==='..')segments.pop();else segments.push(segment);}
  const path='/'+segments.join('/');
  const fixedQa = FIXED_QA_ONLY_PATHS.has(path) || FIXED_QA_ONLY_PATHS.has(`${path}.html`);
  if (fixedQa && (!['mandarinita-taller-qa.pages.dev','mandarinita.art'].includes(url.hostname) || (path === '/prototypes/onion-skin-preview' || path === '/prototypes/onion-skin-preview.html') && url.hostname !== 'mandarinita-taller-qa.pages.dev')) return new Response(null, { status:404, headers:{'Cache-Control':'no-store','X-Robots-Tag':'noindex,nofollow'} });
  // The public comic site does not advertise agent services. Do not return the
  // SPA shell as a fictitious machine-readable manifest for these optional paths.
  if(path==='/.well-known/ard.json'||path==='/.well-known/ai-catalog.json'){
    return new Response(null,{status:404,headers:{'Cache-Control':'public, max-age=3600','X-Content-Type-Options':'nosniff'}});
  }

  const privatePath = PRIVATE_EDITOR_PATHS.has(path) || PRIVATE_EDITOR_PATHS.has(`${path}.html`);
  if (!privatePath) {
    const managed = Boolean(env.MANDARINITA_INBOX && isManagedSectionPage(request));
    const share = episodeShareRequest(url, request.method);
    let readAsset = next;
    const home = (url.pathname === '/' || url.pathname === '/index.html') && request.method === 'GET';
    if (managed || share || home) {
      // Do not revalidate dynamic HTML against an ETag for the unedited static file.
      const headers = new Headers(request.headers);
      headers.delete('If-None-Match');
      headers.delete('If-Modified-Since');
      readAsset = () => next(new Request(request, { headers }));
    }
    let response;
    if (home) {
      response = await updateHomeShareImage(request, env, readAsset);
    } else response = await readAsset();
    await recordPublicPageView(context, response);
    if (!(managed || share) || !response.ok || !response.headers.get('content-type')?.startsWith('text/html')) return response;
    let rendered = managed ? await renderPublicSections(request, env, response) : response;
    if (share) rendered = await rewriteEpisodeShare(url, env, rendered, share);
    const headers = new Headers(rendered.headers);
    headers.delete('ETag');
    headers.delete('Last-Modified');
    headers.set('Cache-Control', 'no-cache, max-age=0');
    return new Response(rendered.body, { status: rendered.status, statusText: rendered.statusText, headers });
  }
  if (!isAuthConfigured(env)) return unavailablePage(env);
  const session = await readSession(request, env.SESSION_SECRET);
  if (isAllowedEmail(env, session?.email)) {
    const response = await next();
    if (fixedQa || path === '/editor.html' || path === '/editor' || path.startsWith('/editor-merch-lab') || path.startsWith('/merch-') || path.startsWith('/admin')) {
      const headers = new Headers(response.headers);
      headers.set('Cache-Control', 'private, no-store, max-age=0');
      headers.set('Pragma', 'no-cache');
      if(fixedQa)headers.set('X-Robots-Tag','noindex,nofollow');
      return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
    }
    return response;
  }
  const target = url.pathname.startsWith('/admin') ? 'admin' : 'editor';
  return new Response(null, { status: 302, headers: { Location: `/login.html?area=${target}`, 'Cache-Control': 'no-store' } });
}
