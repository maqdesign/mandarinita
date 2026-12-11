import { publicEpisodeAvailable } from '../../../_lib/episode-schedule.js';
const PREFIX = 'published/episodes/';
const PUBLIC_ID = /^ep-[a-zA-Z0-9_-]{1,96}$/;

export async function onRequestGet({ params, env, request }) {
  const { id, panel } = params;
  if (!env.MANDARINITA_PROJECTS || !PUBLIC_ID.test(id || '') || !/^(?:\d{1,2}\.png|share\.jpg)$/.test(panel || '')) {
    return new Response('No encontrado.', { status: 404 });
  }

  const share = panel === 'share.jpg';
  const order = Number(panel.slice(0, -4));
  const query = new URL(request.url).searchParams;
  const revision = query.get('v') || '';
  if (!/^[a-f0-9-]{36}$/i.test(revision)) return new Response('No encontrado.', { status: 404 });
  const manifestObject = await env.MANDARINITA_PROJECTS.get(`${PREFIX}${id}/manifest.json`);
  if (!manifestObject) return new Response('No encontrado.', { status: 404 });
  let manifest;
  try { manifest = await manifestObject.json(); } catch { return new Response('No encontrado.', { status: 404 }); }
  const isAvailable = publicEpisodeAvailable(manifest);
  if (!isAvailable || manifest.id !== id || manifest.revision !== revision || (share ? manifest.shareCover !== true : !manifest.panels?.some(entry => entry.order === order))) return new Response('No encontrado.', { status: 404 });

  const key = `${PREFIX}${id}/releases/${revision}/${share ? 'share.jpg' : 'panels/' + String(order).padStart(2, '0') + '.png'}`;
  const image = await env.MANDARINITA_PROJECTS.get(key);
  if (!image) return new Response('No encontrado.', { status: 404 });
  const download = !share && query.get('download') === '1' && Number.isInteger(manifest.episodeNumber);
  const headers = new Headers({
    'Content-Type': share ? 'image/jpeg' : 'image/png',
    'Content-Disposition': download ? `attachment; filename="mandarinita-episodio-${manifest.episodeNumber}-vineta-${order}.png"` : 'inline',
    'Cache-Control': share || download || manifest.unpublishAt ? 'no-store' : 'public, max-age=31536000, immutable',
    'X-Content-Type-Options': 'nosniff',
    ETag: image.httpEtag
  });
  return new Response(image.body, { headers });
}
