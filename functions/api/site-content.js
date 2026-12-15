import { json } from '../_lib/session.js';
import { publicEpisodeAvailable } from '../_lib/episode-schedule.js';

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

function toBanner(row) {
  const fields = {};
  for (const [key, esColumn, enColumn] of FIELD_COLUMNS) {
    fields[key] = { es: row[esColumn], en: row[enColumn] };
  }
  return { id: row.id, position: row.position, fields, ctaHref: row.cta_href };
}

// An episode may be republished after editorial sets a banner. Keep the
// selected panel number, but resolve its public image from the live revision.
const EPISODE_PANEL=/^\/api\/published-episodes\/(ep-[a-zA-Z0-9_-]{1,96})\/([1-9][0-9]?)\.png(?:\?v=[0-9a-f-]{36})?$/i;
const BANNER_FALLBACK='assets/hero-mandy-mando-morita.png';
async function currentBannerImage(row,bucket,manifests){
  if(row.media_type!=='episode')return row;
  const match=EPISODE_PANEL.exec(row.image_path||'');
  if(!match||match[1]!==row.episode_id||!bucket)return row;
  const [,id,order]=match;
  if(!manifests.has(id))manifests.set(id,(async()=>{
    try{const entry=await bucket.get('published/episodes/'+id+'/manifest.json');return entry?await entry.json():null;}
    catch{return null;}
  })());
  const record=await manifests.get(id);
  if(record?.id===id&&/^[a-f0-9-]{36}$/i.test(record.revision||'')&&publicEpisodeAvailable(record)&&record.panels?.some(panel=>Number(panel.order)===Number(order))){
    return {...row,image_path:`/api/published-episodes/${id}/${order}.png?v=${record.revision}`};
  }
  return {...row,image_path:BANNER_FALLBACK,alt_es:'Mando, Mandy y Morita',alt_en:'Mando, Mandy and Morita'};
}

export async function onRequestGet({ env }) {
  if (!env.MANDARINITA_INBOX) return json({ content: {} });
  try {
    const result = await env.MANDARINITA_INBOX.prepare(
      'SELECT * FROM hero_banners WHERE enabled = 1 ORDER BY position, created_at'
    ).all();
    const manifests = new Map();
    const rows = await Promise.all((result.results || []).map(row => currentBannerImage(row, env.MANDARINITA_PROJECTS, manifests)));
    const banners = rows.map(toBanner);
    return json({ banners, content: banners[0]?.fields || {} });
  } catch (error) {
    console.error('Public hero banners could not be read', { name: error?.name || 'Error' });
    return json({ banners: [], content: {} });
  }
}
