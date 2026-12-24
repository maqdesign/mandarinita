const SITE_TIME_ZONE = 'America/Santo_Domingo';
const dayFormat = new Intl.DateTimeFormat('sv-SE', { timeZone: SITE_TIME_ZONE });
const canonicalPages = new Set(['/', '/episodios', '/personajes', '/bocetos', '/servicios', '/colorea']);
const sharePage = /^\/share\/(?:en\/)?ep-[a-z0-9-]+$/;
const automation = /bot\b|crawler|spider|curl\/|wget\/|headlesschrome|lighthouse|facebookexternalhit|facebookcatalog|meta-external|slackbot/i;

export function analyticsDay(date = new Date()) {
  return dayFormat.format(date);
}

export function analyticsPath(request, response) {
  if (request.method !== 'GET' || !response.ok || !response.headers.get('content-type')?.toLowerCase().includes('text/html')) return null;
  const url = new URL(request.url);
  if (url.hostname !== 'mandarinita.art' || (url.searchParams.has('admin-banner-preview') || url.searchParams.has('analytics-qa'))) return null;
  const purpose = [request.headers.get('Sec-Purpose'), request.headers.get('Purpose')].join(' ');
  if (/prefetch|prerender/i.test(purpose) || automation.test(request.headers.get('User-Agent') || '')) return null;
  const destination = request.headers.get('Sec-Fetch-Dest');
  if (destination && destination !== 'document') return null;
  const path = url.pathname.replace(/\.html$/, '').replace(/\/$/, '') || '/';
  if (path === '/index') return '/';
  return canonicalPages.has(path) || sharePage.test(path) ? path : null;
}
