import { schedulerSecretReady } from './instagram-scheduler-auth.js';
export const SCHEDULE_CONFIRMATION = 'schedule-to-mandarinita-art';
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const MAX_LATE_MS = 30 * 60 * 1000;
export const MAX_PROCESSING_MS = 5 * 60 * 1000;
export const HEARTBEAT_MS = 6 * 60 * 1000;
export const STAGED_PREFIX = 'ig-scheduled/';
export function scheduleConfigured(env) {
  return env.META_INSTAGRAM_SCHEDULER_ENABLED === 'true'
    && env.META_INSTAGRAM_PUBLISH_ENABLED !== 'false'
    && schedulerSecretReady(env.META_INSTAGRAM_SCHEDULER_SECRET)
    && Boolean(env.META_INSTAGRAM_SCHEDULE_DB && env.META_INSTAGRAM_PRODUCTION_MEDIA
      && typeof env.META_INSTAGRAM_PRODUCTION_TOKEN === 'string' && env.META_INSTAGRAM_PRODUCTION_TOKEN.trim());
}
export function plannedTime(value, now = Date.now()) {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:00\.000Z$/.test(value)) return null;
  const numeric = Date.parse(value);
  return Number.isFinite(numeric) && new Date(numeric).toISOString() === value
    && numeric - now >= 2 * 60 * 1000 && numeric - now <= 180 * 86400000 ? numeric : null;
}
export const stageKey = (id, i) => STAGED_PREFIX + id + '/' + String(i + 1).padStart(2, '0') + '.jpg';
export const stagedSlides = row => Array.from({ length: row.slide_count }, (_, i) => stageKey(row.id, i));
export async function hasHeartbeat(db, now = Date.now()) {
  const row = await db.prepare('SELECT checked_at FROM instagram_scheduler_heartbeat WHERE slot=1').first();
  return Number.isFinite(row?.checked_at) && row.checked_at <= now && row.checked_at >= now - HEARTBEAT_MS;
}
export const iso = n => new Date(n).toISOString();
export function publicJob(row) {
  const line = String(row.caption || '').split(/\r?\n/).map(value => value.trim()).find(value => value && !value.startsWith('#'));
  return { id: row.id, title: line?.slice(0,90) || `Carrusel de ${row.slide_count} viñetas`, scheduledAt: iso(row.scheduled_at), createdAt: iso(row.created_at), updatedAt: iso(row.updated_at),
    status: row.status, permalink: row.permalink || null, message: row.message || '' };
}
export function scheduleJSON(data, status = 200) {
  return Response.json(data, { status, headers: { 'Cache-Control':'no-store', 'X-Robots-Tag':'noindex, nofollow', 'X-Content-Type-Options':'nosniff' } });
}
