import { readPublicBanners } from '../_lib/public-banners.js';
import { json } from '../_lib/session.js';

export async function onRequestGet({ env }) {
  try {
    const banners = await readPublicBanners(env);
    return banners ? json({ banners, content: banners[0]?.fields || {} }) : json({ content: {} });
  } catch (error) {
    console.error('Public hero banners could not be read', { name: error?.name || 'Error' });
    return json({ banners: [], content: {} });
  }
}
