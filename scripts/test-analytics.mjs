import assert from 'node:assert/strict';
import { analyticsDay, analyticsPath } from '../functions/_lib/analytics.js';

const navigate = (path, headers = {}, init = {}) => new Request('https://mandarinita.art' + path, { headers, ...init });
const html = new Response('', { headers: { 'content-type': 'text/html; charset=utf-8' } });
assert.equal(analyticsPath(navigate('/episodios.html?utm_source=ig'), html), '/episodios');
assert.equal(analyticsPath(navigate('/index.html'), html), '/');
assert.equal(analyticsPath(navigate('/share/en/ep-010-fabrica-de-recuerdos.html'), html), '/share/en/ep-010-fabrica-de-recuerdos');
for (const path of ['/?admin-banner-preview=1', '/editor', '/api/site-content', '/sin-pagina']) {
  assert.equal(analyticsPath(navigate(path), html), null);
}
assert.equal(analyticsPath(new Request('https://mandarinita-taller-qa.pages.dev/'), html), null);
assert.equal(analyticsPath(navigate('/', {'Sec-Purpose': 'prefetch;prerender'}), html), null);
assert.equal(analyticsPath(navigate('/', {'User-Agent': 'Googlebot/2.1'}), html), null);
assert.equal(analyticsPath(navigate('/', {'Sec-Fetch-Dest': 'iframe'}), html), null);
assert.equal(analyticsPath(navigate('/', {}, {method:'POST'}), html), null);
assert.equal(analyticsDay(new Date('2026-12-03T03:59:59Z')), '2026-12-02');
assert.equal(analyticsDay(new Date('2026-12-03T04:00:00Z')), '2026-12-03');
console.log('Analytics counts public navigations and uses Santo Domingo days.');
