import { publicEpisodeAvailable, santoDomingoMinute } from '../_lib/episode-schedule.js';
import { json } from '../_lib/session.js';

const FIELD_COLUMNS = [
  ['hero.eyebrow', 'eyebrow_es', 'eyebrow_en'],
  ['hero.title.first', 'title_first_es', 'title_first_en'],
  ['hero.title.second', 'title_second_es', 'title_second_en'],
  ['hero.description', 'description_es', 'description_en'],
  ['hero.cta', 'cta_es', 'cta_en'],
  ['hero.image', 'image_path', 'image_path'],
  ['hero.effect', 'effect', 'effect'],
  ['hero.image.alt', 'alt_es', 'alt_en'],
  ['hero.mediaType', 'media_type', 'media_type'],
  ['hero.episode', 'episode_id', 'episode_id'],
  ['hero.mediaStyle', 'media_style', 'media_style'],
  ['hero.mediaShadow', 'media_shadow', 'media_shadow'],
  ['hero.isNew', 'is_new', 'is_new'],
  ['hero.stickers', 'stickers_json', 'stickers_json'],
  ['hero.startAt', 'starts_at', 'starts_at'],
  ['hero.endAt', 'ends_at', 'ends_at']
];

const PUBLISHED_PANEL = /^\/api\/published-episodes\/(ep-[A-Za-z0-9_-]{1,96})\/([1-9][0-9]?)\.png\?v=[0-9a-f-]{36}$/i;
const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

async function resolvePublishedBannerImage(row, bucket, records, now) {
  const ref = PUBLISHED_PANEL.exec(row.image_path || '');
  if (row.media_type !== 'episode' || !ref || ref[1] !== row.episode_id) return row;
  if (!bucket) return { ...row, image_path: null };
  const [, episodeId, panelOrder] = ref;
  if (!records.has(episodeId)) {
    records.set(episodeId, (async () => {
      try {
        const manifest = await bucket.get(`published/episodes/${episodeId}/manifest.json`);
        const record = manifest && await manifest.json();
        return record?.id === episodeId && publicEpisodeAvailable(record, now) && UUID.test(record.revision || '') ? record : null;
      } catch { return null; }
    })());
  }
  const record = await records.get(episodeId);
  const order = Number(panelOrder);
  if (!Array.isArray(record?.panels) || !record.panels.some(panel => panel.order === order)) return { ...row, image_path: null };
  return { ...row, image_path: `/api/published-episodes/${episodeId}/${order}.png?v=${record.revision}` };
}

function toBanner(row) {
  const fields = {};
  for (const [key, esColumn, enColumn] of FIELD_COLUMNS) {
    fields[key] = { es: row[esColumn], en: row[enColumn] };
  }
  return { id: row.id, position: row.position, fields, ctaHref: row.cta_href };
}

export async function onRequestGet({ env }) {
  if (!env.MANDARINITA_INBOX) return json({ content: {} });
  try {
    const result = await env.MANDARINITA_INBOX.prepare(
      'SELECT * FROM hero_banners WHERE enabled = 1 ORDER BY position, created_at'
    ).all();
    const records = new Map();
    const now = santoDomingoMinute();
    const rows = await Promise.all((result.results || []).map(row => resolvePublishedBannerImage(row, env.MANDARINITA_PROJECTS, records, now)));
    const banners = rows.map(toBanner);
    return json({ banners, content: banners[0]?.fields || {} });
  } catch (error) {
    console.error('Public hero banners could not be read', { name: error?.name || 'Error' });
    return json({ banners: [], content: {} });
  }
}
