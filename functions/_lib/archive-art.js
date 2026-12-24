import { episodeWindowStatus } from './episode-schedule.js';

export const ART_ROOT = 'published/archive-art/';
export const ORIGINAL_ID = /^ep-[A-Za-z0-9_-]{1,96}$/;
export const ART_REVISION = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const ART_POINTERS = ART_ROOT + 'current/';
export const artPointer = id => ART_POINTERS + id + '.json';
export const artRelease = (id, revision, order) => ART_ROOT + id + '/releases/' + revision + '/' + String(order).padStart(2, '0') + '.png';
export async function legacyOriginal(request, id) {
  const response = await fetch(new URL('/episodes.json', request.url), { headers: { Accept: 'application/json' }, cf: { cacheTtl: 30 } });
  if (!response.ok) throw new Error('catalog unavailable');
  const data = await response.json();
  if (!Array.isArray(data.episodes)) throw new Error('catalog malformed');
  return data.episodes.find(record => record.id === id && record.status === 'published' && record.complete === true && record.type === 'comic'
    && Array.isArray(record.panels) && record.panels.length >= 1 && record.panels.length <= 20
    && record.panels.every((panel, i) => panel.order === i + 1));
}
export async function readArtwork(bucket, id) {
  const object = await bucket.get(artPointer(id));
  if (!object) return { revision: null, previous: null, orders:[], previousOrders:[], assets:{}, previousAssets:{}, etag: null };
  const stored = await object.json();
  if (stored.id !== id || (stored.revision !== null && !ART_REVISION.test(stored.revision))
      || (stored.previous !== null && !ART_REVISION.test(stored.previous))
      || !Number.isInteger(stored.count) || stored.count < 1 || stored.count > 20) throw new Error('art pointer malformed');
  const valid = (revision,orders) => Array.isArray(orders) && (revision ? orders.length>0 : orders.length===0)
    && orders.every((order,index) => Number.isInteger(order) && order>=1 && order<=stored.count && (!index || order>orders[index-1]));
  if (!valid(stored.revision,stored.orders) || !valid(stored.previous,stored.previousOrders)) throw new Error('art orders malformed');
  const validAssets = (assets,orders) => assets && typeof assets === 'object' && !Array.isArray(assets)
    && Object.keys(assets).length === orders.length && orders.every(order=>ART_REVISION.test(assets[order] || ''));
  if (!validAssets(stored.assets,stored.orders) || !validAssets(stored.previousAssets,stored.previousOrders)) throw new Error('art assets malformed');
  return { ...stored, etag: object.etag };
}
export async function archiveEditorial(bucket, id) {
  const value = await bucket.get('published/episodes/overrides/' + id + '.json');
  const record = value && await value.json();
  return { visible: !record || episodeWindowStatus(record) === 'published', number: record?.episodeNumber, title:record?.title };
}
export async function listArtwork(bucket) {
  const records = [];
  let cursor;
  do {
    const result = await bucket.list({ prefix: ART_POINTERS, limit: 1000, include:['customMetadata'], cursor });
    for (const object of result.objects) {
      const match = /^published\/archive-art\/current\/(ep-[A-Za-z0-9_-]{1,96})\.json$/.exec(object.key);
      if (!match) continue;
      const value = object.customMetadata || {};
      const count = Number(value.count), orders = String(value.orders || '').split(',').map(Number);
      if (ART_REVISION.test(value.revision || '') && Number.isInteger(count) && count>=1 && count<=20
          && orders.length<=count && orders.every((order,index)=>Number.isInteger(order) && order>=1 && order<=count && (!index || order>orders[index-1])))
        records.push({id:match[1],revision:value.revision,count,orders});
      // Malformed/missing projections reliably fall back to original static art.
    }
    cursor = result.truncated ? result.cursor : undefined;
  } while (cursor);
  return records;
}
